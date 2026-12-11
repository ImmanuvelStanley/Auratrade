const express = require('express');
const router = express.Router();
const store = require('../models/store');
const marketDataService = require('../services/marketDataService');
const cacheService = require('../services/cacheService');
const { requireAuth, optionalAuth } = require('../middleware/authMiddleware');

// Get user's watchlist with current quotes (supports guest/demo)
router.get('/', optionalAuth, async (req, res) => {
  try {
    if (!req.user) {
      return res.json({ success: true, symbols: [], quotes: [], activeList: 'Core Watchlist', lists: {} });
    }
    const userId = req.user.id;
    const symbols = await store.getWatchlist(userId);
    const groups = await store.getWatchlistGroups(userId);
    const quotes = await Promise.all(
      symbols.map(async (sym) => {
        const cachedRaw = await cacheService.get(`price:${sym}`);
        if (cachedRaw) {
          try {
            return JSON.parse(cachedRaw);
          } catch (e) {}
        }
        return await marketDataService.getQuote(sym);
      })
    );

    res.json({ success: true, symbols, quotes, activeList: groups.activeList, lists: groups.lists });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create a new named watchlist and switch to it
router.post('/lists', requireAuth, async (req, res) => {
  try {
    const result = await store.createWatchlistGroup(req.user.id, req.body.name);
    res.status(201).json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Switch active named watchlist
router.post('/switch', requireAuth, async (req, res) => {
  try {
    const result = await store.switchWatchlistGroup(req.user.id, req.body.name);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Rename a named watchlist
router.patch('/lists/rename', requireAuth, async (req, res) => {
  try {
    const result = await store.renameWatchlistGroup(req.user.id, req.body.oldName, req.body.newName);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Delete a named watchlist
router.delete('/lists/:name', requireAuth, async (req, res) => {
  try {
    const result = await store.deleteWatchlistGroup(req.user.id, decodeURIComponent(req.params.name));
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Persist custom symbol order in active watchlist
router.put('/reorder', requireAuth, async (req, res) => {
  try {
    const symbols = await store.reorderWatchlist(req.user.id, req.body.symbols);
    res.json({ success: true, symbols });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Add symbol to watchlist
router.post('/add', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { symbol } = req.body;
    if (!symbol) return res.status(400).json({ success: false, error: 'Symbol is required.' });

    const sym = symbol.toUpperCase().trim();
    const updated = await store.addToWatchlist(userId, sym);
    // Add to active poller symbols
    await cacheService.sadd('active_symbols', sym);

    const quote = await marketDataService.getQuote(sym);

    res.json({ success: true, symbols: updated, quote });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Remove symbol from watchlist
router.post('/remove', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { symbol } = req.body;
    if (!symbol) return res.status(400).json({ success: false, error: 'Symbol is required.' });

    const sym = symbol.toUpperCase().trim();
    const updated = await store.removeFromWatchlist(userId, sym);

    res.json({ success: true, symbols: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
