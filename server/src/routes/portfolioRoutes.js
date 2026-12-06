const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const store = require('../models/store');
const marketDataService = require('../services/marketDataService');
const alertEngine = require('../services/alertEngine');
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
          realizedPnL: 0,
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

    const totalPortfolioValue = portfolio.cashBalance + currentHoldingsValue;
    const totalUnrealizedPnL = currentHoldingsValue - totalInvested;
    const totalPnLPercent = totalInvested > 0 ? (totalUnrealizedPnL / totalInvested) * 100 : 0;
    const safeTradingPower = Math.max(0, portfolio.cashBalance - minBalance);
    let safeZoneStatus = 'OPTIMAL';
    if (portfolio.cashBalance < minBalance) {
      safeZoneStatus = 'BREACHED';
    } else if (portfolio.cashBalance <= minBalance * 1.15) {
      safeZoneStatus = 'WARNING';
    }

    const closedSells = (portfolio.transactions || []).filter(t => t.type === 'SELL' && t.realizedPnL !== null && t.realizedPnL !== undefined);
    const winningSells = closedSells.filter(t => Number(t.realizedPnL) > 0);
    const winRate = closedSells.length > 0 ? parseFloat(((winningSells.length / closedSells.length) * 100).toFixed(1)) : 0;

    res.json({
      success: true,
      userId,
      portfolio: {
        cashBalance: parseFloat(portfolio.cashBalance.toFixed(2)),
        realizedPnL: parseFloat(Number(portfolio.realizedPnL || 0).toFixed(2)),
        closedTradesCount: closedSells.length,
        winningTradesCount: winningSells.length,
        winRate,
        minBalance: parseFloat(minBalance.toFixed(2)),
        safeTradingPower: parseFloat(safeTradingPower.toFixed(2)),
        safeZoneStatus,
        investedValue: parseFloat(currentHoldingsValue.toFixed(2)),
        totalPortfolioValue: parseFloat(totalPortfolioValue.toFixed(2)),
        totalUnrealizedPnL: parseFloat(totalUnrealizedPnL.toFixed(2)),
        totalPnLPercent: parseFloat(totalPnLPercent.toFixed(2)),
        holdings: enrichedHoldings,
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
    const { symbol, type, shares, allowReserveBreach, orderKind = 'MARKET', limitPrice, stopLossPrice, takeProfitPrice, strategyTag = '', note = '' } = req.body;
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
      executionMode: 'MARKET',
      strategyTag,
      note
    });

    // If BUY executed with optional Stop-Loss / Take-Profit targets, attach OCO protective SELL brackets
    const createdBrackets = [];
    if (side === 'BUY' && (stopLossPrice || takeProfitPrice)) {
      const ocoGroupId = `oco_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
      const sl = parseFloat(stopLossPrice);
      const tp = parseFloat(takeProfitPrice);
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
    }

    const fxNote = nativeCurrency !== 'USD' ? ` (~$${usdLivePrice.toFixed(2)} USD/sh)` : '';
    res.json({
      success: true,
      message: `Executed ${side} ${qty} ${sym} at ${currPrefix}${livePrice.toFixed(2)}${fxNote}`,
      trade: result.transaction,
      bracketOrders: createdBrackets,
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
    const nativeCurrency = normalizeCurrency(catalogInfo?.currency, sym);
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
        investedValue: 0,
        totalPortfolioValue: portfolio.cashBalance,
        totalUnrealizedPnL: 0,
        totalPnLPercent: 0,
        realizedPnL: 0,
        closedTradesCount: 0,
        winningTradesCount: 0,
        winRate: 0,
        holdings: [],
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
      if (tx.type !== 'BUY' && tx.type !== 'SELL') continue;
      const tag = tx.strategyTag || 'Untagged';
      if (!byStrategy[tag]) {
        byStrategy[tag] = { strategy: tag, trades: 0, closedTrades: 0, wins: 0, realizedPnL: 0 };
      }
      byStrategy[tag].trades += 1;
      if (tx.type === 'SELL' && tx.realizedPnL !== null && tx.realizedPnL !== undefined) {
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

module.exports = router;
