const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const store = require('../models/store');
const marketDataService = require('../services/marketDataService');
const alertEngine = require('../services/alertEngine');
const { computePortfolioAnalytics } = require('../services/portfolioAnalyticsService');
const { normalizeCurrency, getFxRateToUsd, getCurrencyPrefix } = require('../utils/fxRates');
const { requireAuth, optionalAuth } = require('../middleware/authMiddleware');

// Get portfolio overview with live valuations & P&L (supports guest/demo paper trading)
router.get('/', optionalAuth, async (req, res) => {
  try {
    if (!req.user) {
      // Guest user: return empty read-only portfolio shell
      return res.json({
        success: true,
        userId: null,
        guest: true,
        portfolio: {
          cashBalance: 0,
          reservedCash: 0,
          availableCash: 0,
          realizedPnL: 0,
          totalFeesPaid: 0,
          executionSettings: { preset: 'zero_fee', commissionFlatUsd: 0, commissionBps: 0, slippageBps: 0 },
          marginEnabled: false,
          marginLeverage: 2.0,
          marginUsed: 0,
          shortExposureUsd: 0,
          totalShortUnrealizedPnL: 0,
          marginBuyingPower: 0,
          maintenanceMarginRatio: null,
          dripEnabled: false,
          targetAllocations: {},
          dcaSchedules: [],
          winRate: 0,
          closedTradesCount: 0,
          minBalance: 0,
          safeTradingPower: 0,
          safeZoneStatus: 'GUEST',
          investedValue: 0,
          totalPortfolioValue: 0,
          totalUnrealizedPnL: 0,
          totalPnLPercent: 0,
          holdings: [],
          shortPositions: [],
          orders: [],
          transactions: []
        }
      });
    }
    const userId = req.user.id;
    const user = await store.findUserById(userId);
    let portfolio = await store.getPortfolio(userId);

    // Serverless lazy evaluation: if this user has PENDING orders, evaluate against live prices (debounced 20s)
    if (Array.isArray(portfolio.orders) && portfolio.orders.some((o) => o.status === 'PENDING')) {
      try {
        await Promise.race([
          alertEngine.evaluateAllMarkets({ userId, maxSymbols: 15, refreshFromDb: false, minIntervalMs: 20000 }),
          new Promise((resolve) => setTimeout(resolve, 2500))
        ]);
        portfolio = await store.getPortfolio(userId);
      } catch (_) {}
    }

    const minBalance = (user && user.minBalance !== undefined) ? Number(user.minBalance) : 100;

    // Enrich holdings with live prices converted to USD account currency and calculate unrealized P&L
    let totalInvested = 0;
    let currentHoldingsValue = 0;

    const enrichedHoldings = await Promise.all(
      portfolio.holdings.map(async (holding) => {
        const quote = await marketDataService.getQuote(holding.symbol);
        const nativeCurrency = normalizeCurrency(quote.currency || holding.nativeCurrency, holding.symbol);
        const fxRateToUsd = getFxRateToUsd(nativeCurrency, holding.symbol);
        const nativeCurrentPrice = Number(quote.price) || 0;
        const currentPrice = parseFloat((nativeCurrentPrice * fxRateToUsd).toFixed(4));
        const investedCost = holding.shares * holding.averagePrice;
        const currentValue = holding.shares * currentPrice;
        const pnl = currentValue - investedCost;
        const pnlPercent = investedCost > 0 ? (pnl / investedCost) * 100 : 0;

        totalInvested += investedCost;
        currentHoldingsValue += currentValue;

        return {
          ...holding,
          name: quote.name,
          nativeCurrency,
          nativeCurrentPrice,
          fxRateToUsd,
          currentPrice,
          investedCost: parseFloat(investedCost.toFixed(2)),
          currentValue: parseFloat(currentValue.toFixed(2)),
          unrealizedPnL: parseFloat(pnl.toFixed(2)),
          unrealizedPnLPercent: parseFloat(pnlPercent.toFixed(2)),
          dayChangePercent: quote.changePercent
        };
      })
    );

    // Enrich short positions with live quotes, unrealized short P&L, and margin-call estimates
    let totalMarginLocked = 0;
    let totalShortNotional = 0;
    let totalShortEntryNotional = 0;
    let totalShortUnrealizedPnL = 0;

    const enrichedShorts = await Promise.all(
      (portfolio.shortPositions || []).map(async (pos) => {
        const quote = await marketDataService.getQuote(pos.symbol);
        const nativeCurrency = normalizeCurrency(quote.currency || pos.nativeCurrency, pos.symbol);
        const fxRateToUsd = getFxRateToUsd(nativeCurrency, pos.symbol);
        const nativeCurrentPrice = Number(quote.price) || 0;
        const currentPrice = parseFloat((nativeCurrentPrice * fxRateToUsd).toFixed(4));
        const entryNotional = pos.shares * pos.entryPrice;
        const currentLiability = pos.shares * currentPrice;
        const pnl = entryNotional - currentLiability;
        const pnlPercent = entryNotional > 0 ? (pnl / entryNotional) * 100 : 0;
        const collateral = Number(pos.collateralLocked || 0);
        const shortEquity = collateral + pnl;
        const marginRatioPct = currentLiability > 0 ? (shortEquity / currentLiability) * 100 : 0;
        const liqPrice = pos.shares > 0
          ? parseFloat((((entryNotional + collateral) / (pos.shares * 1.25))).toFixed(4))
          : 0;

        totalMarginLocked += collateral;
        totalShortNotional += currentLiability;
        totalShortEntryNotional += entryNotional;
        totalShortUnrealizedPnL += pnl;

        return {
          ...pos,
          name: quote.name,
          nativeCurrency,
          nativeCurrentPrice,
          fxRateToUsd,
          currentPrice,
          entryNotional: parseFloat(entryNotional.toFixed(2)),
          currentLiability: parseFloat(currentLiability.toFixed(2)),
          collateralLocked: parseFloat(collateral.toFixed(2)),
          unrealizedPnL: parseFloat(pnl.toFixed(2)),
          unrealizedPnLPercent: parseFloat(pnlPercent.toFixed(2)),
          marginRatioPct: parseFloat(marginRatioPct.toFixed(1)),
          liquidationPrice: liqPrice,
          dayChangePercent: quote.changePercent
        };
      })
    );

    const marginEnabled = Boolean(portfolio.marginEnabled);
    const marginLeverage = Number(portfolio.marginLeverage || 2.0);
    const totalPortfolioValue = portfolio.cashBalance + currentHoldingsValue + totalMarginLocked + totalShortUnrealizedPnL;
    const totalUnrealizedPnL = (currentHoldingsValue - totalInvested) + totalShortUnrealizedPnL;
    const combinedCapitalBasis = totalInvested + totalShortEntryNotional;
    const totalPnLPercent = combinedCapitalBasis > 0 ? (totalUnrealizedPnL / combinedCapitalBasis) * 100 : 0;
    const reservedCash = store.getReservedCash(portfolio);
    const availableCash = Math.max(0, parseFloat((portfolio.cashBalance - reservedCash).toFixed(2)));
    const marginBuyingPower = marginEnabled ? parseFloat((availableCash * marginLeverage).toFixed(2)) : availableCash;
    const maintenanceMarginRatio = totalShortNotional > 0
      ? parseFloat((((totalMarginLocked + totalShortUnrealizedPnL) / totalShortNotional) * 100).toFixed(1))
      : null;
    const safeTradingPower = Math.max(0, availableCash - minBalance);
    let safeZoneStatus = 'OPTIMAL';
    if (availableCash < minBalance) {
      safeZoneStatus = 'BREACHED';
    } else if (availableCash <= minBalance * 1.15) {
      safeZoneStatus = 'WARNING';
    }

    const closedExits = (portfolio.transactions || []).filter(t => (t.type === 'SELL' || t.type === 'COVER') && t.realizedPnL !== null && t.realizedPnL !== undefined);
    const winningExits = closedExits.filter(t => Number(t.realizedPnL) > 0);
    const winRate = closedExits.length > 0 ? parseFloat(((winningExits.length / closedExits.length) * 100).toFixed(1)) : 0;

    res.json({
      success: true,
      userId,
      portfolio: {
        cashBalance: parseFloat(portfolio.cashBalance.toFixed(2)),
        reservedCash,
        availableCash,
        realizedPnL: parseFloat(Number(portfolio.realizedPnL || 0).toFixed(2)),
        totalFeesPaid: parseFloat(Number(portfolio.totalFeesPaid || 0).toFixed(2)),
        executionSettings: portfolio.executionSettings || { preset: 'zero_fee', commissionFlatUsd: 0, commissionBps: 0, slippageBps: 0 },
        marginEnabled,
        marginLeverage,
        marginUsed: parseFloat(totalMarginLocked.toFixed(2)),
        shortExposureUsd: parseFloat(totalShortNotional.toFixed(2)),
        totalShortUnrealizedPnL: parseFloat(totalShortUnrealizedPnL.toFixed(2)),
        marginBuyingPower,
        maintenanceMarginRatio,
        dripEnabled: Boolean(portfolio.dripEnabled),
        targetAllocations: portfolio.targetAllocations || {},
        dcaSchedules: portfolio.dcaSchedules || [],
        closedTradesCount: closedExits.length,
        winningTradesCount: winningExits.length,
        winRate,
        minBalance: parseFloat(minBalance.toFixed(2)),
        safeTradingPower: parseFloat(safeTradingPower.toFixed(2)),
        safeZoneStatus,
        investedValue: parseFloat(currentHoldingsValue.toFixed(2)),
        totalPortfolioValue: parseFloat(totalPortfolioValue.toFixed(2)),
        totalUnrealizedPnL: parseFloat(totalUnrealizedPnL.toFixed(2)),
        totalPnLPercent: parseFloat(totalPnLPercent.toFixed(2)),
        holdings: enrichedHoldings,
        shortPositions: enrichedShorts,
        orders: portfolio.orders || [],
        transactions: portfolio.transactions
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Execute paper trade (MARKET immediate or LIMIT queued + optional SL/TP protective brackets)
router.post('/trade', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { symbol, type, shares, allowReserveBreach, cancelConflictingOrders = false, orderKind = 'MARKET', limitPrice, stopLossPrice, takeProfitPrice, strategyTag = '', note = '' } = req.body;
    if (!symbol || !type || !shares) {
      return res.status(400).json({ success: false, error: 'Symbol, trade type (BUY/SELL), and shares are required.' });
    }

    const sym = symbol.toUpperCase().trim();
    const side = type.toUpperCase();
    const kind = String(orderKind || 'MARKET').toUpperCase();
    const qty = Math.round(parseFloat(shares) * 10000) / 10000;
    if (!Number.isFinite(qty) || qty < 0.0001) {
      return res.status(400).json({ success: false, error: 'Shares must be at least 0.0001.' });
    }

    const quote = await marketDataService.getQuote(sym);
    const livePrice = quote.price;
    const nativeCurrency = normalizeCurrency(quote.currency, sym);
    const fxRateToUsd = getFxRateToUsd(nativeCurrency, sym);
    const currPrefix = getCurrencyPrefix(nativeCurrency, sym);
    const usdLivePrice = parseFloat((livePrice * fxRateToUsd).toFixed(4));

    if (['LIMIT', 'STOP_LOSS', 'TAKE_PROFIT'].includes(kind)) {
      if (side === 'SHORT' || side === 'COVER') {
        return res.status(400).json({ success: false, error: 'SHORT and COVER orders execute immediately as MARKET orders.' });
      }
      const targetPx = parseFloat(limitPrice);
      if (!Number.isFinite(targetPx) || targetPx <= 0) {
        return res.status(400).json({ success: false, error: 'A valid positive limit/trigger price is required.' });
      }
      const { portfolio, order } = await store.createPendingOrder(userId, {
        symbol: sym,
        type: side,
        orderKind: kind,
        shares: qty,
        targetPrice: targetPx,
        nativeCurrency,
        fxRateToUsd,
        allowReserveBreach: Boolean(allowReserveBreach),
        strategyTag,
        note
      });
      return res.json({
        success: true,
        pending: true,
        message: `Queued ${kind} ${side} ${qty} ${sym} @ ${currPrefix}${targetPx.toFixed(2)}`,
        order,
        cashBalance: portfolio.cashBalance
      });
    }

    const result = await store.executeTrade(userId, {
      symbol: sym,
      type: side,
      shares: qty,
      price: usdLivePrice,
      nativeCurrency,
      nativePrice: livePrice,
      fxRateToUsd,
      allowReserveBreach: Boolean(allowReserveBreach),
      cancelConflictingOrders: Boolean(cancelConflictingOrders),
      executionMode: 'MARKET',
      strategyTag,
      note
    });

    // If BUY executed with optional Stop-Loss / Take-Profit targets, attach OCO protective SELL brackets safely
    const createdBrackets = [];
    let bracketWarning = null;
    if (side === 'BUY' && (stopLossPrice || takeProfitPrice)) {
      const ocoGroupId = `oco_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
      const sl = parseFloat(stopLossPrice);
      const tp = parseFloat(takeProfitPrice);
      try {
        if (Number.isFinite(sl) && sl > 0 && sl < livePrice) {
          const slRes = await store.createPendingOrder(userId, {
            symbol: sym,
            type: 'SELL',
            orderKind: 'STOP_LOSS',
            shares: qty,
            targetPrice: sl,
            nativeCurrency,
            fxRateToUsd,
            ocoGroupId
          });
          createdBrackets.push(slRes.order);
        }
        if (Number.isFinite(tp) && tp > livePrice) {
          const tpRes = await store.createPendingOrder(userId, {
            symbol: sym,
            type: 'SELL',
            orderKind: 'TAKE_PROFIT',
            shares: qty,
            targetPrice: tp,
            nativeCurrency,
            fxRateToUsd,
            ocoGroupId
          });
          createdBrackets.push(tpRes.order);
        }
      } catch (bracketErr) {
        bracketWarning = `Primary BUY filled, but protective bracket could not be queued: ${bracketErr.message}`;
      }
    }

    const fxNote = nativeCurrency !== 'USD' ? ` (~$${usdLivePrice.toFixed(2)} USD/sh)` : '';
    res.json({
      success: true,
      message: `Executed ${side} ${qty} ${sym} at ${currPrefix}${livePrice.toFixed(2)}${fxNote}`,
      trade: result.transaction,
      bracketOrders: createdBrackets,
      ...(bracketWarning ? { bracketWarning } : {}),
      cashBalance: result.portfolio.cashBalance
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Place standalone Limit / Stop-Loss / Take-Profit pending order
router.post('/orders', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { symbol, type, orderKind = 'LIMIT', shares, targetPrice, trailingPct, allowReserveBreach, strategyTag = '', note = '' } = req.body;
    const sym = String(symbol || '').toUpperCase().trim();
    const catalogInfo = sym ? marketDataService.getCatalogInfo(sym) : null;
    let resolvedQuoteCurrency = catalogInfo?.currency;
    if (!resolvedQuoteCurrency && sym) {
      try {
        const liveQ = await marketDataService.getQuote(sym);
        resolvedQuoteCurrency = liveQ?.currency;
      } catch (_) {}
    }
    const nativeCurrency = normalizeCurrency(resolvedQuoteCurrency, sym);
    const fxRateToUsd = getFxRateToUsd(nativeCurrency, sym);
    const currPrefix = getCurrencyPrefix(nativeCurrency, sym);
    const result = await store.createPendingOrder(userId, {
      symbol,
      type,
      orderKind,
      shares,
      targetPrice,
      trailingPct,
      nativeCurrency,
      fxRateToUsd,
      allowReserveBreach,
      strategyTag,
      note
    });
    res.json({
      success: true,
      message: `Queued ${result.order.orderKind} ${result.order.type} ${result.order.shares} ${result.order.symbol} at ${currPrefix}${result.order.targetPrice.toFixed(2)}`,
      order: result.order
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Cancel a pending order
router.delete('/orders/:orderId', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await store.cancelPendingOrder(userId, req.params.orderId);
    res.json({
      success: true,
      message: `Cancelled ${result.order.symbol} ${result.order.orderKind} order.`,
      order: result.order
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Purchase / Deposit cash into trader balance
router.post('/deposit', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { amount, paymentMethod, note } = req.body;
    const depositAmt = parseFloat(amount);

    if (isNaN(depositAmt) || depositAmt <= 0) {
      return res.status(400).json({ success: false, error: 'Please enter a valid deposit amount greater than $0.' });
    }

    if (depositAmt > 50000000) {
      return res.status(400).json({ success: false, error: 'Deposit amount exceeds maximum allowable transaction limit ($50,000,000).' });
    }

    const result = await store.depositFunds(userId, depositAmt, paymentMethod || 'Instant Card Checkout', note);

    res.json({
      success: true,
      message: `Successfully purchased and deposited $${depositAmt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} into your trading account!`,
      cashBalance: result.portfolio.cashBalance,
      transaction: result.transaction,
      portfolio: result.portfolio
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Simulated cash withdrawal from paper trading balance
router.post('/withdraw', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { amount, paymentMethod, note } = req.body;
    const withdrawAmt = parseFloat(amount);
    if (isNaN(withdrawAmt) || withdrawAmt <= 0) {
      return res.status(400).json({ success: false, error: 'Please enter a valid withdrawal amount greater than $0.' });
    }
    const result = await store.withdrawFunds(userId, withdrawAmt, paymentMethod || 'ACH / Bank Transfer', note);
    res.json({
      success: true,
      message: `Withdrew $${withdrawAmt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} from trading balance.`,
      cashBalance: result.portfolio.cashBalance,
      transaction: result.transaction,
      portfolio: result.portfolio
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Reset portfolio to default $1,000 cash balance
router.post('/reset', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const portfolio = await store.resetPortfolio(userId);
    res.json({
      success: true,
      message: 'Portfolio reset to $1,000.00 successfully.',
      portfolio: {
        cashBalance: portfolio.cashBalance,
        reservedCash: 0,
        availableCash: portfolio.cashBalance,
        totalFeesPaid: 0,
        executionSettings: portfolio.executionSettings || { preset: 'zero_fee', commissionFlatUsd: 0, commissionBps: 0, slippageBps: 0 },
        marginEnabled: Boolean(portfolio.marginEnabled),
        marginLeverage: Number(portfolio.marginLeverage || 2.0),
        marginUsed: 0,
        shortExposureUsd: 0,
        totalShortUnrealizedPnL: 0,
        marginBuyingPower: portfolio.marginEnabled ? parseFloat((portfolio.cashBalance * Number(portfolio.marginLeverage || 2.0)).toFixed(2)) : portfolio.cashBalance,
        maintenanceMarginRatio: null,
        dripEnabled: Boolean(portfolio.dripEnabled),
        targetAllocations: {},
        dcaSchedules: [],
        investedValue: 0,
        totalPortfolioValue: portfolio.cashBalance,
        totalUnrealizedPnL: 0,
        totalPnLPercent: 0,
        realizedPnL: 0,
        closedTradesCount: 0,
        winningTradesCount: 0,
        winRate: 0,
        holdings: [],
        shortPositions: [],
        orders: [],
        transactions: []
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Import external broker holdings via parsed CSV rows (FX-aware USD conversion)
router.post('/import-holdings', requireAuth, async (req, res) => {
  try {
    const holdings = Array.isArray(req.body?.holdings) ? req.body.holdings : [];
    const { portfolio, imported } = await store.importHoldings(req.user.id, holdings);
    res.json({
      success: true,
      message: `Imported ${imported.length} holding${imported.length === 1 ? '' : 's'} into your portfolio.`,
      imported,
      holdingsCount: portfolio.holdings.length
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Update trade journal tag / note on an executed transaction
router.patch('/transactions/:txId', requireAuth, async (req, res) => {
  try {
    const tx = await store.updateTransactionJournal(req.user.id, req.params.txId, req.body || {});
    res.json({ success: true, transaction: tx });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Aggregated strategy performance analytics across the trader's journaled executions
router.get('/journal-analytics', requireAuth, async (req, res) => {
  try {
    const portfolio = await store.getPortfolio(req.user.id);
    const byStrategy = {};
    for (const tx of portfolio.transactions || []) {
      if (!['BUY', 'SELL', 'SHORT', 'COVER'].includes(tx.type)) continue;
      const tag = tx.strategyTag || 'Untagged';
      if (!byStrategy[tag]) {
        byStrategy[tag] = { strategy: tag, trades: 0, closedTrades: 0, wins: 0, realizedPnL: 0 };
      }
      byStrategy[tag].trades += 1;
      if ((tx.type === 'SELL' || tx.type === 'COVER') && tx.realizedPnL !== null && tx.realizedPnL !== undefined) {
        const pnl = Number(tx.realizedPnL) || 0;
        byStrategy[tag].closedTrades += 1;
        if (pnl > 0) byStrategy[tag].wins += 1;
        byStrategy[tag].realizedPnL = parseFloat((byStrategy[tag].realizedPnL + pnl).toFixed(2));
      }
    }
    const breakdown = Object.values(byStrategy).map((s) => ({
      ...s,
      winRate: s.closedTrades > 0 ? parseFloat(((s.wins / s.closedTrades) * 100).toFixed(1)) : null
    }));
    res.json({ success: true, breakdown });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Configure paper-trading brokerage commission & market slippage simulation model
router.patch('/execution-settings', requireAuth, async (req, res) => {
  try {
    const settings = await store.updateExecutionSettings(req.user.id, req.body || {});
    res.json({
      success: true,
      message: `Execution model updated (${settings.preset.replace('_', ' ')}).`,
      executionSettings: settings
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Configure paper-trading Margin & Short Selling mode (Cash 1x vs Margin 2x-4x)
router.patch('/margin-settings', requireAuth, async (req, res) => {
  try {
    const settings = await store.updateMarginSettings(req.user.id, req.body || {});
    res.json({
      success: true,
      message: settings.marginEnabled
        ? `Margin Account enabled (${settings.marginLeverage.toFixed(1)}x buying power · Short selling unlocked).`
        : 'Switched back to Cash Account (1.0x · Long-only).',
      ...settings
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Institutional Portfolio Risk, Attribution (Sector/Currency/Region) & FIFO Tax-Lot Analytics
router.get('/analytics', optionalAuth, async (req, res) => {
  try {
    if (!req.user) {
      const empty = await computePortfolioAnalytics({ cashBalance: 0, holdings: [], transactions: [] }, []);
      return res.json({ success: true, guest: true, analytics: empty });
    }
    const portfolio = await store.getPortfolio(req.user.id);
    const analytics = await computePortfolioAnalytics(portfolio);
    res.json({
      success: true,
      reservedCash: store.getReservedCash(portfolio),
      availableCash: Math.max(0, parseFloat((portfolio.cashBalance - store.getReservedCash(portfolio)).toFixed(2))),
      executionSettings: portfolio.executionSettings || { preset: 'zero_fee', commissionFlatUsd: 0, commissionBps: 0, slippageBps: 0 },
      analytics
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Helper: compute live drift & exact rebalance trades for a portfolio's target allocations
async function computeRebalancePlan(portfolio, overrideTargets = null) {
  const targets = overrideTargets && typeof overrideTargets === 'object'
    ? overrideTargets
    : (portfolio.targetAllocations || {});

  const symbolSet = new Set();
  (portfolio.holdings || []).forEach((h) => {
    if (h?.symbol && Number(h.shares) > 0) symbolSet.add(String(h.symbol).toUpperCase().trim());
  });
  Object.entries(targets).forEach(([sym, pct]) => {
    const cleanSym = String(sym || '').toUpperCase().trim();
    if (cleanSym && cleanSym !== 'CASH' && cleanSym !== 'USD' && Number(pct) > 0) {
      symbolSet.add(cleanSym);
    }
  });

  const symbols = Array.from(symbolSet);
  const quoteMap = new Map();
  await Promise.all(
    symbols.map(async (sym) => {
      try {
        const q = await marketDataService.getQuote(sym);
        const nativeCurrency = normalizeCurrency(q.currency, sym);
        const fxRateToUsd = getFxRateToUsd(nativeCurrency, sym);
        const nativePrice = Number(q.price) || 0;
        const usdPrice = parseFloat((nativePrice * fxRateToUsd).toFixed(4));
        quoteMap.set(sym, { name: q.name || sym, nativeCurrency, fxRateToUsd, nativePrice, usdPrice });
      } catch (_) {}
    })
  );

  const holdingMap = new Map();
  let totalHoldingsValueUsd = 0;
  for (const h of portfolio.holdings || []) {
    const sym = String(h.symbol || '').toUpperCase().trim();
    const q = quoteMap.get(sym);
    const usdPx = q?.usdPrice > 0 ? q.usdPrice : Number(h.averagePrice || 0);
    const val = Number(h.shares || 0) * usdPx;
    totalHoldingsValueUsd += val;
    holdingMap.set(sym, { shares: Number(h.shares || 0), averagePrice: Number(h.averagePrice || 0), currentValueUsd: val });
  }

  const cashBalance = Number(portfolio.cashBalance || 0);
  const reservedCash = store.getReservedCash(portfolio);
  const availableCash = Math.max(0, parseFloat((cashBalance - reservedCash).toFixed(2)));
  const rebalanceableNav = parseFloat((cashBalance + totalHoldingsValueUsd).toFixed(2));

  let sumTargetPct = 0;
  Object.entries(targets).forEach(([sym, pct]) => {
    const s = String(sym || '').toUpperCase().trim();
    if (s && s !== 'CASH' && s !== 'USD' && Number(pct) > 0) sumTargetPct += Number(pct);
  });
  const impliedCashTargetPct = parseFloat(Math.max(0, 100 - sumTargetPct).toFixed(2));
  const currentCashPct = rebalanceableNav > 0 ? parseFloat(((cashBalance / rebalanceableNav) * 100).toFixed(2)) : 100;

  const rows = [];
  let maxAbsDriftPct = 0;
  let estTurnoverUsd = 0;

  for (const sym of symbols) {
    const q = quoteMap.get(sym);
    const h = holdingMap.get(sym) || { shares: 0, averagePrice: 0, currentValueUsd: 0 };
    const usdPrice = q?.usdPrice || h.averagePrice || 0;
    const currentValueUsd = parseFloat(h.currentValueUsd.toFixed(2));
    const currentWeightPct = rebalanceableNav > 0 ? parseFloat(((currentValueUsd / rebalanceableNav) * 100).toFixed(2)) : 0;
    const targetWeightPct = parseFloat(Number(targets[sym] || 0).toFixed(2));
    const driftPct = parseFloat((currentWeightPct - targetWeightPct).toFixed(2));
    const targetValueUsd = parseFloat((rebalanceableNav * (targetWeightPct / 100)).toFixed(2));
    const deltaUsd = parseFloat((targetValueUsd - currentValueUsd).toFixed(2));

    if (Math.abs(driftPct) > maxAbsDriftPct) maxAbsDriftPct = Math.abs(driftPct);

    let action = 'HOLD';
    let estShares = 0;
    if (usdPrice > 0 && Math.abs(deltaUsd) >= 2.0) {
      if (deltaUsd < 0 && h.shares > 0) {
        const rawSell = Math.min(h.shares, Math.abs(deltaUsd) / usdPrice);
        estShares = targetWeightPct === 0 ? h.shares : Math.round(rawSell * 10000) / 10000;
        if (estShares >= 0.0001) {
          action = 'SELL';
          estTurnoverUsd += estShares * usdPrice;
        }
      } else if (deltaUsd > 0) {
        estShares = Math.floor((deltaUsd / usdPrice) * 10000) / 10000;
        if (estShares >= 0.0001) {
          action = 'BUY';
          estTurnoverUsd += estShares * usdPrice;
        }
      }
    }

    rows.push({
      symbol: sym,
      name: q?.name || sym,
      nativeCurrency: q?.nativeCurrency || 'USD',
      nativePrice: q?.nativePrice || usdPrice,
      fxRateToUsd: q?.fxRateToUsd || 1,
      usdPrice,
      currentShares: h.shares,
      currentValueUsd,
      currentWeightPct,
      targetWeightPct,
      driftPct,
      targetValueUsd,
      deltaUsd,
      action,
      estShares
    });
  }

  // Sort SELLs first, then BUYs, then HOLDs by target weight desc
  const orderRank = { SELL: 0, BUY: 1, HOLD: 2 };
  rows.sort((a, b) => (orderRank[a.action] - orderRank[b.action]) || (b.targetWeightPct - a.targetWeightPct) || (b.currentWeightPct - a.currentWeightPct));

  return {
    rebalanceableNav,
    cashBalance: parseFloat(cashBalance.toFixed(2)),
    availableCash,
    currentCashPct,
    impliedCashTargetPct,
    cashDriftPct: parseFloat((currentCashPct - impliedCashTargetPct).toFixed(2)),
    totalTargetPct: parseFloat(sumTargetPct.toFixed(2)),
    maxAbsDriftPct: parseFloat(maxAbsDriftPct.toFixed(2)),
    estTurnoverUsd: parseFloat(estTurnoverUsd.toFixed(2)),
    actionableCount: rows.filter((r) => r.action !== 'HOLD').length,
    targets,
    rows
  };
}

// Save target allocation weights and return live drift preview
router.put('/rebalance/targets', requireAuth, async (req, res) => {
  try {
    const saved = await store.updateTargetAllocations(req.user.id, req.body?.targets || {});
    const portfolio = await store.getPortfolio(req.user.id);
    const preview = await computeRebalancePlan(portfolio, saved);
    res.json({
      success: true,
      message: `Saved target allocation model (${Object.keys(saved).length} ${Object.keys(saved).length === 1 ? 'asset' : 'assets'}, ${preview.impliedCashTargetPct.toFixed(1)}% Cash).`,
      targets: saved,
      preview
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Preview drift & planned rebalance trades without executing
router.get('/rebalance/preview', requireAuth, async (req, res) => {
  try {
    const portfolio = await store.getPortfolio(req.user.id);
    const preview = await computeRebalancePlan(portfolio);
    res.json({ success: true, preview });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Execute 1-click batch rebalance (SELLs first to raise cash, then BUYs within available cash)
router.post('/rebalance/execute', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    if (req.body?.targets && typeof req.body.targets === 'object') {
      await store.updateTargetAllocations(userId, req.body.targets);
    }
    let portfolio = await store.getPortfolio(userId);
    const plan = await computeRebalancePlan(portfolio);
    const allowReserveBreach = req.body?.allowReserveBreach !== false;

    const sells = plan.rows.filter((r) => r.action === 'SELL' && r.estShares >= 0.0001);
    const buys = plan.rows.filter((r) => r.action === 'BUY' && r.estShares >= 0.0001);
    if (sells.length === 0 && buys.length === 0) {
      return res.json({
        success: true,
        message: 'Portfolio is already aligned within tolerance — no rebalance trades needed.',
        executedOrders: [],
        skippedOrders: [],
        preview: plan
      });
    }

    const executedOrders = [];
    const skippedOrders = [];

    // 1. Execute all SELL legs first to free cash
    for (const leg of sells) {
      try {
        const resTrade = await store.executeTrade(userId, {
          symbol: leg.symbol,
          type: 'SELL',
          shares: leg.estShares,
          price: leg.usdPrice,
          nativeCurrency: leg.nativeCurrency,
          nativePrice: leg.nativePrice,
          fxRateToUsd: leg.fxRateToUsd,
          allowReserveBreach,
          executionMode: 'MARKET',
          strategyTag: 'Rebalance',
          note: `Auto-rebalance SELL toward ${leg.targetWeightPct}% target`
        });
        executedOrders.push({
          symbol: leg.symbol,
          type: 'SELL',
          shares: resTrade.transaction.shares,
          usdTotal: resTrade.transaction.netTotal,
          realizedPnL: resTrade.transaction.realizedPnL
        });
      } catch (err) {
        skippedOrders.push({ symbol: leg.symbol, type: 'SELL', reason: err.message });
      }
    }

    // 2. Execute all BUY legs, safely capping each BUY to remaining available cash & fees
    for (const leg of buys) {
      portfolio = await store.getPortfolio(userId);
      const reservedCash = store.getReservedCash(portfolio);
      const availCash = Math.max(0, parseFloat((portfolio.cashBalance - reservedCash).toFixed(2)));
      const execCfg = portfolio.executionSettings || { commissionFlatUsd: 0, commissionBps: 0, slippageBps: 0 };
      const slipMult = 1 + Math.max(0, Number(execCfg.slippageBps || 0)) / 10000;
      const feeRate = 1 + Math.max(0, Number(execCfg.commissionBps || 0)) / 10000;
      const flatFee = Math.max(0, Number(execCfg.commissionFlatUsd || 0));
      const spendable = Math.max(0, availCash - flatFee - 0.05);
      const maxAffordableShares = leg.usdPrice > 0
        ? Math.floor((spendable / (leg.usdPrice * slipMult * feeRate)) * 10000) / 10000
        : 0;
      const finalQty = Math.min(leg.estShares, maxAffordableShares);
      if (!Number.isFinite(finalQty) || finalQty < 0.0001) {
        skippedOrders.push({ symbol: leg.symbol, type: 'BUY', reason: 'Insufficient free cash remaining after prior rebalance legs.' });
        continue;
      }

      try {
        const resTrade = await store.executeTrade(userId, {
          symbol: leg.symbol,
          type: 'BUY',
          shares: finalQty,
          price: leg.usdPrice,
          nativeCurrency: leg.nativeCurrency,
          nativePrice: leg.nativePrice,
          fxRateToUsd: leg.fxRateToUsd,
          allowReserveBreach,
          executionMode: 'MARKET',
          strategyTag: 'Rebalance',
          note: `Auto-rebalance BUY toward ${leg.targetWeightPct}% target`
        });
        executedOrders.push({
          symbol: leg.symbol,
          type: 'BUY',
          shares: resTrade.transaction.shares,
          usdTotal: resTrade.transaction.netTotal
        });
      } catch (err) {
        skippedOrders.push({ symbol: leg.symbol, type: 'BUY', reason: err.message });
      }
    }

    const updatedPortfolio = await store.getPortfolio(userId);
    const postPreview = await computeRebalancePlan(updatedPortfolio);

    res.json({
      success: true,
      message: `Executed ${executedOrders.length} rebalance ${executedOrders.length === 1 ? 'order' : 'orders'}${skippedOrders.length > 0 ? ` (${skippedOrders.length} skipped)` : ''}. Max drift now ${postPreview.maxAbsDriftPct.toFixed(1)}%.`,
      executedOrders,
      skippedOrders,
      preview: postPreview
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// =========================================================================
// AUTOMATED RECURRING DCA/SIP SCHEDULES & DIVIDEND REINVESTMENT (DRIP)
// =========================================================================

// List user's recurring DCA/SIP plans and DRIP setting
router.get('/dca', requireAuth, async (req, res) => {
  try {
    const portfolio = await store.getPortfolio(req.user.id);
    res.json({
      success: true,
      dripEnabled: Boolean(portfolio.dripEnabled),
      schedules: portfolio.dcaSchedules || []
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create a new recurring DCA/SIP schedule
router.post('/dca', requireAuth, async (req, res) => {
  try {
    const schedule = await store.createDcaSchedule(req.user.id, req.body || {});
    res.json({
      success: true,
      message: `Created ${schedule.frequency} SIP plan: $${schedule.amountUsd.toFixed(2)} into ${schedule.symbol}.`,
      schedule
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Update (pause/resume/edit) an existing DCA/SIP schedule
router.patch('/dca/:id', requireAuth, async (req, res) => {
  try {
    const schedule = await store.updateDcaSchedule(req.user.id, req.params.id, req.body || {});
    res.json({
      success: true,
      message: `${schedule.symbol} SIP schedule ${schedule.active ? 'activated' : 'paused'}.`,
      schedule
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Delete a recurring DCA/SIP schedule
router.delete('/dca/:id', requireAuth, async (req, res) => {
  try {
    await store.deleteDcaSchedule(req.user.id, req.params.id);
    res.json({ success: true, message: 'Recurring DCA/SIP schedule removed.' });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Execute a DCA/SIP schedule immediately (manual trigger / test execution)
router.post('/dca/:id/run-now', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const portfolio = await store.getPortfolio(userId);
    const sched = (portfolio.dcaSchedules || []).find((s) => s.id === req.params.id);
    if (!sched) {
      return res.status(404).json({ success: false, error: 'DCA/SIP schedule not found.' });
    }

    const quote = await marketDataService.getQuote(sched.symbol);
    const nativeCurrency = normalizeCurrency(quote.currency, sched.symbol);
    const fxRateToUsd = getFxRateToUsd(nativeCurrency, sched.symbol);
    const nativePrice = Number(quote.price) || 0;
    const usdPrice = parseFloat((nativePrice * fxRateToUsd).toFixed(4));
    if (usdPrice <= 0) {
      return res.status(400).json({ success: false, error: `Live price unavailable for ${sched.symbol}.` });
    }

    const execCfg = portfolio.executionSettings || { commissionFlatUsd: 0, commissionBps: 0, slippageBps: 0 };
    const slipMult = 1 + Math.max(0, Number(execCfg.slippageBps || 0)) / 10000;
    const feeRate = 1 + Math.max(0, Number(execCfg.commissionBps || 0)) / 10000;
    const flatFee = Math.max(0, Number(execCfg.commissionFlatUsd || 0));
    const spendable = Math.max(0, sched.amountUsd - flatFee);
    const qty = Math.floor((spendable / (usdPrice * slipMult * feeRate)) * 10000) / 10000;
    if (!Number.isFinite(qty) || qty < 0.0001) {
      return res.status(400).json({ success: false, error: `DCA amount ($${sched.amountUsd}) is too small for 0.0001 shares of ${sched.symbol}.` });
    }

    const tradeRes = await store.executeTrade(userId, {
      symbol: sched.symbol,
      type: 'BUY',
      shares: qty,
      price: usdPrice,
      nativeCurrency,
      nativePrice,
      fxRateToUsd,
      allowReserveBreach: true,
      executionMode: 'DCA_SIP',
      strategyTag: 'DCA / SIP',
      note: `Recurring ${sched.frequency} DCA buy ($${sched.amountUsd.toFixed(2)})`
    });
    const updatedSched = await store.recordDcaExecution(userId, sched.id, {
      usdSpent: tradeRes.transaction.netTotal
    });

    res.json({
      success: true,
      message: `Executed DCA/SIP BUY ${qty} ${sched.symbol} ($${tradeRes.transaction.netTotal.toFixed(2)}).`,
      trade: tradeRes.transaction,
      schedule: updatedSched,
      cashBalance: tradeRes.portfolio.cashBalance
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Toggle portfolio-level Dividend Reinvestment Plan (DRIP)
router.patch('/drip-settings', requireAuth, async (req, res) => {
  try {
    const result = await store.updateDripSettings(req.user.id, req.body || {});
    res.json({
      success: true,
      message: result.dripEnabled
        ? 'Dividend Reinvestment (DRIP) enabled — quarterly payouts auto-buy fractional shares.'
        : 'Dividend Reinvestment (DRIP) disabled — quarterly payouts credit cash balance.',
      ...result
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Simulate a quarterly dividend / DRIP payout across dividend-yielding holdings
router.post('/drip/simulate-payout', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const portfolio = await store.getPortfolio(userId);
    const holdings = Array.isArray(portfolio.holdings) ? portfolio.holdings : [];
    if (holdings.length === 0) {
      return res.status(400).json({ success: false, error: 'Buy at least one equity holding before simulating a quarterly dividend payout.' });
    }

    const reinvest = req.body?.reinvest !== undefined ? Boolean(req.body.reinvest) : Boolean(portfolio.dripEnabled);
    const payouts = [];
    let totalPayoutUsd = 0;

    for (const h of holdings) {
      const sym = String(h.symbol || '').toUpperCase().trim();
      const cat = marketDataService.getCatalogInfo(sym);
      const quote = await marketDataService.getQuote(sym);
      const nativeCurrency = normalizeCurrency(quote.currency || h.nativeCurrency, sym);
      const fxRateToUsd = getFxRateToUsd(nativeCurrency, sym);
      const nativePrice = Number(quote.price) || 0;
      const usdPrice = parseFloat((nativePrice * fxRateToUsd).toFixed(4));
      const rawYield = Number(cat?.dividendYield ?? quote?.dividendYield ?? 0);
      // Use authentic catalog yield; if all holdings have 0 yield and user passed fallbackYieldPct, honor it cleanly
      const fallbackYield = Number(req.body?.fallbackYieldPct || 0);
      const effectiveYieldPct = rawYield > 0 ? rawYield : (fallbackYield > 0 ? Math.min(10, fallbackYield) : 0);
      if (effectiveYieldPct <= 0 || usdPrice <= 0) continue;

      const positionUsd = Number(h.shares || 0) * usdPrice;
      const quarterlyPayoutUsd = parseFloat(((positionUsd * (effectiveYieldPct / 100)) / 4).toFixed(2));
      if (quarterlyPayoutUsd < 0.01) continue;

      const resPay = await store.applyDividendPayout(userId, {
        symbol: sym,
        payoutUsd: quarterlyPayoutUsd,
        reinvest,
        sharePriceUsd: usdPrice,
        nativeCurrency,
        nativePrice,
        fxRateToUsd,
        yieldPct: effectiveYieldPct
      });
      totalPayoutUsd += quarterlyPayoutUsd;
      payouts.push({
        symbol: sym,
        yieldPct: effectiveYieldPct,
        payoutUsd: quarterlyPayoutUsd,
        mode: resPay.transaction.type,
        sharesAdded: resPay.transaction.type === 'DRIP' ? resPay.transaction.shares : 0
      });
    }

    if (payouts.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'None of your current holdings pay a regular dividend (0% catalog yield). Hold a dividend payer like AAPL, MSFT, SPY, KO, or RELIANCE.NS to simulate a payout.'
      });
    }

    const updated = await store.getPortfolio(userId);
    res.json({
      success: true,
      reinvest,
      totalPayoutUsd: parseFloat(totalPayoutUsd.toFixed(2)),
      payouts,
      cashBalance: updated.cashBalance,
      message: reinvest
        ? `DRIP auto-reinvested $${totalPayoutUsd.toFixed(2)} across ${payouts.length} dividend ${payouts.length === 1 ? 'holding' : 'holdings'} into fractional shares.`
        : `Credited $${totalPayoutUsd.toFixed(2)} quarterly cash dividend across ${payouts.length} ${payouts.length === 1 ? 'holding' : 'holdings'}.`
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;
