<div align="center">

<img src="./docs/auratrade-banner.svg" alt="AuraTrade — Institutional Financial Workstation" width="100%" />

<br />
<br />

[![React](https://img.shields.io/badge/React-19.0-0b121c?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6.0-0b121c?style=for-the-badge&logo=vite&logoColor=646CFF)](https://vitejs.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-0b121c?style=for-the-badge&logo=node.js&logoColor=10B981)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4.19-0b121c?style=for-the-badge&logo=express&logoColor=efc66d)](https://expressjs.com/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-4.7-0b121c?style=for-the-badge&logo=socket.io&logoColor=white)](https://socket.io/)
[![Render](https://img.shields.io/badge/Render-Blueprint-0b121c?style=for-the-badge&logo=render&logoColor=46E3B7)](./render.yaml)
[![Vercel](https://img.shields.io/badge/Vercel-Ready-0b121c?style=for-the-badge&logo=vercel&logoColor=white)](./vercel.json)

### Institutional-Grade Market Intelligence, Quantitative Analytics & Simulated Execution Terminal

*Real-time multi-market streaming across **424+ curated global assets** + on-demand worldwide ticker ingestion — built with **Obsidian & Bullion Gold** (Dark) and **Warm Ivory & Emerald** (Light) themes.*

[Platform Capabilities](#platform-capabilities) • [Architecture](#dual-mode-architecture) • [Quick Start](#quick-start) • [Testing](#verification--testing) • [Deployment](#production-deployment) • [API Reference](#api-reference)

</div>

---

## Executive Summary

**AuraTrade** is a full-stack financial workstation combining live market discovery, multi-pane technical charting, options & derivatives modeling, fundamental valuation (DCF / Reverse-DCF), strategy backtesting, simulated cash & margin trading, bullion market analytics, and enterprise-grade security controls.

AuraTrade supports two deployment modes. Both use HTTP polling for quotes. An always-on Node.js server also runs a background worker and pushes Socket.IO events. A serverless deployment uses on-demand requests and scheduled checks.

See the [system map](#system-map) for the responsibilities of each component or follow the [deployment flow](#production-deployment) from local development to a running service.

---

## Platform Capabilities

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🌐 Global Market Screener &amp; Live Discovery</h3>
      <ul>
        <li><strong>424+ Curated Assets</strong> across US equities, NSE India leaders (Nifty 50 &amp; Nifty Next 50), European/Asian/LatAm blue chips, index ETFs, crypto, and bullion.</li>
        <li><strong>Live Global Ticker Ingestion</strong> via <code>+ Add Asset</code> (searches worldwide exchanges &amp; ingests any ticker permanently into live charts, DCF, options &amp; paper trading).</li>
        <li><strong>Custom Formula Screener</strong> (<code>ROE &gt; 18 AND PE &lt; 30</code>), multi-factor filters, Valuation vs. Upside scatter matrix, CSV/JSON/Print export, and side-by-side 4-asset comparison.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>📈 Pro Charting &amp; Strategy Backtester</h3>
      <ul>
        <li><strong>60fps Canvas Charting</strong> with Area, Solid/Hollow Candles, Heikin-Ashi, log scale, zoom/pan, Trendline/H-Line/Fibonacci/Measure/R:R drawings, and PNG snapshots.</li>
        <li><strong>Technical Overlays &amp; Sub-Panes</strong>: EMA 20/50, Bollinger Bands, VWAP, Supertrend, Volume, RSI (14), MACD, and ATR (14).</li>
        <li><strong>Synchronized 1×2 / 2×2 Split Workspace</strong> with cross-chart crosshair locking and live pairwise Pearson correlation (<code>r</code>).</li>
        <li><strong>Zero-Lookahead Backtester &amp; Replay</strong> across SMA Cross, EMA Momentum, RSI Mean Reversion, MACD, and Bollinger strategies with bar-by-bar replay.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>💼 Paper Trading, Margin, Rebalancer &amp; SIP</h3>
      <ul>
        <li><strong>Instant Cash &amp; Opt-In Margin (2×–4×)</strong> supporting <code>BUY</code>, <code>SELL</code>, <code>SHORT</code>, <code>COVER</code>, Market/Limit/Stop orders, and collateral / maintenance ratio tracking.</li>
        <li><strong>Multi-Factor Risk Attribution</strong>: Sharpe, Sortino, Weighted Beta, Annualized Volatility, Max Drawdown, HHI Concentration, FIFO STCG/LTCG tax lots, and PDF statements.</li>
        <li><strong>Target-Allocation Rebalancer</strong> with 1-click SELL-first / BUY-second execution &amp; slippage/commission presets.</li>
        <li><strong>Automated DCA / SIP &amp; DRIP</strong> recurring investment plans and dividend reinvestment.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>⛓️ Options Chain, DCF &amp; Precious Metals</h3>
      <ul>
        <li><strong>US &amp; NSE F&amp;O Options Chain</strong> with Black-Scholes Greeks (Δ, Γ, Θ, ν), Put-Call Ratio, Max Pain strike, OI walls, and interactive expiry payoff simulator.</li>
        <li><strong>Deep Company Record &amp; DCF Modeler</strong>: Interactive WACC / terminal-growth sensitivity matrix, Reverse-DCF implied growth solver, and 5-year financial statements.</li>
        <li><strong>Gold &amp; Silver Bullion Desk</strong>: Live XAU/USD, XAG/USD, MCX Gold/Silver benchmarks, city-by-city spreads across <strong>57 Indian bullion hubs</strong>, and PDF bullion invoices.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🔔 Watchlists, Alerts &amp; Trader Cockpit</h3>
      <ul>
        <li><strong>Multi-List Watchlist &amp; Alerts Radar</strong> with dual split view, drag/button reordering, and cooldown-protected server price triggers.</li>
        <li><strong>Executive Trader Profile Cockpit</strong> featuring an interactive <strong>Account Readiness Ring Gauge</strong>, 11-currency valuation converter, Safe Zone reserve guard, and auto-detected regional Trade Hub.</li>
        <li><strong>Regulatory KYC &amp; AML Workflow</strong> with auto-balancing Gold/Silver/Cash target mix sliders, numbered KYC verification steps, document previews, and <code>Save Draft</code>.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🛡️ Sentinel Security, 2FA &amp; Compliance</h3>
      <ul>
        <li><strong>TOTP 2FA (RFC-6238)</strong> authenticator enrollment, active session management, and per-device revocation.</li>
        <li><strong>Enterprise Sentinel Firewall</strong> with real-time threat probing detection (SQLi, NoSQLi, XSS, path traversal) and automatic IP quarantine.</li>
        <li><strong>DPDP / GDPR Data Rights</strong>: Portable full-account JSON archive export (<code>/api/auth/me/export</code>) and irreversible self-service account erasure.</li>
        <li><strong>Zero-Click Demo Feed Bridge</strong> supporting Yahoo Finance, Finnhub, Alpha Vantage, Quant Simulator, and signed HTTP webhook ingestion.</li>
      </ul>
    </td>
  </tr>
</table>

---

## Dual-Mode Architecture

AuraTrade has two npm workspaces. [`client/`](./client/package.json) builds the React app that runs in the browser. [`server/`](./server/package.json) contains one Node.js application with Express routes and shared services. You can run that application continuously on Render or load the same Express app in a Vercel Function.

[System map](#system-map) · [Feature guide](#feature-guide) · [Quote delivery](#quote-delivery) · [Paper order walkthrough](#paper-order-walkthrough) · [Local setup](#quick-start) · [Build and tests](#verification--testing) · [Deployment](#production-deployment)

### System map

![React communicates with Express and, on an always-on host, Socket.IO. The Node.js modules use external feeds, a quote cache and an account store.](./docs/system-architecture.svg)

The boxes group responsibilities within the application. The charting, portfolio and analytics features share the same backend. You do not deploy each module as a separate service.

### Feature guide

| Area | What runs there | Where to start reading |
| --- | --- | --- |
| Browser startup | React DOM mounts the app inside an error boundary. Theme, auth and socket providers share the colour scheme, signed-in user and quote subscriptions across screens. | [main.jsx](./client/src/main.jsx) · [Contexts](./client/src/context) |
| Navigation and layout | The app loads desks on demand. Custom CSS handles layout and themes, Lucide supplies icons, and the production service worker caches the app shell while leaving API and socket traffic alone. | [App.jsx](./client/src/App.jsx) · [CSS](./client/src/index.css) · [Service worker](./client/public/sw.js) |
| Discovery and charts | The screener and search use the stock API. The chart requests historical candles, calculates indicators such as EMA and VWAP in the browser, and draws them on Canvas. | [Screener](./client/src/components/AllCompaniesMarket.jsx) · [Chart](./client/src/components/StockChart.jsx) · [Indicators](./client/src/utils/chartIndicators.js) |
| API and access checks | Express applies request logging, response headers, IP checks, CORS, body parsing and rate limits. Protected routes also verify a bearer token and resolve the user. | [Server entry](./server/src/server.js) · [HTTP middleware](./server/src/middleware/securityMiddleware.js) · [Token checks](./server/src/middleware/authMiddleware.js) |
| Accounts | The auth routes handle registration, login, email codes, social login and optional authenticator codes. The store uses bcryptjs for passwords and the API issues JSON Web Tokens (JWTs). | [Auth routes](./server/src/routes/authRoutes.js) · [AuthContext](./client/src/context/AuthContext.jsx) · [TOTP](./server/src/utils/totp.js) |
| Market feeds | The feed manager selects sources by symbol, exchange and configuration. Sources include Yahoo Finance, Finnhub, Twelve Data, Alpha Vantage and incoming webhook ticks. Provider limits and cooldowns control retries. | [Feed manager](./server/src/services/marketFeedManager.js) · [Provider guard](./server/src/services/providers/providerGuard.js) · [Webhooks](./server/src/routes/marketFeedRoutes.js) |
| Market desks | Stock routes serve global indices, NSE India, precious metals, company information and the news calendar. The UI requests each dataset separately. | [Stock routes](./server/src/routes/stockRoutes.js) · [Bullion](./server/src/services/bullionService.js) · [News calendar](./server/src/services/newsCalendarService.js) |
| Research and modelling | The backtester replays candles one bar at a time. Valuation estimates discounted cash flow (DCF) and implied growth. The options service can model a chain using Black–Scholes. | [Backtester](./server/src/services/backtestService.js) · [Valuation](./server/src/services/valuationService.js) · [Options](./server/src/services/optionsChainService.js) |
| Predictions and AI | The prediction service computes signals. The assistant can answer locally or send a question to `POST /api/ai/chat`, where the advisor can call Gemini when configured. | [Predictions](./server/src/services/predictionService.js) · [Assistant](./client/src/components/AIAssistant.jsx) · [Advisor](./server/src/services/aiAdvisorService.js) |
| Paper portfolio | Portfolio routes handle simulated orders, margin settings, rebalancing, recurring purchases and dividend reinvestment. The browser uses jsPDF to produce statements. | [Portfolio routes](./server/src/routes/portfolioRoutes.js) · [Analytics](./server/src/services/portfolioAnalyticsService.js) · [PDF export](./client/src/utils/statementPdfGenerator.js) |
| Watchlists and alerts | Watchlists store named symbol lists. The alert engine checks quote conditions and pending orders, records notifications and can send events to a user's socket room or email via Nodemailer. | [Watchlists](./server/src/routes/watchlistRoutes.js) · [Alert engine](./server/src/services/alertEngine.js) · [Notifications](./server/src/services/notificationService.js) |

#### Where data lives

| Data | Storage | Lifetime |
| --- | --- | --- |
| User accounts, portfolios, watchlists, alerts and notifications | [Mongoose schemas](./server/src/models/schemas.js) and the [store](./server/src/models/store.js) use MongoDB with `MONGODB_URI`. | Use MongoDB to keep records across restarts and deployments. |
| Local development records | Without MongoDB, development can use `server/data.json`. The function runtime uses `/tmp` for temporary files. | Local files stay on that machine. Function temporary files can disappear between invocations. |
| Recent quotes and active symbols | [Cache service](./server/src/services/cacheService.js) uses Redis through ioredis or falls back to process memory. Pub/Sub distributes price events. | In-memory data belongs to one running process. The default quote cache lifetime is four seconds. |
| Browser session and preferences | [AuthContext](./client/src/context/AuthContext.jsx) and [workstation preferences](./client/src/utils/workstationPrefs.js) use local storage. | These values belong to the current browser and site origin. |

### Quote delivery

![Both modes deliver quote batches over HTTP. An always-on server also pushes individual price updates through Socket.IO.](./docs/dual-mode-architecture.svg)

1. **Both modes** start with an immediate request to [`GET /api/stocks/live-ticks`](./server/src/routes/stockRoutes.js). The [market data service](./server/src/services/marketDataService.js) combines default symbols with the requested subscriptions. [SocketContext](./client/src/context/SocketContext.jsx) polls every 1.8 seconds and skips an interval if the previous request is still running.
2. **Always-on Node.js** also runs the [ingestion worker](./server/src/services/ingestionWorker.js). Every three seconds by default it fetches active symbols, caches quotes, emits `price-update` events and calls the alert engine. The [socket manager](./server/src/socket/socketManager.js) groups subscribers by symbol. Polling continues while the socket is connected.
3. **Serverless Vercel** loads Express through [api/index.js](./api/index.js). There is no continuous worker. Portfolio and alert reads can trigger checks for the current user, and the scheduled endpoint evaluates markets separately.

> **How to interpret prices.** The browser generates small price changes between responses and can serve [local fallback data](./client/src/services/clientFallbackData.js) after a network failure or a non-JSON API response. A moving chart alone cannot confirm that an exchange feed is live. Check the quote source and the backend health endpoints.

### Paper order walkthrough

Suppose a signed-in user buys two shares of AAPL in the simulator.

1. [TradeModal](./client/src/components/TradeModal.jsx) sends the symbol, side and quantity to `POST /api/portfolio/trade` for a market order. The browser includes the user's bearer token.
2. [Auth middleware](./server/src/middleware/authMiddleware.js) verifies the token. The [portfolio route](./server/src/routes/portfolioRoutes.js) validates the quantity, obtains a server-side quote and converts the price to USD when needed.
3. The [store](./server/src/models/store.js) applies the simulated trade to cash, holdings and transaction history. The completion callback in [App.jsx](./client/src/App.jsx) reloads the portfolio.
4. For a standing trigger order, the form uses `POST /api/portfolio/orders` instead. The store queues it, and the [alert engine](./server/src/services/alertEngine.js) evaluates the trigger against later quotes. No order goes to a broker.

---

## Technology Stack

| Area | Tools used | Responsibility |
| --- | --- | --- |
| Development | Git, Node.js, npm workspaces, concurrently, nodemon | Install both workspaces, run the client and server together and restart the API on edits. |
| Browser | React 19, React DOM, Vite 6, CSS, Lucide React, Canvas, SVG, jsPDF | Build the workstation, render charts and export reports. |
| Networking | Fetch, Express 4, Socket.IO 4, Axios | Send browser requests, handle HTTP routes, push events and call external services. |
| Identity | bcryptjs, jsonwebtoken, OAuth verification, TOTP | Check passwords, issue and verify tokens, and support additional sign-in methods. |
| Storage | MongoDB, Mongoose, Redis, ioredis, local JSON | Store account records, cache quotes and publish updates. |
| Build and release | esbuild, Vite, Node test runner, headless Chromium, GitHub Actions, Render or Vercel | Check source files, bundle the frontend, test workflows and host the application. |

See the [root](./package.json), [client](./client/package.json) and [server](./server/package.json) manifests for dependency ranges and the [root lockfile](./package-lock.json) for resolved versions.

---

## Quick Start

### 1. Install and run locally

Install Git and Node.js with npm. Node 22 matches the CI workflow. Run these commands from a terminal.

```bash
git clone https://github.com/ImmanuvelStanley/Auratrade.git
cd Auratrade
npm ci
npm run dev
```

The [root scripts](./package.json) start two processes with `concurrently`. Vite serves the browser app at [localhost:5173](http://localhost:5173). Nodemon runs the API at [localhost:5000](http://localhost:5000/api/health). The [Vite proxy](./client/vite.config.js) forwards `/api` and `/socket.io` to port 5000. The development socket client can also connect directly to that port.

### 2. Choose local settings

For a first run, development defaults support a file store, in-memory caching and simulated quotes. Add configuration when you want to test specific integrations.

| Command or environment | Where settings come from |
| --- | --- |
| `npm run dev` | The server runs from `server/`, so dotenv reads `server/.env`. See [server/.env.example](./server/.env.example). |
| Vite development or build | Use `client/.env.local` or build environment variables. See [client/.env.example](./client/.env.example). |
| `npm start` from the repository root | The Node process reads the root `.env` and inherited environment variables. |
| Hosted production | Set server variables in the hosting dashboard. Set public `VITE_*` values before building the client. |

Keep database credentials, signing secrets and provider keys on the server. Vite embeds public client settings in the browser bundle.

### 3. Check the first run

Open [the health endpoint](http://localhost:5000/api/health) and look for `status: "online"`. Open the workstation, search for AAPL and select a chart. In the browser's Network panel, look for JSON responses from `/api/stocks/history/AAPL` and `/api/stocks/live-ticks`.

---

## Verification & Testing

### What the build produces

1. The [prebuild script](./scripts/verify-build.mjs) uses esbuild to check client syntax and verifies relative import paths and filename case across the client, server and function entry point.
2. [Vite](./client/vite.config.js) bundles the React app into `client/dist/`. React, PDF generation, icons and Socket.IO have separate vendor bundles.
3. The root build copies `client/dist/` to `dist/`. Vercel serves the root copy. Express looks for `server/dist/` first and then `client/dist/`. The backend runs directly from JavaScript source.

| Command | What it checks |
| --- | --- |
| `npm run build` | Source checks, production client bundle and output copy |
| `npm run test:unit` | [Unit tests](./tests/unit.production.test.mjs) for configuration, provider behaviour and application logic |
| `npm run test:api` | [API smoke tests](./tests/api.smoke.test.mjs) for HTTP routes, accounts, paper trading and webhooks |
| `npm run test:e2e` | [Browser tests](./tests/ui.e2e.test.mjs) for desktop, signed-in and 390 px mobile views |
| `npm run test:ci` | Build and run all three suites locally |

The [GitHub Actions workflow](./.github/workflows/ci.yml) runs on pushes to `main` and pull requests targeting `main`. It uses Ubuntu, Node 22 and `npm ci`. Its final step runs `node tests/ui.e2e.test.mjs --require-browser` so a missing browser fails the check. The local E2E command can skip that test if no compatible browser is available.

To preview the built app, stop the development servers, run `npm run build`, then run `npm start`. Open [localhost:5000](http://localhost:5000). Set `VITE_SAME_ORIGIN_SOCKET=true` before the build to preview the Render socket configuration.

---

## Production Deployment

![Local workspaces feed the GitHub repository. GitHub Actions tests changes. Render or Vercel builds the app separately, followed by health and user-flow checks.](./docs/deployment-flow.svg)

GitHub Actions runs the checks. Each connected hosting platform builds from the repository using its own configuration. The workflow contains no deployment step.

### 1. Choose a hosting model

| Decision | Always-on Render | Serverless Vercel |
| --- | --- | --- |
| Best fit | Persistent subscriptions and continuous quote processing | A static frontend and request-based API |
| Entry point | [server/src/server.js](./server/src/server.js) starts a listener and worker. | [api/index.js](./api/index.js) exports Express for each request. |
| Browser updates | Socket.IO events plus HTTP polling | HTTP polling alone by default |
| Alert and order checks | The ingestion worker evaluates each processed quote. | On-demand checks plus a daily scheduled evaluation. Triggers can be missed between checks. |
| Hosting configuration | [render.yaml](./render.yaml) | [vercel.json](./vercel.json) |

### 2. Configure the environment

| Purpose | Settings and use |
| --- | --- |
| Production API | Use `NODE_ENV=production`, a private `JWT_SECRET` of at least 32 characters, `MONGODB_URI` for persistent storage and `CLIENT_URL` for the browser origin. The [startup validator](./server/src/config/index.js) runs when Node starts the server directly. |
| Cache and worker | `REDIS_URL` enables Redis. Render sets `POLL_INTERVAL_MS=3000`, `CACHE_TTL_SEC=4` and `FEED_STALE_AFTER_SEC=60`. |
| Data sources | Configure the providers you use with `FINNHUB_API_KEY`, `TWELVEDATA_API_KEY`, `ALPHA_VANTAGE_KEY` or `MARKET_WEBHOOK_SECRET`. |
| Email and AI | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM` configure Nodemailer. `GEMINI_API_KEY` enables the server's Gemini integration. |
| Social sign-in | The server reads `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `APPLE_CLIENT_ID` for the corresponding sign-in flows. |
| Scheduled evaluation | Set `CRON_SECRET` on Vercel. The production handler rejects scheduled requests without a matching secret. |

### 3. Deploy from the repository root

**Render**

1. Connect the repository as a Blueprint in [Render](https://dashboard.render.com). Review the configured Starter plan, Singapore region and Node 20 runtime.
2. Supply the environment values marked `sync: false` for the integrations you use. The blueprint generates `JWT_SECRET` and sets `VITE_SAME_ORIGIN_SOCKET=true`.
3. Render runs `npm install --include=dev && npm run build`, then `npm start`. One Node process serves the built UI, Express routes, Socket.IO and the ingestion worker. Render checks `/api/health`.

**Vercel**

1. [Import the repository](https://vercel.com/new) with the project root set to the repository root. Configure the server and cron variables above. For an entirely serverless deployment, leave `VITE_SOCKET_URL` and `VITE_SAME_ORIGIN_SOCKET` unset.
2. The root configuration installs dependencies, runs `npm run build`, publishes `dist/` and rewrites `/api/*` to `api/index.js`. The function has a configured maximum duration of 30 seconds.
3. The schedule `0 14 * * *` calls `/api/cron/evaluate-markets` daily at **14:00 UTC (7:30 pm IST)**. The evaluator checks active alerts, pending orders and due recurring purchases.

**Split hosting.** To serve the frontend on Vercel and run the API on Render, set `VITE_API_URL` and `VITE_SOCKET_URL` to the Render origin before building the frontend. Include the frontend origin in Render's `CLIENT_URL`. The scheduled function in the root Vercel configuration still runs on Vercel, so review its database and schedule before using both hosts together.

### 4. Verify the deployed application

Open the following paths on the API host. With split hosting, use the Render origin for these checks.

| Check | Expected result |
| --- | --- |
| `GET /api/health` | `status` is `online`. Render reports `runtime: "server"` and `pollerActive: true`. Vercel reports `runtime: "serverless"` and `pollerActive: false`. |
| `GET /api/health/ready` | HTTP 200 means readiness checks passed. For HTTP 503 inspect the store, cache and worker checks. Serverless mode skips the continuously running worker requirement. |
| `GET /api/health/status` | Review component status and the configured data sources. For an always-on worker, also check `checks.realtime.lastRealTickAt` in the readiness response. |
| `GET /api/stocks/live-ticks?symbols=AAPL` | The API returns JSON with a `ticks` object containing AAPL. Verify the response comes from the intended API host. |
| Browser and persistence | Open a chart, sign in with a test account, save a watchlist and reload it. In always-on mode, check the Socket.IO connection as well as the polling requests. |

---

## API Reference

<details>
<summary><strong>Market Data, Valuation, Options &amp; Backtesting Endpoints</strong></summary>

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Liveness, uptime, runtime and worker state |
| `GET` | `/api/stocks/all-markets` | All 424+ assets (plus custom additions) with filters & ranking |
| `GET` | `/api/stocks/search?q=...` | Fast symbol/company search with live fallback |
| `GET` | `/api/stocks/global-lookup?q=...` | Search worldwide exchanges via Yahoo Finance + local catalog |
| `POST` | `/api/stocks/catalog/add` | Permanently ingest & persist any live global ticker into catalog |
| `GET` | `/api/stocks/quote/:symbol` | Single-asset live quote |
| `POST` | `/api/stocks/batch-quotes` | High-speed batch quote hydration |
| `GET` | `/api/stocks/live-ticks?symbols=...` | Low-latency batch tick streamer for serverless & polling clients |
| `GET` | `/api/stocks/history/:symbol` | Historical OHLC candles (`1D`, `1W`, `1M`, `1Y`, `5Y`, `10Y` + intraday intervals) |
| `GET` | `/api/stocks/indices` | Global market pulse ticker ribbon |
| `GET` | `/api/stocks/global-indices` | Americas, Europe & APAC indices desk with live exchange session clocks |
| `GET` | `/api/stocks/nse-india` | NSE portal (NIFTY 50, Bank Nifty, advances/declines, FII/DII & sectorals) |
| `GET` | `/api/stocks/precious-metals` | Live spot Gold/Silver, MCX rates & 57 Indian bullion hubs |
| `GET` | `/api/stocks/company-intel/:symbol` | Deep company fundamentals, analysts & contextual news |
| `GET` | `/api/stocks/valuation/:symbol` | Interactive DCF / Reverse-DCF & 5-year financial statements |
| `GET` | `/api/stocks/options-chain/:symbol` | US & NSE F&O chain with Black-Scholes Greeks, PCR & Max Pain |
| `POST` | `/api/stocks/backtest` | Zero-lookahead quantitative strategy backtester |
| `GET` | `/api/stocks/prediction/:symbol` | Multi-factor forecast & technical signals |
| `GET` | `/api/stocks/auto-predictor` | Return/risk-matched asset scanner |

</details>

<details>
<summary><strong>Portfolio, Trading, Auth, Watchlists, Alerts &amp; Feed Endpoints</strong></summary>

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/auth/register` • `/api/auth/login` | Account creation, JWT authentication & OTP/OAuth flows |
| `POST` | `/api/auth/2fa/setup` • `/verify-setup` • `/toggle` | RFC-6238 TOTP two-factor authentication management |
| `GET` / `DELETE` | `/api/auth/me/export` • `/api/auth/me` | DPDP/GDPR JSON data archive export & irreversible account deletion |
| `GET` / `POST` | `/api/portfolio` • `/api/portfolio/trade` | Holdings, equity, cash & `BUY`/`SELL`/`SHORT`/`COVER` execution |
| `POST` | `/api/portfolio/deposit` • `/api/portfolio/withdraw` | Simulated account cash funding & payout transfers |
| `PATCH` | `/api/portfolio/execution-settings` • `/margin-settings` | Commission/slippage simulation presets & opt-in `2×–4×` margin toggle |
| `GET` / `PUT` / `POST` | `/api/portfolio/rebalance/preview` • `/targets` • `/execute` | Portfolio target allocation drift preview & 1-click trade executor |
| `GET` / `POST` / `DELETE` | `/api/portfolio/dca` • `/api/portfolio/drip-settings` | Recurring SIP schedules (`run-now` / pause / delete) & DRIP settings |
| `GET` / `POST` / `PATCH` | `/api/watchlist` • `/lists` • `/switch` • `/reorder` | Multi-list watchlist state, sorting & sync |
| `GET` / `POST` / `DELETE` | `/api/alerts` • `/api/alerts/notifications` | Price/condition trigger rules & alert inbox |
| `GET` / `POST` | `/api/market-feed/status` • `/config` • `/webhook` | Data source cascade control & signed HTTP webhook tick ingestion |
| `GET` / `POST` | `/api/security/status` • `/events` • `/unban` | Sentinel security shield telemetry & firewall controls |

</details>

---

## Repository Structure

```text
Auratrade/
├── api/
│   └── index.js                       # Vercel Serverless API entrypoint
├── client/                            # React 19 + Vite 6 Workstation UI
│   ├── public/                        # PWA manifest, service worker, icons, robots.txt
│   └── src/
│       ├── components/                # Desks, Charts, Modals, ModernSelect, UserProfile, etc.
│       ├── context/                   # AuthContext, SocketContext, ThemeContext
│       ├── data/                      # Pre-seeded fast-render global indices & screener defaults
│       ├── services/                  # Client quote fallback & candle synthesis
│       ├── utils/                     # DCF/record helpers, PDF statements, audio, prefs
│       ├── App.jsx                    # Workspace shell, keep-alive routing & global search
│       └── index.css                  # Institutional Obsidian/Gold & Ivory/Emerald CSS system
├── docs/
│   ├── system-architecture.svg        # Browser, server modules and data stores
│   ├── deployment-flow.svg            # Development, CI and hosting options
│   ├── dual-mode-architecture.svg     # Quote delivery in both deployment modes
│   └── auratrade-banner.svg           # Custom AuraTrade vector hero banner
├── scripts/
│   └── verify-build.mjs               # Pre-build ESBuild syntax & import integrity verifier
├── server/                            # Node.js + Express + Socket.IO Core
│   └── src/
│       ├── config/                    # Environment config & bootstrap defaults
│       ├── middleware/                # JWT auth, Sentinel firewall & threat detection
│       ├── models/                    # Mongoose schemas & atomic JSON store adapter
│       ├── routes/                    # stocks, portfolio, auth, alerts, watchlist, ai, security, feed
│       ├── services/                  # 424+ catalog + expansion, backtester, valuation, options, bullion
│       ├── socket/                    # Symbol subscriptions and Socket.IO broadcasts
│       └── server.js                  # Express + HTTP + Socket.IO server entrypoint
├── tests/
│   ├── unit.production.test.mjs       # Core unit & security regression tests
│   ├── api.smoke.test.mjs             # Full REST API & trading flow smoke suite
│   └── ui.e2e.test.mjs                # Headless Chromium desktop, authed & mobile 390px E2E
├── render.yaml                        # Render Blueprint configuration
├── vercel.json                        # Vercel build, headers, rewrites & cron config
└── package.json                       # Root monorepo scripts & shared runtime dependencies
```

---

## License

Released under the **MIT License**. Note: AuraTrade is a market analysis and **simulated paper trading** platform — no real-money brokerage execution takes place.

<div align="center">
  <br />
  <a href="https://github.com/ImmanuvelStanley/Auratrade"><strong> Star AuraTrade on GitHub</strong></a>
</div>
