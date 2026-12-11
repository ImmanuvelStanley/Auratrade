import { useState, useEffect } from 'react';

export const DEFAULT_WORKSTATION_PREFS = {
  // 1. Order Execution & Safeguards
  confirmOrders: true,
  priceFlashes: true,
  soundFx: false,
  defaultShares: 10,
  defaultOrderType: 'market', // 'market' | 'limit' | 'stop_loss'
  autoCloseTradeModal: false,

  // 2. Workstation Navigation & Default Desks
  defaultLandingTab: 'all-markets', // 'all-markets' | 'dashboard' | 'gold-silver' | 'nse-india' | 'global-indices' | 'portfolio'
  defaultScreenerView: 'table', // 'table' | 'cards'
  defaultColumnView: 'standard', // 'standard' | 'valuation' | 'ai_quant'
  tickerRibbonSpeed: 'normal', // 'slow' | 'normal' | 'fast' | 'paused' | 'hidden'

  // 3. Pro Charting & Technical Visuals
  defaultChartType: 'candlestick', // 'candlestick' | 'area' | 'line'
  defaultChartInterval: '1D', // '1D' | '1W' | '1M' | '1Y' | '5Y' | '10Y'
  defaultTechnicalIndicator: 'rsi', // 'none' | 'rsi' | 'macd' | 'ema' | 'bollinger'
  showChartWatermarks: true,

  // 4. AI Copilot & Quant Intelligence
  aiTargetHorizon: '30d', // '14d' | '30d' | '90d'
  aiConvictionFilter: 'all', // 'all' | 'high' | 'strong_buy'
  autoHighlightAiSignals: true,
  enableAiAudioBriefing: false,

  // 5. Precious Metals & Bullion Desk
  defaultBullionUnit: 'g', // 'g' | 'oz' | 'kg' | 'tola'
  preferredBullionHub: 'Mumbai (IBJA / MCX)',
  autoApplyBullionGst: true,
  autoFillInvoiceProfile: true,

  // 6. Safe Zone & Risk Management
  riskWarningThreshold: '15%', // 'strict' | '10%' | '15%' | '25%'
  volatilityAlertBanners: true,

  // 7. Regulatory Compliance & Document Exports
  defaultExportFormat: 'pdf', // 'pdf' | 'csv' | 'doc'
  hallmarkStandard: 'bis_huid', // 'bis_huid' | 'lbma' | 'comex'

  // 8. Notifications & Browser Alerts
  alertSoundChime: true,
  desktopNotifications: false
};

export function readWorkstationPrefs(userId) {
  try {
    const scopedKey = userId ? `trader_workstation_prefs_${userId}` : 'trader_workstation_prefs_guest';
    const raw =
      localStorage.getItem(scopedKey) ||
      (() => {
        const fallbackKey = Object.keys(localStorage).find((k) => k.startsWith('trader_workstation_prefs_'));
        return fallbackKey ? localStorage.getItem(fallbackKey) : null;
      })();
    if (raw) {
      return { ...DEFAULT_WORKSTATION_PREFS, ...JSON.parse(raw) };
    }
  } catch (e) {}
  return { ...DEFAULT_WORKSTATION_PREFS };
}

export function useWorkstationPrefs(userId) {
  const [prefs, setPrefs] = useState(() => readWorkstationPrefs(userId));

  useEffect(() => {
    setPrefs(readWorkstationPrefs(userId));
    const onChanged = (e) => {
      if (e.detail && typeof e.detail === 'object') {
        setPrefs((prev) => ({ ...prev, ...e.detail }));
      } else {
        setPrefs(readWorkstationPrefs(userId));
      }
    };
    const onStorage = (e) => {
      if (e.key && e.key.startsWith('trader_workstation_prefs_')) {
        setPrefs(readWorkstationPrefs(userId));
      }
    };
    window.addEventListener('workstation_prefs_changed', onChanged);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('workstation_prefs_changed', onChanged);
      window.removeEventListener('storage', onStorage);
    };
  }, [userId]);

  return prefs;
}
