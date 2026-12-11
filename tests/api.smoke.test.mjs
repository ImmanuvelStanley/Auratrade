import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const workspaceDir = process.cwd();
const backendApp = require(path.join(workspaceDir, 'server/src/server.js'));
const ingestionWorker = require(path.join(workspaceDir, 'server/src/services/ingestionWorker.js'));
const marketFeedManager = require(path.join(workspaceDir, 'server/src/services/marketFeedManager.js'));

let server;
let baseUrl;
let authToken;

describe('AuraTrade Backend API & Webhook Smoke Suite', () => {
  before(async () => {
    server = http.createServer((req, res) => backendApp(req, res));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    marketFeedManager.resetForTesting();
    try { ingestionWorker.stop(); } catch {}
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('serves /api/health with online status', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'online');
    assert.ok(['server', 'serverless'].includes(body.runtime));
  });

  it('serves /api/health/ready with structured dependency and feed checks', async () => {
    const res = await fetch(`${baseUrl}/api/health/ready`);
    assert.ok([200, 503].includes(res.status));
    const body = await res.json();
    assert.ok(['ready', 'degraded'].includes(body.status));
    assert.ok(body.checks?.store && body.checks?.cache && body.checks?.realtime && body.checks?.marketData);
  });

  it('returns 404 (not index.html) for missing hashed JS/CSS asset chunks', async () => {
    const res = await fetch(`${baseUrl}/assets/NonExistentChunk-deadbeef.js`);
    assert.equal(res.status, 404);
    const ct = res.headers.get('content-type') || '';
    assert.ok(!ct.includes('text/html'), 'missing JS chunk must never return text/html');
  });

  it('serves Google and Apple OAuth popup pages cleanly and keeps Vercel /api rewrite intact', async () => {
    for (const provider of ['google', 'apple']) {
      const res = await fetch(`${baseUrl}/api/auth/oauth/popup?provider=${provider}&mode=signin&origin=${encodeURIComponent(baseUrl)}`);
      assert.equal(res.status, 200, `${provider} OAuth popup must return 200`);
      const html = await res.text();
      assert.ok(html.includes('AURATRADE_OAUTH_SUCCESS'), `${provider} OAuth popup HTML must include postMessage bridge`);
    }
    const fs = await import('node:fs');
    const vercelCfg = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
    assert.ok(
      vercelCfg.rewrites.some((r) => r.source === '/api/(.*)' && r.destination === '/api/index.js'),
      'vercel.json must route /api/(.*) to /api/index.js'
    );
  });

  it('attaches provenance fields to quotes and exposes twelvedata + exchange routes in feed status', async () => {
    const qRes = await fetch(`${baseUrl}/api/stocks/quote/AAPL`);
    assert.equal(qRes.status, 200);
    const qBody = await qRes.json();
    const quote = qBody.quote || qBody.data || qBody;
    assert.ok(typeof quote.source === 'string' && quote.source.length > 0);
    assert.ok(typeof quote.asOf === 'string' && quote.asOf.length > 0);
    assert.equal(typeof quote.isDelayed, 'boolean');
    assert.equal(typeof quote.isSimulated, 'boolean');
    assert.equal(quote.exchangeRoute, 'US');

    const statusRes = await fetch(`${baseUrl}/api/market-feed/status`);
    assert.equal(statusRes.status, 200);
    const statusBody = await statusRes.json();
    assert.ok(statusBody.data?.providers?.twelvedata, 'twelvedata provider status must exist');
    assert.ok(statusBody.data?.providers?.finnhub?.guard, 'finnhub provider guard status must exist');
    assert.ok(statusBody.data?.exchangeRoutes?.US && statusBody.data?.exchangeRoutes?.NSE);
  });

  it('returns 300+ companies with fundamentals in /api/stocks/all-markets and serves /api/stocks/batch-quotes', async () => {
    const res = await fetch(`${baseUrl}/api/stocks/all-markets?region=all&tier=all&sector=all&sortBy=marketCap&order=desc&search=`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.data?.companies), 'companies array must exist');
    assert.ok(body.data.companies.length >= 300, `expected >= 300 assets, got ${body.data.companies.length}`);
    const aapl = body.data.companies.find((c) => c.symbol === 'AAPL');
    assert.ok(aapl && Number(aapl.roe) > 50 && Number(aapl.operatingMargin) > 20, 'AAPL must include curated ROE and OPM');
    const gold = body.data.companies.find((c) => c.symbol === 'GOLD');
    assert.equal(gold?.roe ?? null, null, 'Non-equity GOLD must have null ROE');

    const batchRes = await fetch(`${baseUrl}/api/stocks/batch-quotes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symbols: ['AAPL', 'MSFT', 'RELIANCE'] })
    });
    assert.equal(batchRes.status, 200);
    const batchBody = await batchRes.json();
    assert.equal(batchBody.success, true);
    assert.ok(batchBody.quotes?.AAPL?.price > 0, 'batch quotes must return AAPL price');
    assert.ok(batchBody.quotes?.RELIANCE?.price > 0, 'batch quotes must return RELIANCE price');
  });

  it('returns valid historical OHLCV candles for 1D and 1Y ranges without crashing', async () => {
    for (const range of ['1D', '1Y']) {
      const res = await fetch(`${baseUrl}/api/stocks/history/AAPL?range=${range}`);
      assert.equal(res.status, 200, `history range=${range} should return 200`);
      const body = await res.json();
      assert.equal(body.success, true);
      assert.ok(Array.isArray(body.candles) && body.candles.length > 5, `history ${range} should have candles`);
    }
  });

  it('returns ranked bestPick and candidates from /api/stocks/auto-predictor', async () => {
    const res = await fetch(`${baseUrl}/api/stocks/auto-predictor?targetReturn=10&riskMode=balanced&horizon=30d`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(body.bestPick && body.bestPick.symbol, 'bestPick must have a symbol');
    assert.ok(Array.isArray(body.candidates) && body.candidates.length > 0, 'candidates must be non-empty');
  });

  it('serves global indices, NSE India, precious metals, and security telemetry', async () => {
    const endpoints = [
      '/api/stocks/global-indices?region=major',
      '/api/stocks/nse-india',
      '/api/stocks/precious-metals',
      '/api/security/status'
    ];
    for (const ep of endpoints) {
      const res = await fetch(`${baseUrl}${ep}`);
      assert.equal(res.status, 200, `${ep} failed with ${res.status}`);
      const body = await res.json();
      assert.equal(body.success, true);
    }
  });

  it('enforces authentication and masks external API keys in /api/market-feed', async () => {
    const unauthRes = await fetch(`${baseUrl}/api/market-feed/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preferredProvider: 'finnhub' })
    });
    assert.equal(unauthRes.status, 401);

    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'CI Smoke Tester',
        email: `ci_${Date.now()}@auratrade.test`,
        password: 'CiTestPassword123!'
      })
    });
    assert.equal(regRes.status, 201);
    const regBody = await regRes.json();
    assert.ok(regBody.token, 'auth register must return JWT token');
    authToken = regBody.token;

    const testSecret = 'ci_wh_secret_9876';
    const testFinnhubKey = 'finnhub_live_mock_key_5432';
    const cfgRes = await fetch(`${baseUrl}/api/market-feed/config`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify({
        preferredProvider: 'auto',
        finnhubApiKey: testFinnhubKey,
        webhookSecret: testSecret
      })
    });
    assert.equal(cfgRes.status, 200);
    const cfgBody = await cfgRes.json();
    assert.equal(cfgBody.success, true);
    assert.equal(cfgBody.data.providers.finnhub.configured, true);
    assert.equal(cfgBody.data.providers.webhook.hasSecret, true);

    const statusRes = await fetch(`${baseUrl}/api/market-feed/status`);
    const statusText = await statusRes.text();
    assert.ok(!statusText.includes(testFinnhubKey), 'raw API key must never leak in public /status');
    assert.ok(!statusText.includes(testSecret), 'raw webhook secret must never leak in public /status');
  });

  it('validates webhook secret / HMAC-SHA256 signatures and ingests live market ticks', async () => {
    const payloadObj = { symbol: 'AAPL', price: 342.75, volume: 1950000, source: 'Webhook-CI' };
    const payloadStr = JSON.stringify(payloadObj);

    const badRes = await fetch(`${baseUrl}/api/market-feed/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Secret': 'wrong_secret'
      },
      body: payloadStr
    });
    assert.equal(badRes.status, 401, 'invalid webhook secret must be rejected with 401');

    const hmac = crypto.createHmac('sha256', 'ci_wh_secret_9876').update(payloadStr).digest('hex');
    const goodRes = await fetch(`${baseUrl}/api/market-feed/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': `sha256=${hmac}`
      },
      body: payloadStr
    });
    assert.equal(goodRes.status, 200);
    const goodBody = await goodRes.json();
    assert.equal(goodBody.success, true);
    assert.equal(goodBody.verificationMode, 'hmac-sha256');
    assert.equal(goodBody.ingestedCount, 1);
    assert.equal(goodBody.quotes[0].price, 342.75);

    const quoteRes = await fetch(`${baseUrl}/api/stocks/quote/AAPL`);
    assert.equal(quoteRes.status, 200);
    const quoteBody = await quoteRes.json();
    assert.equal(quoteBody.data.price, 342.75);
    assert.equal(quoteBody.data.source, 'Webhook-CI');
  });

  it('supports fractional paper trades, OCO SL/TP brackets, limit auto-fills, realized P&L, and account reset', async () => {
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`
    };

    // 1. Fractional BUY with OCO SL/TP brackets (AAPL live price is 342.75; 0.25 shares = $85.69)
    const buyRes = await fetch(`${baseUrl}/api/portfolio/trade`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        symbol: 'AAPL',
        type: 'BUY',
        shares: 0.25,
        orderKind: 'MARKET',
        stopLossPrice: 310.0,
        takeProfitPrice: 365.0
      })
    });
    assert.equal(buyRes.status, 200);
    const buyBody = await buyRes.json();
    assert.equal(buyBody.success, true);
    assert.equal(buyBody.trade.shares, 0.25);
    assert.equal(buyBody.bracketOrders.length, 2, 'BUY should create SL and TP OCO bracket orders');

    // 2. Queue a standalone BUY LIMIT order and test DELETE cancel
    const queueRes = await fetch(`${baseUrl}/api/portfolio/trade`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        symbol: 'MSFT',
        type: 'BUY',
        shares: 0.5,
        orderKind: 'LIMIT',
        limitPrice: 200.0
      })
    });
    assert.equal(queueRes.status, 200);
    const queueBody = await queueRes.json();
    assert.equal(queueBody.pending, true);
    const msftOrderId = queueBody.order.id;

    const cancelRes = await fetch(`${baseUrl}/api/portfolio/orders/${msftOrderId}`, {
      method: 'DELETE',
      headers: authHeaders
    });
    assert.equal(cancelRes.status, 200);

    // 3. Push live webhook tick >= takeProfitPrice (370.0) so TP bracket fills and cancels OCO sibling SL
    const tpTick = JSON.stringify({ symbol: 'AAPL', price: 370.0, volume: 1200000, source: 'Webhook-TP-CI' });
    const tpHmac = crypto.createHmac('sha256', 'ci_wh_secret_9876').update(tpTick).digest('hex');
    const tpRes = await fetch(`${baseUrl}/api/market-feed/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': `sha256=${tpHmac}`
      },
      body: tpTick
    });
    assert.equal(tpRes.status, 200);

    // Give async alertEngine / pending order tick evaluation a brief settle window
    await new Promise((r) => setTimeout(r, 150));

    const portRes = await fetch(`${baseUrl}/api/portfolio`, { headers: authHeaders });
    assert.equal(portRes.status, 200);
    const portBody = await portRes.json();
    assert.equal(portBody.portfolio.holdings.length, 0, 'AAPL position should be closed after Take-Profit fill');
    assert.ok(portBody.portfolio.realizedPnL > 0, `expected positive realizedPnL after TP exit, got ${portBody.portfolio.realizedPnL}`);
    assert.equal(portBody.portfolio.closedTradesCount, 1);
    assert.equal(portBody.portfolio.winRate, 100);

    const aaplOrders = portBody.portfolio.orders.filter((o) => o.symbol === 'AAPL');
    assert.equal(aaplOrders.find((o) => o.orderKind === 'TAKE_PROFIT')?.status, 'FILLED');
    assert.equal(aaplOrders.find((o) => o.orderKind === 'STOP_LOSS')?.status, 'CANCELLED');

    // 4. Reset paper portfolio cleanly back to $1,000.00
    const resetRes = await fetch(`${baseUrl}/api/portfolio/reset`, {
      method: 'POST',
      headers: authHeaders
    });
    assert.equal(resetRes.status, 200);
    const resetBody = await resetRes.json();
    assert.equal(resetBody.portfolio.cashBalance, 1000);
    assert.equal(resetBody.portfolio.realizedPnL, 0);
    assert.deepEqual(resetBody.portfolio.orders, []);
  });

  it('auto-routes /api/ai/chat across question complexity levels without manual engine selection', async () => {
    const cases = [
      { message: 'If I invest $1,000 in AAPL what is my profit?', expectedLevel: 1, expectedTier: 'QUANT_PRECISION' },
      { message: 'Explain RSI divergence', expectedLevel: 2, expectedTier: 'BALANCED_ANALYTICAL' },
      { message: 'Why does yield curve inversion affect tech stocks and what hedging portfolio strategy should I use?', expectedLevel: 3, expectedTier: 'DEEP_STRATEGY' }
    ];

    for (const tc of cases) {
      const res = await fetch(`${baseUrl}/api/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: 'AAPL', message: tc.message, model: 'auto' })
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.success, true);
      assert.equal(body.data.questionLevel?.level, tc.expectedLevel);
      assert.equal(body.data.questionLevel?.tier, tc.expectedTier);
      assert.ok(typeof body.data.reply === 'string' && body.data.reply.length > 40, 'AI reply must be populated');
    }
  });

  it('serves live market, macro, bullion, NSE, and related notifications from /api/alerts/notifications', async () => {
    const res = await fetch(`${baseUrl}/api/alerts/notifications?focus=AAPL,NVDA`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.notifications) && body.notifications.length >= 4, 'expected live market notifications even for guests');
    const cats = new Set(body.notifications.map((n) => n.category));
    assert.ok(cats.has('RELATED'), 'expected RELATED focus stock notification for AAPL/NVDA');
    assert.ok(cats.has('MACRO') || cats.has('BULLION') || cats.has('NSE') || cats.has('MOVER'), 'expected live market pulse categories');
    const firstWithDetails = body.notifications.find((n) => n.details && typeof n.details.whatItMeans === 'string');
    assert.ok(firstWithDetails && Array.isArray(firstWithDetails.details.metrics), 'notifications must include structured details explanation & telemetry metrics');

    const feedRes = await fetch(`${baseUrl}/api/alerts/market-feed?focus=TSLA`);
    assert.equal(feedRes.status, 200);
    const feedBody = await feedRes.json();
    assert.equal(feedBody.success, true);
    assert.ok(feedBody.notifications.length >= 4);
  });

  it('authenticates with Google and Apple OAuth endpoints, links accounts, and provisions portfolio', async () => {
    // 1. Google OAuth sign-in
    const googleEmail = `google_trader_${Date.now()}@gmail.com`;
    const googleRes = await fetch(`${baseUrl}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: googleEmail,
        name: 'Google Verified Trader',
        sub: 'g_sub_123456789'
      })
    });
    assert.equal(googleRes.status, 200, 'Google OAuth should return 200');
    const googleBody = await googleRes.json();
    assert.equal(googleBody.success, true);
    assert.equal(googleBody.provider, 'google');
    assert.equal(googleBody.isNewUser, true);
    assert.ok(googleBody.token, 'OAuth response must contain JWT session token');
    assert.equal(googleBody.user.email, googleEmail);
    assert.equal(googleBody.user.cashBalance, 1000);

    // Verify /api/auth/me accepts the OAuth token
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${googleBody.token}` }
    });
    assert.equal(meRes.status, 200);
    const meBody = await meRes.json();
    assert.equal(meBody.success, true);
    assert.equal(meBody.user.email, googleEmail);
    assert.equal(meBody.user.authProvider, 'google');

    // 2. Apple OAuth sign-in
    const appleEmail = `apple_trader_${Date.now()}@icloud.com`;
    const appleRes = await fetch(`${baseUrl}/api/auth/apple`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: appleEmail,
        name: 'Apple Trader',
        sub: 'apple_sub_987654321'
      })
    });
    assert.equal(appleRes.status, 200, 'Apple OAuth should return 200');
    const appleBody = await appleRes.json();
    assert.equal(appleBody.success, true);
    assert.equal(appleBody.provider, 'apple');
    assert.equal(appleBody.isNewUser, true);
    assert.ok(appleBody.token);

    // 3. Account Linking: register an email first, then sign in with Google using that email
    const linkEmail = `link_test_${Date.now()}@auratrade.test`;
    const origReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: linkEmail,
        password: 'Password123!',
        name: 'Original Account'
      })
    }).then(r => r.json());
    assert.ok(origReg.token);
    const originalUserId = origReg.user.id;

    // Now sign in with Google using the same email
    const linkRes = await fetch(`${baseUrl}/api/auth/oauth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'google',
        email: linkEmail,
        name: 'Original Account',
        sub: 'google_linked_sub_456'
      })
    });
    assert.equal(linkRes.status, 200);
    const linkBody = await linkRes.json();
    assert.equal(linkBody.success, true);
    assert.equal(linkBody.isNewUser, false, 'Linking to existing email must not create a duplicate user');
    assert.equal(linkBody.user.id, originalUserId, 'User ID must match the existing account');
  });

  it('handles OAuth account selection and 6-digit email confirmation code verification flow', async () => {
    // 1. Send confirmation code for a chosen Google ID
    const chosenGoogleEmail = `user_selected_${Date.now()}@gmail.com`;
    const sendRes = await fetch(`${baseUrl}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: chosenGoogleEmail,
        channel: 'email',
        purpose: 'oauth_verify',
        provider: 'google',
        name: 'Selected Google Trader'
      })
    });
    assert.equal(sendRes.status, 200, 'send-otp with purpose oauth_verify should succeed');
    const sendBody = await sendRes.json();
    assert.equal(sendBody.success, true);
    assert.ok(sendBody.otpToken, 'send-otp must return signed otpToken');
    assert.ok(sendBody.debugCode, 'debugCode should be provided in test environment');

    // 2. Verify 6-digit confirmation code and assert user account provisioned
    const verifyRes = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: chosenGoogleEmail,
        code: sendBody.debugCode,
        otpToken: sendBody.otpToken,
        provider: 'google',
        name: 'Selected Google Trader'
      })
    });
    assert.equal(verifyRes.status, 200, 'verify-otp for oauth_verify should succeed');
    const verifyBody = await verifyRes.json();
    assert.equal(verifyBody.success, true);
    assert.ok(verifyBody.token, 'must return auth JWT token');
    assert.equal(verifyBody.user.email, chosenGoogleEmail);
    assert.equal(verifyBody.user.name, 'Selected Google Trader');
    assert.equal(verifyBody.user.authProvider, 'google');
    assert.equal(verifyBody.user.cashBalance, 1000, 'New OAuth verified user must receive $1000 portfolio');

    // 3. Verify user can authenticate again with Apple provider and same/different mail
    const newAppleEmail = `custom_apple_${Date.now()}@icloud.com`;
    const appleSend = await fetch(`${baseUrl}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: newAppleEmail,
        channel: 'email',
        purpose: 'oauth_verify',
        provider: 'apple',
        name: 'Custom Apple Trader'
      })
    }).then(r => r.json());
    assert.equal(appleSend.success, true);

    const appleVerify = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: newAppleEmail,
        code: appleSend.debugCode,
        otpToken: appleSend.otpToken,
        provider: 'apple',
        name: 'Custom Apple Trader'
      })
    }).then(r => r.json());
    assert.equal(appleVerify.success, true);
    assert.equal(appleVerify.user.authProvider, 'apple');
    assert.equal(appleVerify.user.cashBalance, 1000);
  });

  it('enforces security unban auth, simulates probe, validates sell stop-loss, supports alert patch/trigger, cash withdraw, and 2FA toggle', async () => {
    const unbanAnon = await fetch(`${baseUrl}/api/security/unban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clearAll: true })
    });
    assert.equal(unbanAnon.status, 401, 'Unauthenticated /api/security/unban must return 401');

    const probeRes = await fetch(`${baseUrl}/api/security/simulate-probe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ attackType: 'sqli' })
    });
    assert.equal(probeRes.status, 403);
    const probeJson = await probeRes.json();
    assert.equal(probeJson.blocked, true);
    assert.equal(probeJson.code, 'THREAT_SIGNATURE_DETECTED');

    const email = `smoke_v2_${Date.now()}@example.com`;
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Smoke V2', email, password: 'Password123!' })
    }).then(r => r.json());
    assert.equal(reg.success, true);
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${reg.token}` };

    // SELL STOP_LOSS without owning shares must reject
    const badSl = await fetch(`${baseUrl}/api/portfolio/orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ symbol: 'AAPL', type: 'SELL', orderKind: 'STOP_LOSS', shares: 2, targetPrice: 100 })
    });
    assert.equal(badSl.status, 400);

    // Alert create + patch + trigger
    const createdAlert = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ symbol: 'AAPL', targetPrice: 400, condition: 'ABOVE', cooldownMinutes: 15 })
    }).then(r => r.json());
    assert.equal(createdAlert.success, true);

    const patchedAlert = await fetch(`${baseUrl}/api/alerts/${createdAlert.alert.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ targetPrice: 3.5, condition: 'PCT_CHANGE' })
    }).then(r => r.json());
    assert.equal(patchedAlert.success, true);
    assert.equal(patchedAlert.alert.condition, 'PCT_CHANGE');

    const trigAlert = await fetch(`${baseUrl}/api/alerts/${createdAlert.alert.id}/trigger`, {
      method: 'PATCH',
      headers
    }).then(r => r.json());
    assert.equal(trigAlert.alert.status, 'TRIGGERED');

    // Simulated withdrawal & overdraft check
    const wdOk = await fetch(`${baseUrl}/api/portfolio/withdraw`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ amount: 250 })
    }).then(r => r.json());
    assert.equal(wdOk.success, true);
    assert.equal(wdOk.cashBalance, 750);

    const wdOver = await fetch(`${baseUrl}/api/portfolio/withdraw`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ amount: 5000 })
    });
    assert.equal(wdOver.status, 400);

    // 2FA toggle & sessions
    const tfa = await fetch(`${baseUrl}/api/auth/2fa/toggle`, { method: 'POST', headers }).then(r => r.json());
    assert.equal(tfa.success, true);
    assert.equal(tfa.twoFactorEnabled, true);

    const sess = await fetch(`${baseUrl}/api/auth/sessions`, { headers }).then(r => r.json());
    assert.equal(sess.success, true);
    assert.ok(Array.isArray(sess.sessions) && sess.sessions.length >= 1);

    // Watchlist multi-list rename & delete endpoints
    const createdWl = await fetch(`${baseUrl}/api/watchlist/lists`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Tech Radar' })
    }).then(r => r.json());
    assert.equal(createdWl.success, true);
    assert.equal(createdWl.activeList, 'Tech Radar');

    const renamedWl = await fetch(`${baseUrl}/api/watchlist/lists/rename`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ oldName: 'Tech Radar', newName: 'AI Leaders' })
    }).then(r => r.json());
    assert.equal(renamedWl.success, true);
    assert.equal(renamedWl.activeList, 'AI Leaders');
    assert.ok(renamedWl.lists['AI Leaders']);

    const deletedWl = await fetch(`${baseUrl}/api/watchlist/lists/${encodeURIComponent('AI Leaders')}`, {
      method: 'DELETE',
      headers
    }).then(r => r.json());
    assert.equal(deletedWl.success, true);
    assert.equal(deletedWl.lists['AI Leaders'], undefined);

    // SMS OTP & security audit events endpoint
    const smsRes = await fetch(`${baseUrl}/api/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: 'sms', phone: '+15550123456', purpose: 'login' })
    }).then(r => r.json());
    assert.equal(smsRes.success, true);
    assert.equal(smsRes.channel, 'sms');

    const secEvts = await fetch(`${baseUrl}/api/auth/security-events`, { headers }).then(r => r.json());
    assert.equal(secEvts.success, true);
    assert.ok(Array.isArray(secEvts.events) && secEvts.events.some(e => e.eventType === '2FA_TOGGLED'));

    // Alert with webhookUrl & notifyEmail persisted cleanly
    const whAlert = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ symbol: 'NVDA', targetPrice: 500, condition: 'ABOVE', webhookUrl: 'https://hooks.example.com/test', notifyEmail: true })
    }).then(r => r.json());
    assert.equal(whAlert.success, true);
    assert.equal(whAlert.alert.webhookUrl, 'https://hooks.example.com/test');
    assert.equal(whAlert.alert.notifyEmail, true);
  });

  it('labels model-estimated predictions honestly and supports DPDP/GDPR data export and account deletion', async () => {
    const predRes = await fetch(`${baseUrl}/api/stocks/prediction/AAPL`);
    assert.equal(predRes.status, 200);
    const predBody = await predRes.json();
    const pred = predBody.prediction || predBody.data || predBody;
    assert.equal(pred.wallStreetConsensus?.isVendorData, false);
    assert.equal(pred.wallStreetConsensus?.totalAnalysts, null);
    assert.ok(String(pred.consensusRating || '').startsWith('MODEL BIAS:'));
    assert.ok(typeof pred.disclaimer === 'string' && pred.disclaimer.length > 20);

    // Create a disposable user to verify export + permanent deletion (isolated test client IP)
    const email = `dpdp_${Date.now()}@auratrade.test`;
    const password = 'DeleteMe123!';
    const testIpHeader = { 'X-Forwarded-For': '10.20.30.41' };
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...testIpHeader },
      body: JSON.stringify({ name: 'DPDP Test User', email, password })
    }).then((r) => r.json());
    assert.equal(reg.success, true);
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${reg.token}`, ...testIpHeader };

    const expRes = await fetch(`${baseUrl}/api/auth/me/export`, { headers });
    assert.equal(expRes.status, 200);
    const expBody = await expRes.json();
    assert.equal(expBody.success, true);
    assert.equal(expBody.data.user.email, email);
    assert.equal(expBody.data.user.passwordHash, undefined, 'passwordHash must never be exported');

    const badDel = await fetch(`${baseUrl}/api/auth/me`, {
      method: 'DELETE',
      headers,
      body: JSON.stringify({ confirmText: 'NOPE', password })
    });
    assert.equal(badDel.status, 400);

    const delRes = await fetch(`${baseUrl}/api/auth/me`, {
      method: 'DELETE',
      headers,
      body: JSON.stringify({ confirmText: 'DELETE', password })
    });
    assert.equal(delRes.status, 200);
    const delBody = await delRes.json();
    assert.equal(delBody.success, true);

    const postDelExport = await fetch(`${baseUrl}/api/auth/me/export`, { headers });
    assert.equal(postDelExport.status, 401);
  });

  it('persists cloud screener presets and portfolio trade journal notes + analytics per user', async () => {
    const email = `screener_journal_${Date.now()}@auratrade.test`;
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.20.30.55' },
      body: JSON.stringify({ name: 'Screener Journal Trader', email, password: 'Password123!' })
    }).then((r) => r.json());
    assert.equal(reg.success, true);
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${reg.token}`, 'X-Forwarded-For': '10.20.30.55' };

    // Cloud screener preset save/list/delete
    const savedRes = await fetch(`${baseUrl}/api/auth/screener-presets`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ id: 'pre_smoke_1', name: 'Value Leaders', maxPe: '25', selectedRegion: 'us' })
    }).then((r) => r.json());
    assert.equal(savedRes.success, true);
    assert.ok(savedRes.presets.some((p) => p.name === 'Value Leaders'));

    const listRes = await fetch(`${baseUrl}/api/auth/screener-presets`, { headers }).then((r) => r.json());
    assert.equal(listRes.success, true);
    assert.ok(listRes.presets.some((p) => p.name === 'Value Leaders'));

    const delPresetRes = await fetch(`${baseUrl}/api/auth/screener-presets/pre_smoke_1`, { method: 'DELETE', headers }).then((r) => r.json());
    assert.equal(delPresetRes.success, true);
    assert.equal(delPresetRes.presets.some((p) => p.id === 'pre_smoke_1'), false);

    // Trade with journal tag & note + update + analytics
    const buyRes = await fetch(`${baseUrl}/api/portfolio/trade`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ symbol: 'AAPL', type: 'BUY', shares: 1, strategyTag: 'Breakout', note: 'Initial volume thrust' })
    }).then((r) => r.json());
    assert.equal(buyRes.success, true);
    assert.equal(buyRes.trade.strategyTag, 'Breakout');
    assert.equal(buyRes.trade.note, 'Initial volume thrust');

    const patchTx = await fetch(`${baseUrl}/api/portfolio/transactions/${encodeURIComponent(buyRes.trade.id)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ note: 'Updated journal thesis' })
    }).then((r) => r.json());
    assert.equal(patchTx.success, true);
    assert.equal(patchTx.transaction.note, 'Updated journal thesis');

    const analyticsRes = await fetch(`${baseUrl}/api/portfolio/journal-analytics`, { headers }).then((r) => r.json());
    assert.equal(analyticsRes.success, true);
    assert.ok(analyticsRes.breakdown.some((b) => b.strategy === 'Breakout' && b.trades >= 1));
  });

  it('verifies Google & Apple popup OTP payloads with either email or identifier field across serverless restarts', async () => {
    for (const provider of ['google', 'apple']) {
      const testEmail = `popup_${provider}_${Date.now()}@auratrade.test`;
      const sendRes = await fetch(`${baseUrl}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.20.30.77' },
        body: JSON.stringify({ email: testEmail, name: `${provider} User`, provider, purpose: 'login' })
      }).then((r) => r.json());
      assert.equal(sendRes.success, true);
      assert.ok(sendRes.otpToken && sendRes.debugCode);

      // Verify exact popup request shape using email field + otpToken cleanly authenticates
      const verifyRes = await fetch(`${baseUrl}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.20.30.77' },
        body: JSON.stringify({ email: testEmail, code: sendRes.debugCode, otpToken: sendRes.otpToken, provider })
      }).then((r) => r.json());
      assert.equal(verifyRes.success, true, `${provider} popup OTP verification must succeed`);
      assert.equal(verifyRes.user.email, testEmail);
      assert.ok(verifyRes.token);
    }
  });

  it('converts non-USD paper trades via FX, supports RSI/Volume alert PATCH, and runs /api/cron/evaluate-markets', async () => {
    const email = `fx_cron_${Date.now()}@auratrade.test`;
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.20.30.88' },
      body: JSON.stringify({ name: 'FX Cron Trader', email, password: 'Password123!' })
    }).then((r) => r.json());
    assert.equal(reg.success, true, `register failed: ${reg.error || ''}`);
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${reg.token}`, 'X-Forwarded-For': '10.20.30.88' };

    // Buy 2 shares of INR-denominated RELIANCE (~₹1,285/sh -> ~$13.75/sh USD, total ~$27.50, well within $1,000 USD balance)
    const buyInr = await fetch(`${baseUrl}/api/portfolio/trade`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ symbol: 'RELIANCE', type: 'BUY', shares: 2, orderKind: 'MARKET' })
    }).then((r) => r.json());
    assert.equal(buyInr.success, true, `INR paper buy must succeed via FX conversion: ${buyInr.error || ''}`);
    assert.equal(buyInr.trade.nativeCurrency, 'INR');
    assert.ok(buyInr.trade.fxRateToUsd > 0 && buyInr.trade.fxRateToUsd < 0.05, 'INR fxRateToUsd must be ~0.01');
    assert.ok(buyInr.trade.price > 1 && buyInr.trade.price < 100, `USD unit price should be FX-converted, got ${buyInr.trade.price}`);
    assert.ok(buyInr.cashBalance > 900 && buyInr.cashBalance < 1000, `Cash should deduct ~$27 USD, got ${buyInr.cashBalance}`);

    // Queue a trailing stop-loss SELL order on RELIANCE and verify trailingPct/trailingHigh
    const trailRes = await fetch(`${baseUrl}/api/portfolio/orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ symbol: 'RELIANCE', type: 'SELL', orderKind: 'STOP_LOSS', shares: 1, targetPrice: 900, trailingPct: 5 })
    }).then((r) => r.json());
    assert.equal(trailRes.success, true);
    assert.equal(trailRes.order.trailingPct, 5);
    assert.ok(trailRes.order.trailingHigh > 900);

    // Create an alert and PATCH it to RSI_ABOVE and VOLUME_SPIKE, plus verify invalid RSI rejection
    const createAlert = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ symbol: 'AAPL', condition: 'ABOVE', targetPrice: 9999 })
    }).then((r) => r.json());
    assert.equal(createAlert.success, true);

    const patchRsi = await fetch(`${baseUrl}/api/alerts/${createAlert.alert.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ condition: 'RSI_ABOVE', targetPrice: 72 })
    }).then((r) => r.json());
    assert.equal(patchRsi.success, true);
    assert.equal(patchRsi.alert.condition, 'RSI_ABOVE');
    assert.equal(patchRsi.alert.targetPrice, 72);

    const badRsi = await fetch(`${baseUrl}/api/alerts/${createAlert.alert.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ condition: 'RSI_ABOVE', targetPrice: 150 })
    });
    assert.equal(badRsi.status, 400);

    const patchVol = await fetch(`${baseUrl}/api/alerts/${createAlert.alert.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ condition: 'VOLUME_SPIKE', targetPrice: 2.5 })
    }).then((r) => r.json());
    assert.equal(patchVol.success, true);
    assert.equal(patchVol.alert.condition, 'VOLUME_SPIKE');
    assert.equal(patchVol.alert.targetPrice, 2.5);

    // Invoke serverless cron evaluator endpoint directly
    const cronRes = await fetch(`${baseUrl}/api/cron/evaluate-markets?maxSymbols=10`).then((r) => r.json());
    assert.equal(cronRes.success, true);
    assert.ok(typeof cronRes.evaluatedSymbols === 'number' && cronRes.evaluatedSymbols >= 1, 'cron must evaluate active symbols');
    assert.ok(typeof cronRes.filledOrdersCount === 'number');
    assert.ok(typeof cronRes.triggeredAlertsCount === 'number');
  });

  it('serves live company-intel (news/dividends/SEC EDGAR), NSE live metadata, and Global Indices marketState', async () => {
    const intelRes = await fetch(`${baseUrl}/api/stocks/company-intel/AAPL`);
    assert.equal(intelRes.status, 200);
    const intel = await intelRes.json();
    assert.equal(intel.success, true);
    assert.equal(intel.symbol, 'AAPL');
    assert.ok(Array.isArray(intel.news), 'company-intel news array must exist');
    assert.ok(Array.isArray(intel.dividends), 'company-intel dividends array must exist');
    assert.ok(Array.isArray(intel.earnings), 'company-intel earnings array must exist');

    const giRes = await fetch(`${baseUrl}/api/stocks/global-indices?region=all`);
    assert.equal(giRes.status, 200);
    const gi = await giRes.json();
    assert.equal(gi.success, true);
    assert.ok(Array.isArray(gi.data?.indices) && gi.data.indices.length > 10);
    const validStates = new Set(['REGULAR', 'PRE', 'POST', 'CLOSED']);
    assert.ok(gi.data.indices.every((i) => validStates.has(i.marketState)), 'every global index must have normalized marketState');

    const nseRes = await fetch(`${baseUrl}/api/stocks/nse-india`);
    assert.equal(nseRes.status, 200);
    const nse = await nseRes.json();
    assert.equal(nse.success, true);
    assert.ok(nse.data?.status?.marketState, 'NSE status must include marketState');
    assert.ok(nse.data?.status?.dataSource, 'NSE status must include dataSource');
    assert.ok(Array.isArray(nse.data?.heroIndices) && nse.data.heroIndices.some((h) => h.symbol === 'NIFTY 50'));
  });

  it('supports intraday chart intervals, cloud-synced chart drawings, and FX-aware CSV holdings import', async () => {
    const histRes = await fetch(`${baseUrl}/api/stocks/history/AAPL?range=1D&interval=15m`);
    assert.equal(histRes.status, 200);
    const hist = await histRes.json();
    assert.equal(hist.success, true);
    assert.equal(hist.interval, '15m');
    assert.ok(Array.isArray(hist.candles) && hist.candles.length >= 3, 'intraday 15m candles must exist');

    const email = `chart_import_${Date.now()}@auratrade.test`;
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.20.30.99' },
      body: JSON.stringify({ name: 'Chart Import Trader', email, password: 'Password123!' })
    }).then((r) => r.json());
    assert.equal(reg.success, true);
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${reg.token}`, 'X-Forwarded-For': '10.20.30.99' };

    const sampleDrawings = [
      { type: 'measure', i1: 5, p1: 200, i2: 20, p2: 215 },
      { type: 'rr', i1: 10, p1: 205, i2: 25, p2: 225 }
    ];
    const saveDraw = await fetch(`${baseUrl}/api/auth/chart-drawings/AAPL_1D`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ drawings: sampleDrawings })
    }).then((r) => r.json());
    assert.equal(saveDraw.success, true);
    assert.equal(saveDraw.drawings.length, 2);

    const loadDraw = await fetch(`${baseUrl}/api/auth/chart-drawings/AAPL_1D`, { headers }).then((r) => r.json());
    assert.equal(loadDraw.success, true);
    assert.equal(loadDraw.drawings.length, 2);
    assert.equal(loadDraw.drawings[1].type, 'rr');

    const importRes = await fetch(`${baseUrl}/api/portfolio/import-holdings`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        holdings: [
          { symbol: 'AAPL', shares: 3, averagePrice: 190, nativeCurrency: 'USD' },
          { symbol: 'RELIANCE', shares: 5, averagePrice: 1280, nativeCurrency: 'INR' }
        ]
      })
    }).then((r) => r.json());
    assert.equal(importRes.success, true);
    assert.equal(importRes.imported.length, 2);
    const relImport = importRes.imported.find((h) => h.symbol === 'RELIANCE');
    assert.ok(relImport && relImport.averagePrice > 5 && relImport.averagePrice < 50, 'imported INR holding must convert averagePrice to USD');
  });

  it('enforces RFC-6238 TOTP 2FA challenge, real tokenVersion session revocation, and AI portfolio/news context', async () => {
    const { generateTotp } = await import('../server/src/utils/totp.js').then((m) => m.default || m);
    const email = `totp_revoke_${Date.now()}@auratrade.test`;
    const password = 'Password123!';
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.20.30.111' },
      body: JSON.stringify({ name: 'TOTP Security Trader', email, password })
    }).then((r) => r.json());
    assert.equal(reg.success, true);
    const oldToken = reg.token;
    const oldHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${oldToken}`, 'X-Forwarded-For': '10.20.30.111' };

    // 1. Setup + verify real RFC-6238 TOTP 2FA
    const setupRes = await fetch(`${baseUrl}/api/auth/2fa/setup`, { method: 'POST', headers: oldHeaders }).then((r) => r.json());
    assert.equal(setupRes.success, true);
    assert.ok(setupRes.secret && setupRes.otpauthUri?.startsWith('otpauth://totp/'));

    const validCode = generateTotp(setupRes.secret);
    const activateRes = await fetch(`${baseUrl}/api/auth/2fa/verify-setup`, {
      method: 'POST',
      headers: oldHeaders,
      body: JSON.stringify({ code: validCode })
    }).then((r) => r.json());
    assert.equal(activateRes.success, true);
    assert.equal(activateRes.twoFactorEnabled, true);

    // 2. Password login now triggers 2FA challenge instead of issuing token immediately
    const challengeRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.20.30.111' },
      body: JSON.stringify({ email, password })
    }).then((r) => r.json());
    assert.equal(challengeRes.success, true);
    assert.equal(challengeRes.requiresTwoFactor, true);
    assert.ok(challengeRes.challengeToken && !challengeRes.token);

    // Wrong 2FA code rejected
    const bad2fa = await fetch(`${baseUrl}/api/auth/verify-2fa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.20.30.111' },
      body: JSON.stringify({ challengeToken: challengeRes.challengeToken, code: '000000' })
    });
    assert.equal(bad2fa.status, 401);

    // Valid TOTP code completes login
    const ok2fa = await fetch(`${baseUrl}/api/auth/verify-2fa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.20.30.111' },
      body: JSON.stringify({ challengeToken: challengeRes.challengeToken, code: generateTotp(setupRes.secret) })
    }).then((r) => r.json());
    assert.equal(ok2fa.success, true);
    assert.ok(ok2fa.token);

    // 3. Real cryptographic session revocation invalidates oldToken immediately
    const revokeRes = await fetch(`${baseUrl}/api/auth/sessions/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ok2fa.token}`, 'X-Forwarded-For': '10.20.30.111' },
      body: JSON.stringify({ revokeAll: true })
    }).then((r) => r.json());
    assert.equal(revokeRes.success, true);
    assert.ok(revokeRes.token && revokeRes.tokenVersion >= 2);

    const oldCheck = await fetch(`${baseUrl}/api/auth/sessions`, {
      headers: { Authorization: `Bearer ${oldToken}`, 'X-Forwarded-For': '10.20.30.111' }
    });
    assert.equal(oldCheck.status, 401, 'revoked JWT must be rejected with 401');

    const freshHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${revokeRes.token}`, 'X-Forwarded-For': '10.20.30.111' };
    const freshCheck = await fetch(`${baseUrl}/api/auth/sessions`, { headers: freshHeaders });
    assert.equal(freshCheck.status, 200, 'rotated JWT must succeed');

    // 4. AI Copilot receives authenticated Portfolio + multi-turn history context
    await fetch(`${baseUrl}/api/portfolio/import-holdings`, {
      method: 'POST',
      headers: freshHeaders,
      body: JSON.stringify({ holdings: [{ symbol: 'NVDA', shares: 2, averagePrice: 120, nativeCurrency: 'USD' }] })
    });
    const aiRes = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: freshHeaders,
      body: JSON.stringify({
        symbol: 'NVDA',
        message: 'Review my portfolio and holdings',
        history: [
          { role: 'user', content: 'Hi AuraTrade' },
          { role: 'assistant', content: 'Hello! How can I help?' }
        ]
      })
    }).then((r) => r.json());
    assert.equal(aiRes.success, true);
    assert.ok(aiRes.data.reply.includes('NVDA'), 'AI portfolio review must include live NVDA holding');
    assert.ok(Array.isArray(aiRes.data.contextSources) && aiRes.data.contextSources.includes('Portfolio'));
  });

  it('serves live Market News, Earnings, Macro Economic Calendar & Corporate Actions from /api/stocks/news-calendar', async () => {
    const res = await fetch(`${baseUrl}/api/stocks/news-calendar`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.success, true);
    assert.ok(Array.isArray(json.news) && json.news.length >= 1, 'news array must be populated');
    assert.ok(Array.isArray(json.earnings) && json.earnings.length >= 4, 'earnings calendar must be populated');
    assert.ok(Array.isArray(json.macroEvents) && json.macroEvents.length >= 5, 'macro calendar must be populated');
    assert.ok(Array.isArray(json.corporateActions?.dividends) && json.corporateActions.dividends.length >= 4, 'dividends list must be populated');
    assert.ok(Array.isArray(json.corporateActions?.ipos) && json.corporateActions.ipos.length >= 3, 'IPO watch must be populated');
    assert.ok(json.provenance?.news && json.provenance?.earnings && json.provenance?.macro && json.provenance?.corporateActions, 'provenance metadata must be attached');
  });

  it('serves live exchange market hours, 2026-2027 holiday schedule, and platform health from /api/health/status without leaking secrets', async () => {
    const res = await fetch(`${baseUrl}/api/health/status`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.success, true);
    assert.ok(['OPERATIONAL', 'DEGRADED'].includes(json.overallStatus));
    assert.ok(Array.isArray(json.exchanges) && json.exchanges.length >= 5, 'must report 5 global exchanges');
    assert.ok(json.exchanges.some((e) => e.id === 'US') && json.exchanges.some((e) => e.id === 'IN'), 'must include US and India exchanges');
    assert.ok(Array.isArray(json.services) && json.services.length >= 5, 'must report platform services');
    assert.ok(Array.isArray(json.upcomingHolidays) && json.upcomingHolidays.length >= 3, 'must include upcoming exchange holidays');
    const serialized = JSON.stringify(json);
    assert.equal(serialized.includes('JWT_SECRET') || serialized.includes('passwordHash'), false, 'public status must never leak secrets');
  });

  it('reserves cash for pending BUY orders, applies configurable brokerage/slippage execution fees, and serves real portfolio analytics & FIFO tax lots', async () => {
    const email = `pass23_${Date.now()}@auratrade.test`;
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.20.30.123' },
      body: JSON.stringify({ name: 'Quant Tester', email, password: 'Password123!' })
    }).then((r) => r.json());
    assert.equal(reg.success, true);
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${reg.token}`, 'X-Forwarded-For': '10.20.30.123' };

    // 1. Pending BUY order reserves cash so over-committing fails, and cancelling releases it
    const ord1 = await fetch(`${baseUrl}/api/portfolio/orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ symbol: 'AAPL', type: 'BUY', orderKind: 'LIMIT', shares: 6, targetPrice: 100, allowReserveBreach: true })
    }).then((r) => r.json());
    assert.equal(ord1.success, true);

    const portAfterOrd1 = await fetch(`${baseUrl}/api/portfolio`, { headers }).then((r) => r.json());
    assert.equal(portAfterOrd1.portfolio.reservedCash, 600, 'Pending BUY order must reserve $600');
    assert.equal(portAfterOrd1.portfolio.availableCash, 400, 'Available cash must drop to $400 while order is pending');

    // Second pending BUY for $500 must be rejected (only $400 free)
    const ord2 = await fetch(`${baseUrl}/api/portfolio/orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ symbol: 'MSFT', type: 'BUY', orderKind: 'LIMIT', shares: 5, targetPrice: 100, allowReserveBreach: true })
    });
    assert.equal(ord2.status, 400, 'Over-committed pending BUY must be rejected');

    // Cancel first order -> reserved cash returns to 0
    const cancelRes = await fetch(`${baseUrl}/api/portfolio/orders/${ord1.order.id}`, { method: 'DELETE', headers }).then((r) => r.json());
    assert.equal(cancelRes.success, true);

    // 2. Enable institutional execution settings ($1 flat + 2 bps + 2 bps slippage) and execute BUY + partial SELL
    const cfgRes = await fetch(`${baseUrl}/api/portfolio/execution-settings`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ preset: 'institutional' })
    }).then((r) => r.json());
    assert.equal(cfgRes.success, true);
    assert.equal(cfgRes.executionSettings.commissionFlatUsd, 1);
    assert.equal(cfgRes.executionSettings.slippageBps, 2);

    const buyRes = await fetch(`${baseUrl}/api/portfolio/trade`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ symbol: 'NVDA', type: 'BUY', shares: 1, orderKind: 'MARKET', allowReserveBreach: true })
    }).then((r) => r.json());
    assert.equal(buyRes.success, true);
    assert.ok(buyRes.trade.commissionUsd >= 1, 'Institutional BUY must record >= $1 commission');
    assert.equal(buyRes.trade.slippageBps, 2, 'Market BUY must record 2 bps slippage');

    const sellRes = await fetch(`${baseUrl}/api/portfolio/trade`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ symbol: 'NVDA', type: 'SELL', shares: 0.4, orderKind: 'MARKET' })
    }).then((r) => r.json());
    assert.equal(sellRes.success, true);
    assert.ok(sellRes.trade.commissionUsd >= 1, 'Institutional SELL must record >= $1 commission');

    // 3. Verify real server-side Risk, Attribution (Sector/Currency/Region) & FIFO Tax-Lot Analytics
    const anaRes = await fetch(`${baseUrl}/api/portfolio/analytics`, { headers });
    assert.equal(anaRes.status, 200);
    const ana = await anaRes.json();
    assert.equal(ana.success, true);
    assert.ok(typeof ana.analytics.riskMetrics.portfolioBeta === 'number' && ana.analytics.riskMetrics.portfolioBeta > 0);
    assert.ok(typeof ana.analytics.riskMetrics.sharpeRatio === 'number');
    assert.ok(typeof ana.analytics.riskMetrics.sortinoRatio === 'number');
    assert.ok(typeof ana.analytics.riskMetrics.hhiIndex === 'number' && ana.analytics.riskMetrics.hhiIndex > 0);
    assert.ok(Array.isArray(ana.analytics.attribution.sectors) && ana.analytics.attribution.sectors.length >= 1);
    assert.ok(Array.isArray(ana.analytics.attribution.currencies) && ana.analytics.attribution.currencies.length >= 1);
    assert.equal(ana.analytics.taxLots.closedLotsCount, 1, 'Partial SELL must create 1 closed FIFO STCG lot');
    assert.equal(ana.analytics.taxLots.openLotsCount, 1, 'Remaining 0.6 NVDA must remain as 1 open FIFO lot');
    assert.ok(ana.analytics.taxLots.totalFeesPaid >= 2, 'Total fees paid must accumulate both BUY and SELL commissions');
  });

  it('serves US & NSE F&O Options Chains with Black-Scholes Greeks, PCR, Max Pain, and honest provenance from /api/stocks/options-chain/:symbol', async () => {
    for (const sym of ['AAPL', 'NIFTY']) {
      const res = await fetch(`${baseUrl}/api/stocks/options-chain/${encodeURIComponent(sym)}?strikes=6`);
      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(json.success, true);
      assert.ok(json.spot > 0, `${sym} must include live spot price`);
      assert.ok(Array.isArray(json.expirations) && json.expirations.length >= 3, `${sym} must include upcoming expiries`);
      assert.ok(Array.isArray(json.chain) && json.chain.length >= 9, `${sym} must include symmetric strike rows`);
      assert.ok(json.analytics?.pcrOi > 0, `${sym} must compute positive PCR`);
      assert.ok(json.analytics?.maxPainStrike > 0, `${sym} must compute Max Pain strike`);
      assert.ok(json.analytics?.callWall?.strike > 0 && json.analytics?.putWall?.strike > 0, `${sym} must compute Call/Put Walls`);
      assert.ok(json.provenance?.badge && json.provenance?.source, `${sym} must attach honest provenance`);

      const atm = json.chain.find((r) => r.isAtm) || json.chain[Math.floor(json.chain.length / 2)];
      assert.ok(atm.call.delta > 0 && atm.call.delta <= 1, `${sym} Call delta must be in (0, 1]`);
      assert.ok(atm.put.delta < 0 && atm.put.delta >= -1, `${sym} Put delta must be in [-1, 0)`);
      assert.ok(atm.call.gamma >= 0 && atm.call.vega >= 0, `${sym} Gamma and Vega must be non-negative`);
    }
  });

  it('executes zero-lookahead historical strategy backtests via POST /api/stocks/backtest across EMA, RSI, and Donchian templates', async () => {
    for (const strategy of ['ema_crossover', 'rsi_mean_reversion', 'donchian_trend']) {
      const res = await fetch(`${baseUrl}/api/stocks/backtest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: 'AAPL',
          range: '1Y',
          strategy,
          initialCapital: 10000,
          stopLossPct: 5,
          takeProfitPct: 12,
          feeBps: 5
        })
      });
      assert.equal(res.status, 200, `${strategy} backtest must return 200`);
      const json = await res.json();
      assert.equal(json.success, true);
      assert.ok(json.barsAnalyzed >= 25, `${strategy} must analyze >= 25 bars`);
      assert.ok(Array.isArray(json.equityCurve) && json.equityCurve.length >= 20, `${strategy} must return equityCurve`);
      assert.ok(Number.isFinite(json.metrics.finalEquity) && json.metrics.finalEquity > 0);
      assert.ok(Number.isFinite(json.metrics.sharpeRatio));
      assert.ok(Number.isFinite(json.metrics.maxDrawdownPct) && json.metrics.maxDrawdownPct <= 0);
      assert.ok(Array.isArray(json.trades));
    }
  });

  it('supports opt-in Margin Account Mode, SHORT/COVER execution, collateral locking, and margin-disable guards', async () => {
    const email = `margin_short_${Date.now()}@example.com`;
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Margin Pro Trader', email, password: 'Password123!' })
    }).then((r) => r.json());
    assert.equal(reg.success, true);
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${reg.token}` };

    // 1. SHORT must be rejected in default Cash Account mode
    const blockedShort = await fetch(`${baseUrl}/api/portfolio/trade`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ symbol: 'AAPL', type: 'SHORT', shares: 1, orderKind: 'MARKET' })
    });
    assert.equal(blockedShort.status, 400, 'SHORT must reject when marginEnabled is false');

    // 2. Enable Margin 2x
    const mRes = await fetch(`${baseUrl}/api/portfolio/margin-settings`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ marginEnabled: true, marginLeverage: 2.0 })
    }).then((r) => r.json());
    assert.equal(mRes.success, true);
    assert.equal(mRes.marginEnabled, true);
    assert.equal(mRes.marginLeverage, 2);

    // 3. Execute SHORT 2 shares of AAPL (locks 50% collateral)
    const shortRes = await fetch(`${baseUrl}/api/portfolio/trade`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ symbol: 'AAPL', type: 'SHORT', shares: 2, orderKind: 'MARKET', allowReserveBreach: true })
    }).then((r) => r.json());
    assert.equal(shortRes.success, true, `SHORT should succeed: ${shortRes.error || ''}`);
    assert.equal(shortRes.trade.type, 'SHORT');

    const p1 = await fetch(`${baseUrl}/api/portfolio`, { headers }).then((r) => r.json());
    assert.equal(p1.portfolio.marginEnabled, true);
    assert.equal(p1.portfolio.shortPositions.length, 1);
    assert.equal(p1.portfolio.shortPositions[0].symbol, 'AAPL');
    assert.ok(p1.portfolio.marginUsed > 0, 'Margin collateral must be locked');
    assert.ok(p1.portfolio.shortExposureUsd > 0, 'Short exposure must be positive');
    assert.ok(p1.portfolio.maintenanceMarginRatio > 0, 'Maintenance ratio must be computed');

    // 4. Cannot disable margin while short positions remain open
    const disableBlocked = await fetch(`${baseUrl}/api/portfolio/margin-settings`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ marginEnabled: false })
    });
    assert.equal(disableBlocked.status, 400, 'Disabling margin with open shorts must reject');

    // 5. Execute COVER 2 shares of AAPL (releases collateral & records realized P&L)
    const coverRes = await fetch(`${baseUrl}/api/portfolio/trade`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ symbol: 'AAPL', type: 'COVER', shares: 2, orderKind: 'MARKET' })
    }).then((r) => r.json());
    assert.equal(coverRes.success, true);
    assert.equal(coverRes.trade.type, 'COVER');
    assert.ok(coverRes.trade.realizedPnL !== null && coverRes.trade.realizedPnL !== undefined);

    const p2 = await fetch(`${baseUrl}/api/portfolio`, { headers }).then((r) => r.json());
    assert.equal(p2.portfolio.shortPositions.length, 0, 'Covered short must be removed');
    assert.equal(p2.portfolio.marginUsed, 0, 'Collateral must be fully released');

    // 6. Disabling margin now succeeds cleanly
    const disableOk = await fetch(`${baseUrl}/api/portfolio/margin-settings`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ marginEnabled: false, marginLeverage: 1.0 })
    }).then((r) => r.json());
    assert.equal(disableOk.success, true);
    assert.equal(disableOk.marginEnabled, false);
  });

  it('persists target allocations, computes portfolio drift, and executes 1-click SELL-first/BUY-second rebalancing', async () => {
    const email = `rebal_${Date.now()}@example.com`;
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Rebalance Trader', email, password: 'Password123!' })
    }).then((r) => r.json());
    assert.equal(reg.success, true);
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${reg.token}` };

    // Reject targets summing > 100%
    const badTargets = await fetch(`${baseUrl}/api/portfolio/rebalance/targets`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ targets: { AAPL: 60, NVDA: 50 } })
    });
    assert.equal(badTargets.status, 400, 'Targets summing > 100% must reject');

    // Save 45% AAPL / 45% NVDA (10% implied cash)
    const saveRes = await fetch(`${baseUrl}/api/portfolio/rebalance/targets`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ targets: { AAPL: 45, NVDA: 45 } })
    }).then((r) => r.json());
    assert.equal(saveRes.success, true);
    assert.equal(saveRes.preview.impliedCashTargetPct, 10);
    assert.equal(saveRes.preview.actionableCount, 2);

    // Execute 1-click rebalance from 100% cash -> buys both AAPL & NVDA
    const exec1 = await fetch(`${baseUrl}/api/portfolio/rebalance/execute`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ allowReserveBreach: true })
    }).then((r) => r.json());
    assert.equal(exec1.success, true);
    assert.equal(exec1.executedOrders.length, 2, 'Should buy both AAPL and NVDA');
    assert.ok(exec1.preview.maxAbsDriftPct < 3.0, `Post-rebalance max drift should be < 3%, got ${exec1.preview.maxAbsDriftPct}%`);

    // Now shift target to 80% MSFT / 10% AAPL (forces SELL NVDA + SELL AAPL first, then BUY MSFT)
    const exec2 = await fetch(`${baseUrl}/api/portfolio/rebalance/execute`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ targets: { MSFT: 80, AAPL: 10 }, allowReserveBreach: true })
    }).then((r) => r.json());
    assert.equal(exec2.success, true);
    assert.ok(exec2.executedOrders.some((o) => o.type === 'SELL' && o.symbol === 'NVDA'), 'Must SELL removed NVDA first');
    assert.ok(exec2.executedOrders.some((o) => o.type === 'BUY' && o.symbol === 'MSFT'), 'Must BUY new MSFT target');
    assert.ok(exec2.preview.maxAbsDriftPct < 5.0, `Post-rotation drift should converge, got ${exec2.preview.maxAbsDriftPct}%`);
  });

  it('serves Interactive DCF, Reverse-DCF implied growth, sensitivity matrix, and 5-year financial statements via /api/stocks/valuation/:symbol', async () => {
    for (const sym of ['AAPL', 'RELIANCE.NS']) {
      const res = await fetch(`${baseUrl}/api/stocks/valuation/${encodeURIComponent(sym)}`);
      assert.equal(res.status, 200, `${sym} valuation must return 200`);
      const json = await res.json();
      assert.equal(json.success, true);
      assert.ok(json.spotPrice > 0, `${sym} spotPrice must be positive`);
      assert.ok(json.dcfSummary.intrinsicValuePerShare > 0, `${sym} DCF intrinsic value must be positive`);
      assert.ok(Number.isFinite(json.dcfSummary.impliedFcfGrowthPct), `${sym} Reverse-DCF implied growth must be finite`);
      assert.ok(Array.isArray(json.statements) && json.statements.length === 5, `${sym} must return 5 standardized annual statements`);
      assert.ok(json.statements[4].income.revenue > 0 && json.statements[4].cashFlow.freeCashFlow > 0);
      assert.ok(Array.isArray(json.sensitivity?.matrix) && json.sensitivity.matrix.length === 5);
      assert.ok(json.provenance?.badge && json.provenance?.source, `${sym} must include honest provenance`);
    }
  });

  it('supports recurring DCA/SIP schedules (create, pause, run-now, delete) and Dividend Reinvestment (DRIP) payouts', async () => {
    const email = `dca_drip_${Date.now()}@example.com`;
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'DCA DRIP Trader', email, password: 'Password123!' })
    }).then((r) => r.json());
    assert.equal(reg.success, true);
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${reg.token}` };

    // 1. Create a weekly $200 DCA/SIP plan for AAPL (pays real dividend yield)
    const created = await fetch(`${baseUrl}/api/portfolio/dca`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ symbol: 'AAPL', amountUsd: 200, frequency: 'WEEKLY' })
    }).then((r) => r.json());
    assert.equal(created.success, true);
    assert.equal(created.schedule.symbol, 'AAPL');
    assert.equal(created.schedule.frequency, 'WEEKLY');

    // 2. Execute run-now -> buys fractional AAPL shares & increments execution count
    const runRes = await fetch(`${baseUrl}/api/portfolio/dca/${created.schedule.id}/run-now`, {
      method: 'POST',
      headers
    }).then((r) => r.json());
    assert.equal(runRes.success, true, `DCA run-now should succeed: ${runRes.error || ''}`);
    assert.equal(runRes.schedule.executionsCount, 1);
    assert.ok(runRes.schedule.totalInvestedUsd > 0);
    assert.ok(runRes.trade.shares >= 0.0001);

    // 3. Pause & verify PATCH
    const paused = await fetch(`${baseUrl}/api/portfolio/dca/${created.schedule.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ active: false })
    }).then((r) => r.json());
    assert.equal(paused.success, true);
    assert.equal(paused.schedule.active, false);

    // 4. Enable DRIP auto-reinvestment & simulate quarterly dividend payout
    const dripOn = await fetch(`${baseUrl}/api/portfolio/drip-settings`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ dripEnabled: true })
    }).then((r) => r.json());
    assert.equal(dripOn.success, true);
    assert.equal(dripOn.dripEnabled, true);

    const beforeShares = (await fetch(`${baseUrl}/api/portfolio`, { headers }).then((r) => r.json()))
      .portfolio.holdings.find((h) => h.symbol === 'AAPL').shares;

    const dripPay = await fetch(`${baseUrl}/api/portfolio/drip/simulate-payout`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ reinvest: true, fallbackYieldPct: 2.0 })
    }).then((r) => r.json());
    assert.equal(dripPay.success, true);
    assert.equal(dripPay.reinvest, true);
    assert.ok(dripPay.totalPayoutUsd > 0);
    assert.equal(dripPay.payouts[0].mode, 'DRIP');

    const afterPort = await fetch(`${baseUrl}/api/portfolio`, { headers }).then((r) => r.json());
    const afterShares = afterPort.portfolio.holdings.find((h) => h.symbol === 'AAPL').shares;
    assert.ok(afterShares > beforeShares, 'DRIP payout must auto-reinvest into additional fractional AAPL shares');

    // 5. Delete DCA schedule cleanly
    const delRes = await fetch(`${baseUrl}/api/portfolio/dca/${created.schedule.id}`, {
      method: 'DELETE',
      headers
    }).then((r) => r.json());
    assert.equal(delRes.success, true);
  });
});
