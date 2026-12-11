const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const config = require('../config');
const { User, Portfolio, Watchlist, Alert, Notification, SecurityEvent, AppConfig } = require('./schemas');
const { normalizeCurrency, getFxRateToUsd, getCurrencyPrefix } = require('../utils/fxRates');

/**
 * Enterprise-Grade Dual-Engine DataStore
 * - Primary Engine (Cloud): MongoDB Atlas when MONGODB_URI is provided
 * - Resilient Engine (Local/Fallback): Atomic, crash-proof JSON store with auto-recovery and rotating backups
 * - Sub-millisecond read speed via write-through in-memory caching
 */
class DataStore {
  constructor() {
    const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
    this.isServerless = isServerless;
    const serverlessTmp = '/tmp';
    this.primarySeedFile = path.join(__dirname, '../../data.json');

    this.storageFile = isServerless ? path.join(serverlessTmp, 'data.json') : path.join(__dirname, '../../data.json');
    this.tempFile = isServerless ? path.join(serverlessTmp, 'data.json.tmp') : path.join(__dirname, '../../data.json.tmp');
    this.backupFile = isServerless ? path.join(serverlessTmp, 'data.json.bak') : path.join(__dirname, '../../data.json.bak');
    this.snapshotFile = isServerless ? path.join(serverlessTmp, 'data.snapshot.json') : path.join(__dirname, '../../data.snapshot.json');

    this.users = new Map();
    this.watchlists = new Map(); // userId -> Set of symbols
    this.watchlistGroups = new Map(); // userId -> { activeList, lists: { [name]: string[] } }
    this.alerts = new Map(); // alertId -> alertObj
    this.portfolios = new Map(); // userId -> portfolioObj
    this.notifications = new Map(); // userId -> array of notifications
    this.securityEvents = []; // bounded security audit trail
    this.appConfig = new Map(); // key -> runtime config object (e.g. marketFeedConfig)
    this.otps = new Map(); // identifierKey -> OTP record
    this.deletedUserIds = new Set(); // tombstones preventing JWT rehydration after account deletion

    this.saveTimeout = null;
    this.isMongoConnected = false;
    this.mongoConnecting = false;
    this.mongoPromise = null;
    this.mongoLastError = null;
    this.mongoLastAttemptAt = 0;

    // 1. Initial Load from Local Atomic Store
    this.load();
    this.ensureDemoUser();

    // 2. Start rolling disaster-recovery snapshots (every 1 hour)
    this.snapshotTimer = setInterval(() => {
      this.createSnapshot();
    }, 60 * 60 * 1000);
    if (this.snapshotTimer && typeof this.snapshotTimer.unref === 'function') {
      this.snapshotTimer.unref();
    }

    // 3. Connect to MongoDB Atlas if URI is provided
    if (config.mongoUri) {
      this.initMongo(config.mongoUri);
    }
  }

  getHealth() {
    const engine = this.isMongoConnected ? 'mongodb' : 'file';
    return {
      engine,
      durable: this.isMongoConnected,
      mongoConfigured: Boolean(config.mongoUri),
      mongoConnecting: this.mongoConnecting,
      mongoError: this.mongoLastError || null,
      users: this.users.size
    };
  }

  ensureDemoUser() {
    // Never seed a well-known demo login on a public production deployment unless explicitly enabled
    const demoAllowed = !config.isProduction || ['1', 'true', 'yes'].includes(String(process.env.ENABLE_DEMO_USER || '').toLowerCase());
    if (!demoAllowed) return;
    if (this.users.size === 0) {
      const demoId = 'usr_demo_institutional';
      const salt = bcrypt.genSaltSync(10);
      const hash = bcrypt.hashSync('password123', salt);
      const demoUser = {
        id: demoId,
        email: 'demo@stockmarket.io',
        phone: '+1 555-0199',
        passwordHash: hash,
        name: 'Institutional Trader (Demo)',
        minBalance: 100,
        traderProfile: null,
        createdAt: new Date().toISOString()
      };
      this.users.set(demoId, demoUser);
      this.portfolios.set(demoId, {
        userId: demoId,
        cashBalance: 1000.00,
        realizedPnL: 0.00,
        holdings: [],
        orders: [],
        transactions: []
      });
      this.watchlists.set(demoId, new Set(['AAPL', 'MSFT', 'NVDA', 'TSLA', 'GOLD']));
      this.save(true);
    }
  }

  // --- MongoDB Connection & Cloud Synchronization ---
  async initMongo(uri) {
    if (this.isMongoConnected) return true;
    if (this.mongoPromise) return this.mongoPromise;
    this.mongoConnecting = true;
    this.mongoLastError = null;
    this.mongoPromise = (async () => {
      try {
        console.log('[DataStore] 🍃 Connecting to MongoDB Atlas cluster...');
        await mongoose.connect(uri, {
          serverSelectionTimeoutMS: 5000,
          maxPoolSize: 10
        });
        this.isMongoConnected = true;
        this.mongoConnecting = false;
        this.mongoLastError = null;
        console.log('✅ [DataStore] 🍃 MongoDB Atlas connected successfully. Operating in Cloud Database mode.');

        // Bootstrap & migrate local data to MongoDB if MongoDB is empty
        await this.syncToMongo();

        // Listen for connection status changes
        if (!this._mongoListenersBound) {
          this._mongoListenersBound = true;
          mongoose.connection.on('disconnected', () => {
            this.isMongoConnected = false;
            console.warn('⚠️ [DataStore] MongoDB disconnected. Seamlessly switching to resilient atomic local engine.');
          });
          mongoose.connection.on('reconnected', () => {
            this.isMongoConnected = true;
            console.log('✅ [DataStore] MongoDB reconnected. Cloud synchronization resumed.');
          });
        }
        return true;
      } catch (err) {
        this.mongoConnecting = false;
        this.isMongoConnected = false;
        this.mongoLastError = err.message || 'MongoDB connection failed';
        this.mongoLastAttemptAt = Date.now();
        console.warn(`⚠️ [DataStore] MongoDB connection unavailable (${err.message}). Using resilient atomic local store with auto-recovery.`);
        return false;
      } finally {
        this.mongoPromise = null;
      }
    })();
    return this.mongoPromise;
  }

  async _persistMongo(promise, label) {
    if (!this.isMongoConnected || !promise) return;
    try {
      await promise;
    } catch (e) {
      console.error(`[DataStore] Mongo ${label} error:`, e.message);
    }
  }

  async persistUser(user) {
    if (!user || !user.id) return;
    this.users.set(user.id, user);
    this.save(true);
    if (this.isMongoConnected) {
      const { _id, __v, ...safeDoc } = user;
      await this._persistMongo(
        User.findOneAndUpdate({ id: user.id }, { $set: safeDoc }, { upsert: true }),
        'persistUser'
      );
    }
  }

  async ensureMongoReady() {
    if (this.isMongoConnected) return true;
    if (!config.mongoUri) return false;
    if (this.mongoPromise) return this.mongoPromise;
    if (this.mongoLastAttemptAt && Date.now() - this.mongoLastAttemptAt < 5000) {
      return false;
    }
    return this.initMongo(config.mongoUri);
  }

  // Sync / Migrate in-memory state to MongoDB Atlas
  async syncToMongo() {
    if (!this.isMongoConnected) return;
    try {
      const userCount = await User.countDocuments();
      if (userCount === 0 && this.users.size > 0) {
        console.log(`[DataStore] Migrating ${this.users.size} local user(s) to MongoDB Atlas...`);
        for (const user of this.users.values()) {
          await User.findOneAndUpdate({ id: user.id }, user, { upsert: true, setDefaultsOnInsert: true });
        }
        for (const [userId, portfolio] of this.portfolios.entries()) {
          await Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true });
        }
        for (const [userId, set] of this.watchlists.entries()) {
          const grp = this.watchlistGroups.get(userId);
          await Watchlist.findOneAndUpdate(
            { userId },
            {
              userId,
              symbols: Array.from(set),
              activeList: grp?.activeList || 'Core Watchlist',
              lists: grp?.lists || { 'Core Watchlist': Array.from(set) }
            },
            { upsert: true }
          );
        }
        for (const alert of this.alerts.values()) {
          await Alert.findOneAndUpdate({ id: alert.id }, alert, { upsert: true });
        }
        for (const [key, value] of this.appConfig.entries()) {
          await AppConfig.findOneAndUpdate({ key }, { key, value }, { upsert: true });
        }
        console.log('✅ [DataStore] Migration to MongoDB Atlas complete.');
      } else if (userCount > 0) {
        // Hydrate from MongoDB Atlas to ensure in-memory cache reflects cloud state
        console.log('[DataStore] Hydrating cache from MongoDB Atlas...');
        const users = await User.find().lean();
        users.forEach(u => this.users.set(u.id, u));

        const portfolios = await Portfolio.find().lean();
        portfolios.forEach(p => this.portfolios.set(p.userId, p));

        const watchlists = await Watchlist.find().lean();
        watchlists.forEach(w => {
          this.watchlists.set(w.userId, new Set(w.symbols || []));
          if (w.lists && typeof w.lists === 'object' && Object.keys(w.lists).length > 0) {
            this.watchlistGroups.set(w.userId, {
              activeList: w.activeList || Object.keys(w.lists)[0],
              lists: w.lists
            });
          }
        });

        const alerts = await Alert.find().lean();
        alerts.forEach(a => this.alerts.set(a.id, a));

        const notifications = await Notification.find().lean();
        notifications.forEach(n => this.notifications.set(n.userId, n.items || []));

        const secEvents = await SecurityEvent.find().sort({ createdAt: -1 }).limit(250).lean();
        if (secEvents.length > 0) {
          this.securityEvents = secEvents;
        }

        const appCfgs = await AppConfig.find().lean();
        appCfgs.forEach(cfg => this.appConfig.set(cfg.key, cfg.value));
        console.log(`✅ [DataStore] Hydration complete: ${this.users.size} users, ${this.portfolios.size} portfolios loaded.`);
      }
    } catch (err) {
      console.error('[DataStore] MongoDB sync error:', err.message);
    }
  }

  // --- Local Crash-Proof Atomic File Operations ---
  load() {
    let raw = null;
    let loadedFrom = null;

    // Attempt 1: Load primary data.json
    try {
      if (fs.existsSync(this.storageFile)) {
        raw = fs.readFileSync(this.storageFile, 'utf8');
        loadedFrom = 'data.json';
      }
    } catch (err) {
      console.warn('[DataStore] Primary data.json read error, attempting backup recovery...');
    }

    // Attempt 2: If primary missing or empty, attempt recovery from data.json.bak
    if (!raw || raw.trim().length === 0) {
      try {
        if (fs.existsSync(this.backupFile)) {
          raw = fs.readFileSync(this.backupFile, 'utf8');
          loadedFrom = 'data.json.bak';
          console.log('🔄 [DataStore] Recovered state from backup file data.json.bak');
        }
      } catch (e) {
        console.warn('[DataStore] Backup file recovery failed.');
      }
    }

    // Attempt 3: If in serverless and /tmp is clean, bootstrap from repository seed file
    if ((!raw || raw.trim().length === 0) && this.primarySeedFile && fs.existsSync(this.primarySeedFile)) {
      try {
        raw = fs.readFileSync(this.primarySeedFile, 'utf8');
        loadedFrom = 'repository seed data.json';
        console.log('🌱 [DataStore] Bootstrapped serverless memory store from repository seed.');
      } catch (e) { }
    }

    if (raw) {
      try {
        const data = JSON.parse(raw);
        if (data.users && Array.isArray(data.users)) {
          data.users.forEach(u => {
            if (!u.phone) u.phone = '';
            if (u.minBalance === undefined) u.minBalance = 100;
            this.users.set(u.id, u);
          });
        }
        if (data.watchlists) Object.entries(data.watchlists).forEach(([k, v]) => this.watchlists.set(k, new Set(v)));
        if (data.watchlistGroups) Object.entries(data.watchlistGroups).forEach(([k, v]) => this.watchlistGroups.set(k, v));
        if (data.alerts && Array.isArray(data.alerts)) data.alerts.forEach(a => this.alerts.set(a.id, a));
        if (data.portfolios) Object.entries(data.portfolios).forEach(([k, v]) => this.portfolios.set(k, v));
        if (data.notifications) Object.entries(data.notifications).forEach(([k, v]) => this.notifications.set(k, v));
        if (Array.isArray(data.securityEvents)) this.securityEvents = data.securityEvents.slice(0, 500);
        if (data.appConfig && typeof data.appConfig === 'object') {
          Object.entries(data.appConfig).forEach(([k, v]) => this.appConfig.set(k, v));
        }

        console.log(`✅ [DataStore] Loaded ${this.users.size} user(s), ${this.portfolios.size} portfolio(s) from ${loadedFrom}`);
      } catch (err) {
        console.error('❌ [DataStore] JSON parse error in data file. Attempting recovery from snapshot...');
        this.recoverFromSnapshot();
      }
    } else {
      console.log('[DataStore] Initialized clean persistent data store.');
    }
  }

  recoverFromSnapshot() {
    try {
      if (fs.existsSync(this.snapshotFile)) {
        const raw = fs.readFileSync(this.snapshotFile, 'utf8');
        const data = JSON.parse(raw);
        if (data.users) data.users.forEach(u => this.users.set(u.id, u));
        if (data.watchlists) Object.entries(data.watchlists).forEach(([k, v]) => this.watchlists.set(k, new Set(v)));
        if (data.watchlistGroups) Object.entries(data.watchlistGroups).forEach(([k, v]) => this.watchlistGroups.set(k, v));
        if (data.alerts) data.alerts.forEach(a => this.alerts.set(a.id, a));
        if (data.portfolios) Object.entries(data.portfolios).forEach(([k, v]) => this.portfolios.set(k, v));
        console.log('🛡️ [DataStore] Successfully recovered state from hourly snapshot.');
      }
    } catch (e) {
      console.error('⚠️ [DataStore] Could not recover from snapshot:', e.message);
    }
  }

  // Atomic, crash-proof save with debouncing (flush immediately in serverless runtimes)
  save(immediate = false) {
    if (immediate || process.env.VERCEL) {
      if (this.saveTimeout) {
        clearTimeout(this.saveTimeout);
        this.saveTimeout = null;
      }
      this._commitSave();
      return;
    }

    // Debounce non-critical writes by 100ms to eliminate event-loop blocking under high traffic
    if (this.saveTimeout) return;
    this.saveTimeout = setTimeout(() => {
      this.saveTimeout = null;
      this._commitSave();
    }, 100);
  }

  _commitSave() {
    try {
      const data = {
        users: Array.from(this.users.values()),
        watchlists: Object.fromEntries(Array.from(this.watchlists.entries()).map(([k, set]) => [k, Array.from(set)])),
        watchlistGroups: Object.fromEntries(this.watchlistGroups.entries()),
        alerts: Array.from(this.alerts.values()),
        portfolios: Object.fromEntries(this.portfolios.entries()),
        notifications: Object.fromEntries(this.notifications.entries()),
        securityEvents: (this.securityEvents || []).slice(0, 500),
        appConfig: Object.fromEntries(this.appConfig.entries()),
        lastSaved: new Date().toISOString()
      };

      const serialized = JSON.stringify(data, null, 2);

      // 1. Write to temporary file first (prevents half-written file if crash occurs)
      fs.writeFileSync(this.tempFile, serialized, 'utf8');

      // 2. Atomically rename temporary file to destination (OS-level atomic replacement)
      fs.renameSync(this.tempFile, this.storageFile);

      // 3. Keep latest valid state in backup file for auto-disaster recovery
      try {
        fs.copyFileSync(this.storageFile, this.backupFile);
      } catch (bakErr) {
        // Non-blocking
      }
    } catch (err) {
      console.error('❌ [DataStore] Atomic save failed:', err.message);
    }
  }

  createSnapshot() {
    try {
      if (fs.existsSync(this.storageFile)) {
        fs.copyFileSync(this.storageFile, this.snapshotFile);
        console.log('📦 [DataStore] Disaster recovery snapshot created.');
      }
    } catch (e) {
      console.warn('[DataStore] Snapshot creation failed:', e.message);
    }
  }

  // Flush any pending write immediately (used during graceful shutdown)
  flush() {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
      this.saveTimeout = null;
    }
    this._commitSave();
  }

  // --- Helper Methods ---
  normalizePhone(phone) {
    if (!phone) return '';
    return phone.toString().replace(/[\s\(\)\-\.]/g, '').trim();
  }

  maskDestination(str, channel) {
    if (!str) return '***';
    if (channel === 'sms') {
      const cleaned = str.trim();
      if (cleaned.length <= 6) return cleaned;
      return cleaned.slice(0, 3) + ' ***** ' + cleaned.slice(-4);
    }
    const parts = str.split('@');
    if (parts.length < 2) return str;
    const name = parts[0];
    const domain = parts[1];
    const maskedName = name.length <= 2 ? name[0] + '***' : name[0] + '***' + name.slice(-1);
    return `${maskedName}@${domain}`;
  }

  // --- User Operations ---
  async findUserById(id) {
    if (!id) return null;
    let user = this.users.get(id);
    if (user) return user;

    // Check MongoDB Atlas if connected
    if (this.isMongoConnected) {
      try {
        const doc = await User.findOne({ id }).lean();
        if (doc) {
          this.users.set(doc.id, doc);
          return doc;
        }
      } catch (e) { }
    }

    // Check disk storage in case written by a concurrent instance
    try {
      if (fs.existsSync(this.storageFile)) {
        const raw = fs.readFileSync(this.storageFile, 'utf8');
        const data = JSON.parse(raw);
        if (data.users && Array.isArray(data.users)) {
          const diskUser = data.users.find(u => u.id === id);
          if (diskUser) {
            this.users.set(diskUser.id, diskUser);
            return diskUser;
          }
        }
      }
    } catch (e) { }

    return null;
  }

  async findUserByEmail(email, { fresh = false } = {}) {
    if (!email) return null;
    const target = email.trim().toLowerCase();

    // When fresh=true (e.g. /login, /reset-password), check MongoDB Atlas first so warm serverless containers never authenticate against stale passwordHash caches
    if (fresh && this.isMongoConnected) {
      try {
        const doc = await User.findOne({ email: new RegExp('^' + target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i') }).lean();
        if (doc) {
          this.users.set(doc.id, doc);
          return doc;
        }
      } catch (e) { }
    }

    let user = Array.from(this.users.values()).find(u => u.email && u.email.trim().toLowerCase() === target) || null;
    if (user) return user;

    // Check MongoDB Atlas if connected
    if (this.isMongoConnected) {
      try {
        const doc = await User.findOne({ email: new RegExp('^' + target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i') }).lean();
        if (doc) {
          this.users.set(doc.id, doc);
          return doc;
        }
      } catch (e) { }
    }

    // Check disk storage
    try {
      if (fs.existsSync(this.storageFile)) {
        const raw = fs.readFileSync(this.storageFile, 'utf8');
        const data = JSON.parse(raw);
        if (data.users && Array.isArray(data.users)) {
          const diskUser = data.users.find(u => u.email && u.email.trim().toLowerCase() === target);
          if (diskUser) {
            this.users.set(diskUser.id, diskUser);
            return diskUser;
          }
        }
      }
    } catch (e) { }

    return null;
  }

  async findUserByPhone(phone) {
    if (!phone) return null;
    const target = this.normalizePhone(phone);
    if (!target) return null;

    let user = Array.from(this.users.values()).find(u => {
      if (!u.phone) return false;
      const stored = this.normalizePhone(u.phone);
      if (stored === target) return true;
      if (stored.length >= 10 && target.length >= 10) {
        return stored.slice(-10) === target.slice(-10);
      }
      return false;
    }) || null;
    if (user) return user;

    // Check MongoDB Atlas if connected
    if (this.isMongoConnected) {
      try {
        const doc = await User.findOne({
          $or: [
            { phone: target },
            { phone: new RegExp(target.slice(-10) + '$') }
          ]
        }).lean();
        if (doc) {
          this.users.set(doc.id, doc);
          return doc;
        }
      } catch (e) { }
    }

    // Check disk storage
    try {
      if (fs.existsSync(this.storageFile)) {
        const raw = fs.readFileSync(this.storageFile, 'utf8');
        const data = JSON.parse(raw);
        if (data.users && Array.isArray(data.users)) {
          const diskUser = data.users.find(u => {
            if (!u.phone) return false;
            const stored = this.normalizePhone(u.phone);
            return stored === target || (stored.length >= 10 && target.length >= 10 && stored.slice(-10) === target.slice(-10));
          });
          if (diskUser) {
            this.users.set(diskUser.id, diskUser);
            return diskUser;
          }
        }
      }
    } catch (e) { }

    return null;
  }

  async findUserByEmailOrPhone(identifier, options = {}) {
    if (!identifier) return null;
    const raw = identifier.toString().trim();
    if (raw.includes('@')) {
      const byEmail = await this.findUserByEmail(raw, options);
      if (byEmail) return byEmail;
    }
    const byPhone = await this.findUserByPhone(raw);
    if (byPhone) return byPhone;
    return this.findUserByEmail(raw, options);
  }

  async searchUserAccounts({ query = '', provider = null, limit = 12 } = {}) {
    const q = (query || '').trim().toLowerCase();
    const prov = (provider || '').trim().toLowerCase();

    let userList = Array.from(this.users.values());

    if (this.isMongoConnected) {
      try {
        const filter = {};
        if (q) {
          filter.$or = [
            { name: { $regex: q, $options: 'i' } },
            { email: { $regex: q, $options: 'i' } }
          ];
        }
        const docs = await User.find(filter).limit(30).lean();
        for (const doc of docs) {
          if (!this.users.has(doc.id)) {
            userList.push(doc);
          }
        }
      } catch (err) { }
    }

    userList = userList.filter(u => {
      if (!u || !u.email) return false;
      const em = u.email.toLowerCase();
      const nm = (u.name || '').toLowerCase();
      // Filter out all test, demo, mock, CI, and synthetic trader accounts
      if (/trader|test|ci_|e2e_|snap_|smoke|mock|demo|dummy|sample|link_test/i.test(em)) return false;
      if (/trader|test|ci |e2e|snap|smoke|mock|demo|dummy|sample|alex mercer|original account/i.test(nm)) return false;
      return true;
    });

    if (q) {
      userList = userList.filter(u => {
        const nm = (u.name || '').toLowerCase();
        const em = (u.email || '').toLowerCase();
        return nm.includes(q) || em.includes(q);
      });
    }

    if (prov) {
      userList.sort((a, b) => {
        const aMatches = (a.authProvider === prov || (prov === 'google' && a.email.endsWith('@gmail.com')) || (prov === 'apple' && a.email.endsWith('@icloud.com')));
        const bMatches = (b.authProvider === prov || (prov === 'google' && b.email.endsWith('@gmail.com')) || (prov === 'apple' && b.email.endsWith('@icloud.com')));
        if (aMatches && !bMatches) return -1;
        if (!aMatches && bMatches) return 1;
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      });
    } else {
      userList.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }

    const seen = new Set();
    const result = [];
    for (const u of userList) {
      const em = u.email.toLowerCase();
      if (!seen.has(em)) {
        seen.add(em);
        result.push({
          id: u.id,
          name: u.name || (u.email.split('@')[0].charAt(0).toUpperCase() + u.email.split('@')[0].slice(1)),
          email: u.email,
          authProvider: u.authProvider || (u.email.endsWith('@gmail.com') ? 'google' : u.email.endsWith('@icloud.com') ? 'apple' : null),
          avatar: u.avatar || null,
          createdAt: u.createdAt
        });
      }
    }

    return result.slice(0, limit);
  }

  async rehydrateUserFromToken(decoded) {
    if (!decoded || !decoded.userId) return null;
    const userId = decoded.userId;
    let user = this.users.get(userId);
    if (!user) {
      user = {
        id: userId,
        email: decoded.email || '',
        phone: decoded.phone || '',
        name: decoded.name || decoded.email?.split('@')[0] || 'Trader',
        role: decoded.role || 'user',
        rehydratedFromToken: true,
        minBalance: decoded.minBalance !== undefined ? decoded.minBalance : 100,
        createdAt: decoded.createdAt || new Date().toISOString()
      };
      this.users.set(userId, user);
      if (!this.portfolios.has(userId)) {
        this.portfolios.set(userId, {
          userId,
          cashBalance: 1000.00,
          holdings: [],
          transactions: []
        });
      }
      if (!this.watchlists.has(userId)) {
        this.watchlists.set(userId, new Set(['AAPL', 'MSFT', 'NVDA', 'TSLA', 'GOLD']));
      }
      this.save();
    }
    return user;
  }

  async restoreUserFromVault(vault) {
    if (!vault || !vault.email) return null;
    const targetEmail = vault.email.trim().toLowerCase();
    let user = await this.findUserByEmail(targetEmail);
    if (!user) {
      const id = vault.id || (`usr_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`);
      user = {
        id,
        email: targetEmail,
        phone: vault.phone || '',
        passwordHash: vault.passwordHash || '',
        name: vault.name || targetEmail.split('@')[0],
        minBalance: vault.minBalance !== undefined ? parseFloat(vault.minBalance) : 100,
        traderProfile: null,
        createdAt: vault.createdAt || new Date().toISOString()
      };
      this.users.set(id, user);
      if (!this.portfolios.has(id)) {
        this.portfolios.set(id, {
          userId: id,
          cashBalance: 1000.00,
          holdings: [],
          transactions: []
        });
      }
      if (!this.watchlists.has(id)) {
        this.watchlists.set(id, new Set(['AAPL', 'MSFT', 'NVDA', 'TSLA', 'GOLD']));
      }
      this.save(true);
    } else if (vault.passwordHash && vault.passwordHash !== user.passwordHash) {
      user.passwordHash = vault.passwordHash;
      this.save(true);
    }
    return user;
  }

  async createUser(email, password, name, initialBalance, phone = '', minBalance = 100) {
    const existing = await this.findUserByEmail(email);
    if (existing) throw new Error('User already exists with this email.');

    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(password, salt);
    const id = `usr_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;

    const user = {
      id,
      email: email.trim().toLowerCase(),
      phone: phone || '',
      passwordHash: hash,
      passwordSetAt: new Date().toISOString(),
      name: name || email.split('@')[0],
      minBalance: minBalance !== undefined ? parseFloat(minBalance) : 100,
      traderProfile: null,
      createdAt: new Date().toISOString()
    };

    const startingCash = initialBalance && !isNaN(parseFloat(initialBalance)) && parseFloat(initialBalance) > 0
      ? parseFloat(initialBalance)
      : 1000.00;

    const portfolio = {
      userId: id,
      cashBalance: startingCash,
      holdings: [],
      transactions: []
    };

    const defaultWatchlist = new Set(['AAPL', 'MSFT', 'NVDA', 'TSLA']);

    // Commit to in-memory cache
    this.users.set(id, user);
    this.watchlists.set(id, defaultWatchlist);
    this.portfolios.set(id, portfolio);

    // Immediate atomic local save
    this.save(true);

    // Persist to MongoDB before returning so serverless containers never drop writes
    if (this.isMongoConnected) {
      await Promise.all([
        this._persistMongo(User.create(user), 'User.create'),
        this._persistMongo(Portfolio.create(portfolio), 'Portfolio.create'),
        this._persistMongo(Watchlist.create({ userId: id, symbols: Array.from(defaultWatchlist) }), 'Watchlist.create')
      ]);
    }

    return user;
  }

  async findOrCreateOAuthUser({ provider, providerId, email, name, avatar }) {
    if (!email) throw new Error('Email is required for social authentication.');
    const cleanEmail = email.trim().toLowerCase();
    let user = await this.findUserByEmail(cleanEmail);

    if (user) {
      let changed = false;
      if (provider === 'google' && (!user.googleId || user.googleId !== providerId)) {
        user.googleId = providerId || user.googleId;
        changed = true;
      }
      if (provider === 'apple' && (!user.appleSub || user.appleSub !== providerId)) {
        user.appleSub = providerId || user.appleSub;
        changed = true;
      }
      if (!user.authProvider) {
        user.authProvider = provider;
        changed = true;
      }
      if (avatar && !user.avatar) {
        user.avatar = avatar;
        changed = true;
      }
      if (name && (!user.name || user.name === cleanEmail.split('@')[0])) {
        user.name = name;
        changed = true;
      }
      if (changed) {
        this.save(true);
        if (this.isMongoConnected) {
          User.updateOne({ id: user.id }, { $set: user }).catch(() => { });
        }
      }
      return { user, isNewUser: false };
    }

    // Provision new user with default $1,000 cash balance & default watchlist
    const id = `usr_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    const salt = await bcrypt.genSalt(10);
    const dummyPass = `OAuthPass_${crypto.randomBytes(24).toString('hex')}`;
    const hash = await bcrypt.hash(dummyPass, salt);

    user = {
      id,
      email: cleanEmail,
      phone: '',
      passwordHash: hash,
      name: name || (cleanEmail.split('@')[0].charAt(0).toUpperCase() + cleanEmail.split('@')[0].slice(1)),
      authProvider: provider,
      googleId: provider === 'google' ? (providerId || `g_${Date.now()}`) : null,
      appleSub: provider === 'apple' ? (providerId || `a_${Date.now()}`) : null,
      avatar: avatar || null,
      minBalance: 100,
      traderProfile: null,
      createdAt: new Date().toISOString()
    };

    const portfolio = {
      userId: id,
      cashBalance: 1000.00,
      realizedPnL: 0.00,
      holdings: [],
      orders: [],
      transactions: []
    };

    const defaultWatchlist = new Set(['AAPL', 'MSFT', 'NVDA', 'TSLA']);

    this.users.set(id, user);
    this.watchlists.set(id, defaultWatchlist);
    this.portfolios.set(id, portfolio);

    this.save(true);

    if (this.isMongoConnected) {
      User.create(user).catch(e => console.error('[DataStore] Mongo User.create error:', e.message));
      Portfolio.create(portfolio).catch(e => console.error('[DataStore] Mongo Portfolio.create error:', e.message));
      Watchlist.create({ userId: id, symbols: Array.from(defaultWatchlist) }).catch(e => console.error('[DataStore] Mongo Watchlist.create error:', e.message));
    }

    return { user, isNewUser: true };
  }

  // --- Multi-Channel OTP Operations (SMS & Email) ---
  async createOtp({ identifier, channel = 'email', purpose = 'login', name, email, phone, password }) {
    if (!identifier) throw new Error('Email or Mobile Number is required.');
    const rawId = identifier.toString().trim();
    const idKey = channel === 'sms' ? this.normalizePhone(rawId) : rawId.toLowerCase();

    // Check cooldown
    const existing = this.otps.get(idKey);
    const now = Date.now();
    if (existing && existing.resendAfter && now < existing.resendAfter) {
      const waitSec = Math.ceil((existing.resendAfter - now) / 1000);
      throw new Error(`Please wait ${waitSec}s before requesting a new verification code.`);
    }

    // Generate 6-digit numeric OTP
    const code = String(crypto.randomInt(100000, 1000000));
    const destinationTarget = channel === 'sms' ? (phone || rawId) : (email || rawId);
    const masked = this.maskDestination(destinationTarget, channel);

    const otpRecord = {
      code,
      channel,
      identifier: rawId,
      maskedDestination: masked,
      purpose,
      name: name || '',
      email: email ? email.trim() : (rawId.includes('@') ? rawId : ''),
      phone: phone ? phone.trim() : (channel === 'sms' ? rawId : ''),
      password: password || '',
      expiresAt: now + 5 * 60 * 1000,
      resendAfter: now + 30 * 1000,
      attempts: 0
    };

    this.otps.set(idKey, otpRecord);

    if (channel === 'sms' && email && email.includes('@')) {
      this.otps.set(email.trim().toLowerCase(), otpRecord);
    } else if (channel === 'email' && phone) {
      this.otps.set(this.normalizePhone(phone), otpRecord);
    }

    return {
      code,
      channel,
      maskedDestination: masked,
      expiresIn: 300,
      resendCooldown: 30
    };
  }

  async verifyOtp({ identifier, code }) {
    if (!identifier || !code) throw new Error('Identifier and OTP code are required.');
    const rawId = identifier.toString().trim();
    const idKey = rawId.includes('@') ? rawId.toLowerCase() : this.normalizePhone(rawId);

    const record = this.otps.get(idKey) || this.otps.get(rawId.toLowerCase());
    if (!record) {
      throw new Error('No active verification code found for this destination. Please request a new OTP.');
    }

    if (Date.now() > record.expiresAt) {
      this.otps.delete(idKey);
      throw new Error('Verification code has expired. Please request a new code.');
    }

    record.attempts = (record.attempts || 0) + 1;
    if (record.attempts > 5) {
      this.otps.delete(idKey);
      throw new Error('Too many incorrect attempts. For security, please request a new verification code.');
    }

    if (record.code !== code.toString().trim()) {
      const remaining = 5 - record.attempts;
      throw new Error(`Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`);
    }

    // Clean up OTP record
    this.otps.delete(idKey);
    if (record.email) this.otps.delete(record.email.toLowerCase());
    if (record.phone) this.otps.delete(this.normalizePhone(record.phone));

    return await this.verifyOtpWithPayload(record);
  }

  async verifyOtpWithPayload(record) {
    if (!record || !record.identifier) throw new Error('Invalid OTP record.');

    // Find or create user
    let user = await this.findUserByEmailOrPhone(record.identifier);
    if (!user && record.email) user = await this.findUserByEmail(record.email);
    if (!user && record.phone) user = await this.findUserByPhone(record.phone);

    if (!user) {
      const autoEmail = record.email || (record.channel === 'sms' ? `${this.normalizePhone(record.phone || record.identifier)}@trader.aura` : record.identifier);
      const autoPhone = record.phone || (record.channel === 'sms' ? record.identifier : '');
      const autoName = record.name || (record.channel === 'sms' ? `Trader ${record.identifier.slice(-4)}` : autoEmail.split('@')[0]);

      const initialPassword = (record.password && record.password.length >= 6) ? record.password : ('otp_verified_' + Date.now());
      user = await this.createUser(autoEmail, initialPassword, autoName, 1000, autoPhone);
    } else {
      let updated = false;
      if (record.password && record.password.length >= 6) {
        const salt = await bcrypt.genSalt(10);
        user.passwordHash = await bcrypt.hash(record.password, salt);
        updated = true;
      }
      if (record.phone && (!user.phone || user.phone === '')) {
        user.phone = record.phone;
        updated = true;
      }
      if (record.name && (!user.name || user.name === user.email.split('@')[0])) {
        user.name = record.name;
        updated = true;
      }
      if (updated) {
        this.save(true);
        if (this.isMongoConnected) {
          User.findOneAndUpdate({ id: user.id }, user).catch(e => console.error('[DataStore] Mongo user update error:', e.message));
        }
      }
    }

    return user;
  }

  // --- Watchlist Operations ---
  _ensureWatchlistGroup(userId) {
    if (!this.watchlists.has(userId)) {
      this.watchlists.set(userId, new Set(['AAPL', 'MSFT', 'NVDA']));
    }
    if (!this.watchlistGroups.has(userId)) {
      this.watchlistGroups.set(userId, {
        activeList: 'Core Watchlist',
        lists: {
          'Core Watchlist': Array.from(this.watchlists.get(userId))
        }
      });
    }
    return this.watchlistGroups.get(userId);
  }

  async _refreshWatchlistFromMongo(userId) {
    if (!this.isServerless || !this.isMongoConnected) return;
    try {
      const w = await Watchlist.findOne({ userId }).lean();
      if (w) {
        this.watchlists.set(userId, new Set(w.symbols || []));
        if (w.lists && typeof w.lists === 'object' && Object.keys(w.lists).length > 0) {
          this.watchlistGroups.set(userId, {
            activeList: w.activeList || Object.keys(w.lists)[0],
            lists: w.lists
          });
        }
      }
    } catch (e) {
      console.error('[DataStore] Mongo refreshWatchlist error:', e.message);
    }
  }

  async getWatchlist(userId) {
    await this._refreshWatchlistFromMongo(userId);
    const group = this._ensureWatchlistGroup(userId);
    const active = group.lists[group.activeList] || Array.from(this.watchlists.get(userId) || []);
    this.watchlists.set(userId, new Set(active));
    return active;
  }

  async getWatchlistGroups(userId) {
    await this._refreshWatchlistFromMongo(userId);
    const group = this._ensureWatchlistGroup(userId);
    return {
      activeList: group.activeList,
      lists: group.lists
    };
  }

  async _syncWatchlistToMongo(userId) {
    if (!this.isMongoConnected) return;
    const group = this._ensureWatchlistGroup(userId);
    const symbols = Array.from(this.watchlists.get(userId) || []);
    await this._persistMongo(
      Watchlist.findOneAndUpdate(
        { userId },
        { userId, symbols, activeList: group.activeList, lists: group.lists },
        { upsert: true }
      ),
      'syncWatchlist'
    );
  }

  async createWatchlistGroup(userId, name) {
    const cleanName = String(name || '').trim().slice(0, 32);
    if (!cleanName) throw new Error('Watchlist name is required.');
    await this._refreshWatchlistFromMongo(userId);
    const group = this._ensureWatchlistGroup(userId);
    if (!group.lists[cleanName]) {
      group.lists[cleanName] = [];
    }
    group.activeList = cleanName;
    this.watchlists.set(userId, new Set(group.lists[cleanName]));
    this.save();
    await this._syncWatchlistToMongo(userId);
    return { activeList: group.activeList, lists: group.lists, symbols: group.lists[cleanName] };
  }

  async switchWatchlistGroup(userId, name) {
    await this._refreshWatchlistFromMongo(userId);
    const group = this._ensureWatchlistGroup(userId);
    if (!group.lists[name]) throw new Error('Watchlist not found.');
    group.activeList = name;
    this.watchlists.set(userId, new Set(group.lists[name]));
    this.save();
    await this._syncWatchlistToMongo(userId);
    return { activeList: group.activeList, lists: group.lists, symbols: group.lists[name] };
  }

  async renameWatchlistGroup(userId, oldName, newName) {
    await this._refreshWatchlistFromMongo(userId);
    const group = this._ensureWatchlistGroup(userId);
    const oldClean = String(oldName || '').trim();
    const newClean = String(newName || '').trim().slice(0, 32);
    if (!oldClean || !group.lists[oldClean]) throw new Error('Watchlist not found.');
    if (!newClean) throw new Error('New watchlist name is required.');
    if (oldClean !== newClean && group.lists[newClean]) throw new Error('A watchlist with that name already exists.');
    if (oldClean !== newClean) {
      group.lists[newClean] = [...(group.lists[oldClean] || [])];
      delete group.lists[oldClean];
      if (group.activeList === oldClean) {
        group.activeList = newClean;
      }
      this.save();
      await this._syncWatchlistToMongo(userId);
    }
    return { activeList: group.activeList, lists: group.lists, symbols: group.lists[group.activeList] || [] };
  }

  async deleteWatchlistGroup(userId, name) {
    await this._refreshWatchlistFromMongo(userId);
    const group = this._ensureWatchlistGroup(userId);
    const cleanName = String(name || '').trim();
    if (!cleanName || !group.lists[cleanName]) throw new Error('Watchlist not found.');
    const keys = Object.keys(group.lists);
    if (keys.length <= 1) {
      throw new Error('Cannot delete the only remaining watchlist.');
    }
    delete group.lists[cleanName];
    if (group.activeList === cleanName) {
      group.activeList = Object.keys(group.lists)[0];
    }
    const activeSymbols = group.lists[group.activeList] || [];
    this.watchlists.set(userId, new Set(activeSymbols));
    this.save();
    await this._syncWatchlistToMongo(userId);
    return { activeList: group.activeList, lists: group.lists, symbols: activeSymbols };
  }

  async reorderWatchlist(userId, symbolsOrder = []) {
    await this._refreshWatchlistFromMongo(userId);
    const group = this._ensureWatchlistGroup(userId);
    const cleaned = Array.from(new Set((symbolsOrder || []).map((s) => String(s || '').toUpperCase().trim()).filter(Boolean)));
    group.lists[group.activeList] = cleaned;
    this.watchlists.set(userId, new Set(cleaned));
    this.save();
    await this._syncWatchlistToMongo(userId);
    return cleaned;
  }

  async addToWatchlist(userId, symbol) {
    const sym = symbol.toUpperCase().trim();
    await this._refreshWatchlistFromMongo(userId);
    const group = this._ensureWatchlistGroup(userId);
    const set = new Set(group.lists[group.activeList] || []);
    set.add(sym);
    const arr = Array.from(set);
    group.lists[group.activeList] = arr;
    this.watchlists.set(userId, set);
    this.save();
    await this._syncWatchlistToMongo(userId);
    return arr;
  }

  async removeFromWatchlist(userId, symbol) {
    const sym = symbol.toUpperCase().trim();
    await this._refreshWatchlistFromMongo(userId);
    const group = this._ensureWatchlistGroup(userId);
    const set = new Set(group.lists[group.activeList] || []);
    set.delete(sym);
    const arr = Array.from(set);
    group.lists[group.activeList] = arr;
    this.watchlists.set(userId, set);
    this.save();
    await this._syncWatchlistToMongo(userId);
    return arr;
  }

  // --- Alert Operations ---
  async getAlerts(userId) {
    if (this.isServerless && this.isMongoConnected) {
      try {
        const docs = await Alert.find({ userId }).lean();
        for (const [id, existing] of this.alerts.entries()) {
          if (existing.userId === userId) this.alerts.delete(id);
        }
        docs.forEach(a => this.alerts.set(a.id, a));
      } catch (e) {
        console.error('[DataStore] Mongo getAlerts error:', e.message);
      }
    }
    return Array.from(this.alerts.values()).filter(a => a.userId === userId);
  }

  async getAllActiveAlerts({ refreshFromDb = false } = {}) {
    if (refreshFromDb && this.isMongoConnected) {
      try {
        const docs = await Alert.find({ status: 'ACTIVE' }).lean();
        docs.forEach((a) => this.alerts.set(a.id, a));
        return docs;
      } catch (e) {
        console.error('[DataStore] Mongo getAllActiveAlerts error:', e.message);
      }
    }
    return Array.from(this.alerts.values()).filter(a => a.status === 'ACTIVE');
  }

  async getPendingOrderSymbols({ userId = null, refreshFromDb = false } = {}) {
    if (refreshFromDb && this.isMongoConnected) {
      try {
        const query = userId
          ? { userId, 'orders.status': 'PENDING' }
          : { 'orders.status': 'PENDING' };
        const docs = await Portfolio.find(query).lean();
        docs.forEach((p) => this.portfolios.set(p.userId, p));
      } catch (e) {
        console.error('[DataStore] Mongo getPendingOrderSymbols error:', e.message);
      }
    }
    const symbols = new Set();
    const targetPortfolios = userId
      ? [this.portfolios.get(userId)].filter(Boolean)
      : Array.from(this.portfolios.values());
    for (const p of targetPortfolios) {
      for (const ord of p.orders || []) {
        if (ord && ord.status === 'PENDING' && ord.symbol) {
          symbols.add(String(ord.symbol).toUpperCase().trim());
        }
      }
    }
    return Array.from(symbols);
  }

  async createAlert(userId, { symbol, targetPrice, condition, cooldownMinutes, webhookUrl = '', notifyEmail = false, userEmail = '' }) {
    const id = `alt_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    const alert = {
      id,
      userId,
      symbol: symbol.toUpperCase().trim(),
      targetPrice: parseFloat(targetPrice),
      condition: condition || 'ABOVE',
      status: 'ACTIVE',
      cooldownMinutes: cooldownMinutes ? parseInt(cooldownMinutes, 10) : 30,
      webhookUrl: typeof webhookUrl === 'string' ? webhookUrl.trim() : '',
      notifyEmail: Boolean(notifyEmail),
      userEmail: typeof userEmail === 'string' ? userEmail.trim() : '',
      lastTriggeredAt: null,
      createdAt: new Date().toISOString()
    };
    this.alerts.set(id, alert);
    this.save();

    if (this.isMongoConnected) {
      await this._persistMongo(Alert.create(alert), 'createAlert');
    }
    return alert;
  }

  async updateAlert(id, updates) {
    const alert = this.alerts.get(id);
    if (!alert) return null;
    Object.assign(alert, updates);
    this.save();

    if (this.isMongoConnected) {
      await this._persistMongo(Alert.findOneAndUpdate({ id }, alert), 'updateAlert');
    }
    return alert;
  }

  async deleteAlert(id, userId) {
    const alert = this.alerts.get(id);
    if (alert && alert.userId === userId) {
      this.alerts.delete(id);
      this.save();

      if (this.isMongoConnected) {
        await this._persistMongo(Alert.deleteOne({ id }), 'deleteAlert');
      }
      return true;
    }
    return false;
  }

  // --- Notification Operations ---
  async addNotification(userId, notification) {
    if (!this.notifications.has(userId)) {
      this.notifications.set(userId, []);
    }
    const list = this.notifications.get(userId);
    const item = {
      id: `notif_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
      ...notification,
      read: false,
      timestamp: new Date().toISOString()
    };
    list.unshift(item);
    if (list.length > 50) list.pop();
    this.save();

    if (this.isMongoConnected) {
      Notification.findOneAndUpdate({ userId }, { userId, items: list }, { upsert: true }).catch(e => console.error('[DataStore] Mongo addNotification error:', e.message));
    }
    return item;
  }

  async getNotifications(userId) {
    return this.notifications.get(userId) || [];
  }

  async markNotificationsAsRead(userId) {
    const list = this.notifications.get(userId) || [];
    list.forEach(n => (n.read = true));
    this.save();

    if (this.isMongoConnected) {
      Notification.findOneAndUpdate({ userId }, { userId, items: list }).catch(e => console.error('[DataStore] Mongo markNotificationsAsRead error:', e.message));
    }
    return list;
  }

  async clearNotifications(userId) {
    this.notifications.set(userId, []);
    this.save();

    if (this.isMongoConnected) {
      Notification.findOneAndUpdate({ userId }, { userId, items: [] }).catch(e => console.error('[DataStore] Mongo clearNotifications error:', e.message));
    }
    return [];
  }

  async deleteNotification(userId, notifId) {
    const list = this.notifications.get(userId) || [];
    const filtered = list.filter(n => n.id !== notifId);
    this.notifications.set(userId, filtered);
    this.save();

    if (this.isMongoConnected) {
      Notification.findOneAndUpdate({ userId }, { userId, items: filtered }).catch(e => console.error('[DataStore] Mongo deleteNotification error:', e.message));
    }
    return filtered;
  }

  // --- Portfolio Operations ---
  async getPortfolio(userId) {
    if (this.isServerless && this.isMongoConnected) {
      try {
        const doc = await Portfolio.findOne({ userId }).lean();
        if (doc) {
          this.portfolios.set(userId, doc);
        }
      } catch (e) {
        console.error('[DataStore] Mongo getPortfolio fetch error:', e.message);
      }
    }
    let portfolio = this.portfolios.get(userId);
    if (!portfolio) {
      portfolio = {
        userId,
        cashBalance: 1000.00,
        realizedPnL: 0.00,
        totalFeesPaid: 0.00,
        executionSettings: {
          preset: 'zero_fee',
          commissionFlatUsd: 0,
          commissionBps: 0,
          slippageBps: 0
        },
        marginEnabled: false,
        marginLeverage: 2.0,
        dripEnabled: false,
        targetAllocations: {},
        dcaSchedules: [],
        holdings: [],
        shortPositions: [],
        orders: [],
        transactions: []
      };
      this.portfolios.set(userId, portfolio);
      this.save();

      if (this.isMongoConnected) {
        await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'getPortfolio');
      }
    } else {
      if (portfolio.realizedPnL === undefined) portfolio.realizedPnL = 0;
      if (portfolio.totalFeesPaid === undefined) portfolio.totalFeesPaid = 0;
      if (portfolio.marginEnabled === undefined) portfolio.marginEnabled = false;
      if (!Number.isFinite(Number(portfolio.marginLeverage)) || Number(portfolio.marginLeverage) < 1) {
        portfolio.marginLeverage = 2.0;
      }
      if (!portfolio.targetAllocations || typeof portfolio.targetAllocations !== 'object' || Array.isArray(portfolio.targetAllocations)) {
        portfolio.targetAllocations = {};
      }
      if (portfolio.dripEnabled === undefined) portfolio.dripEnabled = false;
      if (!Array.isArray(portfolio.dcaSchedules)) portfolio.dcaSchedules = [];
      if (!portfolio.executionSettings || typeof portfolio.executionSettings !== 'object') {
        portfolio.executionSettings = {
          preset: 'zero_fee',
          commissionFlatUsd: 0,
          commissionBps: 0,
          slippageBps: 0
        };
      }
      if (!Array.isArray(portfolio.orders)) portfolio.orders = [];
      if (!Array.isArray(portfolio.holdings)) portfolio.holdings = [];
      if (!Array.isArray(portfolio.shortPositions)) portfolio.shortPositions = [];
      if (!Array.isArray(portfolio.transactions)) portfolio.transactions = [];
    }
    return portfolio;
  }

  _estimateCommissionUsd(portfolio, grossUsd) {
    const execCfg = portfolio?.executionSettings || { commissionFlatUsd: 0, commissionBps: 0 };
    const flatFee = Math.max(0, Number(execCfg.commissionFlatUsd || 0));
    const bpsFee = Math.max(0, Number(grossUsd || 0)) * (Math.max(0, Number(execCfg.commissionBps || 0)) / 10000);
    return (flatFee > 0 || bpsFee > 0) ? parseFloat((flatFee + bpsFee).toFixed(2)) : 0;
  }

  getReservedCash(portfolio, excludeOrderId = null) {
    if (!portfolio || !Array.isArray(portfolio.orders)) return 0;
    let total = 0;
    for (const o of portfolio.orders) {
      if (o.status !== 'PENDING' || o.type !== 'BUY') continue;
      if (excludeOrderId && o.id === excludeOrderId) continue;
      const fx = Number(o.fxRateToUsd) > 0 ? Number(o.fxRateToUsd) : getFxRateToUsd(o.nativeCurrency, o.symbol);
      const grossEst = Number(o.shares || 0) * Number(o.targetPrice || 0) * fx;
      if (Number.isFinite(grossEst) && grossEst > 0) {
        total += grossEst + this._estimateCommissionUsd(portfolio, grossEst);
      }
    }
    return parseFloat(total.toFixed(2));
  }

  getReservedShares(portfolio, symbol, excludeOrderId = null, excludeOcoGroupId = null) {
    if (!portfolio || !Array.isArray(portfolio.orders)) return 0;
    const sym = String(symbol || '').toUpperCase().trim();
    let standaloneTotal = 0;
    const ocoGroups = new Map();
    for (const o of portfolio.orders) {
      if (o.status !== 'PENDING' || o.type !== 'SELL' || String(o.symbol || '').toUpperCase() !== sym) continue;
      if (excludeOrderId && o.id === excludeOrderId) continue;
      if (excludeOcoGroupId && o.ocoGroupId && o.ocoGroupId === excludeOcoGroupId) continue;
      const qty = Number(o.shares || 0);
      if (!Number.isFinite(qty) || qty <= 0) continue;
      if (o.ocoGroupId) {
        ocoGroups.set(o.ocoGroupId, Math.max(ocoGroups.get(o.ocoGroupId) || 0, qty));
      } else {
        standaloneTotal += qty;
      }
    }
    let ocoTotal = 0;
    for (const qty of ocoGroups.values()) ocoTotal += qty;
    return Math.round((standaloneTotal + ocoTotal) * 10000) / 10000;
  }

  async updateExecutionSettings(userId, { preset, commissionFlatUsd, commissionBps, slippageBps } = {}) {
    const portfolio = await this.getPortfolio(userId);
    const PRESETS = {
      zero_fee: { preset: 'zero_fee', commissionFlatUsd: 0, commissionBps: 0, slippageBps: 0 },
      discount: { preset: 'discount', commissionFlatUsd: 0, commissionBps: 5, slippageBps: 3 },
      institutional: { preset: 'institutional', commissionFlatUsd: 1, commissionBps: 2, slippageBps: 2 }
    };

    const cleanPreset = String(preset || '').toLowerCase().trim();
    if (PRESETS[cleanPreset]) {
      portfolio.executionSettings = { ...PRESETS[cleanPreset] };
    } else {
      const flat = Math.min(50, Math.max(0, Number(commissionFlatUsd ?? portfolio.executionSettings?.commissionFlatUsd ?? 0) || 0));
      const bps = Math.min(100, Math.max(0, Number(commissionBps ?? portfolio.executionSettings?.commissionBps ?? 0) || 0));
      const slip = Math.min(100, Math.max(0, Number(slippageBps ?? portfolio.executionSettings?.slippageBps ?? 0) || 0));
      portfolio.executionSettings = {
        preset: 'custom',
        commissionFlatUsd: parseFloat(flat.toFixed(2)),
        commissionBps: parseFloat(bps.toFixed(2)),
        slippageBps: parseFloat(slip.toFixed(2))
      };
    }

    this.save(true);
    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'updateExecutionSettings');
    }
    return portfolio.executionSettings;
  }

  async updateMarginSettings(userId, { marginEnabled, marginLeverage } = {}) {
    const portfolio = await this.getPortfolio(userId);
    const openShorts = Array.isArray(portfolio.shortPositions) ? portfolio.shortPositions : [];

    if (marginEnabled !== undefined) {
      const nextEnabled = Boolean(marginEnabled);
      if (!nextEnabled && openShorts.length > 0) {
        throw new Error('Cover all open short positions before switching back to a Cash Account.');
      }
      portfolio.marginEnabled = nextEnabled;
    }

    if (marginLeverage !== undefined) {
      const parsedLev = parseFloat(marginLeverage);
      if (!Number.isFinite(parsedLev) || parsedLev < 1 || parsedLev > 4) {
        throw new Error('Margin leverage must be between 1.0x and 4.0x.');
      }
      portfolio.marginLeverage = parseFloat(parsedLev.toFixed(2));
    }

    this.save(true);
    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'updateMarginSettings');
    }
    return {
      marginEnabled: Boolean(portfolio.marginEnabled),
      marginLeverage: Number(portfolio.marginLeverage || 2.0)
    };
  }

  async updateTargetAllocations(userId, rawTargets = {}) {
    const portfolio = await this.getPortfolio(userId);
    if (!rawTargets || typeof rawTargets !== 'object' || Array.isArray(rawTargets)) {
      throw new Error('Target allocations must be an object mapping symbols to percentage weights.');
    }
    const clean = {};
    let totalPct = 0;
    for (const [rawSym, rawVal] of Object.entries(rawTargets)) {
      const sym = String(rawSym || '').toUpperCase().trim();
      if (!sym || sym === 'CASH' || sym === 'USD') continue;
      const pct = parseFloat(rawVal);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        throw new Error(`Invalid target weight for ${sym}: must be between 0% and 100%.`);
      }
      if (pct > 0) {
        const rounded = parseFloat(pct.toFixed(2));
        clean[sym] = rounded;
        totalPct += rounded;
      }
    }
    if (totalPct > 100.01) {
      throw new Error(`Total target allocation (${totalPct.toFixed(1)}%) cannot exceed 100%. Reduce weights so sum <= 100%.`);
    }
    portfolio.targetAllocations = clean;
    this.save(true);
    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'updateTargetAllocations');
    }
    return portfolio.targetAllocations;
  }

  _computeNextDcaRun(frequency = 'WEEKLY', fromMs = Date.now()) {
    const freq = String(frequency || 'WEEKLY').toUpperCase();
    const days = freq === 'DAILY' ? 1 : freq === 'MONTHLY' ? 30 : 7;
    return new Date(fromMs + days * 86400000).toISOString();
  }

  async createDcaSchedule(userId, { symbol, amountUsd, frequency = 'WEEKLY' } = {}) {
    const portfolio = await this.getPortfolio(userId);
    const sym = String(symbol || '').toUpperCase().trim();
    const amt = parseFloat(amountUsd);
    const freq = String(frequency || 'WEEKLY').toUpperCase().trim();
    if (!sym || !/^[A-Z0-9.^=\-]{1,20}$/.test(sym)) {
      throw new Error('A valid ticker symbol is required for DCA/SIP scheduling.');
    }
    if (!Number.isFinite(amt) || amt < 5 || amt > 1000000) {
      throw new Error('Recurring DCA/SIP amount must be between $5 and $1,000,000 USD.');
    }
    if (!['DAILY', 'WEEKLY', 'MONTHLY'].includes(freq)) {
      throw new Error('Frequency must be DAILY, WEEKLY, or MONTHLY.');
    }
    if (!Array.isArray(portfolio.dcaSchedules)) portfolio.dcaSchedules = [];
    if (portfolio.dcaSchedules.length >= 20) {
      throw new Error('Maximum of 20 recurring DCA/SIP schedules allowed per account.');
    }

    const schedule = {
      id: `dca_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
      symbol: sym,
      amountUsd: parseFloat(amt.toFixed(2)),
      frequency: freq,
      active: true,
      nextRunAt: this._computeNextDcaRun(freq),
      lastRunAt: null,
      executionsCount: 0,
      totalInvestedUsd: 0,
      createdAt: new Date().toISOString()
    };
    portfolio.dcaSchedules.unshift(schedule);
    this.save(true);
    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'createDcaSchedule');
    }
    return schedule;
  }

  async updateDcaSchedule(userId, scheduleId, { active, amountUsd, frequency } = {}) {
    const portfolio = await this.getPortfolio(userId);
    const sched = (portfolio.dcaSchedules || []).find((s) => s.id === scheduleId);
    if (!sched) throw new Error('DCA/SIP schedule not found.');
    if (active !== undefined) sched.active = Boolean(active);
    if (amountUsd !== undefined) {
      const amt = parseFloat(amountUsd);
      if (!Number.isFinite(amt) || amt < 5 || amt > 1000000) {
        throw new Error('Recurring amount must be between $5 and $1,000,000 USD.');
      }
      sched.amountUsd = parseFloat(amt.toFixed(2));
    }
    if (frequency !== undefined) {
      const freq = String(frequency || '').toUpperCase().trim();
      if (!['DAILY', 'WEEKLY', 'MONTHLY'].includes(freq)) {
        throw new Error('Frequency must be DAILY, WEEKLY, or MONTHLY.');
      }
      sched.frequency = freq;
      sched.nextRunAt = this._computeNextDcaRun(freq);
    }
    this.save(true);
    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'updateDcaSchedule');
    }
    return sched;
  }

  async deleteDcaSchedule(userId, scheduleId) {
    const portfolio = await this.getPortfolio(userId);
    const before = (portfolio.dcaSchedules || []).length;
    portfolio.dcaSchedules = (portfolio.dcaSchedules || []).filter((s) => s.id !== scheduleId);
    if (portfolio.dcaSchedules.length === before) throw new Error('DCA/SIP schedule not found.');
    this.save(true);
    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'deleteDcaSchedule');
    }
    return true;
  }

  async recordDcaExecution(userId, scheduleId, { usdSpent }) {
    const portfolio = await this.getPortfolio(userId);
    const sched = (portfolio.dcaSchedules || []).find((s) => s.id === scheduleId);
    if (!sched) return null;
    const nowIso = new Date().toISOString();
    sched.executionsCount = Number(sched.executionsCount || 0) + 1;
    sched.totalInvestedUsd = parseFloat((Number(sched.totalInvestedUsd || 0) + Number(usdSpent || 0)).toFixed(2));
    sched.lastRunAt = nowIso;
    sched.nextRunAt = this._computeNextDcaRun(sched.frequency);
    this.save(true);
    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'recordDcaExecution');
    }
    return sched;
  }

  async updateDripSettings(userId, { dripEnabled } = {}) {
    const portfolio = await this.getPortfolio(userId);
    portfolio.dripEnabled = Boolean(dripEnabled);
    this.save(true);
    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'updateDripSettings');
    }
    return { dripEnabled: portfolio.dripEnabled };
  }

  async applyDividendPayout(userId, { symbol, payoutUsd, reinvest = false, sharePriceUsd = 0, nativeCurrency = 'USD', nativePrice = null, fxRateToUsd = 1, yieldPct = 0 }) {
    const portfolio = await this.getPortfolio(userId);
    const sym = String(symbol || '').toUpperCase().trim();
    const amount = parseFloat(Number(payoutUsd || 0).toFixed(2));
    if (!sym || !Number.isFinite(amount) || amount <= 0) {
      throw new Error('Invalid dividend payout amount.');
    }
    const roundQty = (v) => Math.round(v * 10000) / 10000;
    const resolvedNativePrice = nativePrice && Number(nativePrice) > 0
      ? Number(nativePrice)
      : (fxRateToUsd > 0 ? parseFloat((sharePriceUsd / fxRateToUsd).toFixed(4)) : sharePriceUsd);

    let tx;
    if (reinvest && sharePriceUsd > 0) {
      const sharesAdded = Math.floor((amount / sharePriceUsd) * 10000) / 10000;
      if (sharesAdded >= 0.0001) {
        const existingHolding = portfolio.holdings.find((h) => h.symbol === sym);
        if (existingHolding) {
          const oldCost = existingHolding.shares * existingHolding.averagePrice;
          const nextShares = roundQty(existingHolding.shares + sharesAdded);
          existingHolding.averagePrice = (oldCost + amount) / nextShares;
          const oldNativeAvg = Number(existingHolding.nativeAveragePrice || (existingHolding.averagePrice / (existingHolding.fxRateToUsd || 1)));
          existingHolding.nativeAveragePrice = parseFloat((((existingHolding.shares * oldNativeAvg) + (sharesAdded * resolvedNativePrice)) / nextShares).toFixed(4));
          existingHolding.shares = nextShares;
        } else {
          portfolio.holdings.push({
            symbol: sym,
            shares: sharesAdded,
            averagePrice: sharePriceUsd,
            nativeCurrency,
            nativeAveragePrice: resolvedNativePrice,
            fxRateToUsd
          });
        }
        portfolio.realizedPnL = parseFloat(((portfolio.realizedPnL || 0) + amount).toFixed(2));
        tx = {
          id: `drip_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
          type: 'DRIP',
          symbol: sym,
          shares: sharesAdded,
          price: sharePriceUsd,
          nativeCurrency,
          nativePrice: resolvedNativePrice,
          fxRateToUsd,
          executionMode: 'DRIP_AUTO',
          commissionUsd: 0,
          slippageBps: 0,
          grossTotal: amount,
          netTotal: amount,
          realizedPnL: amount,
          strategyTag: 'DRIP',
          note: `Quarterly dividend ($${amount.toFixed(2)}, ${yieldPct.toFixed(2)}% yield) auto-reinvested into ${sharesAdded} ${sym}`,
          timestamp: new Date().toISOString()
        };
      }
    }

    if (!tx) {
      portfolio.cashBalance = parseFloat((portfolio.cashBalance + amount).toFixed(2));
      portfolio.realizedPnL = parseFloat(((portfolio.realizedPnL || 0) + amount).toFixed(2));
      tx = {
        id: `div_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
        type: 'DIVIDEND',
        symbol: sym,
        shares: 1,
        price: amount,
        nativeCurrency: 'USD',
        nativePrice: amount,
        fxRateToUsd: 1,
        executionMode: 'DIVIDEND_CASH',
        commissionUsd: 0,
        slippageBps: 0,
        grossTotal: amount,
        netTotal: amount,
        realizedPnL: amount,
        strategyTag: 'Dividend',
        note: `Quarterly cash dividend payout ($${amount.toFixed(2)}, ${yieldPct.toFixed(2)}% annual yield)`,
        timestamp: new Date().toISOString()
      };
    }

    portfolio.transactions.unshift(tx);
    this.save(true);
    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'applyDividendPayout');
    }
    return { portfolio, transaction: tx };
  }

  async getDueDcaSchedules({ userId = null, refreshFromDb = false } = {}) {
    if (refreshFromDb && this.isMongoConnected) {
      try {
        const query = userId
          ? { userId, 'dcaSchedules.active': true }
          : { 'dcaSchedules.active': true };
        const docs = await Portfolio.find(query).lean();
        docs.forEach((p) => this.portfolios.set(p.userId, p));
      } catch (_) { }
    }
    const now = Date.now();
    const due = [];
    const targetPortfolios = userId
      ? [this.portfolios.get(userId)].filter(Boolean)
      : Array.from(this.portfolios.values());
    for (const p of targetPortfolios) {
      for (const s of p.dcaSchedules || []) {
        if (!s || !s.active) continue;
        const nextMs = Date.parse(s.nextRunAt || '');
        if (Number.isFinite(nextMs) && nextMs <= now) {
          due.push({ userId: p.userId, schedule: s });
        }
      }
    }
    return due;
  }

  async resetPortfolio(userId, initialBalance = 1000.00) {
    const existing = this.portfolios.get(userId);
    const preservedSettings = existing?.executionSettings || {
      preset: 'zero_fee',
      commissionFlatUsd: 0,
      commissionBps: 0,
      slippageBps: 0
    };
    const portfolio = {
      userId,
      cashBalance: initialBalance,
      realizedPnL: 0.00,
      totalFeesPaid: 0.00,
      executionSettings: preservedSettings,
      marginEnabled: Boolean(existing?.marginEnabled),
      marginLeverage: Number(existing?.marginLeverage || 2.0),
      dripEnabled: Boolean(existing?.dripEnabled),
      targetAllocations: {},
      dcaSchedules: [],
      holdings: [],
      shortPositions: [],
      orders: [],
      transactions: []
    };
    this.portfolios.set(userId, portfolio);
    this.save(true);

    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'resetPortfolio');
    }
    return portfolio;
  }

  async updateTransactionJournal(userId, txId, { strategyTag, note } = {}) {
    const portfolio = await this.getPortfolio(userId);
    const tx = (portfolio.transactions || []).find((t) => t.id === txId);
    if (!tx) throw new Error('Transaction not found.');
    if (strategyTag !== undefined) tx.strategyTag = String(strategyTag || '').trim().slice(0, 32);
    if (note !== undefined) tx.note = String(note || '').trim().slice(0, 240);
    this.save(true);
    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'updateTransactionJournal');
    }
    return tx;
  }

  async depositFunds(userId, amount, paymentMethod = 'Instant Transfer', note = '') {
    const depositAmt = parseFloat(amount);
    if (isNaN(depositAmt) || depositAmt <= 0) {
      throw new Error('Deposit amount must be a positive number greater than 0.');
    }
    const portfolio = await this.getPortfolio(userId);
    portfolio.cashBalance = parseFloat((portfolio.cashBalance + depositAmt).toFixed(2));

    const tx = {
      id: `dep_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
      type: 'DEPOSIT',
      symbol: 'USD',
      shares: 1,
      price: depositAmt,
      paymentMethod,
      note: note || `Purchased $${depositAmt.toLocaleString('en-US', { minimumFractionDigits: 2 })} trading cash via ${paymentMethod}`,
      timestamp: new Date().toISOString()
    };
    portfolio.transactions.unshift(tx);
    this.save(true);

    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'deposit');
    }

    return { portfolio, transaction: tx };
  }

  async withdrawFunds(userId, amount, payoutMethod = 'Bank Wire Withdrawal', note = '') {
    const withdrawAmt = parseFloat(amount);
    if (isNaN(withdrawAmt) || withdrawAmt <= 0) {
      throw new Error('Withdrawal amount must be greater than 0.');
    }
    const portfolio = await this.getPortfolio(userId);
    const reservedCash = this.getReservedCash(portfolio);
    const availableCash = Math.max(0, parseFloat((portfolio.cashBalance - reservedCash).toFixed(2)));
    if (availableCash + 0.001 < withdrawAmt) {
      const reserveNote = reservedCash > 0 ? ` ($${reservedCash.toFixed(2)} reserved in open BUY orders)` : '';
      throw new Error(`Insufficient cash balance ($${availableCash.toFixed(2)} available${reserveNote}).`);
    }
    portfolio.cashBalance = parseFloat(Math.max(0, portfolio.cashBalance - withdrawAmt).toFixed(2));

    const tx = {
      id: `wdr_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
      type: 'WITHDRAW',
      symbol: 'USD',
      shares: 1,
      price: withdrawAmt,
      paymentMethod: payoutMethod,
      note: note || `Simulated withdrawal of $${withdrawAmt.toLocaleString('en-US', { minimumFractionDigits: 2 })} via ${payoutMethod}`,
      timestamp: new Date().toISOString()
    };
    portfolio.transactions.unshift(tx);
    this.save(true);

    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'withdraw');
    }
    return { portfolio, transaction: tx };
  }

  async executeTrade(userId, { symbol, type, shares, price, nativeCurrency = null, nativePrice = null, fxRateToUsd = null, allowReserveBreach = false, executionMode = 'MARKET', strategyTag = '', note = '', excludeOrderId = null, excludeOcoGroupId = null, cancelConflictingOrders = false }) {
    const sym = symbol.toUpperCase().trim();
    const roundQty = (val) => Math.round(val * 10000) / 10000;
    let qty = roundQty(parseFloat(shares));
    const resolvedCurrency = normalizeCurrency(nativeCurrency, nativeCurrency ? sym : 'USD');
    const resolvedFx = (fxRateToUsd !== null && fxRateToUsd !== undefined && Number(fxRateToUsd) > 0)
      ? Number(fxRateToUsd)
      : (nativeCurrency ? getFxRateToUsd(resolvedCurrency, sym) : 1.0);
    const rawUnitPrice = parseFloat(price);
    const rawNativePrice = (nativePrice !== null && nativePrice !== undefined && Number(nativePrice) > 0)
      ? Number(nativePrice)
      : (resolvedFx > 0 ? parseFloat((rawUnitPrice / resolvedFx).toFixed(4)) : rawUnitPrice);
    const portfolio = await this.getPortfolio(userId);
    const user = await this.findUserById(userId);
    const minBalance = (user && user.minBalance !== undefined) ? Number(user.minBalance) : 100;

    if (!Number.isFinite(qty) || qty < 0.0001) {
      throw new Error('Shares must be at least 0.0001.');
    }
    if (!Number.isFinite(rawUnitPrice) || rawUnitPrice <= 0) {
      throw new Error('Invalid execution price.');
    }

    // Apply user's configured slippage on MARKET executions & brokerage commission
    const execCfg = portfolio.executionSettings || { commissionFlatUsd: 0, commissionBps: 0, slippageBps: 0 };
    const appliedSlippageBps = executionMode === 'MARKET' ? Math.max(0, Number(execCfg.slippageBps || 0)) : 0;
    const isBuySide = type === 'BUY' || type === 'COVER';
    const slipFactor = appliedSlippageBps > 0
      ? (isBuySide ? (1 + appliedSlippageBps / 10000) : Math.max(0.01, 1 - appliedSlippageBps / 10000))
      : 1;
    const unitPrice = parseFloat((rawUnitPrice * slipFactor).toFixed(4));
    const resolvedNativePrice = parseFloat((rawNativePrice * slipFactor).toFixed(4));
    const grossTotal = parseFloat((qty * unitPrice).toFixed(2));
    const flatFee = Math.max(0, Number(execCfg.commissionFlatUsd || 0));
    const bpsFee = grossTotal * (Math.max(0, Number(execCfg.commissionBps || 0)) / 10000);
    const commissionUsd = (flatFee > 0 || bpsFee > 0) ? parseFloat((flatFee + bpsFee).toFixed(2)) : 0;
    let netTotal = isBuySide
      ? parseFloat((grossTotal + commissionUsd).toFixed(2))
      : parseFloat(Math.max(0, grossTotal - commissionUsd).toFixed(2));

    let realizedPnL = null;

    if (type === 'BUY') {
      const reservedCash = this.getReservedCash(portfolio, excludeOrderId);
      const availableCash = Math.max(0, parseFloat((portfolio.cashBalance - reservedCash).toFixed(2)));
      const cost = netTotal;
      if (availableCash + 0.001 < cost) {
        const reserveNote = reservedCash > 0 ? ` ($${reservedCash.toFixed(2)} reserved in open BUY orders)` : '';
        throw new Error(`Insufficient funds. Available: $${availableCash.toFixed(2)}${reserveNote}, Required: $${cost.toFixed(2)}`);
      }
      if (!allowReserveBreach && (availableCash - cost) + 0.001 < minBalance) {
        const safeAvailable = Math.max(0, availableCash - minBalance);
        throw new Error(`Safe Zone Protection Active: Order of $${cost.toFixed(2)} leaves $${(availableCash - cost).toFixed(2)}, breaching your required safe reserve of $${minBalance.toFixed(2)}. Max safe purchase: $${safeAvailable.toFixed(2)}.`);
      }
      portfolio.cashBalance = Math.max(0, parseFloat((portfolio.cashBalance - cost).toFixed(2)));
      if (commissionUsd > 0) {
        portfolio.totalFeesPaid = parseFloat(((portfolio.totalFeesPaid || 0) + commissionUsd).toFixed(2));
      }

      const existingHolding = portfolio.holdings.find(h => h.symbol === sym);
      if (existingHolding) {
        const totalOldCost = existingHolding.shares * existingHolding.averagePrice;
        const nextShares = roundQty(existingHolding.shares + qty);
        existingHolding.averagePrice = (totalOldCost + grossTotal) / nextShares;
        const oldNativeAvg = Number(existingHolding.nativeAveragePrice || (existingHolding.averagePrice / (existingHolding.fxRateToUsd || 1)));
        existingHolding.nativeAveragePrice = parseFloat((((existingHolding.shares * oldNativeAvg) + (qty * resolvedNativePrice)) / nextShares).toFixed(4));
        existingHolding.nativeCurrency = resolvedCurrency;
        existingHolding.fxRateToUsd = resolvedFx;
        existingHolding.shares = nextShares;
      } else {
        portfolio.holdings.push({
          symbol: sym,
          shares: qty,
          averagePrice: unitPrice,
          nativeCurrency: resolvedCurrency,
          nativeAveragePrice: resolvedNativePrice,
          fxRateToUsd: resolvedFx
        });
      }
    } else if (type === 'SELL') {
      const existingHolding = portfolio.holdings.find(h => h.symbol === sym);
      if (!existingHolding || existingHolding.shares + 0.00005 < qty) {
        throw new Error(`Cannot sell ${qty} shares. Current position: ${existingHolding ? existingHolding.shares : 0} shares.`);
      }
      // Prevent residual floating-point dust when closing out full position
      if (qty >= existingHolding.shares - 0.0001) {
        qty = existingHolding.shares;
      }
      // Enforce pending SELL share reservation (or cancel conflicting pending SELLs when explicitly closing out)
      const reservedShares = this.getReservedShares(portfolio, sym, excludeOrderId, excludeOcoGroupId);
      const freeShares = Math.max(0, roundQty(existingHolding.shares - reservedShares));
      if (qty > freeShares + 0.00005) {
        if (cancelConflictingOrders && Array.isArray(portfolio.orders)) {
          const cancelledAt = new Date().toISOString();
          portfolio.orders.forEach((o) => {
            if (o.status === 'PENDING' && o.type === 'SELL' && String(o.symbol || '').toUpperCase() === sym && o.id !== excludeOrderId) {
              o.status = 'CANCELLED';
              o.filledAt = cancelledAt;
            }
          });
        } else {
          throw new Error(`Cannot sell ${qty} ${sym} shares (${freeShares} free, ${reservedShares} reserved in open SELL orders). Cancel open SELL orders first or close the full position.`);
        }
      }
      const proceeds = netTotal;
      realizedPnL = parseFloat((((unitPrice - existingHolding.averagePrice) * qty) - commissionUsd).toFixed(2));
      portfolio.cashBalance = parseFloat((portfolio.cashBalance + proceeds).toFixed(2));
      portfolio.realizedPnL = parseFloat(((portfolio.realizedPnL || 0) + realizedPnL).toFixed(2));
      if (commissionUsd > 0) {
        portfolio.totalFeesPaid = parseFloat(((portfolio.totalFeesPaid || 0) + commissionUsd).toFixed(2));
      }

      const remaining = roundQty(existingHolding.shares - qty);
      if (remaining < 0.0001) {
        portfolio.holdings = portfolio.holdings.filter(h => h.symbol !== sym);
      } else {
        existingHolding.shares = remaining;
      }
    } else if (type === 'SHORT') {
      if (!portfolio.marginEnabled) {
        throw new Error('Short selling requires Margin Account Mode. Enable Margin Mode in Paper Trading first.');
      }
      const leverage = Math.min(4, Math.max(1, Number(portfolio.marginLeverage || 2.0)));
      const initialMarginRate = 1 / leverage;
      const collateralRequired = parseFloat((grossTotal * initialMarginRate).toFixed(2));
      const cashRequired = parseFloat((collateralRequired + commissionUsd).toFixed(2));
      const reservedCash = this.getReservedCash(portfolio, excludeOrderId);
      const availableCash = Math.max(0, parseFloat((portfolio.cashBalance - reservedCash).toFixed(2)));
      if (availableCash + 0.001 < cashRequired) {
        const reserveNote = reservedCash > 0 ? ` ($${reservedCash.toFixed(2)} reserved in open BUY orders)` : '';
        throw new Error(`Insufficient margin collateral. Required (${Math.round(initialMarginRate * 100)}% of $${grossTotal.toFixed(2)}): $${cashRequired.toFixed(2)}, Available cash: $${availableCash.toFixed(2)}${reserveNote}.`);
      }
      if (!allowReserveBreach && (availableCash - cashRequired) + 0.001 < minBalance) {
        const safeAvailable = Math.max(0, availableCash - minBalance);
        throw new Error(`Safe Zone Protection Active: Short collateral of $${cashRequired.toFixed(2)} leaves $${(availableCash - cashRequired).toFixed(2)}, breaching your required safe reserve of $${minBalance.toFixed(2)}. Max safe collateral: $${safeAvailable.toFixed(2)}.`);
      }

      portfolio.cashBalance = Math.max(0, parseFloat((portfolio.cashBalance - cashRequired).toFixed(2)));
      if (commissionUsd > 0) {
        portfolio.totalFeesPaid = parseFloat(((portfolio.totalFeesPaid || 0) + commissionUsd).toFixed(2));
      }
      netTotal = cashRequired;

      if (!Array.isArray(portfolio.shortPositions)) portfolio.shortPositions = [];
      const existingShort = portfolio.shortPositions.find(s => s.symbol === sym);
      if (existingShort) {
        const oldNotional = existingShort.shares * existingShort.entryPrice;
        const nextShares = roundQty(existingShort.shares + qty);
        existingShort.entryPrice = parseFloat(((oldNotional + grossTotal) / nextShares).toFixed(4));
        const oldNativeAvg = Number(existingShort.nativeEntryPrice || (existingShort.entryPrice / (existingShort.fxRateToUsd || 1)));
        existingShort.nativeEntryPrice = parseFloat((((existingShort.shares * oldNativeAvg) + (qty * resolvedNativePrice)) / nextShares).toFixed(4));
        existingShort.nativeCurrency = resolvedCurrency;
        existingShort.fxRateToUsd = resolvedFx;
        existingShort.collateralLocked = parseFloat(((existingShort.collateralLocked || 0) + collateralRequired).toFixed(2));
        existingShort.shares = nextShares;
      } else {
        portfolio.shortPositions.push({
          symbol: sym,
          shares: qty,
          entryPrice: unitPrice,
          nativeCurrency: resolvedCurrency,
          nativeEntryPrice: resolvedNativePrice,
          fxRateToUsd: resolvedFx,
          collateralLocked: collateralRequired,
          openedAt: new Date().toISOString()
        });
      }
    } else if (type === 'COVER') {
      if (!Array.isArray(portfolio.shortPositions)) portfolio.shortPositions = [];
      const existingShort = portfolio.shortPositions.find(s => s.symbol === sym);
      if (!existingShort || existingShort.shares + 0.00005 < qty) {
        throw new Error(`Cannot cover ${qty} short shares. Current short position: ${existingShort ? existingShort.shares : 0} shares.`);
      }
      if (qty >= existingShort.shares - 0.0001) {
        qty = existingShort.shares;
      }
      const coverRatio = existingShort.shares > 0 ? Math.min(1, qty / existingShort.shares) : 1;
      const releasedCollateral = qty >= existingShort.shares
        ? parseFloat(Number(existingShort.collateralLocked || 0).toFixed(2))
        : parseFloat((Number(existingShort.collateralLocked || 0) * coverRatio).toFixed(2));
      realizedPnL = parseFloat((((existingShort.entryPrice - unitPrice) * qty) - commissionUsd).toFixed(2));
      const cashDelta = releasedCollateral + realizedPnL;
      portfolio.cashBalance = Math.max(0, parseFloat((portfolio.cashBalance + cashDelta).toFixed(2)));
      portfolio.realizedPnL = parseFloat(((portfolio.realizedPnL || 0) + realizedPnL).toFixed(2));
      if (commissionUsd > 0) {
        portfolio.totalFeesPaid = parseFloat(((portfolio.totalFeesPaid || 0) + commissionUsd).toFixed(2));
      }

      const remaining = roundQty(existingShort.shares - qty);
      if (remaining < 0.0001) {
        portfolio.shortPositions = portfolio.shortPositions.filter(s => s.symbol !== sym);
      } else {
        existingShort.shares = remaining;
        existingShort.collateralLocked = Math.max(0, parseFloat((Number(existingShort.collateralLocked || 0) - releasedCollateral).toFixed(2)));
      }
    } else {
      throw new Error('Invalid trade type. Must be BUY, SELL, SHORT, or COVER.');
    }

    const tx = {
      id: `tx_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
      type,
      symbol: sym,
      shares: qty,
      price: unitPrice,
      nativeCurrency: resolvedCurrency,
      nativePrice: resolvedNativePrice,
      fxRateToUsd: resolvedFx,
      executionMode,
      commissionUsd,
      slippageBps: appliedSlippageBps,
      grossTotal,
      netTotal,
      realizedPnL,
      strategyTag: String(strategyTag || '').trim().slice(0, 32),
      note: String(note || '').trim().slice(0, 240),
      timestamp: new Date().toISOString()
    };
    portfolio.transactions.unshift(tx);

    this.save(true);

    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'executeTrade');
    }

    return { portfolio, transaction: tx };
  }

  async createPendingOrder(userId, { symbol, type, orderKind = 'LIMIT', shares, targetPrice, trailingPct = null, nativeCurrency = null, fxRateToUsd = null, allowReserveBreach = false, ocoGroupId = null, strategyTag = '', note = '' }) {
    const sym = String(symbol || '').toUpperCase().trim();
    const qty = Math.round(parseFloat(shares) * 10000) / 10000;
    const trigger = parseFloat(targetPrice);
    const trail = trailingPct ? parseFloat(trailingPct) : null;
    const side = String(type || '').toUpperCase();
    const kind = String(orderKind || 'LIMIT').toUpperCase();
    const resolvedCurrency = normalizeCurrency(nativeCurrency, sym);
    const resolvedFx = (fxRateToUsd !== null && fxRateToUsd !== undefined && Number(fxRateToUsd) > 0)
      ? Number(fxRateToUsd)
      : getFxRateToUsd(resolvedCurrency, sym);

    if (!sym || !['BUY', 'SELL'].includes(side)) {
      throw new Error('Order symbol and valid type (BUY/SELL) are required.');
    }
    if (!['LIMIT', 'STOP_LOSS', 'TAKE_PROFIT'].includes(kind)) {
      throw new Error('Order kind must be LIMIT, STOP_LOSS, or TAKE_PROFIT.');
    }
    if (!Number.isFinite(qty) || qty < 0.0001) {
      throw new Error('Order shares must be at least 0.0001.');
    }
    if (!Number.isFinite(trigger) || trigger <= 0) {
      throw new Error('Order trigger/limit price must be greater than $0.');
    }

    const portfolio = await this.getPortfolio(userId);
    const user = await this.findUserById(userId);
    const minBalance = (user && user.minBalance !== undefined) ? Number(user.minBalance) : 100;

    if (side === 'BUY') {
      const grossEst = qty * trigger * resolvedFx;
      const estCost = parseFloat((grossEst + this._estimateCommissionUsd(portfolio, grossEst)).toFixed(2));
      const reservedCash = this.getReservedCash(portfolio);
      const availableCash = Math.max(0, parseFloat((portfolio.cashBalance - reservedCash).toFixed(2)));
      if (availableCash + 0.001 < estCost) {
        const reserveNote = reservedCash > 0 ? ` ($${reservedCash.toFixed(2)} already reserved in open BUY orders)` : '';
        throw new Error(`Insufficient funds for pending limit order ($${estCost.toFixed(2)} USD required, $${availableCash.toFixed(2)} available${reserveNote}).`);
      }
      if (!allowReserveBreach && (availableCash - estCost) + 0.001 < minBalance) {
        throw new Error(`Safe Zone Reserve prevents queueing $${estCost.toFixed(2)} USD order ($${availableCash.toFixed(2)} free buying power). Enable 'Authorize Safe Zone Breach' or reduce size.`);
      }
    } else {
      const existingHolding = portfolio.holdings.find(h => h.symbol === sym);
      const reservedShares = this.getReservedShares(portfolio, sym, null, ocoGroupId || null);
      const freeShares = Math.max(0, Math.round(((existingHolding?.shares || 0) - reservedShares) * 10000) / 10000);
      if (!existingHolding || freeShares + 0.00005 < qty) {
        const reserveNote = reservedShares > 0 ? ` (${reservedShares} shares reserved in open SELL orders)` : '';
        throw new Error(`Insufficient ${sym} shares to queue SELL order (${freeShares} available${reserveNote}).`);
      }
    }

    const validTrail = (kind === 'STOP_LOSS' && side === 'SELL' && Number.isFinite(trail) && trail > 0 && trail <= 50)
      ? parseFloat(trail.toFixed(2))
      : null;

    const order = {
      id: `ord_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
      symbol: sym,
      type: side,
      orderKind: kind,
      shares: qty,
      targetPrice: parseFloat(trigger.toFixed(2)),
      trailingPct: validTrail,
      trailingHigh: validTrail ? parseFloat((trigger / (1 - validTrail / 100)).toFixed(2)) : null,
      nativeCurrency: resolvedCurrency,
      fxRateToUsd: resolvedFx,
      allowReserveBreach: Boolean(allowReserveBreach),
      ocoGroupId: ocoGroupId || null,
      strategyTag: String(strategyTag || '').trim().slice(0, 32),
      note: String(note || '').trim().slice(0, 240),
      status: 'PENDING',
      fillPrice: null,
      rejectReason: null,
      createdAt: new Date().toISOString(),
      filledAt: null
    };

    portfolio.orders.unshift(order);
    portfolio.orders = portfolio.orders.slice(0, 60);
    this.save(true);

    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'createPendingOrder');
    }

    return { portfolio, order };
  }

  async cancelPendingOrder(userId, orderId) {
    const portfolio = await this.getPortfolio(userId);
    const idx = portfolio.orders.findIndex(o => o.id === orderId);
    if (idx === -1) {
      throw new Error('Order not found.');
    }
    const order = portfolio.orders[idx];
    if (order.status !== 'PENDING') {
      throw new Error(`Order is already ${order.status}.`);
    }
    order.status = 'CANCELLED';
    order.filledAt = new Date().toISOString();
    this.save(true);

    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'cancelPendingOrder');
    }
    return { portfolio, order };
  }

  async evaluatePendingOrdersForTick(symbol, livePrice, quoteCurrency = null) {
    const sym = String(symbol || '').toUpperCase().trim();
    const px = Number(livePrice);
    if (!sym || !Number.isFinite(px) || px <= 0) return [];

    const notificationsEmitted = [];

    for (const [userId, portfolio] of this.portfolios.entries()) {
      if (!Array.isArray(portfolio.orders) || portfolio.orders.length === 0) continue;

      const matchingPending = portfolio.orders.filter(o => o.symbol === sym && o.status === 'PENDING');
      let portfolioMutated = false;

      for (const order of matchingPending) {
        if (order.status !== 'PENDING') continue; // May have been cancelled by OCO sibling earlier in loop

        let shouldTrigger = false;
        if (order.orderKind === 'LIMIT') {
          shouldTrigger = order.type === 'BUY' ? (px <= order.targetPrice) : (px >= order.targetPrice);
        } else if (order.orderKind === 'TAKE_PROFIT') {
          shouldTrigger = order.type === 'SELL' ? (px >= order.targetPrice) : (px <= order.targetPrice);
        } else if (order.orderKind === 'STOP_LOSS') {
          // Dynamically trail stop upward on favorable ticks if trailingPct is set on a SELL stop
          if (order.type === 'SELL' && order.trailingPct > 0) {
            const highWater = Math.max(Number(order.trailingHigh || px), px);
            const raisedStop = parseFloat((highWater * (1 - order.trailingPct / 100)).toFixed(2));
            if (highWater > Number(order.trailingHigh || 0)) {
              order.trailingHigh = highWater;
              portfolioMutated = true;
              if (raisedStop > order.targetPrice) {
                order.targetPrice = raisedStop;
                portfolioMutated = true;
              }
            }
          }
          shouldTrigger = order.type === 'SELL' ? (px <= order.targetPrice) : (px >= order.targetPrice);
        }

        if (!shouldTrigger) continue;

        const resolvedCurrency = normalizeCurrency(quoteCurrency || order.nativeCurrency, sym);
        const resolvedFx = (order.fxRateToUsd !== null && order.fxRateToUsd !== undefined && Number(order.fxRateToUsd) > 0 && resolvedCurrency === normalizeCurrency(order.nativeCurrency, sym))
          ? Number(order.fxRateToUsd)
          : getFxRateToUsd(resolvedCurrency, sym);
        const usdExecPrice = parseFloat((px * resolvedFx).toFixed(4));
        const currPrefix = getCurrencyPrefix(resolvedCurrency, sym);

        try {
          const result = await this.executeTrade(userId, {
            symbol: order.symbol,
            type: order.type,
            shares: order.shares,
            price: usdExecPrice,
            nativeCurrency: resolvedCurrency,
            nativePrice: px,
            fxRateToUsd: resolvedFx,
            allowReserveBreach: order.allowReserveBreach,
            executionMode: order.orderKind,
            strategyTag: order.strategyTag || '',
            note: order.note || '',
            excludeOrderId: order.id,
            excludeOcoGroupId: order.ocoGroupId || null
          });

          order.status = 'FILLED';
          order.fillPrice = px;
          order.filledAt = new Date().toISOString();
          portfolioMutated = true;

          // Cancel any paired OCO protective order in the same bracket group
          if (order.ocoGroupId) {
            portfolio.orders.forEach((other) => {
              if (other.id !== order.id && other.ocoGroupId === order.ocoGroupId && other.status === 'PENDING') {
                other.status = 'CANCELLED';
                other.filledAt = new Date().toISOString();
              }
            });
          }

          const pnlText = result.transaction?.realizedPnL !== null && result.transaction?.realizedPnL !== undefined
            ? ` (Realized P&L: ${result.transaction.realizedPnL >= 0 ? '+' : '-'}$${Math.abs(result.transaction.realizedPnL).toFixed(2)})`
            : '';

          const notif = await this.addNotification(userId, {
            orderId: order.id,
            symbol: sym,
            title: `${order.orderKind} ${order.type} Filled: ${sym}`,
            message: `Auto-executed ${order.type} ${order.shares} ${sym} at ${currPrefix}${px.toFixed(2)} (Trigger: ${currPrefix}${order.targetPrice.toFixed(2)})${pnlText}`,
            price: px
          });
          notificationsEmitted.push({ userId, order, notification: notif });
        } catch (err) {
          order.status = 'REJECTED';
          order.rejectReason = err.message;
          order.filledAt = new Date().toISOString();
          portfolioMutated = true;
        }
      }

      if (portfolioMutated) {
        this.save(true);
        if (this.isMongoConnected) {
          await this._persistMongo(
            Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }),
            'evaluatePendingOrdersForTick'
          );
        }
      }
    }

    return notificationsEmitted;
  }

  // --- GDPR Account Deletion --- Permanently purges all data associated with a user
  async deleteUser(userId) {
    const user = this.users.get(userId);
    if (!user) throw new Error('User not found.');

    // Erase all user data from in-memory maps
    this.users.delete(userId);
    this.watchlists.delete(userId);
    this.watchlistGroups.delete(userId);
    this.portfolios.delete(userId);
    this.notifications.delete(userId);

    for (const [alertId, alert] of this.alerts.entries()) {
      if (alert.userId === userId) {
        this.alerts.delete(alertId);
      }
    }

    for (const [key, otp] of this.otps.entries()) {
      if (otp.email === user.email || otp.phone === user.phone) {
        this.otps.delete(key);
      }
    }

    // Immediate atomic local save
    this.save(true);

    // Purge from MongoDB Atlas if connected
    if (this.isMongoConnected) {
      Promise.all([
        User.deleteOne({ id: userId }),
        Portfolio.deleteOne({ userId }),
        Watchlist.deleteOne({ userId }),
        Alert.deleteMany({ userId }),
        Notification.deleteOne({ userId })
      ]).catch(e => console.error('[DataStore] Mongo deleteUser purge error:', e.message));
    }

    return true;
  }

  // --- Security Audit & AppConfig Operations ---
  recordSecurityEvent({ userId, eventType, summary = '', ip = '', userAgent = '' }) {
    if (!userId || !eventType) return null;
    const evt = {
      id: `sec_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
      userId,
      eventType,
      summary,
      ip: String(ip || '').slice(0, 64),
      userAgent: String(userAgent || '').slice(0, 120),
      createdAt: new Date().toISOString()
    };
    this.securityEvents.unshift(evt);
    if (this.securityEvents.length > 500) {
      this.securityEvents.length = 500;
    }
    this.save();
    if (this.isMongoConnected) {
      SecurityEvent.create(evt).catch(e => console.error('[DataStore] Mongo recordSecurityEvent error:', e.message));
    }
    return evt;
  }

  getSecurityEvents(userId, limit = 30) {
    return (this.securityEvents || [])
      .filter((e) => e.userId === userId)
      .slice(0, limit);
  }

  getMarketFeedConfig() {
    return this.appConfig.get('marketFeedConfig') || null;
  }

  async getScreenerPresets(userId) {
    const user = await this.findUserById(userId);
    return Array.isArray(user?.screenerPresets) ? user.screenerPresets : [];
  }

  async saveScreenerPreset(userId, preset) {
    const user = await this.findUserById(userId);
    if (!user) throw new Error('User not found.');
    const existing = Array.isArray(user.screenerPresets) ? user.screenerPresets : [];
    const nameLower = String(preset?.name || '').trim().toLowerCase();
    const record = {
      ...preset,
      id: preset.id || `pre_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`,
      name: String(preset.name || 'Custom Screen').trim().slice(0, 32),
      updatedAt: new Date().toISOString()
    };
    user.screenerPresets = [record, ...existing.filter((p) => String(p.name || '').trim().toLowerCase() !== nameLower)].slice(0, 12);
    this.save();
    if (this.isMongoConnected) {
      User.updateOne({ id: user.id }, { $set: { screenerPresets: user.screenerPresets } }).catch(() => { });
    }
    return user.screenerPresets;
  }

  async deleteScreenerPreset(userId, presetId) {
    const user = await this.findUserById(userId);
    if (!user) throw new Error('User not found.');
    const existing = Array.isArray(user.screenerPresets) ? user.screenerPresets : [];
    user.screenerPresets = existing.filter((p) => p.id !== presetId);
    this.save();
    if (this.isMongoConnected) {
      User.updateOne({ id: user.id }, { $set: { screenerPresets: user.screenerPresets } }).catch(() => { });
    }
    return user.screenerPresets;
  }

  async getChartDrawings(userId, key) {
    const user = await this.findUserById(userId);
    if (!user || !user.chartDrawings || typeof user.chartDrawings !== 'object') return [];
    const list = user.chartDrawings[key];
    return Array.isArray(list) ? list : [];
  }

  async saveChartDrawings(userId, key, drawings = []) {
    const user = await this.findUserById(userId);
    if (!user) throw new Error('User not found.');
    if (!user.chartDrawings || typeof user.chartDrawings !== 'object') {
      user.chartDrawings = {};
    }
    const sanitized = Array.isArray(drawings) ? drawings.slice(0, 40) : [];
    if (sanitized.length === 0) {
      delete user.chartDrawings[key];
    } else {
      user.chartDrawings[key] = sanitized;
    }
    const keys = Object.keys(user.chartDrawings);
    if (keys.length > 60) {
      keys.slice(0, keys.length - 60).forEach((k) => delete user.chartDrawings[k]);
    }
    this.save(true);
    if (this.isMongoConnected) {
      await this._persistMongo(
        User.updateOne({ id: user.id }, { $set: { chartDrawings: user.chartDrawings } }),
        'saveChartDrawings'
      );
    }
    return sanitized;
  }

  async importHoldings(userId, items = []) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('Provide at least one holding to import.');
    }
    const portfolio = await this.getPortfolio(userId);
    const roundQty = (val) => Math.round(val * 10000) / 10000;
    const imported = [];

    for (const raw of items.slice(0, 50)) {
      const sym = String(raw?.symbol || '').toUpperCase().trim().replace(/[^A-Z0-9.\-^=]/g, '');
      const qty = roundQty(parseFloat(raw?.shares));
      const rawAvg = parseFloat(raw?.averagePrice);
      if (!sym || !Number.isFinite(qty) || qty < 0.0001 || !Number.isFinite(rawAvg) || rawAvg <= 0) {
        continue;
      }
      const nativeCurrency = normalizeCurrency(raw?.nativeCurrency, sym);
      const fxRateToUsd = getFxRateToUsd(nativeCurrency, sym);
      const usdAvg = parseFloat((rawAvg * fxRateToUsd).toFixed(4));

      const existing = portfolio.holdings.find((h) => h.symbol === sym);
      if (existing) {
        const oldCost = existing.shares * existing.averagePrice;
        const addCost = qty * usdAvg;
        const nextShares = roundQty(existing.shares + qty);
        existing.averagePrice = parseFloat(((oldCost + addCost) / nextShares).toFixed(4));
        const oldNativeAvg = Number(existing.nativeAveragePrice || (existing.averagePrice / (existing.fxRateToUsd || 1)));
        existing.nativeAveragePrice = parseFloat((((existing.shares * oldNativeAvg) + (qty * rawAvg)) / nextShares).toFixed(4));
        existing.nativeCurrency = nativeCurrency;
        existing.fxRateToUsd = fxRateToUsd;
        existing.shares = nextShares;
      } else {
        portfolio.holdings.push({
          symbol: sym,
          shares: qty,
          averagePrice: usdAvg,
          nativeCurrency,
          nativeAveragePrice: rawAvg,
          fxRateToUsd
        });
      }

      const tx = {
        id: `imp_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
        type: 'IMPORT',
        symbol: sym,
        shares: qty,
        price: usdAvg,
        nativeCurrency,
        nativePrice: rawAvg,
        fxRateToUsd,
        executionMode: 'CSV_IMPORT',
        realizedPnL: null,
        strategyTag: String(raw?.strategyTag || 'Imported').slice(0, 32),
        note: `Imported ${qty} ${sym} @ ${getCurrencyPrefix(nativeCurrency, sym)}${rawAvg.toFixed(2)} via CSV`,
        timestamp: new Date().toISOString()
      };
      portfolio.transactions.unshift(tx);
      imported.push({ symbol: sym, shares: qty, averagePrice: usdAvg, nativeCurrency, nativePrice: rawAvg });
    }

    if (imported.length === 0) {
      throw new Error('No valid holdings rows found (expected symbol, positive shares, positive average price).');
    }

    this.save(true);
    if (this.isMongoConnected) {
      await this._persistMongo(Portfolio.findOneAndUpdate({ userId }, portfolio, { upsert: true }), 'importHoldings');
    }
    return { portfolio, imported };
  }

  saveMarketFeedConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return;
    this.appConfig.set('marketFeedConfig', { ...cfg });
    this.save();
    if (this.isMongoConnected) {
      AppConfig.findOneAndUpdate(
        { key: 'marketFeedConfig' },
        { key: 'marketFeedConfig', value: { ...cfg } },
        { upsert: true }
      ).catch(e => console.error('[DataStore] Mongo saveMarketFeedConfig error:', e.message));
    }
  }

  getCustomCatalog() {
    const cfg = this.appConfig.get('customCatalog');
    return cfg && typeof cfg === 'object' ? cfg : {};
  }

  async saveCustomCatalogEntry(sym, entry) {
    if (!sym || !entry || typeof entry !== 'object') return;
    const current = { ...this.getCustomCatalog(), [sym]: entry };
    this.appConfig.set('customCatalog', current);
    this.save(true);
    if (this.isMongoConnected) {
      await this._persistMongo(
        AppConfig.findOneAndUpdate(
          { key: 'customCatalog' },
          { key: 'customCatalog', value: current },
          { upsert: true }
        ),
        'saveCustomCatalogEntry'
      );
    }
  }

  async exportUserData(userId) {
    const user = await this.findUserById(userId);
    if (!user) return null;
    const { passwordHash, ...safeUser } = user;
    const portfolio = this.portfolios.get(userId) || null;
    const watchlist = Array.from(this.watchlists.get(userId) || []);
    const watchlistGroups = this.watchlistGroups.get(userId) || null;
    const alerts = Array.from(this.alerts.values()).filter((a) => a.userId === userId);
    const notifications = this.notifications.get(userId) || [];
    const securityEvents = this.getSecurityEvents(userId, 100);
    return {
      exportedAt: new Date().toISOString(),
      user: safeUser,
      portfolio,
      watchlist,
      watchlistGroups,
      alerts,
      notifications,
      securityEvents
    };
  }

  isUserDeleted(userId) {
    if (!userId) return false;
    if (this.deletedUserIds.has(userId)) return true;
    const saved = this.appConfig.get('deletedUserIds');
    return Array.isArray(saved) && saved.includes(userId);
  }

  async deleteUserAccount(userId) {
    const existed = this.users.has(userId);
    this.deletedUserIds.add(userId);
    const persisted = new Set(Array.isArray(this.appConfig.get('deletedUserIds')) ? this.appConfig.get('deletedUserIds') : []);
    persisted.add(userId);
    this.appConfig.set('deletedUserIds', Array.from(persisted).slice(-2000));
    this.users.delete(userId);
    this.portfolios.delete(userId);
    this.watchlists.delete(userId);
    this.watchlistGroups.delete(userId);
    this.notifications.delete(userId);
    for (const [aid, alert] of this.alerts.entries()) {
      if (alert.userId === userId) this.alerts.delete(aid);
    }
    this.securityEvents = (this.securityEvents || []).filter((e) => e.userId !== userId);
    this.save(true);

    if (this.isMongoConnected) {
      await Promise.allSettled([
        User.deleteOne({ id: userId }),
        Portfolio.deleteOne({ userId }),
        Watchlist.deleteOne({ userId }),
        Alert.deleteMany({ userId }),
        Notification.deleteOne({ userId }),
        SecurityEvent.deleteMany({ userId })
      ]);
    }
    return existed;
  }

  // Graceful shutdown: flush in-flight writes and disconnect database
  async close() {
    this.flush();
    if (this.snapshotTimer) clearInterval(this.snapshotTimer);
    if (this.isMongoConnected) {
      await mongoose.disconnect();
      console.log('[DataStore] Disconnected from MongoDB cleanly.');
    }
  }
}

module.exports = new DataStore();
