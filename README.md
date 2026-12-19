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

[Platform Capabilities](#-platform-capabilities) • [Architecture](#dual-mode-architecture) • [Quick Start](#-quick-start) • [Testing](#-verification--testing) • [Deployment](#-production-deployment) • [API Reference](#-api-reference)

</div>

---

## Executive Summary

**AuraTrade** is a full-stack financial workstation combining live market discovery, multi-pane technical charting, options & derivatives modeling, fundamental valuation (DCF / Reverse-DCF), strategy backtesting, simulated cash & margin trading, bullion market analytics, and enterprise-grade security controls.

Unlike brittle single-mode clones, AuraTrade runs on a **Dual-Mode Real-Time Engine**:
- **Always-On Stateful Mode**: Persistent `Socket.IO` WebSocket gateway backed by Redis Pub/Sub (with zero-dependency in-memory fallback) and a background ingestion worker (`render.yaml` / `npm start`).
- **Serverless Mode**: Zero-config Vercel Functions (`api/index.js` + `vercel.json`) with high-frequency HTTP batch tick streaming (`/api/stocks/live-ticks`) and cron market evaluation.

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

Both deployments use the same React workstation and Express API. The difference is how quotes reach the browser.

![Both modes deliver quote batches over HTTP. An always-on server also pushes individual price updates through Socket.IO.](./docs/dual-mode-architecture.svg)

| Deployment | How quotes reach the workstation |
| --- | --- |
| **Always-on Node.js** · [Render](./render.yaml) | The [ingestion worker](./server/src/services/ingestionWorker.js) fetches quotes for active symbols. Socket.IO pushes `price-update` events to subscribers while HTTP polling continues. |
| **Serverless** · [Vercel](./api/index.js) | The browser polls [`GET /api/stocks/live-ticks`](./server/src/routes/stockRoutes.js) for default and subscribed symbols. Each request runs independently, without a persistent socket or background worker. |

[`SocketContext`](./client/src/context/SocketContext.jsx) requests the first batch immediately, then polls every **1.8 seconds**, skipping a poll if the previous request is still running. This keeps quotes updating if the socket disconnects.

**Production configuration.** The Render blueprint sets `VITE_SAME_ORIGIN_SOCKET=true`. For a separately hosted frontend, set `VITE_SOCKET_URL` to the always-on server's URL. Leave both variables unset for HTTP polling alone.

**Shared services.** Both modes use the same [Express middleware and routes](./server/src/server.js) for authentication, portfolios, watchlists, alerts and analytics. The [storage layer](./server/src/models/store.js) supports MongoDB and a local JSON fallback.

---

## Technology Stack

| Layer | Verified Implementation |
| :--- | :--- |
| **Frontend Core** | React `19.0.0`, Vite `6.0.3`, Lenis `1.3.26` |
| **UI & Visualization** | Custom FinTech CSS Design System (Obsidian/Gold Dark & Warm Ivory/Emerald Light), HTML5 Canvas Charts, SVG Payoff & Readiness Gauges, Lucide React `0.468.0` |
| **Client Exports & Data** | jsPDF `4.2.1` (PDF Account Statements, Trade Invoices & Bullion Receipts), Google Fonts (`Outfit`, `Plus Jakarta Sans`, `JetBrains Mono`) |
| **Backend & Serverless** | Node.js `20+`, Express `4.19.2`, Socket.IO `4.7.5`, Axios `1.7.2`, Vercel Node Runtime (`api/index.js`) |
| **Storage & Caching** | Mongoose `8.5.1` (MongoDB Atlas) with resilient atomic JSON store fallback; `ioredis` `5.4.1` with automatic in-memory fallback |
| **Security & Auth** | JWT (`jsonwebtoken`), `bcryptjs`, RFC-6238 TOTP 2FA, Sentinel IP Quarantine & Input Sanitization |

---

## Quick Start

### Prerequisites
- **Node.js** `>= 18.0.0` (Node `20` recommended, matching `render.yaml`)
- **npm** `>= 9.0.0`

### 1. Clone & Install Workspaces
```bash
git clone https://github.com/ImmanuvelStanley/Auratrade.git
cd Auratrade
npm install
```

### 2. Configure Environment (Optional for Local Development)
Create a root `.env` file if you want to connect external databases, licensed quote APIs, or email/AI providers (zero external credentials are required to run locally):

```env
PORT=5000
NODE_ENV=development
JWT_SECRET=replace_with_secure_random_secret

# Optional External Persistence & Caching
# MONGODB_URI=mongodb+srv://<user>:<password>@cluster.mongodb.net/auratrade
# REDIS_URL=redis://default:<password>@host:6379

# Optional Live Market & AI Keys
# FINNHUB_API_KEY=...
# ALPHA_VANTAGE_KEY=...
# GEMINI_API_KEY=...
```

### 3. Run Local Workstation
```bash
# Starts Express + Socket.IO API (:5000) and Vite Client (:5173) concurrently
npm run dev
```

| Service | Local URL |
| :--- | :--- |
| **Web Workstation** | `http://localhost:5173` |
| **API & WebSocket Server** | `http://localhost:5000` |
| **Health Telemetry** | `http://localhost:5000/api/health` |

---

## Verification & Testing

AuraTrade includes a pre-build syntax/import checker plus unit, API integration smoke, and headless Chromium E2E test suites:

```bash
# Verify client & server builds (runs scripts/verify-build.mjs + Vite + dist sync)
npm run build

# Run individual verification suites
npm run test:unit     # Production & security unit checks
npm run test:api      # Express API, Auth, Margin, DCA/DRIP, Options & Webhook smoke suite
npm run test:e2e      # Headless Chromium UI E2E (Desktop, Authed Terminal, Webhooks, Mobile 390px)

# Full CI gate (build + unit + api + e2e)
npm run test:ci
```

---

## Production Deployment

### Option A: Single-Service Always-On Blueprint on Render (`render.yaml`)
Best for persistent `Socket.IO` WebSocket streaming and continuous background polling:
1. Provision a **MongoDB Atlas** cluster (and optionally **Upstash Redis** for multi-instance cache/PubSub).
2. In the [Render Dashboard](https://dashboard.render.com), choose **New + → Blueprint** and select this repository (`render.yaml` is pre-configured with `npm install --include=dev && npm run build` and `npm start`).
3. Populate `MONGODB_URI`, `CLIENT_URL`, and optional `FINNHUB_API_KEY`, `ALPHA_VANTAGE_KEY`, `GEMINI_API_KEY`, `REDIS_URL`, and `SMTP_*` variables. Render auto-generates `JWT_SECRET`, sets `VITE_SAME_ORIGIN_SOCKET=true`, and health-checks `/api/health`.

### Option B: Vercel Full-Stack or Frontend SPA (`vercel.json`)
`vercel.json` is configured with `outputDirectory: "dist"`, `/api/*` + `/socket.io` routing to [`api/index.js`](./api/index.js), SPA rewrites, and a daily market evaluation cron (`/api/cron/evaluate-markets`). Import the repository in [Vercel](https://vercel.com/new) and deploy cleanly out of the box—or point `VITE_API_URL` / `VITE_SOCKET_URL` at your Render service if split-hosting.

---

## API Reference

<details>
<summary><strong>Market Data, Valuation, Options &amp; Backtesting Endpoints</strong></summary>

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Server health, uptime, storage mode & worker telemetry |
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
│       ├── socket/                    # Socket.IO room broadcast & micro-tick dispatcher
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
