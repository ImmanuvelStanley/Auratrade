import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  User,
  Mail,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Bookmark,
  Bell,
  Briefcase,
  RefreshCw,
  CheckCircle2,
  ArrowRight,
  Edit2,
  Check,
  X,
  Zap,
  LogOut,
  Layers,
  Smartphone,
  History,
  Award,
  FileText,
  SlidersHorizontal,
  Sun,
  Moon,
  Shield,
  ShieldCheck,
  Globe,
  Coins,
  Save,
  FileDown,
  IdCard,
  UploadCloud,
  Lock,
  AlertCircle,
  Wallet,
  FileSpreadsheet,
  Clock,
  PlusCircle,
  Copy,
  KeyRound,
  Trash2,
  ChevronRight,
  Activity
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { downloadOrderPdf, downloadStatementPdf } from '../utils/statementPdfGenerator';
import { ModernDatePicker } from './ModernDatePicker';
import { ModernSelect } from './ModernSelect';
import { DepositCashModal } from './DepositCashModal';
import { MarketFeedIntegrationCard } from './MarketFeedIntegrationCard';

const WORLD_CURRENCIES = {
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US' },
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', locale: 'en-IN' },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB' },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', locale: 'de-DE' },
  AED: { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham', locale: 'en-AE' },
  SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', locale: 'en-SG' },
  AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', locale: 'en-AU' },
  CAD: { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', locale: 'en-CA' },
  CHF: { code: 'CHF', symbol: 'Fr', name: 'Swiss Franc', locale: 'de-CH' },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', locale: 'ja-JP' },
  SAR: { code: 'SAR', symbol: '﷼', name: 'Saudi Riyal', locale: 'en-SA' }
};

const TRADER_REGIONS = [
  { id: 'US', name: 'United States', currency: 'USD', defaultCity: 'New York (COMEX)' },
  { id: 'IN', name: 'India', currency: 'INR', defaultCity: 'Mumbai (IBJA / MCX)' },
  { id: 'GB', name: 'United Kingdom', currency: 'GBP', defaultCity: 'London (LBMA)' },
  { id: 'EU', name: 'European Union (Eurozone)', currency: 'EUR', defaultCity: 'Frankfurt / Zurich' },
  { id: 'AE', name: 'United Arab Emirates', currency: 'AED', defaultCity: 'Dubai (Gold Souk / DGCX)' },
  { id: 'SG', name: 'Singapore', currency: 'SGD', defaultCity: 'Singapore (SGX / Freeport)' },
  { id: 'AU', name: 'Australia', currency: 'AUD', defaultCity: 'Perth (Perth Mint)' },
  { id: 'CA', name: 'Canada', currency: 'CAD', defaultCity: 'Toronto (TSX Bullion)' },
  { id: 'CH', name: 'Switzerland', currency: 'CHF', defaultCity: 'Zurich (Swiss Refineries)' },
  { id: 'JP', name: 'Japan', currency: 'JPY', defaultCity: 'Tokyo (TOCOM)' },
  { id: 'SA', name: 'Saudi Arabia', currency: 'SAR', defaultCity: 'Riyadh / Jeddah' }
];

function detectLocalTraderRegion() {
  try {
    const tz = String(Intl.DateTimeFormat().resolvedOptions().timeZone || '').toLowerCase();
    const lang = String(navigator?.language || '').toLowerCase();
    let regionId = null;

    if (tz.includes('kolkata') || tz.includes('calcutta') || tz.includes('india')) regionId = 'IN';
    else if (tz === 'europe/london' || tz.includes('belfast')) regionId = 'GB';
    else if (tz.includes('dubai') || tz.includes('muscat')) regionId = 'AE';
    else if (tz.includes('singapore')) regionId = 'SG';
    else if (tz.startsWith('australia/')) regionId = 'AU';
    else if (tz.includes('toronto') || tz.includes('vancouver') || tz.includes('montreal') || tz.includes('edmonton') || tz.includes('winnipeg') || tz.includes('halifax')) regionId = 'CA';
    else if (tz.includes('zurich') || tz.includes('geneva')) regionId = 'CH';
    else if (tz.includes('tokyo') || tz.includes('osaka')) regionId = 'JP';
    else if (tz.includes('riyadh') || tz.includes('jeddah')) regionId = 'SA';
    else if (
      tz.startsWith('europe/') &&
      /berlin|paris|amsterdam|madrid|rome|vienna|brussels|dublin|lisbon|helsinki|athens|warsaw|prague|luxembourg|frankfurt|milan|munich/.test(tz)
    ) {
      regionId = 'EU';
    } else if (tz.startsWith('america/') || tz.startsWith('us/') || tz.includes('pacific/honolulu')) {
      regionId = 'US';
    }

    if (!regionId && lang.includes('-')) {
      const cc = lang.split('-')[1]?.toUpperCase();
      if (TRADER_REGIONS.some((r) => r.id === cc)) regionId = cc;
      else if (['DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'AT', 'IE', 'PT', 'FI', 'GR'].includes(cc)) regionId = 'EU';
    }

    const reg = TRADER_REGIONS.find((r) => r.id === regionId) || TRADER_REGIONS[0];
    return {
      regionId: reg.id,
      country: reg.name,
      currency: reg.currency,
      preferredHub: reg.defaultCity,
      primaryHub: reg.defaultCity
    };
  } catch (_) {
    return {
      regionId: 'US',
      country: 'United States',
      currency: 'USD',
      preferredHub: 'New York (COMEX)',
      primaryHub: 'New York (COMEX)'
    };
  }
}

function getAutoDefaultTraderProfile() {
  const detected = detectLocalTraderRegion();
  return {
    ...DEFAULT_TRADER_PROFILE,
    ...detected
  };
}

const TRADING_PERSONAS = [
  'Precious Metals Bullion Speculator',
  'Macro Hedger & Gold Investor',
  'Active Swing & Day Trader',
  'Jewellery Manufacturer & Hedger',
  'Institutional Arbitrageur',
  'Long-Term Capital Preserver'
];

const MARKET_SEGMENTS = [
  'US Equities',
  'NSE / BSE India',
  'Bullion Spot',
  'Options & F&O',
  'Global Indices'
];

const INCOME_BRACKETS = [
  { value: 'under_25k', label: 'Under $25,000 / yr' },
  { value: '25k_100k', label: '$25,000 – $100,000 / yr' },
  { value: '100k_250k', label: '$100,000 – $250,000 / yr' },
  { value: '250k_1m', label: '$250,000 – $1,000,000 / yr' },
  { value: 'over_1m', label: '$1,000,000+ / yr' }
];

const WEALTH_SOURCES = [
  { value: 'salary', label: 'Salary / Employment' },
  { value: 'business', label: 'Business & Entrepreneurship' },
  { value: 'investments', label: 'Investments & Capital Gains' },
  { value: 'consulting', label: 'Professional Practice / Consulting' },
  { value: 'inheritance', label: 'Family Wealth / Inheritance' }
];

export const DEFAULT_WORKSTATION_PREFS = {
  confirmOrders: true,
  priceFlashes: true,
  soundFx: false,
  defaultShares: 10,
  defaultOrderType: 'market',
  autoCloseTradeModal: false,
  defaultLandingTab: 'all-markets',
  defaultScreenerView: 'table',
  defaultColumnView: 'standard',
  tickerRibbonSpeed: 'normal',
  defaultChartType: 'candlestick',
  defaultChartInterval: '1D',
  defaultTechnicalIndicator: 'rsi',
  showChartWatermarks: true,
  aiTargetHorizon: '30d',
  aiConvictionFilter: 'all',
  autoHighlightAiSignals: true,
  enableAiAudioBriefing: false,
  defaultBullionUnit: 'g',
  preferredBullionHub: 'Mumbai (IBJA / MCX)',
  autoApplyBullionGst: true,
  autoFillInvoiceProfile: true,
  riskWarningThreshold: '15%',
  volatilityAlertBanners: true,
  defaultExportFormat: 'pdf',
  hallmarkStandard: 'bis_huid'
};

export const cleanProfileData = (data) => {
  if (!data || typeof data !== 'object') return data;
  const cleaned = { ...data };
  if (cleaned.legalName === 'Alexander Vance') cleaned.legalName = '';
  if (cleaned.idNumber === 'P89201452') cleaned.idNumber = '';
  if (cleaned.taxId === 'US-942-88-1920' || cleaned.taxId === 'US••••20') cleaned.taxId = '';
  if (cleaned.phone === '+91 72007 59491' || cleaned.phone === '+91 7200759491') cleaned.phone = '';
  if (cleaned.idType === 'PASSPORT' && !cleaned.idNumber) cleaned.idType = '';
  if (!cleaned.idNumber && !cleaned.idDocumentUploaded) {
    if (cleaned.kycStatus === 'VERIFIED') cleaned.kycStatus = 'NOT_SUBMITTED';
  }
  return cleaned;
};

const DEFAULT_TRADER_PROFILE = {
  traderName: 'Trader Pro',
  name: 'Trader Pro',
  regionId: 'US',
  country: 'United States',
  currency: 'USD',
  role: 'Precious Metals Bullion Speculator',
  tradingPersona: 'Precious Metals Bullion Speculator',
  experience: 'Advanced (3-5 yrs)',
  experienceLevel: 'Advanced (3-5 yrs)',
  riskAppetite: 'Moderate Growth',
  preferredHub: 'New York (COMEX)',
  primaryHub: 'New York (COMEX)',
  minBalance: 100,
  goldAllocation: 40,
  silverAllocation: 25,
  cashAllocation: 35,
  targetGoldAlloc: 40,
  targetSilverAlloc: 25,
  targetCashAlloc: 35,
  marketSegments: ['US Equities', 'Bullion Spot'],
  notes: '',
  strategyNotes: '',
  legalName: '',
  dob: '',
  gender: 'Male',
  nationality: '',
  parentSpouseName: '',
  idType: '',
  idNumber: '',
  idExpiry: '',
  idDocumentName: '',
  idDocumentSize: '',
  idDocumentUploaded: false,
  idDocumentPreview: null,
  kycStatus: 'NOT_SUBMITTED',
  streetAddress: '',
  city: '',
  stateProvince: '',
  postalCode: '',
  addressProofType: '',
  addressDocumentName: '',
  addressDocumentSize: '',
  addressDocumentUploaded: false,
  addressDocumentPreview: null,
  taxId: '',
  pan: '',
  taxCountry: '',
  annualIncome: '',
  sourceOfWealth: '',
  pepDeclaration: false,
  fatcaAccepted: false,
  nomineeName: '',
  nomineeRelationship: '',
  nomineeDob: '',
  nomineeShare: 100
};

function ToggleSwitch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-label={label}
      className={`tp-switch${checked ? ' is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="tp-switch-knob" />
    </button>
  );
}

function SettingRow({ title, hint, children }) {
  return (
    <div className="tp-setting-row">
      <div className="tp-setting-info">
        <span className="tp-setting-name">{title}</span>
        {hint && <span className="tp-setting-hint">{hint}</span>}
      </div>
      <div className="tp-setting-control">{children}</div>
    </div>
  );
}

export function UserProfile({
  portfolio,
  watchlistSymbols = [],
  alerts = [],
  onSelectSymbol,
  onOpenTradeModal,
  onResetPortfolio,
  onNavigateTab,
  onOpenSecurityCenter
}) {
  const { user, token, logout, updateToken, updateProfile, changePassword } = useAuth();
  const { theme, setTheme } = useTheme();

  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'holdings' | 'bullion' | 'profile' | 'security' | 'settings'
  const [profileSubView, setProfileSubView] = useState('identity'); // 'identity' | 'kyc'
  const [showAdvancedFeeds, setShowAdvancedFeeds] = useState(false);

  // Inline Name & Phone editing
  const [isEditingName, setIsEditingName] = useState(false);
  const [editName, setEditName] = useState(user?.name || '');
  const [updatingName, setUpdatingName] = useState(false);
  const [nameError, setNameError] = useState('');
  const [isEditingPhone, setIsEditingPhone] = useState(false);
  const [phoneInput, setPhoneInput] = useState(user?.phone || '');
  const [updatingPhone, setUpdatingPhone] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  // Modals & action feedback
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [editingReserve, setEditingReserve] = useState(false);
  const [reserveDraft, setReserveDraft] = useState('');

  // Ledger filters
  const [ledgerFilter, setLedgerFilter] = useState('ALL');
  const [ledgerSearch, setLedgerSearch] = useState('');

  // Reset portfolio
  const [resetting, setResetting] = useState(false);
  const [confirmResetPortfolio, setConfirmResetPortfolio] = useState(false);

  // Security & Privacy state
  const [changePwForm, setChangePwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [changePwStatus, setChangePwStatus] = useState(null);
  const [changePwError, setChangePwError] = useState('');
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(Boolean(user?.twoFactorEnabled));
  const [twoFactorKey, setTwoFactorKey] = useState('');
  const [twoFactorQrUrl, setTwoFactorQrUrl] = useState('');
  const [twoFactorVerifyCode, setTwoFactorVerifyCode] = useState('');
  const [twoFactorSetupPending, setTwoFactorSetupPending] = useState(false);
  const [activeSessions, setActiveSessions] = useState([]);
  const [secActionMsg, setSecActionMsg] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [erasurePassword, setErasurePassword] = useState('');
  const [dataRightsMsg, setDataRightsMsg] = useState('');
  const [dataRightsErr, setDataRightsErr] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Storage helpers
  const getWorkstationPrefsKey = (uid) => (uid ? `trader_workstation_prefs_${uid}` : 'trader_workstation_prefs_guest');
  const getProfileStorageKey = (uid) => (uid ? `trader_extended_profile_${uid}` : 'trader_extended_profile_guest');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((cur) => (cur === msg ? '' : cur)), 2600);
  };

  // Workstation prefs
  const [workstationPrefs, setWorkstationPrefs] = useState(() => {
    try {
      const saved = localStorage.getItem(getWorkstationPrefsKey(user?.id));
      if (saved) return { ...DEFAULT_WORKSTATION_PREFS, ...JSON.parse(saved) };
    } catch (_) {}
    return { ...DEFAULT_WORKSTATION_PREFS };
  });

  const updatePref = (key, val) => {
    setWorkstationPrefs((prev) => {
      const next = { ...prev, [key]: val };
      try {
        localStorage.setItem(getWorkstationPrefsKey(user?.id), JSON.stringify(next));
        window.dispatchEvent(new CustomEvent('workstation_prefs_changed', { detail: next }));
      } catch (_) {}
      return next;
    });
    showToast('Preference saved');
  };

  const resetAllPrefs = () => {
    setWorkstationPrefs({ ...DEFAULT_WORKSTATION_PREFS });
    try {
      localStorage.setItem(getWorkstationPrefsKey(user?.id), JSON.stringify(DEFAULT_WORKSTATION_PREFS));
      window.dispatchEvent(new CustomEvent('workstation_prefs_changed', { detail: DEFAULT_WORKSTATION_PREFS }));
    } catch (_) {}
    showToast('Workstation defaults restored');
  };

  // Extended Trader Profile (auto-detects local region/hub for new users without overriding saved settings)
  const [traderProfile, setTraderProfile] = useState(() => {
    const baseDefaults = getAutoDefaultTraderProfile();
    try {
      const saved = localStorage.getItem(getProfileStorageKey(user?.id));
      if (saved) {
        const parsed = cleanProfileData(JSON.parse(saved));
        return {
          ...baseDefaults,
          minBalance: user?.minBalance !== undefined ? Number(user.minBalance) : (parsed.minBalance !== undefined ? Number(parsed.minBalance) : 100),
          ...parsed,
          name: user?.name || parsed.name || baseDefaults.name,
          traderName: user?.name || parsed.traderName || baseDefaults.traderName
        };
      }
    } catch (_) {}
    return {
      ...baseDefaults,
      minBalance: user?.minBalance !== undefined ? Number(user.minBalance) : 100,
      name: user?.name || baseDefaults.name,
      traderName: user?.name || baseDefaults.traderName
    };
  });

  const [profileForm, setProfileForm] = useState(traderProfile);
  const idFileInputRef = useRef(null);
  const addressFileInputRef = useRef(null);
  const [kycErrors, setKycErrors] = useState({});
  const [kycAlert, setKycAlert] = useState('');

  const [activeCurrency, setActiveCurrency] = useState(() => {
    try {
      const saved = localStorage.getItem(getProfileStorageKey(user?.id));
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.currency) return parsed.currency;
      }
      if (user?.traderProfile?.currency) return user.traderProfile.currency;
    } catch (_) {}
    return detectLocalTraderRegion().currency || 'USD';
  });

  const [fxRates, setFxRates] = useState(() => {
    const base = { USD: 1.0, INR: 93.43, GBP: 0.79, EUR: 0.92, AED: 3.6725, SGD: 1.34, AUD: 1.54, CAD: 1.38, CHF: 0.89, JPY: 154.2, SAR: 3.75 };
    try {
      const cached = localStorage.getItem('auratrade_precious_metals_cache');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.exchangeRates) return { ...base, ...parsed.exchangeRates };
      }
    } catch (_) {}
    return base;
  });

  const [metalsData, setMetalsData] = useState(() => {
    try {
      const cached = localStorage.getItem('auratrade_precious_metals_cache');
      if (cached) return JSON.parse(cached);
    } catch (_) {}
    return null;
  });

  useEffect(() => {
    if (!token) return;
    fetch('/api/auth/sessions', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((json) => { if (json.success && Array.isArray(json.sessions)) setActiveSessions(json.sessions); })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    fetch('/api/stocks/precious-metals')
      .then((r) => r.json())
      .then((json) => {
        if (json.success && json.data) {
          setMetalsData(json.data);
          if (json.data.exchangeRates) setFxRates((prev) => ({ ...prev, ...json.data.exchangeRates }));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const baseDefaults = getAutoDefaultTraderProfile();
    if (user) {
      setTwoFactorEnabled(Boolean(user.twoFactorEnabled));
      try {
        const saved = localStorage.getItem(getProfileStorageKey(user.id));
        const parsed = saved ? cleanProfileData(JSON.parse(saved)) : {};
        const merged = {
          ...baseDefaults,
          ...parsed,
          ...cleanProfileData(user.traderProfile || {}),
          minBalance: user.minBalance !== undefined ? Number(user.minBalance) : (parsed.minBalance !== undefined ? Number(parsed.minBalance) : 100),
          name: user.name || parsed.name || baseDefaults.name,
          traderName: user.name || parsed.traderName || baseDefaults.traderName
        };
        setTraderProfile(merged);
        setProfileForm(merged);
        if (merged.currency) setActiveCurrency(merged.currency);
      } catch (_) {}
    } else {
      setTraderProfile(baseDefaults);
      setProfileForm(baseDefaults);
      setActiveCurrency(baseDefaults.currency || 'USD');
    }
    try {
      const savedPrefs = localStorage.getItem(getWorkstationPrefsKey(user?.id));
      setWorkstationPrefs(savedPrefs ? { ...DEFAULT_WORKSTATION_PREFS, ...JSON.parse(savedPrefs) } : { ...DEFAULT_WORKSTATION_PREFS });
    } catch (_) {}
  }, [user?.id, user?.minBalance, user?.name]);

  const updateTraderProfile = (updates) => {
    setTraderProfile((prev) => {
      const next = {
        ...prev,
        ...updates,
        traderName: updates.traderName || updates.name || prev.traderName || prev.name,
        name: updates.name || updates.traderName || prev.name || prev.traderName,
        minBalance: updates.minBalance !== undefined ? parseFloat(updates.minBalance) : (prev.minBalance !== undefined ? parseFloat(prev.minBalance) : 100),
        role: updates.role || updates.tradingPersona || prev.role || prev.tradingPersona,
        tradingPersona: updates.tradingPersona || updates.role || prev.tradingPersona || prev.role,
        experience: updates.experience || updates.experienceLevel || prev.experience || prev.experienceLevel,
        experienceLevel: updates.experienceLevel || updates.experience || prev.experienceLevel || prev.experience,
        preferredHub: updates.preferredHub || updates.primaryHub || prev.preferredHub || prev.primaryHub,
        primaryHub: updates.primaryHub || updates.preferredHub || prev.primaryHub || prev.preferredHub,
        goldAllocation: updates.targetGoldAlloc ?? updates.goldAllocation ?? prev.targetGoldAlloc ?? prev.goldAllocation ?? 40,
        targetGoldAlloc: updates.targetGoldAlloc ?? updates.goldAllocation ?? prev.targetGoldAlloc ?? prev.goldAllocation ?? 40,
        silverAllocation: updates.targetSilverAlloc ?? updates.silverAllocation ?? prev.targetSilverAlloc ?? prev.silverAllocation ?? 25,
        targetSilverAlloc: updates.targetSilverAlloc ?? updates.silverAllocation ?? prev.targetSilverAlloc ?? prev.silverAllocation ?? 25,
        cashAllocation: updates.targetCashAlloc ?? updates.cashAllocation ?? prev.targetCashAlloc ?? prev.cashAllocation ?? 35,
        targetCashAlloc: updates.targetCashAlloc ?? updates.cashAllocation ?? prev.targetCashAlloc ?? prev.cashAllocation ?? 35
      };
      setProfileForm(next);
      if (next.currency) setActiveCurrency(next.currency);
      try {
        localStorage.setItem(getProfileStorageKey(user?.id), JSON.stringify(next));
        if (!user) localStorage.setItem('trader_extended_profile', JSON.stringify(next));
      } catch (_) {}
      window.dispatchEvent(new CustomEvent('trader_profile_updated', { detail: next }));
      return next;
    });
    if (token) {
      updateProfile({
        name: updates.name || profileForm.name || user?.name,
        minBalance: updates.minBalance !== undefined ? parseFloat(updates.minBalance) : profileForm.minBalance,
        traderProfile: updates
      }).catch(() => {});
    }
    showToast('Profile saved');
  };

  // Helpers
  const maskIdNumber = (id) => {
    if (!id || typeof id !== 'string') return '';
    const str = id.trim();
    if (!str || str === 'P89201452') return '';
    return str.length <= 4 ? str : `${str.slice(0, 2)}••••${str.slice(-2)}`;
  };

  const getKycCompletion = (form) => {
    const fields = ['legalName', 'dob', 'gender', 'nationality', 'idType', 'idNumber', 'streetAddress', 'city', 'stateProvince', 'postalCode', 'taxId', 'annualIncome', 'sourceOfWealth'];
    let filled = fields.filter((k) => form[k] && String(form[k]).trim().length > 0).length;
    if (form.fatcaAccepted) filled++;
    if (form.idDocumentUploaded) filled++;
    return Math.round((filled / (fields.length + 2)) * 100);
  };

  const validateKycForm = (form) => {
    const errors = {};
    if (!form.legalName?.trim()) errors.legalName = 'Full legal name is required';
    if (!form.dob?.trim()) {
      errors.dob = 'Date of birth is required';
    } else if (new Date().getFullYear() - new Date(form.dob).getFullYear() < 18) {
      errors.dob = 'Must be at least 18 years old';
    }
    if (!form.gender) errors.gender = 'Gender is required';
    if (!form.nationality?.trim()) errors.nationality = 'Nationality is required';
    if (!form.idNumber?.trim()) errors.idNumber = 'Government ID number is required';
    if (!form.streetAddress?.trim()) errors.streetAddress = 'Street address is required';
    if (!form.city?.trim()) errors.city = 'City is required';
    if (!form.stateProvince?.trim()) errors.stateProvince = 'State / Province is required';
    if (!form.postalCode?.trim()) errors.postalCode = 'Postal code is required';
    if (!form.taxId?.trim()) errors.taxId = 'Tax ID / PAN is required';
    if (!form.fatcaAccepted) errors.fatcaAccepted = 'FATCA declaration must be confirmed';
    return errors;
  };

  const handleIdUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sizeStr = `${(file.size / (1024 * 1024)).toFixed(2)} MB`;
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        setProfileForm((prev) => ({
          ...prev,
          idDocumentName: file.name,
          idDocumentSize: sizeStr,
          idDocumentPreview: evt.target.result,
          idDocumentUploaded: true,
          kycStatus: prev.kycStatus === 'VERIFIED' ? 'VERIFIED' : 'PENDING'
        }));
      };
      reader.readAsDataURL(file);
    } else {
      setProfileForm((prev) => ({
        ...prev,
        idDocumentName: file.name,
        idDocumentSize: sizeStr,
        idDocumentPreview: null,
        idDocumentUploaded: true,
        kycStatus: prev.kycStatus === 'VERIFIED' ? 'VERIFIED' : 'PENDING'
      }));
    }
  };

  const handleAddressUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sizeStr = `${(file.size / (1024 * 1024)).toFixed(2)} MB`;
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        setProfileForm((prev) => ({
          ...prev,
          addressDocumentName: file.name,
          addressDocumentSize: sizeStr,
          addressDocumentPreview: evt.target.result,
          addressDocumentUploaded: true
        }));
      };
      reader.readAsDataURL(file);
    } else {
      setProfileForm((prev) => ({
        ...prev,
        addressDocumentName: file.name,
        addressDocumentSize: sizeStr,
        addressDocumentPreview: null,
        addressDocumentUploaded: true
      }));
    }
  };

  const handleClearIdDoc = () => {
    if (idFileInputRef.current) idFileInputRef.current.value = '';
    setProfileForm((prev) => ({
      ...prev,
      idDocumentName: '',
      idDocumentSize: '',
      idDocumentPreview: null,
      idDocumentUploaded: false
    }));
  };

  const handleClearAddressDoc = () => {
    if (addressFileInputRef.current) addressFileInputRef.current.value = '';
    setProfileForm((prev) => ({
      ...prev,
      addressDocumentName: '',
      addressDocumentSize: '',
      addressDocumentPreview: null,
      addressDocumentUploaded: false
    }));
  };

  const handleAllocationChange = (asset, rawVal) => {
    const val = Math.max(0, Math.min(100, Math.round(Number(rawVal) || 0)));
    setProfileForm((prev) => {
      let g = Number(prev.targetGoldAlloc ?? prev.goldAllocation ?? 40);
      let s = Number(prev.targetSilverAlloc ?? prev.silverAllocation ?? 25);
      let c = Number(prev.targetCashAlloc ?? prev.cashAllocation ?? 35);
      if (asset === 'gold') {
        g = val;
        if (g + s > 100) s = 100 - g;
        c = Math.max(0, 100 - g - s);
      } else if (asset === 'silver') {
        s = val;
        if (g + s > 100) g = 100 - s;
        c = Math.max(0, 100 - g - s);
      } else {
        c = val;
        const rem = 100 - c;
        const gs = g + s;
        if (gs > 0) {
          g = Math.round((g / gs) * rem);
          s = Math.max(0, rem - g);
        } else {
          g = Math.round(rem * 0.6);
          s = Math.max(0, rem - g);
        }
      }
      return {
        ...prev,
        goldAllocation: g,
        targetGoldAlloc: g,
        silverAllocation: s,
        targetSilverAlloc: s,
        cashAllocation: c,
        targetCashAlloc: c
      };
    });
  };

  const applyAllocationPreset = (g, s, c) => {
    setProfileForm((prev) => ({
      ...prev,
      goldAllocation: g,
      targetGoldAlloc: g,
      silverAllocation: s,
      targetSilverAlloc: s,
      cashAllocation: c,
      targetCashAlloc: c
    }));
  };

  const toggleMarketSegment = (seg) => {
    setProfileForm((prev) => {
      const current = Array.isArray(prev.marketSegments) ? prev.marketSegments : ['US Equities', 'Bullion Spot'];
      const exists = current.includes(seg);
      const next = exists
        ? (current.length > 1 ? current.filter((x) => x !== seg) : current)
        : [...current, seg];
      return { ...prev, marketSegments: next };
    });
  };

  const handleSaveKycDraft = async () => {
    setKycErrors({});
    setKycAlert('');
    const nextStatus = profileForm.kycStatus === 'VERIFIED' ? 'VERIFIED' : (getKycCompletion(profileForm) > 0 ? 'PENDING' : 'NOT_SUBMITTED');
    const updated = { ...profileForm, kycStatus: nextStatus };
    updateTraderProfile(updated);
    if (token) {
      try {
        await updateProfile({ traderProfile: updated });
      } catch (_) {}
    }
    showToast('KYC draft saved — resume anytime');
  };

  const handleSaveIdentity = async (e) => {
    if (e) e.preventDefault();
    const updated = { ...profileForm };
    updateTraderProfile(updated);
    if (token) {
      try {
        await updateProfile({
          name: profileForm.name || user?.name,
          phone: profileForm.phone !== undefined ? profileForm.phone.trim() : (user?.phone || ''),
          minBalance: profileForm.minBalance !== undefined ? parseFloat(profileForm.minBalance) : (user?.minBalance || 100),
          traderProfile: updated
        });
      } catch (_) {}
    }
  };

  const handleSubmitKyc = async (e) => {
    if (e) e.preventDefault();
    const errs = validateKycForm(profileForm);
    if (Object.keys(errs).length > 0) {
      setKycErrors(errs);
      setKycAlert('Complete all required fields marked with * before submitting KYC.');
      return;
    }
    setKycErrors({});
    setKycAlert('');
    const updated = { ...profileForm, kycStatus: 'VERIFIED' };
    updateTraderProfile(updated);
    if (token) {
      try {
        await updateProfile({ traderProfile: updated });
      } catch (_) {}
    }
    showToast('KYC identity verification submitted');
  };

  const handleSaveName = async () => {
    if (!editName.trim()) return;
    setUpdatingName(true);
    setNameError('');
    try {
      await updateProfile(editName.trim());
      setIsEditingName(false);
      showToast('Account name updated');
    } catch (err) {
      setNameError(err.message || 'Failed to update name');
    } finally {
      setUpdatingName(false);
    }
  };

  const handleSavePhone = async () => {
    setUpdatingPhone(true);
    try {
      await updateProfile({ phone: phoneInput.trim() });
      setIsEditingPhone(false);
      showToast('Phone number updated');
    } catch (_) {
    } finally {
      setUpdatingPhone(false);
    }
  };

  const handleCopyUid = () => {
    const uid = (user?.id || 'usr_demo').toUpperCase();
    if (navigator?.clipboard?.writeText) navigator.clipboard.writeText(uid);
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 1800);
  };

  const handleCurrencySwitch = (code) => {
    setActiveCurrency(code);
    setProfileForm((prev) => ({ ...prev, currency: code }));
    updateTraderProfile({ currency: code });
  };

  const handleAutoDetectRegion = () => {
    const detected = detectLocalTraderRegion();
    setProfileForm((prev) => ({ ...prev, ...detected }));
    updateTraderProfile(detected);
    showToast(`Detected ${detected.country} · ${detected.preferredHub}`);
  };

  const handleRegionSelect = (regionId) => {
    const reg = TRADER_REGIONS.find((r) => r.id === regionId);
    if (reg) {
      const updates = {
        regionId: reg.id,
        country: reg.name,
        currency: reg.currency,
        preferredHub: reg.defaultCity,
        primaryHub: reg.defaultCity
      };
      setProfileForm((prev) => ({ ...prev, ...updates }));
      updateTraderProfile(updates);
    }
  };

  // Security actions
  const handleToggle2FA = async () => {
    if (!token) return;
    try {
      if (twoFactorSetupPending && !twoFactorEnabled) {
        setTwoFactorSetupPending(false);
        setTwoFactorKey('');
        setTwoFactorQrUrl('');
        setTwoFactorVerifyCode('');
        setSecActionMsg('');
        return;
      }
      if (twoFactorEnabled) {
        const res = await fetch('/api/auth/2fa/toggle', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
        const json = await res.json();
        if (json.success) {
          setTwoFactorEnabled(false);
          setTwoFactorKey('');
          setTwoFactorQrUrl('');
          setTwoFactorSetupPending(false);
          setSecActionMsg(json.message || '2FA disabled.');
        }
        return;
      }
      const res = await fetch('/api/auth/2fa/setup', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      const json = await res.json();
      if (json.success) {
        setTwoFactorKey(json.setupKey || json.secret || '');
        setTwoFactorQrUrl(json.qrCodeUrl || '');
        setTwoFactorSetupPending(true);
        setSecActionMsg(json.message || 'Scan the QR code and verify a 6-digit code to activate 2FA.');
      }
    } catch (_) {}
  };

  const handleVerify2FASetup = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!token || !/^\d{6}$/.test(twoFactorVerifyCode.trim())) {
      setSecActionMsg('Enter a valid 6-digit authenticator code.');
      return;
    }
    try {
      const res = await fetch('/api/auth/2fa/verify-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ code: twoFactorVerifyCode.trim() })
      });
      const json = await res.json();
      if (json.success) {
        setTwoFactorEnabled(true);
        setTwoFactorSetupPending(false);
        setTwoFactorVerifyCode('');
        setSecActionMsg(json.message || 'TOTP 2FA is now active.');
        showToast('2FA enabled');
      } else {
        setSecActionMsg(json.error || 'Verification failed.');
      }
    } catch (_) {
      setSecActionMsg('Could not verify 2FA code.');
    }
  };

  const handleChangePassword = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!changePwForm.newPassword || changePwForm.newPassword.length < 8) {
      setChangePwError('New password must be at least 8 characters.');
      return;
    }
    if (changePwForm.newPassword !== changePwForm.confirmPassword) {
      setChangePwError('New passwords do not match.');
      return;
    }
    setChangePwStatus('loading');
    setChangePwError('');
    try {
      await changePassword(changePwForm.currentPassword, changePwForm.newPassword);
      setChangePwStatus('success');
      setChangePwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showToast('Password updated');
      setTimeout(() => setChangePwStatus(null), 3000);
    } catch (err) {
      setChangePwError(err.message);
      setChangePwStatus('error');
    }
  };

  const handleRevokeSession = async (sessionId, revokeAll = false) => {
    if (!token) return;
    try {
      const res = await fetch('/api/auth/sessions/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ sessionId, revokeAll })
      });
      const json = await res.json();
      if (json.success) {
        if (json.token) {
          if (updateToken) updateToken(json.token);
          else localStorage.setItem('auratrade_token', json.token);
        }
        if (Array.isArray(json.sessions)) setActiveSessions(json.sessions);
        setSecActionMsg(json.message || 'Other sessions revoked.');
        showToast('Sessions updated');
      }
    } catch (_) {}
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      const res = await fetch('/api/portfolio/reset', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (data.success) {
        if (onResetPortfolio) await onResetPortfolio();
        setConfirmResetPortfolio(false);
        showToast('Paper account reset to $1,000.00');
      }
    } catch (_) {
    } finally {
      setResetting(false);
    }
  };

  const handleExportMyData = async () => {
    if (!token) return;
    setDataRightsErr('');
    setDataRightsMsg('Preparing your JSON export...');
    try {
      const res = await fetch('/api/auth/me/export', { headers: { Authorization: `Bearer ${token}` } });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setDataRightsErr(json.error || 'Could not export account data.');
        setDataRightsMsg('');
        return;
      }
      const blob = new Blob([JSON.stringify(json.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `auratrade-account-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDataRightsMsg('Account data downloaded (JSON).');
    } catch (_) {
      setDataRightsErr('Failed to download account data.');
      setDataRightsMsg('');
    }
  };

  const handleDeleteMyAccount = async () => {
    if (!token) return;
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setDataRightsErr('Type DELETE in the confirmation box first.');
      return;
    }
    setDeletingAccount(true);
    setDataRightsErr('');
    try {
      const res = await fetch('/api/auth/me', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ confirmText: 'DELETE', password: erasurePassword || undefined })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setDataRightsErr(json.error || 'Account deletion failed.');
        return;
      }
      if (typeof logout === 'function') logout();
    } catch (_) {
      setDataRightsErr('Network error while deleting account.');
    } finally {
      setDeletingAccount(false);
    }
  };

  // Currency formatter
  const currentRegion = TRADER_REGIONS.find((r) => r.id === (traderProfile.regionId || 'US')) || TRADER_REGIONS[0];
  const currentCurrency = WORLD_CURRENCIES[activeCurrency || traderProfile.currency || 'USD'] || WORLD_CURRENCIES.USD;
  const activeFxRate = fxRates[currentCurrency.code] || 1.0;

  const fmtMoney = (usdVal, decimals = 2) => {
    const n = Number(usdVal || 0) * activeFxRate;
    const neg = n < 0;
    const abs = Math.abs(n);
    const isRound = (currentCurrency.code === 'INR' && abs >= 1000) || currentCurrency.code === 'JPY';
    const d = isRound ? 0 : decimals;
    const sp = currentCurrency.symbol.length > 1 ? ' ' : '';
    return `${neg ? '-' : ''}${currentCurrency.symbol}${sp}${abs.toLocaleString(currentCurrency.locale || 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
  };

  const fmtSigned = (usdVal, decimals = 2) => {
    const n = Number(usdVal || 0);
    return `${n >= 0 ? '+' : ''}${fmtMoney(n, decimals)}`;
  };

  if (!user) {
    return (
      <div className="tp-panel motion-entry" style={{ padding: '3rem 2rem', textAlign: 'center', maxWidth: '520px', margin: '3rem auto', alignItems: 'center' }}>
        <div className="tp-avatar" style={{ width: '58px', height: '58px' }}>
          <User size={26} />
        </div>
        <h2 className="tp-name">Trader Account Required</h2>
        <p className="tp-section-sub" style={{ maxWidth: '380px', lineHeight: 1.55 }}>
          Sign in to access your account dashboard, KYC identity profile, security controls, and live feed integrations.
        </p>
        <button type="button" className="btn btn-primary tp-banner-btn" onClick={() => onNavigateTab && onNavigateTab('dashboard')}>
          Launch Workstation
        </button>
      </div>
    );
  }

  // Portfolio metrics
  const cashBalance = portfolio?.cashBalance !== undefined ? Number(portfolio.cashBalance) : 1000;
  const investedValue = Number(portfolio?.investedValue) || 0;
  const totalValue = Number(portfolio?.totalPortfolioValue) || (cashBalance + investedValue);
  const unrealizedPnL = Number(portfolio?.totalUnrealizedPnL) || 0;
  const pnlPercent = Number(portfolio?.totalPnLPercent) || 0;
  const realizedPnL = Number(portfolio?.realizedPnL) || 0;
  const holdings = portfolio?.holdings || [];
  const transactions = portfolio?.transactions || [];
  const activeAlertsCount = alerts.filter((a) => a.status === 'ACTIVE').length;

  const minBalance = Number(profileForm.minBalance ?? traderProfile.minBalance ?? user?.minBalance ?? 100);
  const safeTradingPower = Math.max(0, cashBalance - minBalance);
  const safeZoneStatus = cashBalance < minBalance ? 'BREACHED' : (cashBalance <= minBalance * 1.15 ? 'WARNING' : 'OPTIMAL');
  const safeReserveRatio = cashBalance > 0 ? Math.min(100, Math.round((minBalance / cashBalance) * 100)) : 100;
  const cashPercent = totalValue > 0 ? Math.round((cashBalance / totalValue) * 100) : 100;

  const isKycVerified = traderProfile.kycStatus === 'VERIFIED' && Boolean(traderProfile.idNumber || traderProfile.idDocumentUploaded);
  const isKycPending = traderProfile.kycStatus === 'PENDING';
  const kycPct = getKycCompletion(profileForm);

  // Unique Account Readiness Score (0-100): KYC 40%, 2FA 25%, Safe Reserve 20%, Verified Mobile 15%
  const readinessScore = Math.min(100, Math.round(
    (isKycVerified ? 40 : Math.round((kycPct / 100) * 40)) +
    (twoFactorEnabled ? 25 : 0) +
    (safeZoneStatus === 'OPTIMAL' ? 20 : safeZoneStatus === 'WARNING' ? 10 : 0) +
    (user.phone ? 15 : 0)
  ));
  const ringRadius = 29;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - readinessScore / 100);

  const activeAlertsList = alerts.filter((a) => a.status === 'ACTIVE');
  const goldTargetPct = Number(traderProfile.targetGoldAlloc ?? traderProfile.goldAllocation ?? 40);
  const silverTargetPct = Number(traderProfile.targetSilverAlloc ?? traderProfile.silverAllocation ?? 25);
  const cashTargetPct = Number(traderProfile.targetCashAlloc ?? traderProfile.cashAllocation ?? 35);

  const formattedDate = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : 'Active Trader';

  // Bullion metrics
  const goldSpotUsd = Number(metalsData?.gold?.spotPrice || metalsData?.spotGold?.price || metalsData?.goldPriceUsd) || 3695.0;
  const silverSpotUsd = Number(metalsData?.silver?.spotPrice || metalsData?.spotSilver?.price || metalsData?.silverPriceUsd) || 44.9;
  const goldOz = cashBalance > 0 ? cashBalance / goldSpotUsd : 0;
  const goldGrams = goldOz * 31.1035;
  const goldTola = goldGrams / 11.6638;
  const silverOz = cashBalance > 0 ? cashBalance / silverSpotUsd : 0;
  const silverKg = (silverOz * 31.1035) / 1000;

  // Filtered ledger
  const filteredTx = transactions.filter((tx) => {
    if (ledgerFilter !== 'ALL' && tx.type !== ledgerFilter) return false;
    if (ledgerSearch.trim()) {
      const q = ledgerSearch.trim().toLowerCase();
      return String(tx.symbol || '').toLowerCase().includes(q) || String(tx.type || '').toLowerCase().includes(q) || String(tx.note || '').toLowerCase().includes(q);
    }
    return true;
  });

  const handleExportLedgerCsv = () => {
    const headers = ['Timestamp', 'Type', 'Symbol', 'Shares', 'PriceUSD', 'TotalUSD', 'RealizedPnL'];
    const rows = transactions.map((t) => [
      t.timestamp ? `"${new Date(t.timestamp).toLocaleString()}"` : '""',
      `"${t.type || ''}"`,
      `"${t.symbol || ''}"`,
      Number(t.shares || 0),
      Number(t.price || 0).toFixed(2),
      Number(t.netTotal ?? (Number(t.shares || 0) * Number(t.price || 0))).toFixed(2),
      Number(t.realizedPnL || 0).toFixed(2)
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const a = document.createElement('a');
    a.href = encodeURI(csv);
    a.download = `auratrade_ledger_${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="tp-root motion-entry">
      {toastMsg && (
        <div className="tp-toast">
          <CheckCircle2 size={15} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* =====================================================================
          1. EXECUTIVE TRADER HERO + 5-COLUMN ACCOUNT METADATA STRIP
         ===================================================================== */}
      <div className="tp-hero">
        <div className="tp-hero-top">
          <div className="tp-identity">
            <div className="tp-avatar">
              {user.name ? user.name[0].toUpperCase() : 'T'}
              <span className="tp-avatar-dot" title="Active Session • Connected to Live Feeds" />
            </div>

            <div className="tp-identity-body">
              <div className="tp-name-row">
                {isEditingName ? (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="input-field"
                      style={{ height: '30px', width: '190px', padding: '0 0.6rem', fontSize: '0.9rem', fontWeight: 700 }}
                      autoFocus
                    />
                    <button type="button" className="btn btn-primary" onClick={handleSaveName} disabled={updatingName} style={{ height: '30px', padding: '0 0.6rem' }}>
                      {updatingName ? <RefreshCw size={12} className="spin" /> : <Check size={13} />}
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => setIsEditingName(false)} style={{ height: '30px', padding: '0 0.55rem' }}>
                      <X size={13} />
                    </button>
                  </div>
                ) : (
                  <>
                    <h1 className="tp-name">{user.name || 'Trader Pro'}</h1>
                    <button
                      type="button"
                      className="tp-icon-ghost"
                      onClick={() => { setIsEditingName(true); setEditName(user.name || ''); }}
                      title="Edit Account Holder Name"
                    >
                      <Edit2 size={13} />
                    </button>
                  </>
                )}

                {isKycVerified ? (
                  <span className="tp-pill is-good"><CheckCircle2 size={11} /> KYC Verified</span>
                ) : isKycPending ? (
                  <span className="tp-pill is-warn"><Clock size={11} /> KYC Pending</span>
                ) : (
                  <button
                    type="button"
                    className="tp-pill is-warn is-clickable"
                    onClick={() => { setActiveTab('profile'); setProfileSubView('kyc'); }}
                  >
                    <AlertCircle size={11} /> KYC Required
                  </button>
                )}

                <span className="tp-pill">
                  <Award size={11} /> {traderProfile.experienceLevel?.split(' ')[0] || 'Standard'} Trader
                </span>

                {minBalance > 0 && (
                  <span className={`tp-pill ${safeZoneStatus === 'OPTIMAL' ? 'is-good' : 'is-warn'}`}>
                    <ShieldCheck size={11} /> Safe Reserve: ${minBalance.toLocaleString()}
                  </span>
                )}
              </div>

              {nameError && <span className="tp-field-err">{nameError}</span>}

              <div className="tp-subline">
                <span>{traderProfile.tradingPersona || 'Active Trader'}</span>
                <span aria-hidden="true">·</span>
                <span>Risk: <strong>{traderProfile.riskAppetite || 'Moderate Growth'}</strong></span>
                <span aria-hidden="true">·</span>
                <span>Clearance: <strong style={{ color: 'var(--bull-green)' }}>Spot &amp; Margin (T+0)</strong></span>
              </div>
            </div>
          </div>

          <div className="tp-banner-actions">
            <button type="button" className="btn btn-primary tp-banner-btn" onClick={() => setShowDepositModal(true)}>
              <PlusCircle size={15} /> Deposit Funds
            </button>
            <button type="button" className="btn btn-secondary tp-banner-btn" onClick={() => onNavigateTab && onNavigateTab('dashboard')}>
              <Zap size={14} /> Workstation
            </button>
          </div>
        </div>

        {/* Structured 5-Column Equal Account Metadata Strip */}
        <div className="tp-meta-grid">
          <div className="tp-meta-cell" title={`Client UID: ${(user.id || 'usr_demo').toUpperCase()}`}>
            <span className="tp-meta-label">Client UID</span>
            <div className="tp-meta-val-row">
              <span className="tp-meta-val font-mono" style={{ color: 'var(--accent-cyan)' }}>
                {(user.id || 'usr_demo').slice(0, 16).toUpperCase()}
              </span>
              <button type="button" className="tp-icon-ghost" onClick={handleCopyUid} title="Copy Client UID" aria-label="Copy Client UID">
                {copiedUid ? <Check size={12} style={{ color: 'var(--bull-green)' }} /> : <Copy size={12} />}
              </button>
            </div>
          </div>

          <div className="tp-meta-cell" title={user.email}>
            <span className="tp-meta-label"><Mail size={11} /> Email</span>
            <div className="tp-meta-val-row">
              <span className="tp-meta-val">{user.email}</span>
            </div>
          </div>

          <div className="tp-meta-cell" title="Contact Mobile">
            <span className="tp-meta-label"><Smartphone size={11} /> Mobile</span>
            <div className="tp-meta-val-row">
              {isEditingPhone ? (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', width: '100%' }}>
                  <input
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="+1 555-0100"
                    className="input-field font-mono"
                    style={{ height: '24px', width: '122px', padding: '0 6px', fontSize: '0.73rem' }}
                    autoFocus
                  />
                  <button type="button" className="btn btn-primary" onClick={handleSavePhone} disabled={updatingPhone} style={{ height: '24px', padding: '0 6px' }}>
                    <Check size={11} />
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => setIsEditingPhone(false)} style={{ height: '24px', padding: '0 6px' }}>
                    <X size={11} />
                  </button>
                </div>
              ) : user.phone ? (
                <>
                  <span className="tp-meta-val font-mono">{user.phone}</span>
                  <button type="button" className="tp-icon-ghost" onClick={() => { setIsEditingPhone(true); setPhoneInput(user.phone || ''); }} title="Edit Mobile">
                    <Edit2 size={11} />
                  </button>
                </>
              ) : (
                <>
                  <span className="tp-meta-val is-muted">Not Provided</span>
                  <button type="button" className="tp-inline-chip-btn" onClick={() => { setIsEditingPhone(true); setPhoneInput(''); }}>
                    + Add
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="tp-meta-cell" title="Regulatory KYC ID">
            <span className="tp-meta-label"><IdCard size={11} /> KYC ID</span>
            <div className="tp-meta-val-row">
              {isKycVerified && traderProfile.idNumber ? (
                <span className="tp-meta-val font-mono" style={{ color: 'var(--bull-green)' }}>
                  {traderProfile.idType || 'ID'} · {maskIdNumber(traderProfile.idNumber)}
                </span>
              ) : (
                <>
                  <span className="tp-meta-val is-muted">Not Submitted</span>
                  <button type="button" className="tp-inline-chip-btn" onClick={() => { setActiveTab('profile'); setProfileSubView('kyc'); }}>
                    Verify →
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="tp-meta-cell" title={`${traderProfile.preferredHub || currentRegion.defaultCity} · Joined ${formattedDate}`}>
            <span className="tp-meta-label"><Globe size={11} /> Trade Hub · Joined</span>
            <div className="tp-meta-val-row">
              <span className="tp-meta-val">
                {traderProfile.preferredHub || currentRegion.defaultCity}
                <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}> · {formattedDate}</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          2. FULL-WIDTH EQUAL-LEVEL HORIZONTAL TAB BAR
         ===================================================================== */}
      <nav className="tp-nav-bar" aria-label="Trader Profile Sections">
        <div className="tp-tab-track">
          <button type="button" className={`tp-tab-btn${activeTab === 'overview' ? ' is-active' : ''}`} onClick={() => setActiveTab('overview')}>
            <Briefcase size={14} /><span>Overview</span>
          </button>
          <button type="button" className={`tp-tab-btn${activeTab === 'profile' ? ' is-active' : ''}`} onClick={() => setActiveTab('profile')}>
            <IdCard size={14} /><span>Profile &amp; KYC</span>
            <span className="tp-tab-badge">{isKycVerified ? '✓' : `${kycPct}%`}</span>
          </button>
          <button type="button" className={`tp-tab-btn${activeTab === 'bullion' ? ' is-active' : ''}`} onClick={() => setActiveTab('bullion')}>
            <Coins size={14} /><span>Bullion Power</span>
          </button>
          <button type="button" className={`tp-tab-btn${activeTab === 'holdings' ? ' is-active' : ''}`} onClick={() => setActiveTab('holdings')}>
            <Layers size={14} /><span>Holdings &amp; Ledger</span>
            <span className="tp-tab-badge">{holdings.length}</span>
          </button>
          <button type="button" className={`tp-tab-btn${activeTab === 'security' ? ' is-active' : ''}`} onClick={() => setActiveTab('security')}>
            <Shield size={14} /><span>Security &amp; Privacy</span>
            <span className="tp-tab-badge">{twoFactorEnabled ? '2FA' : 'OFF'}</span>
          </button>
          <button type="button" className={`tp-tab-btn${activeTab === 'settings' ? ' is-active' : ''}`} onClick={() => setActiveTab('settings')}>
            <SlidersHorizontal size={14} /><span>Preferences</span>
          </button>
        </div>
      </nav>

      {/* =====================================================================
          3. TAB CONTENT PANELS (FULL-WIDTH EXECUTIVE COCKPIT)
         ===================================================================== */}
      <main style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem', minWidth: 0 }}>
        {/* -----------------------------------------------------------------
            TAB 1: OVERVIEW & SUMMARY (EXECUTIVE BENTO)
           ----------------------------------------------------------------- */}
        {activeTab === 'overview' && (
          <>
            <div className="tp-bento">
              {/* LEFT PRIMARY COLUMN: Portfolio Equity & Safe Zone */}
              <div className="tp-panel">
                <div className="tp-panel-head">
                  <div>
                    <h2 className="tp-panel-title">Portfolio Equity &amp; Purchasing Power</h2>
                    <p className="tp-panel-desc">Real-time multi-currency valuation, deployable buying power, and safe zone buffer.</p>
                  </div>
                  <span className="tp-pill is-good">● LIVE VALUATION</span>
                </div>

                {/* Clean Currency Pill Strip */}
                <div className="tp-curr-strip">
                  <div className="tp-curr-pills">
                    {['USD', 'INR', 'GBP', 'EUR', 'AED'].map((code) => {
                      const c = WORLD_CURRENCIES[code];
                      return (
                        <button
                          key={code}
                          type="button"
                          className={`tp-curr-pill${currentCurrency.code === code ? ' is-active' : ''}`}
                          onClick={() => handleCurrencySwitch(code)}
                        >
                          {c.symbol} {code}
                        </button>
                      );
                    })}
                    <ModernSelect
                      variant="pill"
                      className="font-mono"
                      ariaLabel="More currencies"
                      menuTitle="Display Currency"
                      menuWidth={240}
                      value={currentCurrency.code}
                      onChange={handleCurrencySwitch}
                      options={Object.values(WORLD_CURRENCIES).map((c) => ({
                        value: c.code,
                        label: `${c.code} (${c.symbol}) — ${c.name}`,
                        shortLabel: `${c.code} (${c.symbol}) — ${c.name}`
                      }))}
                    />
                  </div>
                  <span className="font-mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    1 USD = {activeFxRate.toFixed(2)} {currentCurrency.code}
                  </span>
                </div>

                {/* Total Portfolio Equity Spotlight */}
                <div className="tp-equity-hero">
                  <div>
                    <div style={{ fontSize: '0.67rem', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>
                      Total Portfolio Equity ({currentCurrency.code})
                    </div>
                    <div className="tp-equity-val">{fmtMoney(totalValue)}</div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.3rem' }}>
                    <span className="tp-pill is-gold font-mono">
                      {currentCurrency.code !== 'USD' ? `Base: $${totalValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD` : `${currentRegion.name} Desk · Base USD`}
                    </span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      Realized P&amp;L: <strong className={`font-mono ${realizedPnL >= 0 ? 'text-bull' : 'text-bear'}`}>{fmtSigned(realizedPnL)}</strong>
                    </span>
                  </div>
                </div>

                {/* 3 Equal-Height Balance Metric Cards */}
                <div className="tp-tri-grid">
                  <div className="tp-mini-card">
                    <div className="tp-mini-label"><span>Cash Balance</span><Wallet size={13} style={{ color: 'var(--bull-green)' }} /></div>
                    <div className="tp-mini-val text-bull">{fmtMoney(cashBalance)}</div>
                    <div className="tp-mini-sub">{cashPercent}% portfolio liquidity</div>
                  </div>

                  <div className="tp-mini-card">
                    <div className="tp-mini-label"><span>Invested Capital</span><Layers size={13} style={{ color: 'var(--accent-cyan)' }} /></div>
                    <div className="tp-mini-val">{fmtMoney(investedValue)}</div>
                    <div className="tp-mini-sub">{holdings.length} open {holdings.length === 1 ? 'position' : 'positions'}</div>
                  </div>

                  <div className="tp-mini-card">
                    <div className="tp-mini-label">
                      <span>Unrealized P&amp;L</span>
                      {unrealizedPnL >= 0 ? <TrendingUp size={13} style={{ color: 'var(--bull-green)' }} /> : <TrendingDown size={13} style={{ color: 'var(--bear-red)' }} />}
                    </div>
                    <div className={`tp-mini-val ${unrealizedPnL >= 0 ? 'text-bull' : 'text-bear'}`}>{fmtSigned(unrealizedPnL)}</div>
                    <div className="tp-mini-sub">{pnlPercent >= 0 ? '+' : ''}{pnlPercent.toFixed(2)}% open return</div>
                  </div>
                </div>

                {/* Integrated Account Safe Zone & Capital Protection Reserve */}
                <div className="tp-safe-box" id="tp-safe-reserve">
                  <div className="tp-panel-head">
                    <h3 className="tp-panel-title" style={{ fontSize: '0.86rem' }}>
                      <ShieldCheck size={15} style={{ color: safeZoneStatus === 'OPTIMAL' ? 'var(--bull-green)' : 'var(--warning-amber)' }} />
                      Account Safe Zone &amp; Capital Protection Reserve
                    </h3>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span className={`tp-pill ${safeZoneStatus === 'OPTIMAL' ? 'is-good' : 'is-warn'}`}>
                        {safeZoneStatus === 'OPTIMAL' ? 'SAFE ZONE SECURED' : safeZoneStatus === 'WARNING' ? 'NEAR BUFFER' : 'BELOW RESERVE'}
                      </span>
                      {editingReserve ? (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                          <input
                            type="number"
                            min="0"
                            step="50"
                            className="input-field font-mono"
                            value={reserveDraft}
                            onChange={(e) => setReserveDraft(e.target.value)}
                            style={{ width: '88px', height: '28px', padding: '0 0.45rem', fontSize: '0.75rem' }}
                            autoFocus
                          />
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ height: '28px', padding: '0 0.55rem', fontSize: '0.71rem' }}
                            onClick={() => {
                              updateTraderProfile({ minBalance: Math.max(0, parseFloat(reserveDraft) || 0) });
                              setEditingReserve(false);
                            }}
                          >
                            Save
                          </button>
                          <button type="button" className="btn btn-secondary" style={{ height: '28px', padding: '0 0.45rem' }} onClick={() => setEditingReserve(false)}>
                            <X size={11} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ height: '26px', padding: '0 0.55rem', fontSize: '0.7rem' }}
                          onClick={() => { setReserveDraft(String(minBalance)); setEditingReserve(true); }}
                        >
                          Configure Reserve
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="tp-tri-grid">
                    <div className="tp-mini-card" style={{ minHeight: '78px' }}>
                      <span className="tp-mini-label">Current Cash</span>
                      <span className="tp-mini-val" style={{ fontSize: '1.05rem' }}>{fmtMoney(cashBalance)}</span>
                    </div>
                    <div className="tp-mini-card" style={{ minHeight: '78px' }}>
                      <span className="tp-mini-label">Mandatory Reserve</span>
                      <span className="tp-mini-val" style={{ fontSize: '1.05rem', color: 'var(--warning-amber)' }}>{fmtMoney(minBalance)}</span>
                    </div>
                    <div className="tp-mini-card" style={{ minHeight: '78px' }}>
                      <span className="tp-mini-label">Safe Buying Power</span>
                      <span className="tp-mini-val text-bull" style={{ fontSize: '1.05rem' }}>{fmtMoney(safeTradingPower)}</span>
                    </div>
                  </div>

                  <div className="tp-bar-track">
                    <div className="tp-bar-seg" style={{ width: `${safeReserveRatio}%`, background: 'var(--warning-amber)' }} />
                    <div className="tp-bar-seg" style={{ width: `${Math.max(0, 100 - safeReserveRatio)}%`, background: 'var(--bull-green)' }} />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                    <span>Protection Ratio: <strong className="font-mono">{safeReserveRatio}% Reserved</strong></span>
                    <span>Status: <strong style={{ color: safeZoneStatus === 'OPTIMAL' ? 'var(--bull-green)' : 'var(--warning-amber)' }}>{safeZoneStatus === 'OPTIMAL' ? 'Capital Secure' : 'Review Buffer'}</strong></span>
                  </div>
                </div>

                {/* Capital Allocation Breakdown Footer */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: 'auto' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    <span>Capital Allocation Breakdown</span>
                    <span className="font-mono" style={{ color: 'var(--bull-green)' }}>{fmtMoney(totalValue)} Total</span>
                  </div>
                  <div className="tp-bar-track">
                    <div className="tp-bar-seg" style={{ width: `${cashPercent}%`, background: 'var(--bull-green)' }} />
                    <div className="tp-bar-seg" style={{ width: `${Math.max(0, 100 - cashPercent)}%`, background: '#efc66d' }} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.71rem', color: 'var(--text-muted)' }}>
                    <span>● Available Cash: <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>{fmtMoney(cashBalance)} ({cashPercent}%)</strong></span>
                    <span>● Equities: <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>{fmtMoney(investedValue)} ({100 - cashPercent}%)</strong></span>
                  </div>
                </div>
              </div>

              {/* RIGHT EXECUTIVE COLUMN: Readiness Ring + Profile/Jurisdiction + System Status */}
              <div className="tp-bento-right">
                {/* 1. Unique Institutional Account Readiness & KYC Ring Card */}
                <div className="tp-panel">
                  <div className="tp-panel-head">
                    <h3 className="tp-panel-title"><IdCard size={15} style={{ color: 'var(--accent-primary)' }} /> Account Readiness &amp; KYC</h3>
                    <span className={`tp-pill ${isKycVerified ? 'is-good' : 'is-warn'}`}>
                      {isKycVerified ? 'VERIFIED' : isKycPending ? 'PENDING' : 'NOT SUBMITTED'}
                    </span>
                  </div>

                  <div className="tp-readiness-row">
                    <div className="tp-ring-wrap" title={`Account Readiness Score: ${readinessScore}%`}>
                      <svg width="72" height="72" viewBox="0 0 72 72" style={{ transform: 'rotate(-90deg)' }}>
                        <circle cx="36" cy="36" r={ringRadius} fill="none" stroke="var(--bg-input)" strokeWidth="6" />
                        <circle
                          cx="36"
                          cy="36"
                          r={ringRadius}
                          fill="none"
                          stroke={readinessScore >= 80 ? '#10b981' : readinessScore >= 45 ? '#efc66d' : '#f59e0b'}
                          strokeWidth="6"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={ringDashOffset}
                        />
                      </svg>
                      <span className="tp-ring-label">{readinessScore}%</span>
                    </div>

                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {readinessScore >= 85 ? 'Institutional Clearance Ready' : 'Complete Verification Checklist'}
                      </div>
                      <p className="tp-panel-desc" style={{ marginTop: '2px' }}>
                        {isKycVerified ? 'Identity proof & tax compliance confirmed.' : 'Submit ID proof & enable 2FA to reach 100% readiness.'}
                      </p>
                      <div className="tp-check-chips">
                        <span className={`tp-pill ${isKycVerified ? 'is-good' : ''}`}>KYC {isKycVerified ? '✓' : `${kycPct}%`}</span>
                        <span className={`tp-pill ${twoFactorEnabled ? 'is-good' : ''}`}>2FA {twoFactorEnabled ? '✓' : 'Off'}</span>
                        <span className={`tp-pill ${safeZoneStatus === 'OPTIMAL' ? 'is-good' : 'is-warn'}`}>Reserve ✓</span>
                      </div>
                    </div>
                  </div>

                  <div className="tp-panel-footer">
                    <button
                      type="button"
                      className="btn btn-secondary tp-panel-cta"
                      onClick={() => { setActiveTab('profile'); setProfileSubView('kyc'); }}
                    >
                      <IdCard size={13} />
                      <span>{isKycVerified ? 'View KYC Dossier' : 'Complete Identity Verification'}</span>
                    </button>
                  </div>
                </div>

                {/* 2. Trader Profile & Jurisdiction */}
                <div className="tp-panel">
                  <div className="tp-panel-head">
                    <h3 className="tp-panel-title"><Briefcase size={15} style={{ color: 'var(--bull-green)' }} /> Trader Profile &amp; Jurisdiction</h3>
                    <span className="tp-pill is-good">ACTIVE SETUP</span>
                  </div>

                  <div className="tp-kv-list">
                    <div className="tp-kv-row">
                      <span className="tp-kv-label">Jurisdiction &amp; Hub</span>
                      <span className="tp-kv-value">{currentRegion.name} · {traderProfile.preferredHub || currentRegion.defaultCity}</span>
                    </div>
                    <div className="tp-kv-row">
                      <span className="tp-kv-label">Trading Persona</span>
                      <span className="tp-kv-value">{traderProfile.tradingPersona || 'Active Trader'}</span>
                    </div>
                    <div className="tp-kv-row">
                      <span className="tp-kv-label">Experience &amp; Risk</span>
                      <span className="tp-kv-value">{traderProfile.experienceLevel || 'Advanced'} · {traderProfile.riskAppetite || 'Moderate'}</span>
                    </div>
                    <div className="tp-kv-row">
                      <span className="tp-kv-label">Target Mix</span>
                      <span className="tp-kv-value font-mono" style={{ color: 'var(--accent-primary)' }}>
                        {goldTargetPct}% Gold · {silverTargetPct}% Silver · {cashTargetPct}% Cash
                      </span>
                    </div>
                  </div>

                  <div className="tp-bar-track">
                    <div className="tp-bar-seg" style={{ width: `${goldTargetPct}%`, background: '#efc66d' }} />
                    <div className="tp-bar-seg" style={{ width: `${silverTargetPct}%`, background: '#38bdf8' }} />
                    <div className="tp-bar-seg" style={{ width: `${cashTargetPct}%`, background: '#10b981' }} />
                  </div>

                  <div className="tp-panel-footer">
                    <button type="button" className="btn btn-secondary tp-panel-cta" onClick={() => setActiveTab('bullion')}>
                      <Coins size={13} /> <span>Bullion Power</span>
                    </button>
                    <button type="button" className="btn btn-primary tp-panel-cta" onClick={() => { setActiveTab('profile'); setProfileSubView('identity'); }}>
                      <Edit2 size={13} /> <span>Edit Profile</span>
                    </button>
                  </div>
                </div>

                {/* 3. System & Connection Status */}
                <div className="tp-panel">
                  <div className="tp-panel-head">
                    <h3 className="tp-panel-title"><Activity size={15} style={{ color: 'var(--bull-green)' }} /> System &amp; Connection Status</h3>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ height: '26px', padding: '0 0.55rem', fontSize: '0.69rem' }}
                      onClick={() => onOpenSecurityCenter && onOpenSecurityCenter()}
                    >
                      Telemetry →
                    </button>
                  </div>

                  <div className="tp-sys-list">
                    <div className="tp-sys-row">
                      <div className="tp-sys-icon"><Activity size={14} style={{ color: 'var(--bull-green)' }} /></div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.63rem', fontWeight: 800, letterSpacing: '0.07em', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Market Feed WebSocket</div>
                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--bull-green)' }}>Active · Streaming Ticks</div>
                      </div>
                    </div>
                    <div className="tp-sys-row">
                      <div className="tp-sys-icon"><Zap size={14} style={{ color: 'var(--accent-primary)' }} /></div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.63rem', fontWeight: 800, letterSpacing: '0.07em', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Order Routing</div>
                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>Paper Portfolio Sandbox (0 Risk)</div>
                      </div>
                    </div>
                    <div className="tp-sys-row">
                      <div className="tp-sys-icon"><Shield size={14} style={{ color: 'var(--accent-cyan)' }} /></div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.63rem', fontWeight: 800, letterSpacing: '0.07em', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Session Security</div>
                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          {twoFactorEnabled ? 'TOTP 2FA Active' : 'Standard Session'} · {activeSessions.length || 1} Device
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* BOTTOM MATCHED ROW: Equal-Height Active Watchlist + Active Price Alerts */}
            <div className="tp-two-col" id="tp-watchlist-alerts">
              <div className="tp-panel">
                <div className="tp-panel-head">
                  <div>
                    <h3 className="tp-panel-title"><Bookmark size={15} style={{ color: 'var(--accent-primary)' }} /> Active Watchlist</h3>
                    <p className="tp-panel-desc">Bookmarked tickers streaming real-time quotes and desk alerts.</p>
                  </div>
                  <span className="tp-pill is-good font-mono">{watchlistSymbols.length} Monitored</span>
                </div>

                {watchlistSymbols.length > 0 ? (
                  <div className="tp-chip-grid">
                    {watchlistSymbols.slice(0, 12).map((sym) => (
                      <button key={sym} type="button" className="tp-symbol-chip" onClick={() => onSelectSymbol && onSelectSymbol(sym)}>
                        <span>{sym}</span>
                        <ArrowRight size={11} style={{ opacity: 0.6, flexShrink: 0 }} />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div style={{ padding: '1.15rem', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', textAlign: 'center', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    No symbols bookmarked yet. Star any ticker from the Screener or Workstation.
                  </div>
                )}

                <div className="tp-panel-footer">
                  <button type="button" className="btn btn-secondary tp-panel-cta" onClick={() => onNavigateTab && onNavigateTab('watchlist-alerts')}>
                    <span>View Full Watchlist Desk</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>

              <div className="tp-panel">
                <div className="tp-panel-head">
                  <div>
                    <h3 className="tp-panel-title"><Bell size={15} style={{ color: 'var(--warning-amber)' }} /> Active Price Alerts</h3>
                    <p className="tp-panel-desc">Real-time triggers monitoring live ticks for price, RSI, or volume breaches.</p>
                  </div>
                  <span className={`tp-pill font-mono ${activeAlertsCount > 0 ? 'is-gold' : ''}`}>{activeAlertsCount} Armed</span>
                </div>

                {activeAlertsList.length > 0 ? (
                  <div className="tp-kv-list">
                    {activeAlertsList.slice(0, 4).map((al) => (
                      <div key={al.id} className="tp-kv-row">
                        <span className="font-mono" style={{ fontWeight: 800, color: 'var(--accent-cyan)' }}>{al.symbol}</span>
                        <span className="tp-kv-value font-mono">
                          {al.condition} {Number(al.targetPrice || 0).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ padding: '1.15rem', borderRadius: '10px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', textAlign: 'center', fontSize: '0.76rem', color: 'var(--text-muted)', margin: 'auto 0' }}>
                    No price triggers configured yet. Set instant target alerts with webhook or email notifications.
                  </div>
                )}

                <div className="tp-panel-footer">
                  <button type="button" className="btn btn-secondary tp-panel-cta" onClick={() => onNavigateTab && onNavigateTab('watchlist-alerts')}>
                    <span>Manage Alert Triggers</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

          {/* -----------------------------------------------------------------
              TAB 2: HOLDINGS & EXECUTION LEDGER
             ----------------------------------------------------------------- */}
          {activeTab === 'holdings' && (
            <>
              <div className="tp-section-head">
                <div>
                  <h2 className="tp-section-title">Holdings &amp; Execution Ledger</h2>
                  <p className="tp-section-sub">Open positions, full order history, and downloadable account statements.</p>
                </div>
                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-secondary" onClick={handleExportLedgerCsv} style={{ fontSize: '0.74rem', padding: '0.36rem 0.7rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <FileSpreadsheet size={13} /> Export CSV
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => downloadStatementPdf(transactions, { user, traderProfile, portfolio, currency: currentCurrency.code, fxRate: activeFxRate })}
                    style={{ fontSize: '0.74rem', padding: '0.36rem 0.7rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                  >
                    <FileDown size={13} /> Statement PDF
                  </button>
                  <button type="button" className="btn btn-primary" onClick={() => onOpenTradeModal && onOpenTradeModal()} style={{ fontSize: '0.74rem', padding: '0.36rem 0.78rem' }}>
                    + New Trade
                  </button>
                </div>
              </div>

              {/* Active Holdings */}
              <div className="tp-panel" id="tp-holdings-table">
                <div className="tp-panel-head">
                  <h3 className="tp-panel-title"><Layers size={15} style={{ color: 'var(--accent-cyan)' }} /> Active Holdings ({holdings.length})</h3>
                  <span className="font-mono" style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>Value: <strong>{fmtMoney(investedValue)}</strong></span>
                </div>

                {holdings.length === 0 ? (
                  <p className="tp-panel-desc" style={{ textAlign: 'center', padding: '1.25rem 0' }}>
                    No active equity positions yet. Place a paper trade to build your portfolio.
                  </p>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table className="custom-table" style={{ fontSize: '0.78rem' }}>
                      <thead>
                        <tr>
                          <th>Symbol</th>
                          <th>Shares</th>
                          <th>Avg Cost</th>
                          <th>Live Price</th>
                          <th>Market Value</th>
                          <th style={{ textAlign: 'right' }}>Unrealized P&amp;L</th>
                          <th style={{ textAlign: 'right' }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {holdings.map((h) => {
                          const pnl = Number(h.unrealizedPnL || 0);
                          const pct = Number(h.unrealizedPnLPercent || 0);
                          return (
                            <tr key={h.symbol}>
                              <td>
                                <button type="button" onClick={() => onSelectSymbol && onSelectSymbol(h.symbol)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--accent-cyan)', fontFamily: 'var(--font-mono)', fontWeight: 800 }}>
                                  {h.symbol}
                                </button>
                              </td>
                              <td className="font-mono">{Number(h.shares).toFixed(h.shares % 1 === 0 ? 0 : 4)}</td>
                              <td className="font-mono">{fmtMoney(h.averagePrice)}</td>
                              <td className="font-mono" style={{ fontWeight: 700 }}>{fmtMoney(h.currentPrice || h.averagePrice)}</td>
                              <td className="font-mono" style={{ fontWeight: 700 }}>{fmtMoney(h.currentValue || (h.shares * (h.currentPrice || h.averagePrice)))}</td>
                              <td className={`font-mono ${pnl >= 0 ? 'text-bull' : 'text-bear'}`} style={{ textAlign: 'right', fontWeight: 700 }}>
                                {fmtSigned(pnl)} ({pct >= 0 ? '+' : ''}{pct.toFixed(2)}%)
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <button type="button" className="btn btn-secondary" style={{ fontSize: '0.71rem', padding: '0.24rem 0.55rem' }} onClick={() => onOpenTradeModal && onOpenTradeModal(h.symbol)}>
                                  Trade
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Execution Ledger */}
              <div className="tp-panel" id="tp-ledger-table">
                <div className="tp-panel-head">
                  <h3 className="tp-panel-title"><History size={15} style={{ color: 'var(--accent-primary)' }} /> Execution &amp; Funding Ledger ({filteredTx.length})</h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      className="input-field"
                      placeholder="Filter symbol..."
                      value={ledgerSearch}
                      onChange={(e) => setLedgerSearch(e.target.value)}
                      style={{ width: '130px', height: '30px', padding: '0 0.55rem', fontSize: '0.74rem' }}
                    />
                    <div className="tp-seg-bar">
                      {['ALL', 'BUY', 'SELL', 'SHORT', 'COVER', 'DEPOSIT'].map((t) => (
                        <button key={t} type="button" className={`tp-seg-btn${ledgerFilter === t ? ' is-active' : ''}`} style={{ height: '24px', padding: '0 0.5rem', fontSize: '0.68rem' }} onClick={() => setLedgerFilter(t)}>
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {filteredTx.length === 0 ? (
                  <p className="tp-panel-desc" style={{ textAlign: 'center', padding: '1.25rem 0' }}>No matching ledger transactions.</p>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table className="custom-table" style={{ fontSize: '0.76rem' }}>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Type</th>
                          <th>Asset</th>
                          <th>Qty</th>
                          <th>Price</th>
                          <th>Total</th>
                          <th style={{ textAlign: 'right' }}>Invoice</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredTx.slice(0, 30).map((tx) => (
                          <tr key={tx.id}>
                            <td style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{tx.timestamp ? new Date(tx.timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                            <td>
                              <span className={`tp-pill ${tx.type === 'BUY' || tx.type === 'DRIP' ? 'is-good' : tx.type === 'SELL' || tx.type === 'WITHDRAW' ? 'is-warn' : ''}`}>
                                {tx.type}
                              </span>
                            </td>
                            <td className="font-mono" style={{ fontWeight: 700 }}>{tx.symbol}</td>
                            <td className="font-mono">{tx.type === 'DEPOSIT' || tx.type === 'WITHDRAW' ? '—' : Number(tx.shares || 0)}</td>
                            <td className="font-mono">{fmtMoney(tx.price)}</td>
                            <td className="font-mono" style={{ fontWeight: 700 }}>{fmtMoney(tx.netTotal ?? (Number(tx.shares || 1) * Number(tx.price || 0)))}</td>
                            <td style={{ textAlign: 'right' }}>
                              <button
                                type="button"
                                className="btn btn-secondary"
                                style={{ fontSize: '0.68rem', padding: '0.2rem 0.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                                onClick={() => downloadOrderPdf(tx, { user, traderProfile, currency: currentCurrency.code, fxRate: activeFxRate, isInvoice: true })}
                              >
                                <FileText size={11} /> PDF
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {/* -----------------------------------------------------------------
              TAB 3: BULLION PURCHASING POWER
             ----------------------------------------------------------------- */}
          {activeTab === 'bullion' && (
            <>
              <div className="tp-section-head">
                <div>
                  <h2 className="tp-section-title">Bullion Purchasing Power</h2>
                  <p className="tp-section-sub">Instant conversion of your {fmtMoney(cashBalance)} cash balance into live Gold &amp; Silver spot weight.</p>
                </div>
                <button type="button" className="btn btn-primary" onClick={() => onNavigateTab && onNavigateTab('gold-silver')} style={{ fontSize: '0.75rem', padding: '0.38rem 0.8rem' }}>
                  Open Gold &amp; Silver Desk <ArrowRight size={13} style={{ marginLeft: '4px' }} />
                </button>
              </div>

              <div className="tp-two-col" id="tp-bullion-card">
                <div className="tp-panel">
                  <div className="tp-panel-head">
                    <h3 className="tp-panel-title"><Coins size={16} style={{ color: '#efc66d' }} /> 24K Gold Equivalent</h3>
                    <span className="tp-pill font-mono">Spot {fmtMoney(goldSpotUsd)}/oz</span>
                  </div>
                  <div className="tp-kv-list">
                    <div className="tp-kv-row"><span className="tp-kv-label">Grams (24K 999.9)</span><span className="tp-kv-value font-mono">{goldGrams.toFixed(2)} g</span></div>
                    <div className="tp-kv-row"><span className="tp-kv-label">Troy Ounces</span><span className="tp-kv-value font-mono">{goldOz.toFixed(4)} oz</span></div>
                    <div className="tp-kv-row"><span className="tp-kv-label">Indian Tolas</span><span className="tp-kv-value font-mono">{goldTola.toFixed(3)} tola</span></div>
                    <div className="tp-kv-row"><span className="tp-kv-label">Safe-Zone Deployable</span><span className="tp-kv-value font-mono text-bull">{((safeTradingPower / goldSpotUsd) * 31.1035).toFixed(2)} g</span></div>
                  </div>
                  <div className="tp-panel-footer">
                    <button type="button" className="btn btn-secondary tp-panel-cta" onClick={() => onOpenTradeModal && onOpenTradeModal('GOLD')}>
                      <span>Trade GOLD Spot</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </div>

                <div className="tp-panel">
                  <div className="tp-panel-head">
                    <h3 className="tp-panel-title"><Coins size={16} style={{ color: '#94a3b8' }} /> 999 Silver Equivalent</h3>
                    <span className="tp-pill font-mono">Spot {fmtMoney(silverSpotUsd)}/oz</span>
                  </div>
                  <div className="tp-kv-list">
                    <div className="tp-kv-row"><span className="tp-kv-label">Kilograms (999 Fine)</span><span className="tp-kv-value font-mono">{silverKg.toFixed(3)} kg</span></div>
                    <div className="tp-kv-row"><span className="tp-kv-label">Grams</span><span className="tp-kv-value font-mono">{(silverKg * 1000).toFixed(1)} g</span></div>
                    <div className="tp-kv-row"><span className="tp-kv-label">Troy Ounces</span><span className="tp-kv-value font-mono">{silverOz.toFixed(2)} oz</span></div>
                    <div className="tp-kv-row"><span className="tp-kv-label">Gold / Silver Ratio</span><span className="tp-kv-value font-mono">{(goldSpotUsd / Math.max(0.1, silverSpotUsd)).toFixed(1)}x</span></div>
                  </div>
                  <div className="tp-panel-footer">
                    <button type="button" className="btn btn-secondary tp-panel-cta" onClick={() => onOpenTradeModal && onOpenTradeModal('SILVER')}>
                      <span>Trade SILVER Spot</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* -----------------------------------------------------------------
              TAB 4: PROFILE & KYC
             ----------------------------------------------------------------- */}
          {activeTab === 'profile' && (
            <>
              <div className="tp-section-head">
                <div>
                  <h2 className="tp-section-title">Profile &amp; Regulatory KYC</h2>
                  <p className="tp-section-sub">Manage your trading persona, regional hub, safe reserve, and identity compliance.</p>
                </div>
                <div className="tp-seg-bar">
                  <button type="button" className={`tp-seg-btn${profileSubView === 'identity' ? ' is-active' : ''}`} onClick={() => setProfileSubView('identity')}>
                    Trading Identity &amp; Region
                  </button>
                  <button type="button" className={`tp-seg-btn${profileSubView === 'kyc' ? ' is-active' : ''}`} onClick={() => setProfileSubView('kyc')}>
                    KYC &amp; Nominee ({kycPct}%)
                  </button>
                </div>
              </div>

              {profileSubView === 'identity' ? (
                <form className="tp-panel" id="tp-profile-identity" onSubmit={handleSaveIdentity}>
                  <div className="tp-form-grid">
                    <div className="tp-field">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                        <label className="tp-label">Jurisdiction / Region</label>
                        <button
                          type="button"
                          onClick={handleAutoDetectRegion}
                          className="tp-inline-chip-btn"
                          title="Auto-detect region and Trade Hub from browser timezone"
                        >
                          <Globe size={11} /> Auto-Detect
                        </button>
                      </div>
                      <ModernSelect
                        variant="field"
                        ariaLabel="Jurisdiction / Region"
                        style={{ width: '100%' }}
                        value={profileForm.regionId || 'US'}
                        onChange={(val) => handleRegionSelect(val)}
                        options={TRADER_REGIONS.map((r) => ({ value: r.id, label: `${r.name} (${r.currency})` }))}
                      />
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Primary Trading Hub</label>
                      <input type="text" className="input-field" value={profileForm.preferredHub || ''} onChange={(e) => setProfileForm((p) => ({ ...p, preferredHub: e.target.value, primaryHub: e.target.value }))} />
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Trading Persona</label>
                      <ModernSelect
                        variant="field"
                        ariaLabel="Trading Persona"
                        style={{ width: '100%' }}
                        value={profileForm.tradingPersona || TRADING_PERSONAS[0]}
                        onChange={(val) => setProfileForm((p) => ({ ...p, tradingPersona: val, role: val }))}
                        options={TRADING_PERSONAS}
                      />
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Experience Level</label>
                      <ModernSelect
                        variant="field"
                        ariaLabel="Experience Level"
                        style={{ width: '100%' }}
                        value={profileForm.experienceLevel || 'Advanced (3-5 yrs)'}
                        onChange={(val) => setProfileForm((p) => ({ ...p, experienceLevel: val, experience: val }))}
                        options={[
                          { value: 'Beginner (<1 yr)', label: 'Beginner (<1 yr)' },
                          { value: 'Intermediate (1-3 yrs)', label: 'Intermediate (1-3 yrs)' },
                          { value: 'Advanced (3-5 yrs)', label: 'Advanced (3-5 yrs)' },
                          { value: 'Institutional (5+ yrs)', label: 'Institutional (5+ yrs)' }
                        ]}
                      />
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Risk Appetite</label>
                      <ModernSelect
                        variant="field"
                        ariaLabel="Risk Appetite"
                        style={{ width: '100%' }}
                        value={profileForm.riskAppetite || 'Moderate Growth'}
                        onChange={(val) => setProfileForm((p) => ({ ...p, riskAppetite: val }))}
                        options={[
                          { value: 'Conservative Preservation', label: 'Conservative Preservation' },
                          { value: 'Moderate Growth', label: 'Moderate Growth' },
                          { value: 'Aggressive Alpha', label: 'Aggressive Alpha' }
                        ]}
                      />
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Mandatory Safe Reserve (USD)</label>
                      <input type="number" min="0" step="50" className="input-field font-mono" value={profileForm.minBalance ?? 100} onChange={(e) => setProfileForm((p) => ({ ...p, minBalance: parseFloat(e.target.value) || 0 }))} />
                    </div>

                    {/* Interactive Target Asset Mix (Syncs live to Overview bar) */}
                    <div className="tp-field is-full">
                      <div className="tp-mix-box">
                        <div className="tp-mix-head">
                          <div>
                            <div className="tp-label" style={{ color: 'var(--text-primary)' }}>Target Portfolio Asset Mix (100%)</div>
                            <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                              Auto-balances Gold, Silver, and Cash targets displayed on your Overview cockpit.
                            </div>
                          </div>
                          <div className="tp-mix-presets">
                            <button type="button" className="tp-mix-preset-btn" onClick={() => applyAllocationPreset(40, 25, 35)}>Balanced 40/25/35</button>
                            <button type="button" className="tp-mix-preset-btn" onClick={() => applyAllocationPreset(60, 25, 15)}>Bullion 60/25/15</button>
                            <button type="button" className="tp-mix-preset-btn" onClick={() => applyAllocationPreset(25, 15, 60)}>Defensive 25/15/60</button>
                          </div>
                        </div>

                        <div className="tp-bar-track" style={{ height: '8px' }}>
                          <div className="tp-bar-seg" style={{ width: `${Number(profileForm.targetGoldAlloc ?? 40)}%`, background: '#efc66d' }} />
                          <div className="tp-bar-seg" style={{ width: `${Number(profileForm.targetSilverAlloc ?? 25)}%`, background: '#38bdf8' }} />
                          <div className="tp-bar-seg" style={{ width: `${Number(profileForm.targetCashAlloc ?? 35)}%`, background: '#10b981' }} />
                        </div>

                        <div className="tp-mix-sliders">
                          <div className="tp-mix-slider-item">
                            <div className="tp-mix-slider-top">
                              <span style={{ color: '#efc66d', fontWeight: 700 }}>Gold Reserve</span>
                              <span className="font-mono" style={{ fontWeight: 800, color: 'var(--text-primary)' }}>{Number(profileForm.targetGoldAlloc ?? 40)}%</span>
                            </div>
                            <input
                              type="range"
                              min="0"
                              max="100"
                              value={Number(profileForm.targetGoldAlloc ?? 40)}
                              onChange={(e) => handleAllocationChange('gold', e.target.value)}
                              className="tp-range is-gold"
                            />
                          </div>
                          <div className="tp-mix-slider-item">
                            <div className="tp-mix-slider-top">
                              <span style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>Silver Exposure</span>
                              <span className="font-mono" style={{ fontWeight: 800, color: 'var(--text-primary)' }}>{Number(profileForm.targetSilverAlloc ?? 25)}%</span>
                            </div>
                            <input
                              type="range"
                              min="0"
                              max="100"
                              value={Number(profileForm.targetSilverAlloc ?? 25)}
                              onChange={(e) => handleAllocationChange('silver', e.target.value)}
                              className="tp-range is-silver"
                            />
                          </div>
                          <div className="tp-mix-slider-item">
                            <div className="tp-mix-slider-top">
                              <span style={{ color: 'var(--bull-green)', fontWeight: 700 }}>Liquid Cash</span>
                              <span className="font-mono" style={{ fontWeight: 800, color: 'var(--text-primary)' }}>{Number(profileForm.targetCashAlloc ?? 35)}%</span>
                            </div>
                            <input
                              type="range"
                              min="0"
                              max="100"
                              value={Number(profileForm.targetCashAlloc ?? 35)}
                              onChange={(e) => handleAllocationChange('cash', e.target.value)}
                              className="tp-range is-cash"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Active Market Segments */}
                    <div className="tp-field is-full">
                      <label className="tp-label">Primary Market Focus &amp; Trading Segments</label>
                      <div className="tp-segment-pills">
                        {MARKET_SEGMENTS.map((seg) => {
                          const active = (Array.isArray(profileForm.marketSegments) ? profileForm.marketSegments : ['US Equities', 'Bullion Spot']).includes(seg);
                          return (
                            <button
                              key={seg}
                              type="button"
                              className={`tp-seg-pill${active ? ' is-active' : ''}`}
                              onClick={() => toggleMarketSegment(seg)}
                            >
                              {active && <Check size={12} />}
                              <span>{seg}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="tp-field is-full">
                      <label className="tp-label">Personal Trading Mandate / Notes</label>
                      <textarea
                        rows={3}
                        className="input-field"
                        placeholder="Optional investment thesis, risk limits, or trading rules..."
                        value={profileForm.strategyNotes || ''}
                        onChange={(e) => setProfileForm((p) => ({ ...p, strategyNotes: e.target.value, notes: e.target.value }))}
                        style={{ resize: 'vertical', paddingTop: '0.55rem' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button type="submit" className="btn btn-primary tp-banner-btn">
                      <Save size={14} /> Save Profile Changes
                    </button>
                  </div>
                </form>
              ) : (
                <form className="tp-panel" id="mandatory-kyc-section" onSubmit={handleSubmitKyc}>
                  <div className="tp-panel-head">
                    <div>
                      <h3 className="tp-panel-title"><IdCard size={16} style={{ color: 'var(--accent-primary)' }} /> Identity &amp; Regulatory Verification</h3>
                      <p className="tp-panel-desc">Completion: <strong>{kycPct}%</strong> · Status: <strong>{isKycVerified ? 'Verified' : isKycPending ? 'Pending' : 'Not Submitted'}</strong></p>
                    </div>
                    <span className={`tp-pill ${isKycVerified ? 'is-good' : 'is-warn'}`}>
                      {isKycVerified ? `Verified (${maskIdNumber(traderProfile.idNumber)})` : `${kycPct}% Complete`}
                    </span>
                  </div>

                  <div className="tp-bar-track">
                    <div className="tp-bar-seg" style={{ width: `${kycPct}%`, background: isKycVerified ? 'var(--bull-green)' : 'var(--accent-primary)' }} />
                  </div>

                  {kycAlert && (
                    <div style={{ padding: '0.6rem 0.85rem', borderRadius: '8px', background: 'var(--bear-red-bg)', border: '1px solid rgba(244,63,94,0.35)', color: 'var(--bear-red)', fontSize: '0.76rem', fontWeight: 700 }}>
                      {kycAlert}
                    </div>
                  )}

                  <div className="tp-form-grid">
                    <div className="tp-form-section-hdr is-full">
                      <span className="tp-section-num font-mono">01</span>
                      <span>Personal Details</span>
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Full Legal Name *</label>
                      <input type="text" className="input-field" value={profileForm.legalName || ''} onChange={(e) => setProfileForm((p) => ({ ...p, legalName: e.target.value }))} placeholder="As shown on government ID" />
                      {kycErrors.legalName && <span className="tp-field-err">{kycErrors.legalName}</span>}
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Date of Birth *</label>
                      <ModernDatePicker value={profileForm.dob || ''} onChange={(val) => setProfileForm((p) => ({ ...p, dob: val }))} placeholder="Select DOB" />
                      {kycErrors.dob && <span className="tp-field-err">{kycErrors.dob}</span>}
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Gender *</label>
                      <ModernSelect
                        variant="field"
                        ariaLabel="Gender"
                        style={{ width: '100%' }}
                        value={profileForm.gender || 'Male'}
                        onChange={(val) => setProfileForm((p) => ({ ...p, gender: val }))}
                        options={['Male', 'Female', 'Non-Binary', 'Prefer not to say']}
                      />
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Nationality *</label>
                      <input type="text" className="input-field" value={profileForm.nationality || ''} onChange={(e) => setProfileForm((p) => ({ ...p, nationality: e.target.value }))} placeholder="e.g. Indian, American" />
                      {kycErrors.nationality && <span className="tp-field-err">{kycErrors.nationality}</span>}
                    </div>

                    <div className="tp-form-section-hdr is-full">
                      <span className="tp-section-num font-mono">02</span>
                      <span>Government ID &amp; Verification Proof</span>
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Government ID Type *</label>
                      <ModernSelect
                        variant="field"
                        ariaLabel="Government ID Type"
                        style={{ width: '100%' }}
                        value={profileForm.idType || 'PASSPORT'}
                        onChange={(val) => setProfileForm((p) => ({ ...p, idType: val }))}
                        options={[
                          { value: 'PASSPORT', label: 'Passport' },
                          { value: 'PAN_CARD', label: 'PAN Card (India)' },
                          { value: 'AADHAAR', label: 'Aadhaar / National ID' },
                          { value: 'DRIVERS_LICENSE', label: "Driver's License" }
                        ]}
                      />
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Document Number *</label>
                      <input type="text" className="input-field font-mono" value={profileForm.idNumber || ''} onChange={(e) => setProfileForm((p) => ({ ...p, idNumber: e.target.value }))} placeholder="ID / Passport / PAN Number" />
                      {kycErrors.idNumber && <span className="tp-field-err">{kycErrors.idNumber}</span>}
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">ID Expiry Date</label>
                      <ModernDatePicker value={profileForm.idExpiry || ''} onChange={(val) => setProfileForm((p) => ({ ...p, idExpiry: val }))} placeholder="Optional expiry" />
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Upload Government ID Proof</label>
                      <input ref={idFileInputRef} type="file" accept="image/*,.pdf" style={{ display: 'none' }} onChange={handleIdUpload} />
                      {profileForm.idDocumentUploaded ? (
                        <div className="tp-file-chip">
                          {profileForm.idDocumentPreview ? (
                            <img src={profileForm.idDocumentPreview} alt="ID preview" className="tp-file-thumb" />
                          ) : (
                            <FileText size={15} style={{ color: 'var(--bull-green)', flexShrink: 0 }} />
                          )}
                          <span className="tp-file-name">
                            {profileForm.idDocumentName} {profileForm.idDocumentSize ? `(${profileForm.idDocumentSize})` : ''}
                          </span>
                          <button type="button" className="tp-file-action" onClick={() => idFileInputRef.current?.click()} title="Replace document">
                            Replace
                          </button>
                          <button type="button" className="tp-icon-ghost" onClick={handleClearIdDoc} title="Remove document" aria-label="Remove ID proof">
                            <X size={13} />
                          </button>
                        </div>
                      ) : (
                        <button type="button" className="btn btn-secondary" onClick={() => idFileInputRef.current?.click()} style={{ height: '38px', justifyContent: 'center', gap: '0.4rem', fontSize: '0.76rem' }}>
                          <UploadCloud size={14} />
                          <span>Upload ID (JPG/PNG/PDF)</span>
                        </button>
                      )}
                    </div>

                    <div className="tp-form-section-hdr is-full">
                      <span className="tp-section-num font-mono">03</span>
                      <span>Residential Address &amp; Tax Residency</span>
                    </div>

                    <div className="tp-field is-full">
                      <label className="tp-label">Residential Street Address *</label>
                      <input type="text" className="input-field" value={profileForm.streetAddress || ''} onChange={(e) => setProfileForm((p) => ({ ...p, streetAddress: e.target.value }))} placeholder="Street, Apt / Suite" />
                      {kycErrors.streetAddress && <span className="tp-field-err">{kycErrors.streetAddress}</span>}
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">City *</label>
                      <input type="text" className="input-field" value={profileForm.city || ''} onChange={(e) => setProfileForm((p) => ({ ...p, city: e.target.value }))} placeholder="e.g. Mumbai, New York" />
                      {kycErrors.city && <span className="tp-field-err">{kycErrors.city}</span>}
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">State / Province *</label>
                      <input type="text" className="input-field" value={profileForm.stateProvince || ''} onChange={(e) => setProfileForm((p) => ({ ...p, stateProvince: e.target.value }))} placeholder="e.g. Maharashtra, New York" />
                      {kycErrors.stateProvince && <span className="tp-field-err">{kycErrors.stateProvince}</span>}
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Postal / ZIP Code *</label>
                      <input type="text" className="input-field font-mono" value={profileForm.postalCode || ''} onChange={(e) => setProfileForm((p) => ({ ...p, postalCode: e.target.value }))} placeholder="e.g. 400001, 10001" />
                      {kycErrors.postalCode && <span className="tp-field-err">{kycErrors.postalCode}</span>}
                    </div>

                    <div className="tp-field" id="tp-kyc-tax">
                      <label className="tp-label">Tax ID / PAN / SSN *</label>
                      <input type="text" className="input-field font-mono" value={profileForm.taxId || ''} onChange={(e) => setProfileForm((p) => ({ ...p, taxId: e.target.value }))} placeholder="Tax Identification Number" />
                      {kycErrors.taxId && <span className="tp-field-err">{kycErrors.taxId}</span>}
                    </div>

                    <div className="tp-field is-full">
                      <label className="tp-label">Proof of Residence (Optional)</label>
                      <input ref={addressFileInputRef} type="file" accept="image/*,.pdf" style={{ display: 'none' }} onChange={handleAddressUpload} />
                      {profileForm.addressDocumentUploaded ? (
                        <div className="tp-file-chip">
                          {profileForm.addressDocumentPreview ? (
                            <img src={profileForm.addressDocumentPreview} alt="Address proof preview" className="tp-file-thumb" />
                          ) : (
                            <FileText size={15} style={{ color: 'var(--bull-green)', flexShrink: 0 }} />
                          )}
                          <span className="tp-file-name">
                            {profileForm.addressDocumentName} {profileForm.addressDocumentSize ? `(${profileForm.addressDocumentSize})` : ''}
                          </span>
                          <button type="button" className="tp-file-action" onClick={() => addressFileInputRef.current?.click()} title="Replace document">
                            Replace
                          </button>
                          <button type="button" className="tp-icon-ghost" onClick={handleClearAddressDoc} title="Remove document" aria-label="Remove address proof">
                            <X size={13} />
                          </button>
                        </div>
                      ) : (
                        <button type="button" className="btn btn-secondary" onClick={() => addressFileInputRef.current?.click()} style={{ height: '38px', justifyContent: 'center', gap: '0.4rem', fontSize: '0.76rem' }}>
                          <UploadCloud size={14} />
                          <span>Upload Utility Bill / Bank Statement (JPG/PNG/PDF)</span>
                        </button>
                      )}
                    </div>

                    <div className="tp-form-section-hdr is-full">
                      <span className="tp-section-num font-mono">04</span>
                      <span>Financial Profile &amp; Nominee Mandate</span>
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Annual Income Range</label>
                      <ModernSelect
                        variant="field"
                        ariaLabel="Annual Income Range"
                        style={{ width: '100%' }}
                        value={profileForm.annualIncome || '25k_100k'}
                        onChange={(val) => setProfileForm((p) => ({ ...p, annualIncome: val }))}
                        options={INCOME_BRACKETS}
                      />
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Source of Funds</label>
                      <ModernSelect
                        variant="field"
                        ariaLabel="Source of Funds"
                        style={{ width: '100%' }}
                        value={profileForm.sourceOfWealth || 'salary'}
                        onChange={(val) => setProfileForm((p) => ({ ...p, sourceOfWealth: val }))}
                        options={WEALTH_SOURCES}
                      />
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Nominee Full Name (Optional)</label>
                      <input type="text" className="input-field" value={profileForm.nomineeName || ''} onChange={(e) => setProfileForm((p) => ({ ...p, nomineeName: e.target.value }))} placeholder="Beneficiary legal name" />
                    </div>

                    <div className="tp-field">
                      <label className="tp-label">Nominee Relationship &amp; Share (%)</label>
                      <div className="tp-nominee-split">
                        <input type="text" className="input-field" value={profileForm.nomineeRelationship || ''} onChange={(e) => setProfileForm((p) => ({ ...p, nomineeRelationship: e.target.value }))} placeholder="e.g. Spouse, Parent" />
                        <div className="tp-nominee-pct-wrap">
                          <input
                            type="number"
                            min="1"
                            max="100"
                            className="input-field font-mono"
                            value={profileForm.nomineeShare ?? 100}
                            onChange={(e) => setProfileForm((p) => ({ ...p, nomineeShare: Math.max(1, Math.min(100, parseInt(e.target.value, 10) || 100)) }))}
                            aria-label="Nominee share percentage"
                            style={{ textAlign: 'center' }}
                          />
                          <span className="tp-nominee-pct-sym font-mono">%</span>
                        </div>
                      </div>
                    </div>

                    <div className="tp-field is-full" style={{ gap: '0.55rem', paddingTop: '0.25rem' }}>
                      <label className="tp-check-row">
                        <input type="checkbox" checked={Boolean(profileForm.fatcaAccepted)} onChange={(e) => setProfileForm((p) => ({ ...p, fatcaAccepted: e.target.checked }))} />
                        <span>I confirm my identity &amp; tax residency details are accurate under FATCA / CRS compliance guidelines. *</span>
                      </label>
                      {kycErrors.fatcaAccepted && <span className="tp-field-err">{kycErrors.fatcaAccepted}</span>}

                      <label className="tp-check-row">
                        <input type="checkbox" checked={Boolean(profileForm.pepDeclaration)} onChange={(e) => setProfileForm((p) => ({ ...p, pepDeclaration: e.target.checked }))} />
                        <span>I declare that I am not a Politically Exposed Person (PEP) or acting on behalf of one.</span>
                      </label>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-secondary tp-banner-btn" onClick={handleSaveKycDraft}>
                      <Save size={14} /> Save Draft
                    </button>
                    <button type="submit" className="btn btn-primary tp-banner-btn">
                      <CheckCircle2 size={14} /> Submit KYC Verification
                    </button>
                  </div>
                </form>
              )}
            </>
          )}

          {/* -----------------------------------------------------------------
              TAB 5: SECURITY & PRIVACY
             ----------------------------------------------------------------- */}
          {activeTab === 'security' && (
            <>
              <div className="tp-section-head">
                <div>
                  <h2 className="tp-section-title">Security &amp; Privacy</h2>
                  <p className="tp-section-sub">Two-factor authentication, password credentials, active sessions, and DPDP/GDPR data rights.</p>
                </div>
              </div>

              {secActionMsg && (
                <div style={{ padding: '0.6rem 0.9rem', borderRadius: '10px', background: 'var(--bull-green-bg)', border: '1px solid rgba(16,185,129,0.32)', color: 'var(--bull-green)', fontSize: '0.77rem', fontWeight: 700 }}>
                  {secActionMsg}
                </div>
              )}

              {/* 2FA Card */}
              <div className="tp-panel" id="tp-sec-2fa">
                <div className="tp-panel-head">
                  <div>
                    <h3 className="tp-panel-title"><Shield size={16} style={{ color: twoFactorEnabled ? 'var(--bull-green)' : 'var(--accent-primary)' }} /> Two-Factor Authentication (TOTP 2FA)</h3>
                    <p className="tp-panel-desc">Require a 6-digit RFC-6238 authenticator code (Google Authenticator, Authy, 1Password) at login.</p>
                  </div>
                  <button type="button" className={twoFactorEnabled ? 'btn btn-secondary' : 'btn btn-primary'} style={{ fontSize: '0.75rem', padding: '0.38rem 0.8rem' }} onClick={handleToggle2FA}>
                    {twoFactorEnabled ? 'Disable 2FA' : twoFactorSetupPending ? 'Cancel Setup' : 'Enable 2FA'}
                  </button>
                </div>

                {twoFactorSetupPending && !twoFactorEnabled && (
                  <form onSubmit={handleVerify2FASetup} style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', paddingTop: '0.5rem', borderTop: '1px solid var(--border-subtle)' }}>
                    {twoFactorQrUrl && (
                      <img src={twoFactorQrUrl} alt="2FA QR Code" style={{ width: '112px', height: '112px', borderRadius: '10px', background: '#fff', padding: '6px' }} />
                    )}
                    <div style={{ flex: '1 1 220px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {twoFactorKey && (
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                          Manual key: <strong className="font-mono" style={{ color: 'var(--accent-primary)' }}>{twoFactorKey}</strong>
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: '0.45rem' }}>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          className="input-field font-mono"
                          placeholder="Enter 6-digit code"
                          value={twoFactorVerifyCode}
                          onChange={(e) => setTwoFactorVerifyCode(e.target.value.replace(/\D/g, ''))}
                          style={{ width: '160px' }}
                        />
                        <button type="submit" className="btn btn-primary" style={{ fontSize: '0.76rem', padding: '0 0.85rem' }}>
                          Verify &amp; Activate
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>

              {/* Password & Active Sessions side-by-side */}
              <div className="tp-two-col">
                <form className="tp-panel" id="tp-sec-password" onSubmit={handleChangePassword}>
                  <h3 className="tp-panel-title"><KeyRound size={15} style={{ color: 'var(--accent-cyan)' }} /> Change Password</h3>
                  <div className="tp-field">
                    <label className="tp-label">Current Password</label>
                    <input type="password" className="input-field" value={changePwForm.currentPassword} onChange={(e) => setChangePwForm((p) => ({ ...p, currentPassword: e.target.value }))} />
                  </div>
                  <div className="tp-field">
                    <label className="tp-label">New Password (8+ chars)</label>
                    <input type="password" className="input-field" value={changePwForm.newPassword} onChange={(e) => setChangePwForm((p) => ({ ...p, newPassword: e.target.value }))} />
                  </div>
                  <div className="tp-field">
                    <label className="tp-label">Confirm New Password</label>
                    <input type="password" className="input-field" value={changePwForm.confirmPassword} onChange={(e) => setChangePwForm((p) => ({ ...p, confirmPassword: e.target.value }))} />
                  </div>
                  {changePwError && <span className="tp-field-err">{changePwError}</span>}
                  {changePwStatus === 'success' && <span style={{ fontSize: '0.75rem', color: 'var(--bull-green)', fontWeight: 700 }}>Password changed successfully.</span>}
                  <div className="tp-panel-footer">
                    <button type="submit" className="btn btn-secondary tp-panel-cta" disabled={changePwStatus === 'loading'}>
                      {changePwStatus === 'loading' ? 'Updating...' : 'Update Password'}
                    </button>
                  </div>
                </form>

                <div className="tp-panel" id="tp-sec-sessions">
                  <div className="tp-panel-head">
                    <h3 className="tp-panel-title"><Lock size={15} style={{ color: 'var(--bull-green)' }} /> Active Sessions ({activeSessions.length || 1})</h3>
                    <span className="tp-pill is-good">Protected</span>
                  </div>
                  <div className="tp-kv-list">
                    {(activeSessions.length > 0 ? activeSessions : [{ id: 'current', device: 'Current Browser Session', ip: 'Active Now', current: true }]).slice(0, 5).map((s) => (
                      <div key={s.id} className="tp-kv-row">
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.77rem' }}>{s.device || s.userAgent?.slice(0, 34) || 'Web Session'}</div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{s.ip || 'Verified'} · {s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleDateString() : 'Active'}</div>
                        </div>
                        {s.current ? (
                          <span className="tp-pill is-good">Current</span>
                        ) : (
                          <button type="button" className="btn btn-secondary" style={{ fontSize: '0.68rem', padding: '0.2rem 0.5rem' }} onClick={() => handleRevokeSession(s.id, false)}>
                            Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="tp-panel-footer">
                    <button type="button" className="btn btn-secondary tp-panel-cta" onClick={() => handleRevokeSession(null, true)}>
                      Revoke All Other Sessions
                    </button>
                  </div>
                </div>
              </div>

              {/* Privacy & Data Rights + Danger Zone */}
              <div className="tp-panel" id="tp-sec-privacy">
                <div className="tp-panel-head">
                  <div>
                    <h3 className="tp-panel-title"><FileDown size={15} style={{ color: 'var(--accent-cyan)' }} /> Privacy &amp; Data Rights (DPDP / GDPR)</h3>
                    <p className="tp-panel-desc">Download a full portable JSON archive of your account, holdings, alerts, and preferences.</p>
                  </div>
                  <button type="button" className="btn btn-secondary" onClick={handleExportMyData} style={{ fontSize: '0.75rem', padding: '0.38rem 0.78rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <FileDown size={13} /> Download My Data (JSON)
                  </button>
                </div>
                {dataRightsMsg && <div style={{ fontSize: '0.75rem', color: 'var(--bull-green)', fontWeight: 700 }}>{dataRightsMsg}</div>}
                {dataRightsErr && <div className="tp-field-err">{dataRightsErr}</div>}
              </div>

              <div className="tp-panel" id="tp-sec-danger" style={{ borderColor: 'rgba(244, 63, 94, 0.28)' }}>
                <h3 className="tp-panel-title" style={{ color: 'var(--bear-red)' }}><Trash2 size={15} /> Danger Zone</h3>
                <div className="tp-settings-list">
                  <SettingRow title="Reset Paper Trading Account" hint="Clears all holdings, pending orders, and history, restoring $1,000.00 virtual cash.">
                    {confirmResetPortfolio ? (
                      <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                        <button type="button" className="btn btn-secondary" disabled={resetting} onClick={handleReset} style={{ background: 'rgba(244,63,94,0.85)', color: '#fff', borderColor: 'transparent', fontSize: '0.74rem' }}>
                          {resetting ? 'Resetting...' : 'Confirm Reset'}
                        </button>
                        <button type="button" className="btn btn-secondary" onClick={() => setConfirmResetPortfolio(false)} style={{ fontSize: '0.74rem' }}>Cancel</button>
                      </div>
                    ) : (
                      <button type="button" className="btn btn-secondary" onClick={() => setConfirmResetPortfolio(true)} style={{ color: 'var(--warning-amber)', fontSize: '0.74rem' }}>
                        Reset to $1,000
                      </button>
                    )}
                  </SettingRow>

                  <SettingRow title="Permanently Delete Account" hint="Irreversibly erases your profile, portfolio, watchlists, and alerts.">
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                      <input
                        type="text"
                        className="input-field font-mono"
                        placeholder="Type DELETE"
                        value={deleteConfirmText}
                        onChange={(e) => setDeleteConfirmText(e.target.value)}
                        style={{ width: '125px', height: '34px', fontSize: '0.74rem' }}
                      />
                      <input
                        type="password"
                        className="input-field"
                        placeholder="Password (if set)"
                        value={erasurePassword}
                        onChange={(e) => setErasurePassword(e.target.value)}
                        style={{ width: '135px', height: '34px', fontSize: '0.74rem' }}
                      />
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={deletingAccount}
                        onClick={handleDeleteMyAccount}
                        style={{ height: '34px', fontSize: '0.74rem', color: '#fff', background: 'rgba(225, 29, 72, 0.85)', borderColor: 'transparent' }}
                      >
                        {deletingAccount ? 'Deleting...' : 'Delete Account'}
                      </button>
                    </div>
                  </SettingRow>
                </div>
              </div>
            </>
          )}

          {/* -----------------------------------------------------------------
              TAB 6: PREFERENCES & LIVE FEEDS (Matches E2E /Settings|Preferences/i)
             ----------------------------------------------------------------- */}
          {activeTab === 'settings' && (
            <>
              <div className="tp-section-head">
                <div>
                  <h2 className="tp-section-title">Workstation Preferences</h2>
                  <p className="tp-section-sub">Customize appearance, order execution defaults, chart behavior, and risk guards.</p>
                </div>
                <button type="button" className="btn btn-secondary" onClick={resetAllPrefs} style={{ fontSize: '0.74rem', padding: '0.35rem 0.72rem' }}>
                  Reset Defaults
                </button>
              </div>

              {/* 1. Theme Appearance */}
              <div className="tp-panel" id="tp-pref-theme">
                <h3 className="tp-panel-title"><Sun size={15} style={{ color: 'var(--accent-primary)' }} /> Theme Appearance</h3>
                <div className="tp-theme-grid">
                  <button type="button" className={`tp-theme-card${theme === 'dark' ? ' is-active' : ''}`} onClick={() => setTheme && setTheme('dark')}>
                    <Moon size={18} style={{ color: '#efc66d' }} />
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '0.84rem', color: 'var(--text-primary)' }}>Obsidian &amp; Gold</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Low-glare dark institutional terminal</div>
                    </div>
                  </button>
                  <button type="button" className={`tp-theme-card${theme === 'light' ? ' is-active' : ''}`} onClick={() => setTheme && setTheme('light')}>
                    <Sun size={18} style={{ color: '#047857' }} />
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '0.84rem', color: 'var(--text-primary)' }}>Warm Ivory &amp; Emerald</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>High-legibility daylight edition</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* 3. Execution & Trading Defaults */}
              <div className="tp-panel" id="tp-pref-execution">
                <h3 className="tp-panel-title"><Zap size={15} style={{ color: 'var(--bull-green)' }} /> Trading &amp; Execution Defaults</h3>
                <div className="tp-settings-list">
                  <SettingRow title="Order Confirmation Guard" hint="Require explicit confirmation click before submitting instant market orders.">
                    <ToggleSwitch checked={workstationPrefs.confirmOrders} onChange={(v) => updatePref('confirmOrders', v)} label="Order confirmation guard" />
                  </SettingRow>
                  <SettingRow title="Auto-Close Trade Modal After Fill" hint="Automatically return to chart 1.2s after an executed order.">
                    <ToggleSwitch checked={workstationPrefs.autoCloseTradeModal} onChange={(v) => updatePref('autoCloseTradeModal', v)} label="Auto-close trade modal" />
                  </SettingRow>
                  <SettingRow title="Audio Execution Chimes & Live Tick Flashes" hint="Play confirmation chime on trade fills and highlight real-time quote changes.">
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Sound</span>
                      <ToggleSwitch checked={workstationPrefs.soundFx} onChange={(v) => updatePref('soundFx', v)} label="Sound FX" />
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Flashes</span>
                      <ToggleSwitch checked={workstationPrefs.priceFlashes} onChange={(v) => updatePref('priceFlashes', v)} label="Price flashes" />
                    </div>
                  </SettingRow>
                  <SettingRow title="Default Order Ticket Size & Type" hint="Pre-populated quantity and order type when opening the trade modal.">
                    <div className="tp-control-pair">
                      <input
                        type="number"
                        min="1"
                        max="10000"
                        className="input-field font-mono"
                        value={workstationPrefs.defaultShares}
                        onChange={(e) => updatePref('defaultShares', Math.max(1, parseInt(e.target.value, 10) || 1))}
                        style={{ width: '78px', height: '36px', fontSize: '0.8rem', textAlign: 'center' }}
                      />
                      <ModernSelect
                        variant="field"
                        align="right"
                        menuWidth={176}
                        style={{ minWidth: '148px', height: '36px' }}
                        ariaLabel="Default order type"
                        value={workstationPrefs.defaultOrderType}
                        onChange={(val) => updatePref('defaultOrderType', val)}
                        options={[
                          { value: 'market', label: 'Market Order' },
                          { value: 'limit', label: 'Limit Order' },
                          { value: 'stop_loss', label: 'Stop-Loss' }
                        ]}
                      />
                    </div>
                  </SettingRow>
                </div>
              </div>

              {/* 4. Workstation, Screener & Charting */}
              <div className="tp-panel" id="tp-pref-workstation">
                <h3 className="tp-panel-title"><SlidersHorizontal size={15} style={{ color: 'var(--accent-cyan)' }} /> Workstation, Screener &amp; Charting</h3>
                <div className="tp-settings-list">
                  <SettingRow title="Default Landing Desk" hint="Desk opened automatically when launching AuraTrade.">
                    <ModernSelect
                      variant="field"
                      align="right"
                      menuWidth={232}
                      style={{ minWidth: '216px', height: '36px' }}
                      ariaLabel="Default landing desk"
                      value={workstationPrefs.defaultLandingTab}
                      onChange={(val) => updatePref('defaultLandingTab', val)}
                      options={[
                        { value: 'all-markets', label: 'All Companies Market' },
                        { value: 'dashboard', label: 'Workstation' },
                        { value: 'nse-india', label: 'NSE Indian Market' },
                        { value: 'global-indices', label: 'Global Major Indices' },
                        { value: 'gold-silver', label: 'Gold & Silver Market' },
                        { value: 'news-calendar', label: 'News & Earnings Calendar' },
                        { value: 'options-chain', label: 'Options Chain Desk' },
                        { value: 'backtest-lab', label: 'Backtester & Replay' },
                        { value: 'watchlist-alerts', label: 'Watchlist & Alerts' },
                        { value: 'portfolio', label: 'Paper Trading' }
                      ]}
                    />
                  </SettingRow>
                  <SettingRow title="Default Screener Layout & Columns" hint="Preferred display layout and column preset on All Companies Market.">
                    <div className="tp-control-pair">
                      <ModernSelect
                        variant="field"
                        align="right"
                        menuWidth={154}
                        style={{ minWidth: '132px', height: '36px' }}
                        ariaLabel="Default screener layout"
                        value={workstationPrefs.defaultScreenerView}
                        onChange={(val) => updatePref('defaultScreenerView', val)}
                        options={[
                          { value: 'table', label: 'Table View' },
                          { value: 'cards', label: 'Card Grid' },
                          { value: 'heatmap', label: 'Heatmap' },
                          { value: 'matrix', label: 'Matrix' }
                        ]}
                      />
                      <ModernSelect
                        variant="field"
                        align="right"
                        menuWidth={172}
                        style={{ minWidth: '148px', height: '36px' }}
                        ariaLabel="Default screener column preset"
                        value={workstationPrefs.defaultColumnView}
                        onChange={(val) => updatePref('defaultColumnView', val)}
                        options={[
                          { value: 'standard', label: 'Standard' },
                          { value: 'valuation', label: 'Valuation' },
                          { value: 'fundamentals', label: 'Fundamentals' },
                          { value: 'ai_quant', label: 'AI Quant' },
                          { value: 'technicals', label: 'Technicals' }
                        ]}
                      />
                    </div>
                  </SettingRow>
                  <SettingRow title="Default Chart Style & Timeframe" hint="Applied to primary Workstation candlestick and area charts.">
                    <div className="tp-control-pair">
                      <ModernSelect
                        variant="field"
                        align="right"
                        menuWidth={174}
                        style={{ minWidth: '148px', height: '36px' }}
                        ariaLabel="Default chart type"
                        value={workstationPrefs.defaultChartType}
                        onChange={(val) => updatePref('defaultChartType', val)}
                        options={[
                          { value: 'candlestick', label: 'Candlestick' },
                          { value: 'area', label: 'Area' },
                          { value: 'hollow', label: 'Hollow Candles' },
                          { value: 'heikin_ashi', label: 'Heikin-Ashi' }
                        ]}
                      />
                      <ModernSelect
                        variant="field"
                        align="right"
                        className="font-mono"
                        menuWidth={120}
                        style={{ minWidth: '88px', height: '36px' }}
                        ariaLabel="Default chart timeframe"
                        value={workstationPrefs.defaultChartInterval}
                        onChange={(val) => updatePref('defaultChartInterval', val)}
                        options={['1D', '1W', '1M', '1Y', '5Y', '10Y']}
                      />
                    </div>
                  </SettingRow>
                  <SettingRow title="Default Technical Indicator & Ticker Ribbon" hint="Pre-loaded chart oscillator/overlay and top market ticker speed.">
                    <div className="tp-control-pair">
                      <ModernSelect
                        variant="field"
                        align="right"
                        menuWidth={176}
                        style={{ minWidth: '150px', height: '36px' }}
                        ariaLabel="Default technical indicator"
                        value={workstationPrefs.defaultTechnicalIndicator}
                        onChange={(val) => updatePref('defaultTechnicalIndicator', val)}
                        options={[
                          { value: 'none', label: 'None (Clean)' },
                          { value: 'rsi', label: 'RSI (14)' },
                          { value: 'macd', label: 'MACD (12,26,9)' },
                          { value: 'ema', label: 'EMA 20 / 50' },
                          { value: 'bollinger', label: 'Bollinger Bands' },
                          { value: 'vwap', label: 'VWAP' },
                          { value: 'supertrend', label: 'Supertrend' }
                        ]}
                      />
                      <ModernSelect
                        variant="field"
                        align="right"
                        menuWidth={176}
                        style={{ minWidth: '150px', height: '36px' }}
                        ariaLabel="Ticker ribbon speed"
                        value={workstationPrefs.tickerRibbonSpeed}
                        onChange={(val) => updatePref('tickerRibbonSpeed', val)}
                        options={[
                          { value: 'slow', label: 'Ribbon Slow' },
                          { value: 'normal', label: 'Ribbon Normal' },
                          { value: 'fast', label: 'Ribbon Fast' },
                          { value: 'paused', label: 'Paused' },
                          { value: 'hidden', label: 'Hidden' }
                        ]}
                      />
                    </div>
                  </SettingRow>
                  <SettingRow title="Chart Symbol Watermarks" hint="Display subtle background ticker symbol and exchange watermark inside charts.">
                    <ToggleSwitch checked={workstationPrefs.showChartWatermarks} onChange={(v) => updatePref('showChartWatermarks', v)} label="Chart symbol watermarks" />
                  </SettingRow>
                </div>
              </div>

              {/* 5. AI Copilot & Quant Intelligence */}
              <div className="tp-panel" id="tp-pref-ai">
                <h3 className="tp-panel-title"><Zap size={15} style={{ color: '#a5b4fc' }} /> AI Copilot &amp; Quant Intelligence</h3>
                <div className="tp-settings-list">
                  <SettingRow title="Forecast Horizon & Conviction Filter" hint="Default Monte Carlo target window and minimum conviction threshold for AI picks.">
                    <div className="tp-control-pair">
                      <ModernSelect
                        variant="field"
                        align="right"
                        menuWidth={150}
                        style={{ minWidth: '126px', height: '36px' }}
                        ariaLabel="AI forecast horizon"
                        value={workstationPrefs.aiTargetHorizon}
                        onChange={(val) => updatePref('aiTargetHorizon', val)}
                        options={[
                          { value: '14d', label: '14 Days' },
                          { value: '30d', label: '30 Days' },
                          { value: '90d', label: '90 Days' }
                        ]}
                      />
                      <ModernSelect
                        variant="field"
                        align="right"
                        menuWidth={176}
                        style={{ minWidth: '156px', height: '36px' }}
                        ariaLabel="AI conviction filter"
                        value={workstationPrefs.aiConvictionFilter}
                        onChange={(val) => updatePref('aiConvictionFilter', val)}
                        options={[
                          { value: 'all', label: 'All Signals' },
                          { value: 'high', label: 'High Conviction' },
                          { value: 'strong_buy', label: 'Strong Buy Only' }
                        ]}
                      />
                    </div>
                  </SettingRow>
                  <SettingRow title="Auto-Highlight AI Signals" hint="Automatically emphasize breakout scores and quant ratings across market tables.">
                    <ToggleSwitch checked={workstationPrefs.autoHighlightAiSignals} onChange={(v) => updatePref('autoHighlightAiSignals', v)} label="Auto-highlight AI signals" />
                  </SettingRow>
                  <SettingRow title="AI Audio Voice Briefings" hint="Enable spoken market forecast summaries using browser speech synthesis.">
                    <ToggleSwitch checked={workstationPrefs.enableAiAudioBriefing} onChange={(v) => updatePref('enableAiAudioBriefing', v)} label="AI audio voice briefings" />
                  </SettingRow>
                </div>
              </div>

              {/* 6. Risk Guards, Bullion & Statements */}
              <div className="tp-panel" id="tp-pref-risk">
                <h3 className="tp-panel-title"><ShieldCheck size={15} style={{ color: 'var(--warning-amber)' }} /> Risk Guard, Bullion &amp; Statements</h3>
                <div className="tp-settings-list">
                  <SettingRow title="Portfolio Risk Warning Threshold" hint="Highlight concentration or drawdown banners when a single holding exceeds limit.">
                    <ModernSelect
                      variant="field"
                      align="right"
                      menuWidth={184}
                      style={{ minWidth: '166px', height: '36px' }}
                      ariaLabel="Portfolio risk warning threshold"
                      value={workstationPrefs.riskWarningThreshold}
                      onChange={(val) => updatePref('riskWarningThreshold', val)}
                      options={[
                        { value: 'strict', label: 'Strict (5%)' },
                        { value: '10%', label: '10% Cap' },
                        { value: '15%', label: '15% Balanced' },
                        { value: '25%', label: '25% Growth' }
                      ]}
                    />
                  </SettingRow>
                  <SettingRow title="Volatility & Concentration Banners" hint="Show inline risk guard alerts inside Paper Trading Analytics.">
                    <ToggleSwitch checked={workstationPrefs.volatilityAlertBanners} onChange={(v) => updatePref('volatilityAlertBanners', v)} label="Volatility alert banners" />
                  </SettingRow>
                  <SettingRow title="Preferred Bullion Hub & Weight Unit" hint="Default city benchmark and weight unit for Gold & Silver Market Desk.">
                    <div className="tp-control-pair">
                      <ModernSelect
                        variant="field"
                        align="right"
                        menuWidth={210}
                        style={{ minWidth: '186px', height: '36px' }}
                        ariaLabel="Preferred bullion hub"
                        value={workstationPrefs.preferredBullionHub}
                        onChange={(val) => updatePref('preferredBullionHub', val)}
                        options={[
                          { value: 'Mumbai (IBJA / MCX)', label: 'Mumbai (IBJA / MCX)' },
                          { value: 'Chennai', label: 'Chennai' },
                          { value: 'Delhi', label: 'Delhi' },
                          { value: 'Bengaluru', label: 'Bengaluru' },
                          { value: 'Hyderabad', label: 'Hyderabad' },
                          { value: 'Kolkata', label: 'Kolkata' },
                          { value: 'Ahmedabad', label: 'Ahmedabad' },
                          { value: 'Pune', label: 'Pune' },
                          { value: 'Kochi', label: 'Kochi' },
                          { value: 'Dubai (DMCC)', label: 'Dubai (DMCC)' },
                          { value: 'London (LBMA)', label: 'London (LBMA)' }
                        ]}
                      />
                      <ModernSelect
                        variant="field"
                        align="right"
                        menuWidth={154}
                        style={{ minWidth: '126px', height: '36px' }}
                        ariaLabel="Default bullion unit"
                        value={workstationPrefs.defaultBullionUnit}
                        onChange={(val) => updatePref('defaultBullionUnit', val)}
                        options={[
                          { value: 'g', label: 'Grams (g)' },
                          { value: 'oz', label: 'Troy Oz' },
                          { value: 'kg', label: 'Kilograms' },
                          { value: 'tola', label: 'Tola' }
                        ]}
                      />
                    </div>
                  </SettingRow>
                  <SettingRow title="Bullion GST & Auto-Fill Invoice Profile" hint="Automatically apply 3% GST and pre-fill your trader identity on bullion tax invoices.">
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>3% GST</span>
                      <ToggleSwitch checked={workstationPrefs.autoApplyBullionGst} onChange={(v) => updatePref('autoApplyBullionGst', v)} label="Auto apply bullion GST" />
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Auto-Fill</span>
                      <ToggleSwitch checked={workstationPrefs.autoFillInvoiceProfile} onChange={(v) => updatePref('autoFillInvoiceProfile', v)} label="Auto fill invoice profile" />
                    </div>
                  </SettingRow>
                  <SettingRow title="Default Export Format & Hallmark Standard" hint="Preferred format for account statements and bullion purity standard.">
                    <div className="tp-control-pair">
                      <ModernSelect
                        variant="field"
                        align="right"
                        menuWidth={154}
                        style={{ minWidth: '126px', height: '36px' }}
                        ariaLabel="Default statement export format"
                        value={workstationPrefs.defaultExportFormat}
                        onChange={(val) => updatePref('defaultExportFormat', val)}
                        options={[
                          { value: 'pdf', label: 'PDF' },
                          { value: 'csv', label: 'CSV' },
                          { value: 'doc', label: 'Word (.doc)' }
                        ]}
                      />
                      <ModernSelect
                        variant="field"
                        align="right"
                        menuWidth={172}
                        style={{ minWidth: '148px', height: '36px' }}
                        ariaLabel="Hallmark standard"
                        value={workstationPrefs.hallmarkStandard}
                        onChange={(val) => updatePref('hallmarkStandard', val)}
                        options={[
                          { value: 'bis_huid', label: 'BIS HUID (India)' },
                          { value: 'lbma', label: 'LBMA Good Delivery' },
                          { value: 'comex', label: 'COMEX Vault' }
                        ]}
                      />
                    </div>
                  </SettingRow>
                </div>
              </div>

              {/* 7. Alerts & Browser Notifications */}
              <div className="tp-panel" id="tp-pref-notifications">
                <h3 className="tp-panel-title"><Bell size={15} style={{ color: 'var(--accent-primary)' }} /> Alerts &amp; Browser Notifications</h3>
                <div className="tp-settings-list">
                  <SettingRow title="Alert Trigger Sound Chime" hint="Play an audible chime whenever a price, RSI, or volume alert triggers.">
                    <ToggleSwitch checked={workstationPrefs.alertSoundChime} onChange={(v) => updatePref('alertSoundChime', v)} label="Alert trigger sound chime" />
                  </SettingRow>
                  <SettingRow title="Desktop Push Notifications" hint="Show native browser alerts even when AuraTrade is in a background tab.">
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                      {typeof Notification !== 'undefined' && Notification.permission === 'denied' && (
                        <span className="tp-pill is-warn" style={{ fontSize: '0.68rem' }}>Blocked in Browser</span>
                      )}
                      <ToggleSwitch
                        checked={Boolean(workstationPrefs.desktopNotifications)}
                        onChange={async (v) => {
                          if (v && typeof Notification !== 'undefined' && Notification.permission === 'default') {
                            try {
                              const perm = await Notification.requestPermission();
                              if (perm !== 'granted') {
                                showToast('Browser notification permission was not granted.');
                                updatePref('desktopNotifications', false);
                                return;
                              }
                            } catch (_) {}
                          }
                          updatePref('desktopNotifications', v);
                        }}
                        label="Desktop push notifications"
                      />
                    </div>
                  </SettingRow>
                </div>
              </div>

              {/* 5. Advanced Developer & Live Market Data Feeds (Collapsed by default) */}
              <div className={`tp-accordion${showAdvancedFeeds ? ' is-open' : ''}`} id="tp-feeds-bridge">
                <button
                  type="button"
                  className="tp-accordion-trigger"
                  aria-expanded={showAdvancedFeeds}
                  onClick={() => setShowAdvancedFeeds((prev) => !prev)}
                >
                  <div className="tp-accordion-left">
                    <div className="tp-sys-icon" style={{ background: 'rgba(16, 185, 129, 0.12)', color: 'var(--bull-green)' }}>
                      <Activity size={14} />
                    </div>
                    <div style={{ textAlign: 'left', minWidth: 0 }}>
                      <div className="tp-accordion-title">Advanced: Live Market Data Feeds &amp; Webhook Bridge</div>
                      <div className="tp-accordion-hint">Optional Finnhub / Alpha Vantage API keys, feed priority cascade &amp; HTTP webhook tick bridge.</div>
                    </div>
                  </div>
                  <div className="tp-accordion-right">
                    <span className="tp-pill is-good">Auto Cascade</span>
                    <span className="tp-accordion-cta">
                      {showAdvancedFeeds ? 'Hide' : 'Configure'}
                      <ChevronRight size={14} className={`tp-accordion-chevron${showAdvancedFeeds ? ' is-open' : ''}`} />
                    </span>
                  </div>
                </button>
                {showAdvancedFeeds && (
                  <div className="tp-accordion-body">
                    <MarketFeedIntegrationCard />
                  </div>
                )}
              </div>
            </>
          )}
      </main>

      <DepositCashModal
        isOpen={showDepositModal}
        onClose={() => setShowDepositModal(false)}
        currentCashBalance={cashBalance}
        onDepositSuccess={() => {
          if (onResetPortfolio) onResetPortfolio();
        }}
      />
    </div>
  );
}

export default UserProfile;
