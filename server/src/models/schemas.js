const mongoose = require('mongoose');

// User Schema
const UserSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  email: { type: String, required: true, unique: true, index: true },
  phone: { type: String, default: '' },
  passwordHash: { type: String, default: '' },
  passwordSetAt: { type: String, default: null },
  name: { type: String, default: '' },
  role: { type: String, default: 'user' },
  authProvider: { type: String, default: null },
  googleId: { type: String, default: null },
  appleSub: { type: String, default: null },
  avatar: { type: String, default: null },
  minBalance: { type: Number, default: 100 },
  traderProfile: { type: mongoose.Schema.Types.Mixed, default: null },
  screenerPresets: { type: [mongoose.Schema.Types.Mixed], default: [] },
  chartDrawings: { type: mongoose.Schema.Types.Mixed, default: {} },
  twoFactorEnabled: { type: Boolean, default: false },
  twoFactorSecret: { type: String, default: '' },
  pendingTwoFactorSecret: { type: String, default: '' },
  tokenVersion: { type: Number, default: 1 },
  sessions: { type: [mongoose.Schema.Types.Mixed], default: [] },
  createdAt: { type: String, default: () => new Date().toISOString() }
}, { timestamps: true });

// Portfolio Schema
const PortfolioSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, index: true },
  cashBalance: { type: Number, default: 1000.00 },
  realizedPnL: { type: Number, default: 0.00 },
  totalFeesPaid: { type: Number, default: 0.00 },
  executionSettings: {
    preset: { type: String, default: 'zero_fee' },
    commissionFlatUsd: { type: Number, default: 0 },
    commissionBps: { type: Number, default: 0 },
    slippageBps: { type: Number, default: 0 }
  },
  marginEnabled: { type: Boolean, default: false },
  marginLeverage: { type: Number, default: 2.0 },
  dripEnabled: { type: Boolean, default: false },
  targetAllocations: { type: mongoose.Schema.Types.Mixed, default: {} },
  dcaSchedules: [{
    id: { type: String, required: true },
    symbol: { type: String, required: true },
    amountUsd: { type: Number, required: true },
    frequency: { type: String, default: 'WEEKLY' }, // DAILY | WEEKLY | MONTHLY
    active: { type: Boolean, default: true },
    nextRunAt: { type: String, required: true },
    lastRunAt: { type: String, default: null },
    executionsCount: { type: Number, default: 0 },
    totalInvestedUsd: { type: Number, default: 0 },
    createdAt: { type: String, default: () => new Date().toISOString() }
  }],
  holdings: [{
    symbol: { type: String, required: true },
    shares: { type: Number, required: true },
    averagePrice: { type: Number, required: true },
    nativeCurrency: { type: String, default: 'USD' },
    nativeAveragePrice: { type: Number, default: null },
    fxRateToUsd: { type: Number, default: 1 }
  }],
  shortPositions: [{
    symbol: { type: String, required: true },
    shares: { type: Number, required: true },
    entryPrice: { type: Number, required: true },
    nativeCurrency: { type: String, default: 'USD' },
    nativeEntryPrice: { type: Number, default: null },
    fxRateToUsd: { type: Number, default: 1 },
    collateralLocked: { type: Number, default: 0 },
    openedAt: { type: String, default: () => new Date().toISOString() }
  }],
  orders: [{
    id: { type: String, required: true },
    symbol: { type: String, required: true },
    type: { type: String, required: true }, // BUY | SELL
    orderKind: { type: String, default: 'LIMIT' }, // LIMIT | STOP_LOSS | TAKE_PROFIT
    shares: { type: Number, required: true },
    targetPrice: { type: Number, required: true },
    trailingPct: { type: Number, default: null },
    trailingHigh: { type: Number, default: null },
    nativeCurrency: { type: String, default: 'USD' },
    fxRateToUsd: { type: Number, default: 1 },
    allowReserveBreach: { type: Boolean, default: false },
    ocoGroupId: { type: String, default: null },
    status: { type: String, default: 'PENDING' }, // PENDING | FILLED | CANCELLED | REJECTED
    fillPrice: { type: Number, default: null },
    rejectReason: { type: String, default: null },
    strategyTag: { type: String, default: '' },
    note: { type: String, default: '' },
    createdAt: { type: String, default: () => new Date().toISOString() },
    filledAt: { type: String, default: null }
  }],
  transactions: [{
    id: { type: String, required: true },
    type: { type: String, required: true }, // BUY | SELL | DEPOSIT | WITHDRAW
    symbol: { type: String, required: true },
    shares: { type: Number, required: true },
    price: { type: Number, required: true },
    nativeCurrency: { type: String, default: 'USD' },
    nativePrice: { type: Number, default: null },
    fxRateToUsd: { type: Number, default: 1 },
    executionMode: { type: String, default: 'MARKET' },
    commissionUsd: { type: Number, default: 0 },
    slippageBps: { type: Number, default: 0 },
    grossTotal: { type: Number, default: null },
    netTotal: { type: Number, default: null },
    paymentMethod: { type: String, default: '' },
    realizedPnL: { type: Number, default: null },
    strategyTag: { type: String, default: '' },
    note: { type: String, default: '' },
    timestamp: { type: String, default: () => new Date().toISOString() }
  }]
}, { timestamps: true });

// Watchlist Schema (supports both flat symbols list and named groups)
const WatchlistSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, index: true },
  symbols: [{ type: String }],
  activeList: { type: String, default: 'Core Watchlist' },
  lists: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true });

// Alert Schema
const AlertSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  symbol: { type: String, required: true },
  targetPrice: { type: Number, required: true },
  condition: { type: String, default: 'ABOVE' }, // ABOVE | BELOW | PCT_CHANGE
  status: { type: String, default: 'ACTIVE' }, // ACTIVE | TRIGGERED | DISABLED
  cooldownMinutes: { type: Number, default: 30 },
  webhookUrl: { type: String, default: '' },
  notifyEmail: { type: Boolean, default: false },
  userEmail: { type: String, default: '' },
  lastTriggeredAt: { type: String, default: null },
  createdAt: { type: String, default: () => new Date().toISOString() }
}, { timestamps: true });
AlertSchema.index({ userId: 1, status: 1 });
AlertSchema.index({ symbol: 1, status: 1 });

// Notification Schema
const NotificationSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, index: true },
  items: [{
    id: { type: String, required: true },
    type: { type: String, default: 'INFO' },
    kind: { type: String, default: '' },
    category: { type: String, default: '' },
    alertId: { type: String, default: null },
    orderId: { type: String, default: null },
    symbol: { type: String, default: '' },
    price: { type: Number, default: null },
    targetPrice: { type: Number, default: null },
    condition: { type: String, default: '' },
    title: { type: String, default: '' },
    message: { type: String, default: '' },
    read: { type: Boolean, default: false },
    timestamp: { type: String, default: () => new Date().toISOString() },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
  }]
}, { timestamps: true });

// Security Audit Event Schema
const SecurityEventSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  eventType: { type: String, required: true },
  summary: { type: String, default: '' },
  ip: { type: String, default: '' },
  userAgent: { type: String, default: '' },
  createdAt: { type: String, default: () => new Date().toISOString() }
}, { timestamps: true });
SecurityEventSchema.index({ userId: 1, createdAt: -1 });

// App Config Schema (for MarketFeedConfig and runtime settings)
const AppConfigSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, index: true },
  value: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true });

// Register models safely
const User = mongoose.models.User || mongoose.model('User', UserSchema);
const Portfolio = mongoose.models.Portfolio || mongoose.model('Portfolio', PortfolioSchema);
const Watchlist = mongoose.models.Watchlist || mongoose.model('Watchlist', WatchlistSchema);
const Alert = mongoose.models.Alert || mongoose.model('Alert', AlertSchema);
const Notification = mongoose.models.Notification || mongoose.model('Notification', NotificationSchema);
const SecurityEvent = mongoose.models.SecurityEvent || mongoose.model('SecurityEvent', SecurityEventSchema);
const AppConfig = mongoose.models.AppConfig || mongoose.model('AppConfig', AppConfigSchema);

module.exports = {
  User,
  Portfolio,
  Watchlist,
  Alert,
  Notification,
  SecurityEvent,
  AppConfig
};
