import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const config = require('../server/src/config');
const { ProviderGuard } = require('../server/src/services/providers/providerGuard');
const twelveDataProvider = require('../server/src/services/providers/twelveDataProvider');
const marketFeedManager = require('../server/src/services/marketFeedManager');
const store = require('../server/src/models/store');

describe('Production Readiness Unit Suite', () => {
  it('validateProductionConfig rejects placeholder JWT_SECRET and missing MONGODB_URI', () => {
    const origSecret = process.env.JWT_SECRET;
    const origMongo = config.mongoUri;
    const origAllowFile = config.allowFileStore;
    try {
      process.env.JWT_SECRET = 'REPLACE_WITH_64_CHAR_RANDOM_HEX';
      config.mongoUri = null;
      config.allowFileStore = false;

      const { errors } = config.validateProductionConfig();
      assert.ok(errors.some((e) => e.includes('JWT_SECRET')));
      assert.ok(errors.some((e) => e.includes('MONGODB_URI')));

      process.env.JWT_SECRET = 'a'.repeat(64);
      config.mongoUri = 'mongodb+srv://user:pass@cluster.example.net/db';
      const valid = config.validateProductionConfig();
      assert.equal(valid.errors.length, 0);
    } finally {
      if (origSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = origSecret;
      config.mongoUri = origMongo;
      config.allowFileStore = origAllowFile;
    }
  });

  it('ProviderGuard enforces per-minute budget and opens circuit after failure threshold', () => {
    const guard = new ProviderGuard({
      testprov: { maxPerMin: 2, failureThreshold: 2, cooldownMs: 5000 }
    });
    assert.equal(guard.canCall('testprov').allowed, true);
    guard.recordAttempt('testprov');
    guard.recordAttempt('testprov');
    assert.equal(guard.canCall('testprov').allowed, false);

    guard.reset();
    guard.recordFailure('testprov', '503');
    assert.equal(guard.canCall('testprov').allowed, true);
    guard.recordFailure('testprov', '503');
    const gated = guard.canCall('testprov');
    assert.equal(gated.allowed, false);
    assert.ok(gated.reason.includes('Circuit open'));
  });

  it('twelveDataProvider maps NSE, BSE, metals, and crypto tickers cleanly', () => {
    assert.equal(twelveDataProvider.mapSymbolForTwelveData('RELIANCE.NS'), 'RELIANCE:NSE');
    assert.equal(twelveDataProvider.mapSymbolForTwelveData('TCS.BO'), 'TCS:BSE');
    assert.equal(twelveDataProvider.mapSymbolForTwelveData('GOLD'), 'XAU/USD');
    assert.equal(twelveDataProvider.mapSymbolForTwelveData('BTC'), 'BTC/USD');
    assert.equal(twelveDataProvider.mapSymbolForTwelveData('AAPL'), 'AAPL');
  });

  it('marketFeedManager routes exchanges accurately and orders preferred providers', () => {
    assert.equal(marketFeedManager.getExchangeRoute('AAPL'), 'US');
    assert.equal(marketFeedManager.getExchangeRoute('RELIANCE.NS'), 'NSE');
    assert.equal(marketFeedManager.getExchangeRoute('GOLD.MCX'), 'MCX');

    marketFeedManager.resetForTesting();
    marketFeedManager.updateConfig({ preferredProvider: 'twelvedata' });
    const order = marketFeedManager.resolveProviderOrder('AAPL');
    assert.equal(order[0], 'twelvedata');
    marketFeedManager.resetForTesting();
  });

  it('store exports user data without passwordHash and enforces deletion tombstones', async () => {
    const email = `unit_dpdp_${Date.now()}@auratrade.test`;
    const created = await store.createUser(email, 'hashed_unit_password_placeholder', 'Unit Tester');
    const bundle = await store.exportUserData(created.id);
    assert.ok(bundle && bundle.user.email === email);
    assert.equal(bundle.user.passwordHash, undefined);

    const deleted = await store.deleteUserAccount(created.id);
    assert.equal(deleted, true);
    assert.equal(store.isUserDeleted(created.id), true);
    assert.equal(await store.findUserById(created.id), null);
  });

  it('requireAdminInProd restricts shared feed edits to ADMIN_EMAILS in production', () => {
    const { requireAdminInProd } = require('../server/src/middleware/authMiddleware');
    const origAdmins = config.adminEmails;
    const origProd = config.isProduction;
    try {
      config.isProduction = true;
      config.adminEmails = ['owner@auratrade.in'];

      let nextCalled = false;
      let statusCode = 200;
      const resMock = {
        status(code) { statusCode = code; return this; },
        json() { return this; }
      };

      requireAdminInProd({ user: { id: 'u1', email: 'random@user.com', role: 'user' } }, resMock, () => { nextCalled = true; });
      assert.equal(nextCalled, false);
      assert.equal(statusCode, 403);

      nextCalled = false;
      statusCode = 200;
      requireAdminInProd({ user: { id: 'u2', email: 'owner@auratrade.in', role: 'user' } }, resMock, () => { nextCalled = true; });
      assert.equal(nextCalled, true);
      assert.equal(statusCode, 200);
    } finally {
      config.adminEmails = origAdmins;
      config.isProduction = origProd;
    }
  });
});
