const fs = require('fs');
const path = require('path');
const axios = require('axios');
const config = require('../config');
const bullionService = require('./bullionService');
const marketFeedManager = require('./marketFeedManager');
const { buildExpandedCatalog } = require('./catalogExpansion');

const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const CUSTOM_CATALOG_FILE = IS_SERVERLESS
  ? '/tmp/custom_catalog.json'
  : path.join(__dirname, '../../custom_catalog.json');
let catalogVersion = 1;

// Comprehensive Worldwide Institutional Market Catalog (Global Titans Ranked by Market Cap)
const STOCK_CATALOG = {
  // ================= NORTH AMERICA =================
  AAPL: {
    rank: 1,
    name: 'Apple Inc.',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Mega-Cap ($1T+)',
    marketCap: 3450000000000,
    marketCapFormatted: '$3.45T',
    basePrice: 336.00,
    peRatio: 33.8,
    dividendYield: '0.5%',
    high52: 345.50,
    low52: 215.00,
    rating: 'STRONG BUY',
    ratingScore: 94,
    forecastGainPercent: 7.8,
    riskLevel: 'Low',
    investorAppeal: 'Unmatched global hardware ecosystem, $100B+ annual free cash flow, and Apple Intelligence rollout.'
  },
  MSFT: {
    rank: 2,
    name: 'Microsoft Corporation',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Mega-Cap ($1T+)',
    marketCap: 3280000000000,
    marketCapFormatted: '$3.28T',
    basePrice: 498.00,
    peRatio: 35.2,
    dividendYield: '0.7%',
    high52: 512.00,
    low52: 385.00,
    rating: 'STRONG BUY',
    ratingScore: 96,
    forecastGainPercent: 8.5,
    riskLevel: 'Low',
    investorAppeal: 'Enterprise cloud dominance with Azure, exclusive OpenAI partnership, and recurring software monetization.'
  },
  NVDA: {
    rank: 3,
    name: 'NVIDIA Corporation',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Semiconductors',
    tier: 'Mega-Cap ($1T+)',
    marketCap: 3120000000000,
    marketCapFormatted: '$3.12T',
    basePrice: 224.50,
    peRatio: 42.6,
    dividendYield: '0.1%',
    high52: 242.00,
    low52: 105.00,
    rating: 'STRONG BUY',
    ratingScore: 98,
    forecastGainPercent: 14.2,
    riskLevel: 'Growth / High',
    investorAppeal: 'Global AI compute monopoly with Blackwell architecture, 75% gross margins, and surging hyperscaler demand.'
  },
  GOOGL: {
    rank: 4,
    name: 'Alphabet Inc. (Google)',
    symbol: 'GOOGL',
    aliases: ['Google', 'Alphabet', 'GOOGL', 'GOOG', 'Goole', 'Google Search', 'YouTube'],
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Mega-Cap ($1T+)',
    marketCap: 2180000000000,
    marketCapFormatted: '$2.18T',
    basePrice: 342.00,
    peRatio: 24.5,
    dividendYield: '0.4%',
    high52: 355.00,
    low52: 175.00,
    rating: 'STRONG BUY',
    ratingScore: 94,
    forecastGainPercent: 8.9,
    riskLevel: 'Low',
    investorAppeal: 'Search, YouTube, and Google Cloud monopolies coupled with Gemini AI enterprise infrastructure.'
  },
  AMZN: {
    rank: 6,
    name: 'Amazon.com Inc.',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Consumer Cyclical',
    tier: 'Mega-Cap ($1T+)',
    marketCap: 1980000000000,
    marketCapFormatted: '$1.98T',
    basePrice: 249.00,
    peRatio: 40.1,
    dividendYield: '0.0%',
    high52: 260.00,
    low52: 165.00,
    rating: 'STRONG BUY',
    ratingScore: 93,
    forecastGainPercent: 10.4,
    riskLevel: 'Moderate',
    investorAppeal: 'AWS cloud margin expansion, digital ad juggernaut, and accelerating global fulfillment logistics efficiencies.'
  },
  META: {
    rank: 7,
    name: 'Meta Platforms Inc. (Facebook / Instagram)',
    symbol: 'META',
    aliases: ['Meta', 'Facebook', 'Instagram', 'WhatsApp', 'Oculus', 'FB', 'Threads'],
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Mega-Cap ($1T+)',
    marketCap: 1780000000000,
    marketCapFormatted: '$1.78T',
    basePrice: 778.00,
    peRatio: 26.8,
    dividendYield: '0.4%',
    high52: 795.00,
    low52: 450.00,
    rating: 'STRONG BUY',
    ratingScore: 93,
    forecastGainPercent: 11.2,
    riskLevel: 'Moderate',
    investorAppeal: 'Global social graph monopoly (Facebook, Instagram, WhatsApp, Threads) driving AI ad ranking and open-source Llama AI.'
  },
  BRK_B: {
    rank: 7,
    name: 'Berkshire Hathaway',
    symbol: 'BRK.B',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Financials',
    tier: 'Mega-Cap ($1T+)',
    marketCap: 990000000000,
    marketCapFormatted: '$990B',
    basePrice: 498.00,
    peRatio: 21.2,
    dividendYield: '0.0%',
    high52: 515.00,
    low52: 395.00,
    rating: 'BUY',
    ratingScore: 86,
    forecastGainPercent: 4.5,
    riskLevel: 'Very Low',
    investorAppeal: 'Massive $275B+ fortress cash reserves, resilient insurance underwriting float, and deep recession durability.'
  },
  LLY: {
    rank: 8,
    name: 'Eli Lilly and Company',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Healthcare',
    tier: 'Mega-Cap ($1T+)',
    marketCap: 910000000000,
    marketCapFormatted: '$910B',
    basePrice: 955.00,
    peRatio: 65.4,
    dividendYield: '0.6%',
    high52: 985.00,
    low52: 620.00,
    rating: 'STRONG BUY',
    ratingScore: 92,
    forecastGainPercent: 11.8,
    riskLevel: 'Moderate',
    investorAppeal: 'Groundbreaking GLP-1 obesity and diabetes therapeutics (Mounjaro/Zepbound) driving multi-decade revenue growth.'
  },
  AVGO: {
    rank: 9,
    name: 'Broadcom Inc.',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Semiconductors',
    tier: 'Mega-Cap ($1T+)',
    marketCap: 890000000000,
    marketCapFormatted: '$890B',
    basePrice: 240.00,
    peRatio: 38.5,
    dividendYield: '1.4%',
    high52: 255.00,
    low52: 130.00,
    rating: 'STRONG BUY',
    ratingScore: 90,
    forecastGainPercent: 12.3,
    riskLevel: 'Growth / High',
    investorAppeal: 'Essential custom AI ASIC accelerators for tier-1 hyperscalers and high-margin enterprise VMware software.'
  },
  TSLA: {
    rank: 10,
    name: 'Tesla Inc.',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Automotive & AI',
    tier: 'Mega-Cap ($1T+)',
    marketCap: 1180000000000,
    marketCapFormatted: '$1.18T',
    basePrice: 378.00,
    peRatio: 68.2,
    dividendYield: '0.0%',
    high52: 410.00,
    low52: 175.00,
    rating: 'BUY',
    ratingScore: 84,
    forecastGainPercent: 15.5,
    riskLevel: 'Growth / High',
    investorAppeal: 'Next-gen FSD autonomous robotaxi network, Optimus robotics, and rapid utility-scale Megapack energy storage.'
  },
  JPM: {
    rank: 11,
    name: 'JPMorgan Chase & Co.',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Financials',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 580000000000,
    marketCapFormatted: '$580B',
    basePrice: 215.30,
    peRatio: 12.1,
    dividendYield: '2.3%',
    high52: 225.48,
    low52: 140.20,
    rating: 'STRONG BUY',
    ratingScore: 91,
    forecastGainPercent: 5.4,
    riskLevel: 'Low',
    investorAppeal: 'Preeminent global investment & commercial bank with unmatched Net Interest Income and fortressed tier-1 capital.'
  },
  V: {
    rank: 12,
    name: 'Visa Inc.',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Financials',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 540000000000,
    marketCapFormatted: '$540B',
    basePrice: 272.40,
    peRatio: 29.4,
    dividendYield: '0.8%',
    high52: 290.96,
    low52: 228.10,
    rating: 'BUY',
    ratingScore: 88,
    forecastGainPercent: 6.2,
    riskLevel: 'Low',
    investorAppeal: 'Toll-booth payment network with 65%+ operating margins and relentless worldwide cashless payment penetration.'
  },
  WMT: {
    rank: 13,
    name: 'Walmart Inc.',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Consumer Staples',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 530000000000,
    marketCapFormatted: '$530B',
    basePrice: 74.20,
    peRatio: 31.2,
    dividendYield: '1.2%',
    high52: 76.50,
    low52: 49.85,
    rating: 'BUY',
    ratingScore: 87,
    forecastGainPercent: 4.8,
    riskLevel: 'Low',
    investorAppeal: 'America’s largest grocery retailer rapidly expanding into high-margin e-commerce, advertising, and automation.'
  },
  UNH: {
    rank: 14,
    name: 'UnitedHealth Group',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Healthcare',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 460000000000,
    marketCapFormatted: '$460B',
    basePrice: 565.40,
    peRatio: 20.8,
    dividendYield: '1.6%',
    high52: 606.35,
    low52: 436.38,
    rating: 'BUY',
    ratingScore: 85,
    forecastGainPercent: 5.9,
    riskLevel: 'Low',
    investorAppeal: 'Vertically integrated health ecosystem combining Optum medical analytics, pharmacy services, and insurance.'
  },
  XOM: {
    rank: 15,
    name: 'Exxon Mobil Corporation',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Energy',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 450000000000,
    marketCapFormatted: '$450B',
    basePrice: 114.80,
    peRatio: 13.9,
    dividendYield: '3.3%',
    high52: 123.75,
    low52: 95.77,
    rating: 'BUY',
    ratingScore: 82,
    forecastGainPercent: 4.2,
    riskLevel: 'Moderate',
    investorAppeal: 'Ultra-low breakeven cost in the Permian basin and Guyana, delivering superior capital returns and a 3.3% dividend.'
  },
  ORCL: {
    rank: 16,
    name: 'Oracle Corporation',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 390000000000,
    marketCapFormatted: '$390B',
    basePrice: 142.10,
    peRatio: 36.4,
    dividendYield: '1.1%',
    high52: 146.59,
    low52: 99.26,
    rating: 'STRONG BUY',
    ratingScore: 89,
    forecastGainPercent: 10.2,
    riskLevel: 'Moderate',
    investorAppeal: 'Surging cloud infrastructure (OCI) demand for generative AI training and direct database interconnects with AWS and Azure.'
  },
  COST: {
    rank: 17,
    name: 'Costco Wholesale Corp.',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Consumer Staples',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 380000000000,
    marketCapFormatted: '$380B',
    basePrice: 885.60,
    peRatio: 49.2,
    dividendYield: '0.5%',
    high52: 920.00,
    low52: 535.00,
    rating: 'BUY',
    ratingScore: 86,
    forecastGainPercent: 5.1,
    riskLevel: 'Low',
    investorAppeal: '93% membership retention rates, unrivaled bulk-purchase pricing power, and steady high-yield international warehouse growth.'
  },
  NFLX: {
    rank: 18,
    name: 'Netflix Inc.',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Entertainment',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 280000000000,
    marketCapFormatted: '$280B',
    basePrice: 678.90,
    peRatio: 39.8,
    dividendYield: '0.0%',
    high52: 711.33,
    low52: 344.73,
    rating: 'BUY',
    ratingScore: 87,
    forecastGainPercent: 8.4,
    riskLevel: 'Moderate',
    investorAppeal: 'Undisputed streaming profitability leader with 275M+ paying households, ad-supported tier gains, and live global events.'
  },
  CRM: {
    rank: 19,
    name: 'Salesforce Inc.',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 250000000000,
    marketCapFormatted: '$250B',
    basePrice: 258.40,
    peRatio: 44.5,
    dividendYield: '0.6%',
    high52: 318.71,
    low52: 193.68,
    rating: 'BUY',
    ratingScore: 84,
    forecastGainPercent: 7.5,
    riskLevel: 'Moderate',
    investorAppeal: 'Mission-critical enterprise software leader launching Agentforce autonomous enterprise AI agents.'
  },
  AMD: {
    rank: 20,
    name: 'Advanced Micro Devices',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Semiconductors',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 240000000000,
    marketCapFormatted: '$240B',
    basePrice: 148.60,
    peRatio: 48.0,
    dividendYield: '0.0%',
    high52: 227.30,
    low52: 94.04,
    rating: 'BUY',
    ratingScore: 86,
    forecastGainPercent: 12.8,
    riskLevel: 'Growth / High',
    investorAppeal: 'Accelerating MI300 AI GPU datacenter revenue alongside sustained EPYC server CPU market share gains.'
  },
  DIS: {
    rank: 21,
    name: 'The Walt Disney Company',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Entertainment',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 170000000000,
    marketCapFormatted: '$170B',
    basePrice: 94.20,
    peRatio: 18.5,
    dividendYield: '1.0%',
    high52: 123.74,
    low52: 78.73,
    rating: 'BUY',
    ratingScore: 80,
    forecastGainPercent: 6.8,
    riskLevel: 'Moderate',
    investorAppeal: 'Streaming profitability achieved, world-class entertainment franchise IP, and resilient theme park cash flow.'
  },
  UBER: {
    rank: 22,
    name: 'Uber Technologies Inc.',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Technology & Logistics',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 150000000000,
    marketCapFormatted: '$150B',
    basePrice: 72.80,
    peRatio: 34.2,
    dividendYield: '0.0%',
    high52: 82.14,
    low52: 40.09,
    rating: 'STRONG BUY',
    ratingScore: 92,
    forecastGainPercent: 13.5,
    riskLevel: 'Moderate',
    investorAppeal: 'Explosive free cash flow expansion, two-sided network moat, and strategic autonomous vehicle platform integrations.'
  },
  SHOP: {
    rank: 23,
    name: 'Shopify Inc.',
    region: 'north_america',
    country: 'Canada',
    countryFlag: '🇨🇦',
    exchange: 'NYSE/TSX',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 95000000000,
    marketCapFormatted: '$95B',
    basePrice: 76.40,
    peRatio: 62.0,
    dividendYield: '0.0%',
    high52: 91.57,
    low52: 45.50,
    rating: 'BUY',
    ratingScore: 84,
    forecastGainPercent: 11.2,
    riskLevel: 'Growth / High',
    investorAppeal: 'Premier merchant e-commerce operating system winning enterprise brands and accelerating cross-border sales.'
  },
  INTC: {
    rank: 24,
    name: 'Intel Corporation',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Semiconductors',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 90000000000,
    marketCapFormatted: '$90B',
    basePrice: 20.80,
    peRatio: 28.0,
    dividendYield: '1.8%',
    high52: 51.28,
    low52: 18.84,
    rating: 'HOLD',
    ratingScore: 71,
    forecastGainPercent: 5.0,
    riskLevel: 'High Risk / Turnaround',
    investorAppeal: 'Strategic US CHIPS Act funding recipient executing multi-billion dollar domestic foundry turnaround on 18A node.'
  },
  PYPL: {
    rank: 25,
    name: 'PayPal Holdings Inc.',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Financials',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 68000000000,
    marketCapFormatted: '$68B',
    basePrice: 67.50,
    peRatio: 16.5,
    dividendYield: '0.0%',
    high52: 74.00,
    low52: 50.25,
    rating: 'BUY',
    ratingScore: 81,
    forecastGainPercent: 8.7,
    riskLevel: 'Moderate',
    investorAppeal: 'Deeply discounted valuation trading at 16x forward P/E, robust unbranded payment volume, and Fastlane checkout rollout.'
  },
  PLTR: {
    rank: 26,
    name: 'Palantir Technologies',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Technology & AI',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 65000000000,
    marketCapFormatted: '$65B',
    basePrice: 29.40,
    peRatio: 82.0,
    dividendYield: '0.0%',
    high52: 33.12,
    low52: 14.48,
    rating: 'STRONG BUY',
    ratingScore: 94,
    forecastGainPercent: 16.8,
    riskLevel: 'Growth / High',
    investorAppeal: 'Explosive enterprise AI Platform (AIP) adoption, US defense contract moats, and consistent S&P 500 qualification.'
  },
  COIN: {
    rank: 27,
    name: 'Coinbase Global Inc.',
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Financials',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 55000000000,
    marketCapFormatted: '$55B',
    basePrice: 215.40,
    peRatio: 38.0,
    dividendYield: '0.0%',
    high52: 283.48,
    low52: 69.63,
    rating: 'BUY',
    ratingScore: 83,
    forecastGainPercent: 18.2,
    riskLevel: 'High Volatility',
    investorAppeal: 'Exclusive institutional custodian for spot Bitcoin & Ethereum ETFs, Base L2 blockchain adoption, and fee expansion.'
  },

  MA: {
    name: "Mastercard Incorporated",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Financials",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 440000000000,
    marketCapFormatted: "$440B",
    basePrice: 472.5,
    peRatio: 36.2,
    dividendYield: "0.6%",
    high52: 495.2,
    low52: 382.1,
    rating: "STRONG BUY",
    ratingScore: 92,
    forecastGainPercent: 8.4,
    riskLevel: "Low",
    investorAppeal: "Global payment processing duopoly, impenetrable electronic network moat, and cross-border volume growth."
  },

  PG: {
    name: "The Procter & Gamble Company",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Consumer Staples",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 400000000000,
    marketCapFormatted: "$400B",
    basePrice: 171.2,
    peRatio: 26.8,
    dividendYield: "2.4%",
    high52: 177.94,
    low52: 143.22,
    rating: "BUY",
    ratingScore: 88,
    forecastGainPercent: 5.2,
    riskLevel: "Very Low",
    investorAppeal: "Premier global consumer staples fortress (Tide, Pampers, Gillette) with 67 consecutive years of dividend increases."
  },

  JNJ: {
    name: "Johnson & Johnson",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Healthcare",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 385000000000,
    marketCapFormatted: "$385B",
    basePrice: 161.4,
    peRatio: 17.5,
    dividendYield: "3.1%",
    high52: 168.96,
    low52: 143.16,
    rating: "BUY",
    ratingScore: 87,
    forecastGainPercent: 6.8,
    riskLevel: "Very Low",
    investorAppeal: "Diversified healthcare powerhouse spanning innovative oncology/immunology pharmaceuticals and MedTech robotic devices."
  },

  HD: {
    name: "The Home Depot, Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Consumer Cyclical",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 380000000000,
    marketCapFormatted: "$380B",
    basePrice: 382.1,
    peRatio: 25.4,
    dividendYield: "2.4%",
    high52: 395,
    low52: 274.26,
    rating: "BUY",
    ratingScore: 89,
    forecastGainPercent: 7.5,
    riskLevel: "Low",
    investorAppeal: "Largest home improvement specialty retailer worldwide with massive Pro-customer loyalty and housing turnover leverage."
  },

  ABBV: {
    name: "AbbVie Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Healthcare",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 340000000000,
    marketCapFormatted: "$340B",
    basePrice: 194.2,
    peRatio: 18.2,
    dividendYield: "3.2%",
    high52: 200.14,
    low52: 135.2,
    rating: "STRONG BUY",
    ratingScore: 91,
    forecastGainPercent: 9.4,
    riskLevel: "Moderate",
    investorAppeal: "Explosive revenue replacement from next-generation immunology blockbusters Skyrizi and Rinvoq plus Allergan aesthetics."
  },

  BAC: {
    name: "Bank of America Corporation",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Financials",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 315000000000,
    marketCapFormatted: "$315B",
    basePrice: 40.8,
    peRatio: 12.8,
    dividendYield: "2.6%",
    high52: 44.44,
    low52: 24.96,
    rating: "BUY",
    ratingScore: 86,
    forecastGainPercent: 8.5,
    riskLevel: "Low",
    investorAppeal: "Second largest US banking institution with $3T+ in assets, industry-leading consumer deposit franchise and wealth management."
  },

  MRK: {
    name: "Merck & Co., Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Healthcare",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 290000000000,
    marketCapFormatted: "$290B",
    basePrice: 115.6,
    peRatio: 16.4,
    dividendYield: "2.7%",
    high52: 134.63,
    low52: 98.89,
    rating: "STRONG BUY",
    ratingScore: 90,
    forecastGainPercent: 10.2,
    riskLevel: "Low",
    investorAppeal: "Oncology market dominance with Keytruda (top-selling drug globally), HPV vaccine Gardasil, and expanding cardiology pipeline."
  },

  KO: {
    name: "The Coca-Cola Company",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Consumer Staples",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 290000000000,
    marketCapFormatted: "$290B",
    basePrice: 68.4,
    peRatio: 26.2,
    dividendYield: "2.9%",
    high52: 72.5,
    low52: 51.55,
    rating: "BUY",
    ratingScore: 88,
    forecastGainPercent: 6.2,
    riskLevel: "Very Low",
    investorAppeal: "Unrivaled global distribution network across 200+ countries, resilient pricing power, and 62-year dividend dividend growth streak."
  },

  CVX: {
    name: "Chevron Corporation",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Energy",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 270000000000,
    marketCapFormatted: "$270B",
    basePrice: 146.5,
    peRatio: 13.5,
    dividendYield: "4.4%",
    high52: 167.1,
    low52: 137.5,
    rating: "BUY",
    ratingScore: 85,
    forecastGainPercent: 8.8,
    riskLevel: "Moderate",
    investorAppeal: "Top-tier Permian Basin low-cost acreage, massive global LNG export terminals, and generous 4.4% dividend yield."
  },

  PEP: {
    name: "PepsiCo, Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "Nasdaq",
    currency: "USD",
    sector: "Consumer Staples",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 235000000000,
    marketCapFormatted: "$235B",
    basePrice: 172.8,
    peRatio: 24.8,
    dividendYield: "3.1%",
    high52: 183,
    low52: 155.83,
    rating: "BUY",
    ratingScore: 87,
    forecastGainPercent: 7.1,
    riskLevel: "Very Low",
    investorAppeal: "Unmatched salty snack monopoly via Frito-Lay (Doritos, Lay’s, Cheetos) coupled with premier global beverage brands."
  },

  ADBE: {
    name: "Adobe Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "Nasdaq",
    currency: "USD",
    sector: "Technology",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 230000000000,
    marketCapFormatted: "$230B",
    basePrice: 535.4,
    peRatio: 39.5,
    dividendYield: "0.0%",
    high52: 638.25,
    low52: 433.98,
    rating: "STRONG BUY",
    ratingScore: 92,
    forecastGainPercent: 12.8,
    riskLevel: "Moderate",
    investorAppeal: "Creative software monopoly (Photoshop, Illustrator, Premiere) embedding Firefly generative AI across digital workflows."
  },

  TMO: {
    name: "Thermo Fisher Scientific Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Healthcare",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 215000000000,
    marketCapFormatted: "$215B",
    basePrice: 568.2,
    peRatio: 33.4,
    dividendYield: "0.3%",
    high52: 606,
    low52: 442,
    rating: "BUY",
    ratingScore: 89,
    forecastGainPercent: 8.6,
    riskLevel: "Low",
    investorAppeal: "The undisputed \"picks and shovels\" leader of life sciences, supplying analytical instruments, reagents, and biopharma CDMO services."
  },

  MCD: {
    name: "McDonald's Corporation",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Consumer Cyclical",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 210000000000,
    marketCapFormatted: "$210B",
    basePrice: 292.5,
    peRatio: 24.2,
    dividendYield: "2.4%",
    high52: 302.39,
    low52: 243.53,
    rating: "BUY",
    ratingScore: 86,
    forecastGainPercent: 6.9,
    riskLevel: "Very Low",
    investorAppeal: "Global fast-food real estate monopoly with 40,000+ restaurants collecting high-margin recurring franchise royalties."
  },

  CSCO: {
    name: "Cisco Systems, Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "Nasdaq",
    currency: "USD",
    sector: "Technology",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 200000000000,
    marketCapFormatted: "$200B",
    basePrice: 51.2,
    peRatio: 18.6,
    dividendYield: "3.1%",
    high52: 58.19,
    low52: 44.5,
    rating: "BUY",
    ratingScore: 84,
    forecastGainPercent: 7.5,
    riskLevel: "Low",
    investorAppeal: "Global enterprise networking backbone, Splunk AI observability integration, and steady recurring software revenue."
  },

  WFC: {
    name: "Wells Fargo & Company",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Financials",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 200000000000,
    marketCapFormatted: "$200B",
    basePrice: 57.8,
    peRatio: 11.9,
    dividendYield: "2.8%",
    high52: 62.55,
    low52: 38.67,
    rating: "BUY",
    ratingScore: 85,
    forecastGainPercent: 8.2,
    riskLevel: "Moderate",
    investorAppeal: "Premier US commercial and retail banking franchise with operational turnaround, asset-cap removal potential, and buybacks."
  },

  ABT: {
    name: "Abbott Laboratories",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Healthcare",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 200000000000,
    marketCapFormatted: "$200B",
    basePrice: 114.6,
    peRatio: 26.5,
    dividendYield: "1.9%",
    high52: 121.64,
    low52: 89.24,
    rating: "BUY",
    ratingScore: 88,
    forecastGainPercent: 8,
    riskLevel: "Low",
    investorAppeal: "FreeStyle Libre continuous glucose monitoring blockbuster, cardiac medical devices, and global diagnostics franchise."
  },

  QCOM: {
    name: "QUALCOMM Incorporated",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "Nasdaq",
    currency: "USD",
    sector: "Semiconductors",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 190000000000,
    marketCapFormatted: "$190B",
    basePrice: 168.4,
    peRatio: 21.4,
    dividendYield: "2.0%",
    high52: 230.63,
    low52: 104.33,
    rating: "STRONG BUY",
    ratingScore: 91,
    forecastGainPercent: 14.5,
    riskLevel: "Growth / High",
    investorAppeal: "Snapdragon X Elite chips driving Windows on ARM AI laptops, automotive digital cockpit dominance, and 5G licensing."
  },

  GE: {
    name: "GE Aerospace",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Industrial & Aerospace",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 190000000000,
    marketCapFormatted: "$190B",
    basePrice: 175.2,
    peRatio: 38.2,
    dividendYield: "0.6%",
    high52: 185,
    low52: 85,
    rating: "STRONG BUY",
    ratingScore: 93,
    forecastGainPercent: 11.2,
    riskLevel: "Moderate",
    investorAppeal: "Commercial jet engine duopoly with CFM International, high-margin aftermarket spare parts, and multi-year production backlog."
  },

  IBM: {
    name: "International Business Machines",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Technology",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 190000000000,
    marketCapFormatted: "$190B",
    basePrice: 206.8,
    peRatio: 22.8,
    dividendYield: "3.2%",
    high52: 218,
    low52: 137.34,
    rating: "BUY",
    ratingScore: 88,
    forecastGainPercent: 7.9,
    riskLevel: "Low",
    investorAppeal: "Red Hat hybrid cloud platform, watsonx enterprise generative AI deployment, and enterprise consulting revenue stability."
  },

  INTU: {
    name: "Intuit Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "Nasdaq",
    currency: "USD",
    sector: "Technology",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 185000000000,
    marketCapFormatted: "$185B",
    basePrice: 658.4,
    peRatio: 52.4,
    dividendYield: "0.6%",
    high52: 679.99,
    low52: 472.63,
    rating: "STRONG BUY",
    ratingScore: 90,
    forecastGainPercent: 9.8,
    riskLevel: "Moderate",
    investorAppeal: "Financial operating system monopoly for SMBs and consumers across QuickBooks, TurboTax, and Credit Karma."
  },

  ISRG: {
    name: "Intuitive Surgical, Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "Nasdaq",
    currency: "USD",
    sector: "Healthcare",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 180000000000,
    marketCapFormatted: "$180B",
    basePrice: 472,
    peRatio: 74.5,
    dividendYield: "0.0%",
    high52: 502.84,
    low52: 254.85,
    rating: "STRONG BUY",
    ratingScore: 93,
    forecastGainPercent: 12,
    riskLevel: "Growth / High",
    investorAppeal: "Da Vinci robotic surgery monopoly with massive razor-and-blade recurring instrument revenue and da Vinci 5 rollout."
  },

  CAT: {
    name: "Caterpillar Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Industrial & Aerospace",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 180000000000,
    marketCapFormatted: "$180B",
    basePrice: 372.4,
    peRatio: 17.5,
    dividendYield: "1.5%",
    high52: 395,
    low52: 223.76,
    rating: "BUY",
    ratingScore: 89,
    forecastGainPercent: 9.5,
    riskLevel: "Moderate",
    investorAppeal: "Global construction, mining, and energy machinery leader with high equipment pricing power and global infrastructure boom."
  },

  AXP: {
    name: "American Express Company",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Financials",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 180000000000,
    marketCapFormatted: "$180B",
    basePrice: 254.2,
    peRatio: 19.8,
    dividendYield: "1.1%",
    high52: 268,
    low52: 140.91,
    rating: "BUY",
    ratingScore: 88,
    forecastGainPercent: 8.8,
    riskLevel: "Low",
    investorAppeal: "High-net-worth millennial and Gen-Z customer acquisition, premium subscription fee income, and closed-loop payment data."
  },

  TXN: {
    name: "Texas Instruments Incorporated",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "Nasdaq",
    currency: "USD",
    sector: "Semiconductors",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 180000000000,
    marketCapFormatted: "$180B",
    basePrice: 198.5,
    peRatio: 35.8,
    dividendYield: "2.7%",
    high52: 215,
    low52: 139.48,
    rating: "BUY",
    ratingScore: 87,
    forecastGainPercent: 8.2,
    riskLevel: "Low",
    investorAppeal: "Global leader in analog and embedded semiconductor chips for industrial automation and automotive applications with 300mm fab cost advantage."
  },

  NOW: {
    name: "ServiceNow, Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Technology",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 175000000000,
    marketCapFormatted: "$175B",
    basePrice: 845.6,
    peRatio: 64.2,
    dividendYield: "0.0%",
    high52: 895,
    low52: 527,
    rating: "STRONG BUY",
    ratingScore: 92,
    forecastGainPercent: 13.5,
    riskLevel: "Growth / High",
    investorAppeal: "Enterprise workflow automation platform with 98% renewal rates and accelerating Pro Plus generative AI assistant adoption."
  },

  AMAT: {
    name: "Applied Materials, Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "Nasdaq",
    currency: "USD",
    sector: "Semiconductors",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 165000000000,
    marketCapFormatted: "$165B",
    basePrice: 198.4,
    peRatio: 22.8,
    dividendYield: "0.8%",
    high52: 255.89,
    low52: 138,
    rating: "STRONG BUY",
    ratingScore: 91,
    forecastGainPercent: 14,
    riskLevel: "Moderate",
    investorAppeal: "Essential semiconductor manufacturing equipment supplier for advanced logic, Gate-All-Around (GAA), and 3D memory architectures."
  },

  GS: {
    name: "The Goldman Sachs Group, Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Financials",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 165000000000,
    marketCapFormatted: "$165B",
    basePrice: 492.1,
    peRatio: 15.6,
    dividendYield: "2.4%",
    high52: 517.26,
    low52: 289.36,
    rating: "BUY",
    ratingScore: 89,
    forecastGainPercent: 9.8,
    riskLevel: "Moderate",
    investorAppeal: "Dominant global M&A investment banking advisory, premier FICC trading desk, and refocus on high-margin asset & wealth management."
  },

  MS: {
    name: "Morgan Stanley",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Financials",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 160000000000,
    marketCapFormatted: "$160B",
    basePrice: 102.5,
    peRatio: 16.8,
    dividendYield: "3.3%",
    high52: 106.9,
    low52: 69.42,
    rating: "BUY",
    ratingScore: 87,
    forecastGainPercent: 8.5,
    riskLevel: "Low",
    investorAppeal: "World-leading wealth management powerhouse managing $5T+ in client assets generating high-quality recurring fee income."
  },

  PFE: {
    name: "Pfizer Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Healthcare",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 160000000000,
    marketCapFormatted: "$160B",
    basePrice: 28.5,
    peRatio: 14.2,
    dividendYield: "5.9%",
    high52: 34,
    low52: 25.2,
    rating: "BUY",
    ratingScore: 83,
    forecastGainPercent: 11.5,
    riskLevel: "Moderate",
    investorAppeal: "Deep oncology pipeline boosted by Seagen acquisition, massive global commercial infrastructure, and high 5.9% dividend yield."
  },

  BLK: {
    name: "BlackRock, Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Financials",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 145000000000,
    marketCapFormatted: "$145B",
    basePrice: 915.2,
    peRatio: 24.5,
    dividendYield: "2.2%",
    high52: 955,
    low52: 602,
    rating: "STRONG BUY",
    ratingScore: 92,
    forecastGainPercent: 9.2,
    riskLevel: "Low",
    investorAppeal: "The world’s largest asset manager with $10.6T+ in AUM, dominating global ETF inflows via iShares and mission-critical Aladdin software."
  },

  LMT: {
    name: "Lockheed Martin Corporation",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Industrial & Aerospace",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 135000000000,
    marketCapFormatted: "$135B",
    basePrice: 565.4,
    peRatio: 20.2,
    dividendYield: "2.2%",
    high52: 605,
    low52: 393,
    rating: "BUY",
    ratingScore: 88,
    forecastGainPercent: 7.8,
    riskLevel: "Low",
    investorAppeal: "Premier Western defense prime contractor: F-35 stealth fighter jet franchise, HIMARS, Patriot missiles, and record global order backlog."
  },

  COP: {
    name: "ConocoPhillips",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Energy",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 130000000000,
    marketCapFormatted: "$130B",
    basePrice: 110.2,
    peRatio: 12.4,
    dividendYield: "3.4%",
    high52: 134,
    low52: 104,
    rating: "BUY",
    ratingScore: 86,
    forecastGainPercent: 9,
    riskLevel: "Moderate",
    investorAppeal: "Leading independent E&P with premier low breakeven Permian Basin and Alaska Willow assets providing robust cash returns."
  },

  NKE: {
    name: "NIKE, Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Consumer Cyclical",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 120000000000,
    marketCapFormatted: "$120B",
    basePrice: 82.5,
    peRatio: 22.8,
    dividendYield: "1.8%",
    high52: 123.39,
    low52: 70.75,
    rating: "BUY",
    ratingScore: 85,
    forecastGainPercent: 12.5,
    riskLevel: "Moderate",
    investorAppeal: "Iconic global athletic footwear brand with new CEO turnaround focus, athletic innovation pipeline, and direct-to-consumer digital channels."
  },

  SBUX: {
    name: "Starbucks Corporation",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "Nasdaq",
    currency: "USD",
    sector: "Consumer Cyclical",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 110000000000,
    marketCapFormatted: "$110B",
    basePrice: 95.4,
    peRatio: 26.5,
    dividendYield: "2.4%",
    high52: 107.66,
    low52: 71.55,
    rating: "BUY",
    ratingScore: 88,
    forecastGainPercent: 10.5,
    riskLevel: "Moderate",
    investorAppeal: "New executive leadership turnaround under Brian Niccol, 38,000+ global stores, and legendary loyalty rewards program."
  },

  MU: {
    name: "Micron Technology, Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "Nasdaq",
    currency: "USD",
    sector: "Semiconductors",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 110000000000,
    marketCapFormatted: "$110B",
    basePrice: 98.4,
    peRatio: 18.5,
    dividendYield: "0.5%",
    high52: 157.5,
    low52: 65.5,
    rating: "STRONG BUY",
    ratingScore: 92,
    forecastGainPercent: 18.5,
    riskLevel: "Growth / High",
    investorAppeal: "High-Bandwidth Memory (HBM3E) volume supplier for NVIDIA AI GPUs, structural DRAM pricing recovery, and AI smartphone upgrade cycle."
  },

  PANW: {
    name: "Palo Alto Networks, Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "Nasdaq",
    currency: "USD",
    sector: "Technology",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 110000000000,
    marketCapFormatted: "$110B",
    basePrice: 345.8,
    peRatio: 45.6,
    dividendYield: "0.0%",
    high52: 380.84,
    low52: 260.09,
    rating: "STRONG BUY",
    ratingScore: 91,
    forecastGainPercent: 11.5,
    riskLevel: "Growth / High",
    investorAppeal: "Dominant cybersecurity platformization strategy combining network security, cloud defense (Prisma), and AI SecOps (Cortex)."
  },

  LRCX: {
    name: "Lam Research Corporation",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "Nasdaq",
    currency: "USD",
    sector: "Semiconductors",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 105000000000,
    marketCapFormatted: "$105B",
    basePrice: 82.5,
    peRatio: 23.4,
    dividendYield: "1.1%",
    high52: 113,
    low52: 58,
    rating: "STRONG BUY",
    ratingScore: 90,
    forecastGainPercent: 13.5,
    riskLevel: "Moderate",
    investorAppeal: "Monopoly in high-aspect-ratio wafer etching and deposition essential for 3D NAND flash scaling and advanced packaging."
  },

  BA: {
    name: "The Boeing Company",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Industrial & Aerospace",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 100000000000,
    marketCapFormatted: "$100B",
    basePrice: 162.5,
    peRatio: 0,
    dividendYield: "0.0%",
    high52: 267.54,
    low52: 145,
    rating: "HOLD",
    ratingScore: 76,
    forecastGainPercent: 14,
    riskLevel: "High Volatility",
    investorAppeal: "Strategic global commercial aviation duopoly asset with 5,400+ plane order backlog and new leadership manufacturing focus."
  },

  RTX: {
    name: "RTX Corporation",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Industrial & Aerospace",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 160000000000,
    marketCapFormatted: "$160B",
    basePrice: 118.5,
    peRatio: 36.2,
    dividendYield: "2.1%",
    high52: 124.89,
    low52: 78.5,
    rating: "BUY",
    ratingScore: 89,
    forecastGainPercent: 8.5,
    riskLevel: "Low",
    investorAppeal: "Pratt & Whitney GTF jet engines, Collins Aerospace systems, and Raytheon precision air defense missile systems (Patriot/AMRAAM)."
  },

  CRWD: {
    name: "CrowdStrike Holdings, Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "Nasdaq",
    currency: "USD",
    sector: "Technology",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 75000000000,
    marketCapFormatted: "$75B",
    basePrice: 285.4,
    peRatio: 68.5,
    dividendYield: "0.0%",
    high52: 398.33,
    low52: 145,
    rating: "BUY",
    ratingScore: 87,
    forecastGainPercent: 15.2,
    riskLevel: "Growth / High",
    investorAppeal: "Falcon cloud-native cybersecurity platform with single lightweight agent and unmatched endpoint threat intelligence."
  },

  SNOW: {
    name: "Snowflake Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Technology",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 50000000000,
    marketCapFormatted: "$50B",
    basePrice: 135.2,
    peRatio: 0,
    dividendYield: "0.0%",
    high52: 237.72,
    low52: 107.13,
    rating: "BUY",
    ratingScore: 84,
    forecastGainPercent: 16.5,
    riskLevel: "Growth / High",
    investorAppeal: "Enterprise cloud data warehouse and Cortex AI data platform enabling seamless multi-cloud analytics across AWS, Azure, and GCP."
  },

  SMCI: {
    name: "Super Micro Computer, Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "Nasdaq",
    currency: "USD",
    sector: "Technology",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 35000000000,
    marketCapFormatted: "$35B",
    basePrice: 48.5,
    peRatio: 15.2,
    dividendYield: "0.0%",
    high52: 122.9,
    low52: 23.5,
    rating: "BUY",
    ratingScore: 82,
    forecastGainPercent: 22,
    riskLevel: "High Volatility",
    investorAppeal: "High-density direct liquid-cooling AI server racks, first-to-market with NVIDIA Blackwell GPU architectures for hyperscale datacenters."
  },

  T: {
    name: "AT&T Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Telecommunications",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 140000000000,
    marketCapFormatted: "$140B",
    basePrice: 21.2,
    peRatio: 9.8,
    dividendYield: "5.2%",
    high52: 22.5,
    low52: 14.15,
    rating: "BUY",
    ratingScore: 86,
    forecastGainPercent: 6.5,
    riskLevel: "Low",
    investorAppeal: "Disciplined pure-play 5G wireless network and nationwide fiber broadband expansion delivering massive $17B+ free cash flow."
  },

  VZ: {
    name: "Verizon Communications Inc.",
    region: "north_america",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE",
    currency: "USD",
    sector: "Telecommunications",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 175000000000,
    marketCapFormatted: "$175B",
    basePrice: 42.8,
    peRatio: 10.4,
    dividendYield: "6.3%",
    high52: 45.36,
    low52: 30.14,
    rating: "BUY",
    ratingScore: 86,
    forecastGainPercent: 6.2,
    riskLevel: "Low",
    investorAppeal: "Industry-leading postpaid wireless subscriber base, nationwide C-band 5G deployment, and high 6.3% dividend yield."
  },

  SPOT: {
    name: 'Spotify Technology S.A.',
    symbol: 'SPOT',
    aliases: ['Spotify', 'Audio Streaming', 'Music Streaming', 'Podcasts', 'Audiobooks'],
    region: 'north_america',
    country: 'Sweden / United States',
    countryFlag: '🇸🇪',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 72000000000,
    marketCapFormatted: '$72.0B',
    basePrice: 358.40,
    peRatio: 78.4,
    dividendYield: '0.0%',
    high52: 387.44,
    low52: 148.56,
    rating: 'STRONG BUY',
    ratingScore: 91,
    forecastGainPercent: 12.5,
    riskLevel: 'Moderate',
    investorAppeal: 'Global music and podcast streaming leader with 626M+ MAU, expanding gross margins and operating leverage.'
  },

  ABNB: {
    name: 'Airbnb, Inc.',
    symbol: 'ABNB',
    aliases: ['Airbnb', 'Travel Tech', 'Vacation Rentals', 'Hospitality'],
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Consumer Cyclical',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 76000000000,
    marketCapFormatted: '$76.0B',
    basePrice: 118.50,
    peRatio: 16.8,
    dividendYield: '0.0%',
    high52: 170.10,
    low52: 110.25,
    rating: 'BUY',
    ratingScore: 86,
    forecastGainPercent: 13.4,
    riskLevel: 'Moderate',
    investorAppeal: 'Category-defining global travel accommodations platform generating exceptional free cash flow and stock buybacks.'
  },

  SQ: {
    name: 'Block, Inc. (Square / Cash App)',
    symbol: 'SQ',
    aliases: ['Block', 'Square', 'Cash App', 'Fintech', 'Jack Dorsey'],
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 41000000000,
    marketCapFormatted: '$41.0B',
    basePrice: 66.80,
    peRatio: 48.2,
    dividendYield: '0.0%',
    high52: 87.52,
    low52: 38.85,
    rating: 'BUY',
    ratingScore: 87,
    forecastGainPercent: 18.2,
    riskLevel: 'Growth / High',
    investorAppeal: 'Omnichannel seller POS network and 57M+ Cash App monthly actives expanding financial services monetization.'
  },

  DELL: {
    name: 'Dell Technologies Inc.',
    symbol: 'DELL',
    aliases: ['Dell', 'Dell AI Servers', 'Enterprise Hardware', 'PowerEdge'],
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 82000000000,
    marketCapFormatted: '$82.0B',
    basePrice: 114.70,
    peRatio: 22.4,
    dividendYield: '1.6%',
    high52: 179.70,
    low52: 65.20,
    rating: 'STRONG BUY',
    ratingScore: 92,
    forecastGainPercent: 15.6,
    riskLevel: 'Moderate',
    investorAppeal: 'Tier-1 AI server manufacturer partnering with NVIDIA for enterprise genAI deployments and server refresh cycles.'
  },

  MSTR: {
    name: 'MicroStrategy Incorporated',
    symbol: 'MSTR',
    aliases: ['MicroStrategy', 'Bitcoin Treasury', 'Michael Saylor', 'MSTR', 'Bitcoin Proxy'],
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 34000000000,
    marketCapFormatted: '$34.0B',
    basePrice: 142.30,
    peRatio: 0,
    dividendYield: '0.0%',
    high52: 200.00,
    low52: 45.00,
    rating: 'BUY',
    ratingScore: 88,
    forecastGainPercent: 24.5,
    riskLevel: 'High Volatility',
    investorAppeal: 'Largest corporate Bitcoin treasury holding over 244,000 BTC, acting as institutional leveraged crypto vehicle.'
  },

  HOOD: {
    name: 'Robinhood Markets, Inc.',
    symbol: 'HOOD',
    aliases: ['Robinhood', 'Retail Trading', 'Fintech Broker', 'Crypto Trading'],
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Financials',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 19500000000,
    marketCapFormatted: '$19.5B',
    basePrice: 22.40,
    peRatio: 36.2,
    dividendYield: '0.0%',
    high52: 25.10,
    low52: 7.91,
    rating: 'BUY',
    ratingScore: 89,
    forecastGainPercent: 17.5,
    riskLevel: 'Growth / High',
    investorAppeal: 'Leading retail brokerage with surging crypto trading volumes, Gold subscription growth, and European expansion.'
  },

  RDDT: {
    name: 'Reddit, Inc.',
    symbol: 'RDDT',
    aliases: ['Reddit', 'Social Media', 'Online Communities', 'Subreddits'],
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 11200000000,
    marketCapFormatted: '$11.2B',
    basePrice: 65.50,
    peRatio: 0,
    dividendYield: '0.0%',
    high52: 78.40,
    low52: 37.35,
    rating: 'BUY',
    ratingScore: 85,
    forecastGainPercent: 16.0,
    riskLevel: 'Growth / High',
    investorAppeal: 'Unique human internet repository with lucrative AI data licensing contracts with Google and OpenAI, and advertising momentum.'
  },

  SNAP: {
    name: 'Snap Inc. (Snapchat)',
    symbol: 'SNAP',
    aliases: ['Snap', 'Snapchat', 'Social Media', 'Spectacles'],
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 16800000000,
    marketCapFormatted: '$16.8B',
    basePrice: 10.20,
    peRatio: 0,
    dividendYield: '0.0%',
    high52: 17.90,
    low52: 8.28,
    rating: 'BUY',
    ratingScore: 80,
    forecastGainPercent: 19.5,
    riskLevel: 'High Volatility',
    investorAppeal: 'Over 430M daily active users among Gen Z, AR lens innovations, and expanding direct-response advertising platform.'
  },

  NET: {
    name: 'Cloudflare, Inc.',
    symbol: 'NET',
    aliases: ['Cloudflare', 'Cybersecurity', 'Edge Compute', 'CDN', 'Workers AI'],
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 28500000000,
    marketCapFormatted: '$28.5B',
    basePrice: 83.20,
    peRatio: 0,
    dividendYield: '0.0%',
    high52: 116.00,
    low52: 55.40,
    rating: 'STRONG BUY',
    ratingScore: 91,
    forecastGainPercent: 14.8,
    riskLevel: 'Moderate',
    investorAppeal: 'Essential internet security backbone and Workers AI distributed edge inference network running on thousands of cities globally.'
  },

  DDOG: {
    name: 'Datadog, Inc.',
    symbol: 'DDOG',
    aliases: ['Datadog', 'Cloud Monitoring', 'Observability', 'DevOps', 'APM'],
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 38500000000,
    marketCapFormatted: '$38.5B',
    basePrice: 115.60,
    peRatio: 82.0,
    dividendYield: '0.0%',
    high52: 138.61,
    low52: 86.85,
    rating: 'BUY',
    ratingScore: 89,
    forecastGainPercent: 12.8,
    riskLevel: 'Moderate',
    investorAppeal: 'Unified cloud observability and security platform benefiting from enterprise cloud workload migrations and AI stack telemetry.'
  },

  MDB: {
    name: 'MongoDB, Inc.',
    symbol: 'MDB',
    aliases: ['MongoDB', 'Database', 'Cloud Database', 'Atlas', 'NoSQL'],
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 21500000000,
    marketCapFormatted: '$21.5B',
    basePrice: 292.40,
    peRatio: 0,
    dividendYield: '0.0%',
    high52: 509.62,
    low52: 212.00,
    rating: 'BUY',
    ratingScore: 88,
    forecastGainPercent: 18.0,
    riskLevel: 'Growth / High',
    investorAppeal: 'Modern document-based developer database standard with MongoDB Atlas powering AI and unstructured data workloads.'
  },

  RBLX: {
    name: 'Roblox Corporation',
    symbol: 'RBLX',
    aliases: ['Roblox', 'Gaming', 'Metaverse', 'Gen-Z Gaming'],
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Entertainment',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 26800000000,
    marketCapFormatted: '$26.8B',
    basePrice: 42.10,
    peRatio: 0,
    dividendYield: '0.0%',
    high52: 47.20,
    low52: 26.65,
    rating: 'BUY',
    ratingScore: 85,
    forecastGainPercent: 15.2,
    riskLevel: 'Growth / High',
    investorAppeal: 'Immersive 3D virtual creator platform with nearly 80M daily active users and growing advertising integration.'
  },

  TEAM: {
    name: 'Atlassian Corporation',
    symbol: 'TEAM',
    aliases: ['Atlassian', 'Jira', 'Confluence', 'DevOps Software', 'Collaboration'],
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 46000000000,
    marketCapFormatted: '$46.0B',
    basePrice: 176.80,
    peRatio: 0,
    dividendYield: '0.0%',
    high52: 258.70,
    low52: 139.10,
    rating: 'BUY',
    ratingScore: 87,
    forecastGainPercent: 16.5,
    riskLevel: 'Moderate',
    investorAppeal: 'Ubiquitous enterprise development collaboration toolchain with Jira, Confluence, and Atlassian Intelligence expansion.'
  },

  PINS: {
    name: 'Pinterest, Inc.',
    symbol: 'PINS',
    aliases: ['Pinterest', 'Social Commerce', 'Visual Search'],
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 22400000000,
    marketCapFormatted: '$22.4B',
    basePrice: 32.80,
    peRatio: 28.5,
    dividendYield: '0.0%',
    high52: 45.19,
    low52: 24.88,
    rating: 'BUY',
    ratingScore: 86,
    forecastGainPercent: 14.8,
    riskLevel: 'Moderate',
    investorAppeal: 'High-intent visual discovery engine monetizing 520M+ MAUs through third-party ad partnerships with Amazon and Google.'
  },

  EA: {
    name: 'Electronic Arts Inc.',
    symbol: 'EA',
    aliases: ['EA', 'Electronic Arts', 'EA Sports', 'FC 25', 'Apex Legends', 'Gaming'],
    region: 'north_america',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Entertainment',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 38200000000,
    marketCapFormatted: '$38.2B',
    basePrice: 144.50,
    peRatio: 30.5,
    dividendYield: '1.0%',
    high52: 153.74,
    low52: 118.52,
    rating: 'BUY',
    ratingScore: 88,
    forecastGainPercent: 10.5,
    riskLevel: 'Low-Moderate',
    investorAppeal: 'Premier sports franchise monopoly (EA Sports FC, Madden NFL, College Football) generating massive live service recurring bookings.'
  },

  // ================= EUROPE =================
  NVO: {
    rank: 28,
    name: 'Novo Nordisk A/S',
    region: 'europe',
    country: 'Denmark',
    countryFlag: '🇩🇰',
    exchange: 'NYSE/CPH',
    currency: 'USD',
    sector: 'Healthcare',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 560000000000,
    marketCapFormatted: '$560B',
    basePrice: 128.40,
    peRatio: 38.2,
    dividendYield: '1.2%',
    high52: 147.16,
    low52: 89.20,
    rating: 'STRONG BUY',
    ratingScore: 95,
    forecastGainPercent: 13.4,
    riskLevel: 'Low-Moderate',
    investorAppeal: 'Europe’s most valuable company; global dominance in GLP-1 weight-loss and diabetes treatments (Ozempic/Wegovy).'
  },
  ASML: {
    rank: 29,
    name: 'ASML Holding N.V.',
    region: 'europe',
    country: 'Netherlands',
    countryFlag: '🇳🇱',
    exchange: 'Nasdaq/AMS',
    currency: 'USD',
    sector: 'Semiconductors',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 380000000000,
    marketCapFormatted: '$380B',
    basePrice: 885.00,
    peRatio: 44.5,
    dividendYield: '0.8%',
    high52: 1110.09,
    low52: 602.00,
    rating: 'STRONG BUY',
    ratingScore: 97,
    forecastGainPercent: 15.2,
    riskLevel: 'Growth / High',
    investorAppeal: '100% global monopoly on EUV (Extreme Ultraviolet) lithography machines required to manufacture leading-edge AI microchips.'
  },
  LVMUY: {
    rank: 30,
    name: 'LVMH Moët Hennessy',
    region: 'europe',
    country: 'France',
    countryFlag: '🇫🇷',
    exchange: 'Euronext/ADR',
    currency: 'USD',
    sector: 'Consumer Cyclical',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 370000000000,
    marketCapFormatted: '$370B',
    basePrice: 142.50,
    peRatio: 22.8,
    dividendYield: '1.9%',
    high52: 188.00,
    low52: 130.40,
    rating: 'BUY',
    ratingScore: 88,
    forecastGainPercent: 8.6,
    riskLevel: 'Low',
    investorAppeal: 'Unrivaled luxury empire spanning Louis Vuitton, Dior, Tiffany & Co, with unmatched pricing power and enduring prestige.'
  },
  SAP: {
    rank: 31,
    name: 'SAP SE',
    region: 'europe',
    country: 'Germany',
    countryFlag: '🇩🇪',
    exchange: 'NYSE/FRA',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 240000000000,
    marketCapFormatted: '$240B',
    basePrice: 215.80,
    peRatio: 36.5,
    dividendYield: '1.1%',
    high52: 225.40,
    low52: 125.10,
    rating: 'STRONG BUY',
    ratingScore: 91,
    forecastGainPercent: 9.8,
    riskLevel: 'Low',
    investorAppeal: 'Germany’s tech crown jewel; enterprise ERP cloud migrations driving accelerating high-margin subscription revenues.'
  },
  AZN: {
    rank: 32,
    name: 'AstraZeneca PLC',
    region: 'europe',
    country: 'United Kingdom',
    countryFlag: '🇬🇧',
    exchange: 'Nasdaq/LSE',
    currency: 'USD',
    sector: 'Healthcare',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 230000000000,
    marketCapFormatted: '$230B',
    basePrice: 78.40,
    peRatio: 34.0,
    dividendYield: '2.1%',
    high52: 87.25,
    low52: 60.50,
    rating: 'BUY',
    ratingScore: 87,
    forecastGainPercent: 8.2,
    riskLevel: 'Low',
    investorAppeal: 'Global oncology biopharma powerhouse with an industry-leading pipeline of novel cancer therapies and steady dividend.'
  },
  HESAY: {
    rank: 33,
    name: 'Hermès International',
    region: 'europe',
    country: 'France',
    countryFlag: '🇫🇷',
    exchange: 'Euronext/ADR',
    currency: 'USD',
    sector: 'Consumer Cyclical',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 230000000000,
    marketCapFormatted: '$230B',
    basePrice: 228.00,
    peRatio: 48.0,
    dividendYield: '0.8%',
    high52: 260.00,
    low52: 180.00,
    rating: 'BUY',
    ratingScore: 89,
    forecastGainPercent: 7.4,
    riskLevel: 'Low',
    investorAppeal: 'Ultra-exclusive luxury icon (Birkin/Kelly bags) with multi-year waitlists, negative working capital, and recession immunity.'
  },
  NVS: {
    rank: 34,
    name: 'Novartis AG',
    region: 'europe',
    country: 'Switzerland',
    countryFlag: '🇨🇭',
    exchange: 'NYSE/SIX',
    currency: 'USD',
    sector: 'Healthcare',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 220000000000,
    marketCapFormatted: '$220B',
    basePrice: 112.50,
    peRatio: 14.5,
    dividendYield: '3.4%',
    high52: 118.00,
    low52: 92.40,
    rating: 'BUY',
    ratingScore: 86,
    forecastGainPercent: 5.8,
    riskLevel: 'Very Low',
    investorAppeal: 'Pure-play innovative Swiss pharma leader with multiple blockbuster cardiovascular and immunology franchises and a 3.4% dividend.'
  },
  SHELL: {
    rank: 35,
    name: 'Shell plc',
    region: 'europe',
    country: 'United Kingdom',
    countryFlag: '🇬🇧',
    exchange: 'NYSE/LSE',
    currency: 'USD',
    sector: 'Energy',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 210000000000,
    marketCapFormatted: '$210B',
    basePrice: 69.20,
    peRatio: 11.8,
    dividendYield: '3.9%',
    high52: 74.50,
    low52: 60.10,
    rating: 'BUY',
    ratingScore: 85,
    forecastGainPercent: 5.2,
    riskLevel: 'Moderate',
    investorAppeal: 'Premier global LNG (Liquefied Natural Gas) trading franchise and aggressive share buyback programs with 3.9% yield.'
  },
  SIEGY: {
    rank: 36,
    name: 'Siemens AG',
    region: 'europe',
    country: 'Germany',
    countryFlag: '🇩🇪',
    exchange: 'Frankfurt/ADR',
    currency: 'USD',
    sector: 'Industrials',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 160000000000,
    marketCapFormatted: '$160B',
    basePrice: 98.40,
    peRatio: 18.2,
    dividendYield: '2.7%',
    high52: 104.00,
    low52: 68.50,
    rating: 'BUY',
    ratingScore: 86,
    forecastGainPercent: 7.0,
    riskLevel: 'Low',
    investorAppeal: 'Pillar of European factory automation, industrial software, rail mobility, and smart electrical grid infrastructure.'
  },
  TTE: {
    rank: 37,
    name: 'TotalEnergies SE',
    region: 'europe',
    country: 'France',
    countryFlag: '🇫🇷',
    exchange: 'NYSE/Euronext',
    currency: 'USD',
    sector: 'Energy',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 160000000000,
    marketCapFormatted: '$160B',
    basePrice: 65.80,
    peRatio: 8.5,
    dividendYield: '4.8%',
    high52: 73.00,
    low52: 58.00,
    rating: 'BUY',
    ratingScore: 84,
    forecastGainPercent: 6.2,
    riskLevel: 'Moderate',
    investorAppeal: 'Attractive 4.8% dividend yield, lowest cost offshore oil exploration, and leading European renewable power generation.'
  },
  ARM: {
    rank: 38,
    name: 'Arm Holdings plc',
    region: 'europe',
    country: 'United Kingdom',
    countryFlag: '🇬🇧',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Semiconductors',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 140000000000,
    marketCapFormatted: '$140B',
    basePrice: 132.50,
    peRatio: 75.0,
    dividendYield: '0.0%',
    high52: 188.75,
    low52: 47.91,
    rating: 'BUY',
    ratingScore: 85,
    forecastGainPercent: 14.0,
    riskLevel: 'Growth / High',
    investorAppeal: 'Architectural compute foundation of 99% of smartphones globally, expanding into AI cloud datacenters and automotive silicon.'
  },
  AIR: {
    rank: 39,
    name: 'Airbus SE',
    region: 'europe',
    country: 'France',
    countryFlag: '🇫🇷',
    exchange: 'Euronext',
    currency: 'USD',
    sector: 'Industrials',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 120000000000,
    marketCapFormatted: '$120B',
    basePrice: 152.00,
    peRatio: 28.0,
    dividendYield: '1.6%',
    high52: 172.00,
    low52: 120.00,
    rating: 'STRONG BUY',
    ratingScore: 90,
    forecastGainPercent: 11.5,
    riskLevel: 'Moderate',
    investorAppeal: 'Dominant global commercial jet airliner duopoly (A320neo family) with an 8,000+ aircraft delivery backlog spanning a decade.'
  },

  NSRGY: {
    name: "Nestlé S.A.",
    symbol: "NSRGY",
    region: "europe",
    country: "Switzerland",
    countryFlag: "🇨🇭",
    exchange: "SIX/OTC",
    currency: "USD",
    sector: "Consumer Staples",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 260000000000,
    marketCapFormatted: "$260B",
    basePrice: 94.5,
    peRatio: 19.8,
    dividendYield: "3.6%",
    high52: 118,
    low52: 88.5,
    rating: "BUY",
    ratingScore: 88,
    forecastGainPercent: 7.2,
    riskLevel: "Very Low",
    investorAppeal: "The world’s largest food and beverage conglomerate (Nespresso, KitKat, Purina PetCare) with deep emerging market penetration."
  },

  RHHBY: {
    name: "Roche Holding AG",
    symbol: "RHHBY",
    region: "europe",
    country: "Switzerland",
    countryFlag: "🇨🇭",
    exchange: "SIX/OTC",
    currency: "USD",
    sector: "Healthcare",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 230000000000,
    marketCapFormatted: "$230B",
    basePrice: 34.2,
    peRatio: 16.2,
    dividendYield: "3.8%",
    high52: 41.5,
    low52: 27.5,
    rating: "BUY",
    ratingScore: 87,
    forecastGainPercent: 8.5,
    riskLevel: "Low",
    investorAppeal: "Global leader in in-vitro diagnostics and targeted oncology pharmaceuticals with next-gen obesity and Alzheimer therapeutics."
  },

  LRLCY: {
    name: "L'Oréal S.A.",
    symbol: "LRLCY",
    region: "europe",
    country: "France",
    countryFlag: "🇫🇷",
    exchange: "Euronext/OTC",
    currency: "USD",
    sector: "Consumer Staples",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 220000000000,
    marketCapFormatted: "$220B",
    basePrice: 82.4,
    peRatio: 28.5,
    dividendYield: "1.8%",
    high52: 102,
    low52: 76.5,
    rating: "BUY",
    ratingScore: 89,
    forecastGainPercent: 8,
    riskLevel: "Low",
    investorAppeal: "The undisputed global beauty monopoly spanning luxury (Lancôme, YSL) and mass cosmetics with high operating margins."
  },

  UL: {
    name: "Unilever PLC",
    region: "europe",
    country: "United Kingdom",
    countryFlag: "🇬🇧",
    exchange: "NYSE/LSE",
    currency: "USD",
    sector: "Consumer Staples",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 140000000000,
    marketCapFormatted: "$140B",
    basePrice: 58.2,
    peRatio: 20.4,
    dividendYield: "3.5%",
    high52: 63.5,
    low52: 46.5,
    rating: "BUY",
    ratingScore: 87,
    forecastGainPercent: 7.5,
    riskLevel: "Very Low",
    investorAppeal: "Iconic consumer packaged brands (Dove, Knorr, Hellmann's, Ben & Jerry's) with 58% sales in fast-growing emerging markets."
  },

  SNY: {
    name: "Sanofi",
    region: "europe",
    country: "France",
    countryFlag: "🇫🇷",
    exchange: "Nasdaq/Euronext",
    currency: "USD",
    sector: "Healthcare",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 130000000000,
    marketCapFormatted: "$130B",
    basePrice: 54.8,
    peRatio: 14.5,
    dividendYield: "3.8%",
    high52: 60.5,
    low52: 44.5,
    rating: "BUY",
    ratingScore: 86,
    forecastGainPercent: 8.8,
    riskLevel: "Low",
    investorAppeal: "Mega-blockbuster immunology medicine Dupixent, leading global pediatric and influenza vaccines, and spinning off consumer health."
  },

  DTEGY: {
    name: "Deutsche Telekom AG",
    symbol: "DTEGY",
    region: "europe",
    country: "Germany",
    countryFlag: "🇩🇪",
    exchange: "XETRA/OTC",
    currency: "USD",
    sector: "Telecommunications",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 125000000000,
    marketCapFormatted: "$125B",
    basePrice: 28.5,
    peRatio: 14.8,
    dividendYield: "3.3%",
    high52: 30.5,
    low52: 21,
    rating: "STRONG BUY",
    ratingScore: 91,
    forecastGainPercent: 9.5,
    riskLevel: "Low",
    investorAppeal: "Europe’s most valuable telecom and majority owner of T-Mobile US, capturing high US industry margins and dividend growth."
  },

  ALIZY: {
    name: "Allianz SE",
    symbol: "ALIZY",
    region: "europe",
    country: "Germany",
    countryFlag: "🇩🇪",
    exchange: "XETRA/OTC",
    currency: "USD",
    sector: "Financials",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 115000000000,
    marketCapFormatted: "$115B",
    basePrice: 32.1,
    peRatio: 11.2,
    dividendYield: "5.1%",
    high52: 34.5,
    low52: 23.5,
    rating: "BUY",
    ratingScore: 88,
    forecastGainPercent: 8.2,
    riskLevel: "Low",
    investorAppeal: "European insurance and global fixed income asset management titan (PIMCO), with pristine solvency ratios and 5.1% dividend."
  },

  BP: {
    name: "BP p.l.c.",
    region: "europe",
    country: "United Kingdom",
    countryFlag: "🇬🇧",
    exchange: "NYSE/LSE",
    currency: "USD",
    sector: "Energy",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 100000000000,
    marketCapFormatted: "$100B",
    basePrice: 35.4,
    peRatio: 10.5,
    dividendYield: "5.4%",
    high52: 40.5,
    low52: 32.5,
    rating: "BUY",
    ratingScore: 84,
    forecastGainPercent: 9.2,
    riskLevel: "Moderate",
    investorAppeal: "High-cash-generation upstream deepwater and LNG portfolio paired with major share buybacks and a 5.4% dividend."
  },

  BNPQY: {
    name: "BNP Paribas",
    symbol: "BNPQY",
    region: "europe",
    country: "France",
    countryFlag: "🇫🇷",
    exchange: "Euronext/OTC",
    currency: "USD",
    sector: "Financials",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 85000000000,
    marketCapFormatted: "$85B",
    basePrice: 36.8,
    peRatio: 7.8,
    dividendYield: "6.8%",
    high52: 41.5,
    low52: 29.5,
    rating: "BUY",
    ratingScore: 85,
    forecastGainPercent: 10.5,
    riskLevel: "Moderate",
    investorAppeal: "The largest banking institution in the Eurozone with top corporate & institutional banking rankings and high 6.8% dividend."
  },

  GSK: {
    name: "GSK plc",
    region: "europe",
    country: "United Kingdom",
    countryFlag: "🇬🇧",
    exchange: "NYSE/LSE",
    currency: "USD",
    sector: "Healthcare",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 85000000000,
    marketCapFormatted: "$85B",
    basePrice: 42.5,
    peRatio: 12.8,
    dividendYield: "4.2%",
    high52: 46.5,
    low52: 34.5,
    rating: "BUY",
    ratingScore: 85,
    forecastGainPercent: 8.6,
    riskLevel: "Low",
    investorAppeal: "Global vaccine leader (Shingrix, Arexvy RSV) and specialty HIV medicines with resolved litigation risk and high dividend."
  },

  RACE: {
    name: "Ferrari N.V.",
    region: "europe",
    country: "Italy",
    countryFlag: "🇮🇹",
    exchange: "NYSE/Borsa Italiana",
    currency: "USD",
    sector: "Consumer Cyclical",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 80000000000,
    marketCapFormatted: "$80B",
    basePrice: 435.6,
    peRatio: 48.5,
    dividendYield: "0.6%",
    high52: 480,
    low52: 310,
    rating: "STRONG BUY",
    ratingScore: 94,
    forecastGainPercent: 11.5,
    riskLevel: "Low",
    investorAppeal: "Unparalleled luxury goods operating margins (38%+ EBITDA) with orders pre-sold 3 years in advance and absolute pricing power."
  },

  STLA: {
    name: "Stellantis N.V.",
    region: "europe",
    country: "Netherlands",
    countryFlag: "🇳🇱",
    exchange: "NYSE/Euronext",
    currency: "USD",
    sector: "Consumer Cyclical",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 55000000000,
    marketCapFormatted: "$55B",
    basePrice: 15.4,
    peRatio: 4.5,
    dividendYield: "9.5%",
    high52: 29.5,
    low52: 13.5,
    rating: "BUY",
    ratingScore: 81,
    forecastGainPercent: 14.5,
    riskLevel: "Moderate",
    investorAppeal: "Global automotive giant (Jeep, Ram, Peugeot, Fiat) undergoing inventory reset with deep cash reserves and 9.5% dividend."
  },

  // ================= ASIA-PACIFIC & JAPAN =================
  TSM: {
    rank: 40,
    name: 'Taiwan Semiconductor (TSMC)',
    region: 'asiapac',
    country: 'Taiwan',
    countryFlag: '🇹🇼',
    exchange: 'NYSE/TWSE',
    currency: 'USD',
    sector: 'Semiconductors',
    tier: 'Mega-Cap ($1T+)',
    marketCap: 890000000000,
    marketCapFormatted: '$890B',
    basePrice: 172.50,
    peRatio: 28.4,
    dividendYield: '1.4%',
    high52: 193.47,
    low52: 85.00,
    rating: 'STRONG BUY',
    ratingScore: 98,
    forecastGainPercent: 16.5,
    riskLevel: 'Growth / High',
    investorAppeal: 'World’s premier foundry manufacturing over 90% of global advanced AI processors for Apple, NVIDIA, and AMD.'
  },
  TCEHY: {
    rank: 41,
    name: 'Tencent Holdings Ltd.',
    region: 'asiapac',
    country: 'China',
    countryFlag: '🇨🇳',
    exchange: 'HKEX/ADR',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 460000000000,
    marketCapFormatted: '$460B',
    basePrice: 48.20,
    peRatio: 21.0,
    dividendYield: '0.9%',
    high52: 52.00,
    low52: 32.50,
    rating: 'BUY',
    ratingScore: 88,
    forecastGainPercent: 12.0,
    riskLevel: 'Moderate',
    investorAppeal: 'China’s digital super-app monopoly (WeChat, 1.3B users), world’s largest gaming publisher, and cloud AI infrastructure.'
  },
  SSNLF: {
    rank: 42,
    name: 'Samsung Electronics',
    region: 'asiapac',
    country: 'South Korea',
    countryFlag: '🇰🇷',
    exchange: 'KRX/ADR',
    currency: 'USD',
    sector: 'Technology',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 340000000000,
    marketCapFormatted: '$340B',
    basePrice: 58.00,
    peRatio: 16.0,
    dividendYield: '2.4%',
    high52: 68.00,
    low52: 46.00,
    rating: 'BUY',
    ratingScore: 87,
    forecastGainPercent: 11.0,
    riskLevel: 'Moderate',
    investorAppeal: 'Global leader in HBM (High Bandwidth Memory) and DRAM memory chips, OLED displays, and Galaxy mobile hardware.'
  },
  TM: {
    rank: 43,
    name: 'Toyota Motor Corporation',
    region: 'asiapac',
    country: 'Japan',
    countryFlag: '🇯🇵',
    exchange: 'NYSE/Tokyo',
    currency: 'USD',
    sector: 'Automotive',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 290000000000,
    marketCapFormatted: '$290B',
    basePrice: 194.50,
    peRatio: 8.5,
    dividendYield: '2.8%',
    high52: 255.00,
    low52: 168.00,
    rating: 'BUY',
    ratingScore: 86,
    forecastGainPercent: 7.8,
    riskLevel: 'Low',
    investorAppeal: 'World’s highest-volume automaker with unmatched hybrid powertrain profitability, Japanese manufacturing efficiency, and low 8.5x P/E.'
  },
  BABA: {
    rank: 44,
    name: 'Alibaba Group Holding',
    region: 'asiapac',
    country: 'China',
    countryFlag: '🇨🇳',
    exchange: 'NYSE/HKEX',
    currency: 'USD',
    sector: 'Consumer Cyclical',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 200000000000,
    marketCapFormatted: '$200B',
    basePrice: 85.60,
    peRatio: 12.5,
    dividendYield: '2.0%',
    high52: 115.00,
    low52: 68.00,
    rating: 'BUY',
    ratingScore: 84,
    forecastGainPercent: 14.5,
    riskLevel: 'Moderate-High',
    investorAppeal: 'E-commerce cash machine (Taobao/Tmall) and Alibaba Cloud generative AI platform trading at a single-digit cash-flow multiple.'
  },
  BHP: {
    rank: 45,
    name: 'BHP Group Limited',
    region: 'asiapac',
    country: 'Australia',
    countryFlag: '🇦🇺',
    exchange: 'NYSE/ASX',
    currency: 'USD',
    sector: 'Basic Materials',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 140000000000,
    marketCapFormatted: '$140B',
    basePrice: 56.40,
    peRatio: 11.2,
    dividendYield: '5.2%',
    high52: 64.00,
    low52: 50.00,
    rating: 'BUY',
    ratingScore: 85,
    forecastGainPercent: 6.5,
    riskLevel: 'Moderate',
    investorAppeal: 'World’s largest mining company supplying essential copper and iron ore for global energy transition and urbanization, offering a 5.2% yield.'
  },
  PDD: {
    rank: 46,
    name: 'PDD Holdings (Temu)',
    region: 'asiapac',
    country: 'China',
    countryFlag: '🇨🇳',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Consumer Cyclical',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 135000000000,
    marketCapFormatted: '$135B',
    basePrice: 98.20,
    peRatio: 10.5,
    dividendYield: '0.0%',
    high52: 153.00,
    low52: 88.00,
    rating: 'BUY',
    ratingScore: 87,
    forecastGainPercent: 16.0,
    riskLevel: 'Growth / High',
    investorAppeal: 'Ultra-efficient supply chain powering Temu across 50+ countries and Pinduoduo in China, delivering 80%+ YoY earnings growth.'
  },
  SONY: {
    rank: 47,
    name: 'Sony Group Corporation',
    region: 'asiapac',
    country: 'Japan',
    countryFlag: '🇯🇵',
    exchange: 'NYSE/Tokyo',
    currency: 'USD',
    sector: 'Consumer Cyclical',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 110000000000,
    marketCapFormatted: '$110B',
    basePrice: 88.50,
    peRatio: 18.0,
    dividendYield: '0.8%',
    high52: 100.00,
    low52: 78.00,
    rating: 'BUY',
    ratingScore: 86,
    forecastGainPercent: 9.2,
    riskLevel: 'Low-Moderate',
    investorAppeal: 'PlayStation ecosystem network, global music/film IP leadership, and 50%+ world market share in mobile camera CMOS image sensors.'
  },
  BYDDY: {
    rank: 48,
    name: 'BYD Company Limited',
    region: 'asiapac',
    country: 'China',
    countryFlag: '🇨🇳',
    exchange: 'HKEX/ADR',
    currency: 'USD',
    sector: 'Automotive',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 95000000000,
    marketCapFormatted: '$95B',
    basePrice: 62.40,
    peRatio: 18.5,
    dividendYield: '1.2%',
    high52: 72.00,
    low52: 45.00,
    rating: 'BUY',
    ratingScore: 88,
    forecastGainPercent: 14.8,
    riskLevel: 'Growth / High',
    investorAppeal: 'World’s top-selling EV manufacturer with vertically integrated Blade battery technology and rapid European/Latin American export surge.'
  },
  NTDOY: {
    rank: 49,
    name: 'Nintendo Co., Ltd.',
    region: 'asiapac',
    country: 'Japan',
    countryFlag: '🇯🇵',
    exchange: 'Tokyo/ADR',
    currency: 'USD',
    sector: 'Entertainment',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 65000000000,
    marketCapFormatted: '$65B',
    basePrice: 14.20,
    peRatio: 17.5,
    dividendYield: '2.5%',
    high52: 16.50,
    low52: 11.20,
    rating: 'BUY',
    ratingScore: 85,
    forecastGainPercent: 11.5,
    riskLevel: 'Low',
    investorAppeal: 'Timeless gaming IP (Mario, Zelda, Pokémon), massive cash balance, and impending next-generation console launch catalyst.'
  },

  HXSCF: {
    name: "SK Hynix Inc.",
    symbol: "HXSCF",
    region: "asiapac",
    country: "South Korea",
    countryFlag: "🇰🇷",
    exchange: "KRX/OTC",
    currency: "USD",
    sector: "Semiconductors",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 115000000000,
    marketCapFormatted: "$115B",
    basePrice: 135,
    peRatio: 14.8,
    dividendYield: "1.2%",
    high52: 185,
    low52: 85,
    rating: "STRONG BUY",
    ratingScore: 94,
    forecastGainPercent: 18.2,
    riskLevel: "Growth / High",
    investorAppeal: "Exclusive premier High-Bandwidth Memory (HBM3 & HBM3E) partner for NVIDIA AI accelerators with sold-out capacity."
  },

  HTHIY: {
    name: "Hitachi, Ltd.",
    symbol: "HTHIY",
    region: "asiapac",
    country: "Japan",
    countryFlag: "🇯🇵",
    exchange: "TSE/OTC",
    currency: "USD",
    sector: "Industrial & Aerospace",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 105000000000,
    marketCapFormatted: "$105B",
    basePrice: 48.2,
    peRatio: 18.5,
    dividendYield: "1.5%",
    high52: 56,
    low52: 28,
    rating: "STRONG BUY",
    ratingScore: 91,
    forecastGainPercent: 12,
    riskLevel: "Low",
    investorAppeal: "Global power grid and transformer infrastructure monopoly benefiting from AI datacenter electricity demand and digital IoT."
  },

  KEYLY: {
    name: "Keyence Corporation",
    symbol: "KEYLY",
    region: "asiapac",
    country: "Japan",
    countryFlag: "🇯🇵",
    exchange: "TSE/OTC",
    currency: "USD",
    sector: "Technology",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 100000000000,
    marketCapFormatted: "$100B",
    basePrice: 42.5,
    peRatio: 38.4,
    dividendYield: "0.8%",
    high52: 52,
    low52: 36,
    rating: "BUY",
    ratingScore: 89,
    forecastGainPercent: 9.8,
    riskLevel: "Low",
    investorAppeal: "Ultra-high operating margins (50%+) in factory automation machine vision sensors and semiconductor quality inspection."
  },

  SFTBY: {
    name: "SoftBank Group Corp.",
    symbol: "SFTBY",
    region: "asiapac",
    country: "Japan",
    countryFlag: "🇯🇵",
    exchange: "TSE/OTC",
    currency: "USD",
    sector: "Financials",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 85000000000,
    marketCapFormatted: "$85B",
    basePrice: 28.4,
    peRatio: 16.5,
    dividendYield: "0.6%",
    high52: 38,
    low52: 18,
    rating: "BUY",
    ratingScore: 86,
    forecastGainPercent: 16,
    riskLevel: "High Volatility",
    investorAppeal: "Majority 90% equity owner of ARM Holdings, massive AI investment portfolio via Vision Fund, and Artificial Superintelligence vision."
  },

  MDTKY: {
    name: "MediaTek Inc.",
    symbol: "MDTKY",
    region: "asiapac",
    country: "Taiwan",
    countryFlag: "🇹🇼",
    exchange: "TWSE/OTC",
    currency: "USD",
    sector: "Semiconductors",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 65000000000,
    marketCapFormatted: "$65B",
    basePrice: 38.5,
    peRatio: 18.2,
    dividendYield: "4.2%",
    high52: 48,
    low52: 26,
    rating: "BUY",
    ratingScore: 88,
    forecastGainPercent: 13.5,
    riskLevel: "Moderate",
    investorAppeal: "Flagship Dimensity 9400 generative AI smartphone chipsets, automotive smart cockpit partnerships with NVIDIA, and 4.2% dividend."
  },

  JD: {
    name: "JD.com, Inc.",
    region: "asiapac",
    country: "China",
    countryFlag: "🇨🇳",
    exchange: "Nasdaq/HKEX",
    currency: "USD",
    sector: "Consumer Cyclical",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 45000000000,
    marketCapFormatted: "$45B",
    basePrice: 32.5,
    peRatio: 9.5,
    dividendYield: "2.8%",
    high52: 45,
    low52: 20.8,
    rating: "BUY",
    ratingScore: 84,
    forecastGainPercent: 15.2,
    riskLevel: "Moderate",
    investorAppeal: "Proprietary nationwide automated logistics and warehousing infrastructure with deep electronics and consumer retail moat."
  },

  NTES: {
    name: "NetEase, Inc.",
    region: "asiapac",
    country: "China",
    countryFlag: "🇨🇳",
    exchange: "Nasdaq/HKEX",
    currency: "USD",
    sector: "Entertainment",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 60000000000,
    marketCapFormatted: "$60B",
    basePrice: 94.2,
    peRatio: 14.2,
    dividendYield: "3.4%",
    high52: 118,
    low52: 78,
    rating: "BUY",
    ratingScore: 87,
    forecastGainPercent: 12,
    riskLevel: "Moderate",
    investorAppeal: "Premier online gaming developer (Naraka: Bladepoint, Marvel Rivals) and exclusive Blizzard game distribution in China."
  },

  BIDU: {
    name: "Baidu, Inc.",
    region: "asiapac",
    country: "China",
    countryFlag: "🇨🇳",
    exchange: "Nasdaq/HKEX",
    currency: "USD",
    sector: "Technology",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 35000000000,
    marketCapFormatted: "$35B",
    basePrice: 89.5,
    peRatio: 11.2,
    dividendYield: "0.0%",
    high52: 138,
    low52: 75,
    rating: "BUY",
    ratingScore: 83,
    forecastGainPercent: 16.5,
    riskLevel: "Moderate",
    investorAppeal: "ERNIE Bot foundation model leader, Apollo autonomous robotaxi fleet operations, and profitable search advertising moat."
  },

  LI: {
    name: "Li Auto Inc.",
    region: "asiapac",
    country: "China",
    countryFlag: "🇨🇳",
    exchange: "Nasdaq/HKEX",
    currency: "USD",
    sector: "Consumer Cyclical",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 25000000000,
    marketCapFormatted: "$25B",
    basePrice: 24.8,
    peRatio: 16.5,
    dividendYield: "0.0%",
    high52: 47,
    low52: 17.5,
    rating: "BUY",
    ratingScore: 85,
    forecastGainPercent: 18,
    riskLevel: "Growth / High",
    investorAppeal: "Profitable extended-range electric SUV leader (L6/L7/L8/L9 series) dominating family smart mobility in China."
  },

  NIO: {
    name: "NIO Inc.",
    region: "asiapac",
    country: "China",
    countryFlag: "🇨🇳",
    exchange: "NYSE/HKEX",
    currency: "USD",
    sector: "Consumer Cyclical",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 12000000000,
    marketCapFormatted: "$12B",
    basePrice: 5.6,
    peRatio: 0,
    dividendYield: "0.0%",
    high52: 10.5,
    low52: 3.6,
    rating: "BUY",
    ratingScore: 81,
    forecastGainPercent: 24,
    riskLevel: "High Volatility",
    investorAppeal: "Pioneering battery-swap network with 2,400+ Power Swap stations, ONVO mass-market sub-brand, and ADaaS autonomous driving."
  },

  // ================= INDIA & EMERGING MARKETS =================
  RELIANCE: {
    rank: 50,
    name: 'Reliance Industries',
    symbol: 'RELIANCE',
    region: 'india_emerging',
    country: 'India',
    countryFlag: '🇮🇳',
    exchange: 'NSE',
    currency: 'INR',
    sector: 'Energy & Telecom',
    tier: 'Large-Cap ($200B-$1T)',
    marketCap: 215000000000,
    marketCapFormatted: '$215B',
    basePrice: 1340.00,
    peRatio: 26.5,
    dividendYield: '0.4%',
    high52: 1608.80,
    low52: 1114.85,
    rating: 'STRONG BUY',
    ratingScore: 92,
    forecastGainPercent: 12.8,
    riskLevel: 'Moderate',
    investorAppeal: 'India’s largest corporate conglomerate; Jio 5G digital ecosystem (470M+ users), retail dominance, and green energy investments.'
  },
  TCS: {
    rank: 51,
    name: 'Tata Consultancy Services',
    symbol: 'TCS',
    region: 'india_emerging',
    country: 'India',
    countryFlag: '🇮🇳',
    exchange: 'NSE',
    currency: 'INR',
    sector: 'Technology',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 165000000000,
    marketCapFormatted: '$165B',
    basePrice: 3950.00,
    peRatio: 28.5,
    dividendYield: '1.5%',
    high52: 4592.25,
    low52: 3350.00,
    rating: 'BUY',
    ratingScore: 89,
    forecastGainPercent: 9.4,
    riskLevel: 'Low-Moderate',
    investorAppeal: 'Asia’s largest IT services firm; leading Fortune 500 digital and generative AI transformations with 25%+ operating margins.'
  },
  HDFCBANK: {
    rank: 52,
    name: 'HDFC Bank Limited (NSE)',
    symbol: 'HDFCBANK',
    aliases: ['HDFC Bank', 'HDFC'],
    region: 'india_emerging',
    country: 'India',
    countryFlag: '🇮🇳',
    exchange: 'NSE',
    currency: 'INR',
    sector: 'Financials',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 160000000000,
    marketCapFormatted: '$160B',
    basePrice: 1740.00,
    peRatio: 18.8,
    dividendYield: '1.1%',
    high52: 1880.00,
    low52: 1420.00,
    rating: 'STRONG BUY',
    ratingScore: 93,
    forecastGainPercent: 13.5,
    riskLevel: 'Low',
    investorAppeal: 'India’s largest private sector bank benefiting from post-merger scale, strong deposit franchise, and nationwide retail credit expansion.'
  },
  HDB: {
    rank: 52,
    name: 'HDFC Bank Limited (ADR)',
    region: 'india_emerging',
    country: 'India',
    countryFlag: '🇮🇳',
    exchange: 'NYSE',
    currency: 'USD',
    sector: 'Financials',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 160000000000,
    marketCapFormatted: '$160B',
    basePrice: 62.80,
    peRatio: 18.2,
    dividendYield: '1.2%',
    high52: 71.00,
    low52: 52.00,
    rating: 'STRONG BUY',
    ratingScore: 93,
    forecastGainPercent: 14.2,
    riskLevel: 'Low',
    investorAppeal: 'India’s premier private lender (NYSE ADR) benefiting from a post-merger branch ramp-up and multi-decade Indian consumer banking credit expansion.'
  },
  INFY: {
    rank: 53,
    name: 'Infosys Limited',
    region: 'india_emerging',
    country: 'India',
    countryFlag: '🇮🇳',
    exchange: 'NSE',
    currency: 'INR',
    sector: 'Technology',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 85000000000,
    marketCapFormatted: '$85B',
    basePrice: 1720.00,
    peRatio: 26.0,
    dividendYield: '2.4%',
    high52: 2006.45,
    low52: 1358.35,
    rating: 'BUY',
    ratingScore: 86,
    forecastGainPercent: 10.5,
    riskLevel: 'Low-Moderate',
    investorAppeal: 'Global technology consulting leader with large enterprise deal wins in cloud migrations and enterprise generative AI solutions (Topaz).'
  },

  ICICIBANK: {
    name: "ICICI Bank Limited",
    symbol: "ICICIBANK",
    region: "india_emerging",
    country: "India",
    countryFlag: "🇮🇳",
    exchange: "NSE",
    currency: "INR",
    sector: "Financials",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 105000000000,
    marketCapFormatted: "$105B",
    basePrice: 1280.00,
    peRatio: 18.4,
    dividendYield: "0.8%",
    high52: 1436.00,
    low52: 1048.00,
    rating: "STRONG BUY",
    ratingScore: 93,
    forecastGainPercent: 12.5,
    riskLevel: "Low",
    investorAppeal: "India's fastest growing private sector banking leader with 18%+ ROE, industry-low non-performing assets, and digital retail dominance."
  },

  BHARTIARTL: {
    name: "Bharti Airtel Limited",
    symbol: "BHARTIARTL",
    region: "india_emerging",
    country: "India",
    countryFlag: "🇮🇳",
    exchange: "NSE",
    currency: "INR",
    sector: "Telecommunications",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 108000000000,
    marketCapFormatted: "$108B",
    basePrice: 1640.00,
    peRatio: 38.5,
    dividendYield: "0.6%",
    high52: 1779.00,
    low52: 1185.00,
    rating: "STRONG BUY",
    ratingScore: 92,
    forecastGainPercent: 13,
    riskLevel: "Low",
    investorAppeal: "Dominant 5G telecommunications network across India and 14 African nations with rapidly expanding Average Revenue Per User (ARPU)."
  },

  SBIN: {
    name: "State Bank of India",
    symbol: "SBIN",
    region: "india_emerging",
    country: "India",
    countryFlag: "🇮🇳",
    exchange: "NSE",
    currency: "INR",
    sector: "Financials",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 86000000000,
    marketCapFormatted: "$86B",
    basePrice: 825.00,
    peRatio: 10.4,
    dividendYield: "1.7%",
    high52: 912.00,
    low52: 680.00,
    rating: "BUY",
    ratingScore: 89,
    forecastGainPercent: 11.2,
    riskLevel: "Low",
    investorAppeal: "India’s largest commercial bank with 480M+ customers, 22,000+ branches, and direct exposure to nationwide credit infrastructure growth."
  },

  ITC: {
    name: "ITC Limited",
    symbol: "ITC",
    region: "india_emerging",
    country: "India",
    countryFlag: "🇮🇳",
    exchange: "NSE",
    currency: "INR",
    sector: "Consumer Staples",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 68000000000,
    marketCapFormatted: "$68B",
    basePrice: 465.00,
    peRatio: 27.2,
    dividendYield: "3.1%",
    high52: 528.50,
    low52: 399.35,
    rating: "BUY",
    ratingScore: 87,
    forecastGainPercent: 8.5,
    riskLevel: "Very Low",
    investorAppeal: "Premier Indian consumer staples conglomerate with massive cash generation from cigarettes, branded FMCG foods, and hospitality."
  },

  LT: {
    name: "Larsen & Toubro Limited",
    symbol: "LT",
    region: "india_emerging",
    country: "India",
    countryFlag: "🇮🇳",
    exchange: "NSE",
    currency: "INR",
    sector: "Industrial & Aerospace",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 58000000000,
    marketCapFormatted: "$58B",
    basePrice: 3580.00,
    peRatio: 32.4,
    dividendYield: "0.9%",
    high52: 3963.50,
    low52: 3175.00,
    rating: "STRONG BUY",
    ratingScore: 91,
    forecastGainPercent: 12,
    riskLevel: "Moderate",
    investorAppeal: "The premier infrastructure and engineering conglomerate driving India’s multi-trillion dollar highways, ports, metro, and defense buildouts."
  },

  MARUTI: {
    name: "Maruti Suzuki India Limited",
    symbol: "MARUTI",
    region: "india_emerging",
    country: "India",
    countryFlag: "🇮🇳",
    exchange: "NSE",
    currency: "INR",
    sector: "Consumer Cyclical",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 46000000000,
    marketCapFormatted: "$46B",
    basePrice: 12150.00,
    peRatio: 26.8,
    dividendYield: "1.0%",
    high52: 13680.00,
    low52: 10725.00,
    rating: "BUY",
    ratingScore: 88,
    forecastGainPercent: 10.5,
    riskLevel: "Low",
    investorAppeal: "The undisputed king of the Indian automotive market with ~42% passenger car market share, expanding hybrid and SUV lineup."
  },

  // ================= LATIN AMERICA & MIDDLE EAST =================
  ARMCO: {
    rank: 54,
    name: 'Saudi Aramco',
    symbol: 'ARMCO',
    region: 'latam_mideast',
    country: 'Saudi Arabia',
    countryFlag: '🇸🇦',
    exchange: 'Tadawul',
    currency: 'USD',
    sector: 'Energy',
    tier: 'Mega-Cap ($1T+)',
    marketCap: 1850000000000,
    marketCapFormatted: '$1.85T',
    basePrice: 7.40,
    peRatio: 14.2,
    dividendYield: '6.4%',
    high52: 8.90,
    low52: 7.10,
    rating: 'BUY',
    ratingScore: 88,
    forecastGainPercent: 5.5,
    riskLevel: 'Low',
    investorAppeal: 'World’s most profitable energy company with lowest extraction costs on Earth ($3/barrel) and massive 6.4% state-backed dividend.'
  },
  MELI: {
    rank: 55,
    name: 'MercadoLibre Inc.',
    region: 'latam_mideast',
    country: 'Latin America',
    countryFlag: '🌎',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Consumer Cyclical',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 98000000000,
    marketCapFormatted: '$98B',
    basePrice: 1940.00,
    peRatio: 48.0,
    dividendYield: '0.0%',
    high52: 2150.00,
    low52: 1180.00,
    rating: 'STRONG BUY',
    ratingScore: 95,
    forecastGainPercent: 17.5,
    riskLevel: 'Growth / High',
    investorAppeal: 'The "Amazon + PayPal of Latin America" capturing explosive e-commerce logistics and Mercado Pago digital banking adoption across Brazil & Mexico.'
  },
  PBR: {
    rank: 56,
    name: 'Petrobras (Petróleo Brasileiro)',
    region: 'latam_mideast',
    country: 'Brazil',
    countryFlag: '🇧🇷',
    exchange: 'NYSE/B3',
    currency: 'USD',
    sector: 'Energy',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 90000000000,
    marketCapFormatted: '$90B',
    basePrice: 14.20,
    peRatio: 4.8,
    dividendYield: '14.5%',
    high52: 17.80,
    low52: 12.00,
    rating: 'BUY',
    ratingScore: 82,
    forecastGainPercent: 8.5,
    riskLevel: 'High Volatility',
    investorAppeal: 'Deepwater pre-salt offshore reserves generating immense free cash flow and a market-leading 14.5% dividend yield trading at 4.8x P/E.'
  },
  VALE: {
    rank: 57,
    name: 'Vale S.A.',
    region: 'latam_mideast',
    country: 'Brazil',
    countryFlag: '🇧🇷',
    exchange: 'NYSE/B3',
    currency: 'USD',
    sector: 'Basic Materials',
    tier: 'Growth Leaders ($30B-$200B)',
    marketCap: 50000000000,
    marketCapFormatted: '$50B',
    basePrice: 11.50,
    peRatio: 5.8,
    dividendYield: '9.2%',
    high52: 15.50,
    low52: 9.80,
    rating: 'BUY',
    ratingScore: 81,
    forecastGainPercent: 10.2,
    riskLevel: 'Moderate',
    investorAppeal: 'World’s premier producer of high-grade iron ore pellets and nickel needed for green steel and EV batteries with a 9.2% dividend.'
  },

  // ================= GLOBAL BENCHMARKS & STRATEGIC ASSETS =================
  SPY: {
    rank: 58,
    name: 'SPDR S&P 500 ETF Trust',
    region: 'etf',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE Arca',
    currency: 'USD',
    sector: 'Index ETF',
    tier: 'Index & Benchmark',
    marketCap: 530000000000,
    marketCapFormatted: '$530B AUM',
    basePrice: 546.80,
    peRatio: 25.5,
    dividendYield: '1.3%',
    high52: 565.16,
    low52: 410.07,
    rating: 'STRONG BUY',
    ratingScore: 95,
    forecastGainPercent: 4.2,
    riskLevel: 'Very Low',
    investorAppeal: 'The cornerstone of institutional wealth, providing automatic passive diversification across America’s 500 largest corporations.'
  },
  QQQ: {
    rank: 59,
    name: 'Invesco QQQ Trust (Nasdaq 100)',
    region: 'etf',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'Nasdaq',
    currency: 'USD',
    sector: 'Index ETF',
    tier: 'Index & Benchmark',
    marketCap: 280000000000,
    marketCapFormatted: '$280B AUM',
    basePrice: 472.15,
    peRatio: 30.1,
    dividendYield: '0.6%',
    high52: 503.52,
    low52: 342.35,
    rating: 'STRONG BUY',
    ratingScore: 96,
    forecastGainPercent: 6.8,
    riskLevel: 'Low-Moderate',
    investorAppeal: 'The top 100 global non-financial innovation and technology titans with historically superior compound annual returns.'
  },
  VGK: {
    rank: 60,
    name: 'Vanguard FTSE Europe ETF',
    region: 'etf',
    country: 'Europe',
    countryFlag: '🇪🇺',
    exchange: 'NYSE Arca',
    currency: 'USD',
    sector: 'Index ETF',
    tier: 'Index & Benchmark',
    marketCap: 22000000000,
    marketCapFormatted: '$22B AUM',
    basePrice: 69.40,
    peRatio: 14.8,
    dividendYield: '3.2%',
    high52: 73.00,
    low52: 59.00,
    rating: 'BUY',
    ratingScore: 87,
    forecastGainPercent: 5.5,
    riskLevel: 'Low',
    investorAppeal: 'Broad passive exposure across 1,300+ leading European blue chips spanning the UK, France, Germany, and Switzerland.'
  },
  EWJ: {
    rank: 61,
    name: 'iShares MSCI Japan ETF',
    region: 'etf',
    country: 'Japan',
    countryFlag: '🇯🇵',
    exchange: 'NYSE Arca',
    currency: 'USD',
    sector: 'Index ETF',
    tier: 'Index & Benchmark',
    marketCap: 15000000000,
    marketCapFormatted: '$15B AUM',
    basePrice: 68.20,
    peRatio: 15.2,
    dividendYield: '2.1%',
    high52: 74.00,
    low52: 58.00,
    rating: 'BUY',
    ratingScore: 88,
    forecastGainPercent: 6.8,
    riskLevel: 'Low-Moderate',
    investorAppeal: 'Corporate governance reforms, record Tokyo Stock Exchange share buybacks, and exit from decades of negative interest rates.'
  },
  INDA: {
    rank: 62,
    name: 'iShares MSCI India ETF',
    region: 'etf',
    country: 'India',
    countryFlag: '🇮🇳',
    exchange: 'BATS',
    currency: 'USD',
    sector: 'Index ETF',
    tier: 'Index & Benchmark',
    marketCap: 12000000000,
    marketCapFormatted: '$12B AUM',
    basePrice: 58.10,
    peRatio: 24.0,
    dividendYield: '0.5%',
    high52: 60.50,
    low52: 44.00,
    rating: 'STRONG BUY',
    ratingScore: 92,
    forecastGainPercent: 11.2,
    riskLevel: 'Moderate',
    investorAppeal: 'Fastest growing major global economy with demographic dividend, manufacturing shift from China, and surging domestic capital formation.'
  },
  EEM: {
    rank: 63,
    name: 'iShares MSCI Emerging Markets ETF',
    region: 'etf',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE Arca',
    currency: 'USD',
    sector: 'Index ETF',
    tier: 'Index & Benchmark',
    marketCap: 28000000000,
    marketCapFormatted: '$28B AUM',
    basePrice: 44.80,
    peRatio: 13.5,
    dividendYield: '2.8%',
    high52: 46.50,
    low52: 37.00,
    rating: 'BUY',
    ratingScore: 86,
    forecastGainPercent: 8.5,
    riskLevel: 'Moderate',
    investorAppeal: 'Diversified stake in 1,400+ high-growth companies across Asia, Latin America, and emerging manufacturing hubs.'
  },
  GLD: {
    rank: 64,
    name: 'SPDR Gold Shares',
    region: 'etf',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE Arca',
    currency: 'USD',
    sector: 'Commodity',
    tier: 'Global Reserve',
    marketCap: 68000000000,
    marketCapFormatted: '$68B AUM',
    basePrice: 232.50,
    peRatio: 0,
    dividendYield: '0.0%',
    high52: 240.00,
    low52: 175.00,
    rating: 'STRONG BUY',
    ratingScore: 94,
    forecastGainPercent: 6.2,
    riskLevel: 'Very Low',
    investorAppeal: 'Physical gold bullion backing; global central bank record gold purchases and ultimate hedge against currency debasement.'
  },
  DIA: {
    rank: 65,
    name: 'SPDR Dow Jones Industrial ETF',
    region: 'etf',
    country: 'United States',
    countryFlag: '🇺🇸',
    exchange: 'NYSE Arca',
    currency: 'USD',
    sector: 'Index ETF',
    tier: 'Index & Benchmark',
    marketCap: 35000000000,
    marketCapFormatted: '$35B AUM',
    basePrice: 403.45,
    peRatio: 21.0,
    dividendYield: '1.7%',
    high52: 415.00,
    low52: 323.00,
    rating: 'BUY',
    ratingScore: 88,
    forecastGainPercent: 3.8,
    riskLevel: 'Very Low',
    investorAppeal: '30 battle-tested American industrial and blue-chip pillars delivering resilient dividends and minimal market drawdown.'
  },

  BTC: {
    name: "Bitcoin (USD)",
    symbol: "BTC",
    aliases: ["Bitcoin", "BTC", "BTC-USD", "Crypto", "Digital Gold"],
    region: "etf",
    country: "Global Network",
    countryFlag: "GL",
    exchange: "Global Crypto",
    currency: "USD",
    sector: "Digital Asset",
    tier: "Mega-Cap ($1T+)",
    marketCap: 1300000000000,
    marketCapFormatted: "$1.30T",
    basePrice: 64250,
    peRatio: 0,
    dividendYield: "0.0%",
    high52: 73750,
    low52: 25000,
    rating: "STRONG BUY",
    ratingScore: 95,
    forecastGainPercent: 16.5,
    riskLevel: "High Volatility",
    investorAppeal: "Premier decentralized digital store of value with fixed 21M hard cap supply, accelerating spot ETF institutional inflows."
  },

  ETH: {
    name: "Ethereum (USD)",
    symbol: "ETH",
    aliases: ["Ethereum", "ETH", "ETH-USD", "Ether", "Crypto", "DeFi"],
    region: "etf",
    country: "Global Network",
    countryFlag: "GL",
    exchange: "Global Crypto",
    currency: "USD",
    sector: "Digital Asset",
    tier: "Large-Cap ($200B-$1T)",
    marketCap: 320000000000,
    marketCapFormatted: "$320B",
    basePrice: 2580,
    peRatio: 0,
    dividendYield: "3.2% (Staking)",
    high52: 4090,
    low52: 1520,
    rating: "BUY",
    ratingScore: 88,
    forecastGainPercent: 15,
    riskLevel: "High Volatility",
    investorAppeal: "The global settlement layer for decentralized finance (DeFi), smart contracts, tokenized real-world assets, and stablecoins."
  },

  SOL: {
    name: "Solana Network",
    symbol: "SOL",
    region: "etf",
    country: "Global Network",
    countryFlag: "🌐",
    exchange: "Global Crypto",
    currency: "USD",
    sector: "Digital Asset",
    tier: "Growth Leaders ($30B-$200B)",
    marketCap: 75000000000,
    marketCapFormatted: "$75B",
    basePrice: 145.2,
    peRatio: 0,
    dividendYield: "6.5% (Staking)",
    high52: 210,
    low52: 18.5,
    rating: "BUY",
    ratingScore: 87,
    forecastGainPercent: 20.5,
    riskLevel: "High Volatility",
    investorAppeal: "Ultra-high-throughput sub-second settlement blockchain for institutional payment rails (Visa, PayPal) and DeFi volume."
  },

  IWM: {
    name: "iShares Russell 2000 ETF",
    region: "etf",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE Arca",
    currency: "USD",
    sector: "Index ETF",
    tier: "Index & Benchmark",
    marketCap: 70000000000,
    marketCapFormatted: "$70B AUM",
    basePrice: 218.4,
    peRatio: 18.5,
    dividendYield: "1.3%",
    high52: 228,
    low52: 165,
    rating: "BUY",
    ratingScore: 86,
    forecastGainPercent: 12,
    riskLevel: "Moderate",
    investorAppeal: "The official benchmark for US small-cap domestic corporations, highly leveraged to Federal Reserve interest rate cutting cycles."
  },

  TLT: {
    name: "iShares 20+ Year Treasury Bond ETF",
    region: "etf",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "Nasdaq",
    currency: "USD",
    sector: "Index ETF",
    tier: "Index & Benchmark",
    marketCap: 55000000000,
    marketCapFormatted: "$55B AUM",
    basePrice: 98.5,
    peRatio: 0,
    dividendYield: "3.8%",
    high52: 102.5,
    low52: 82.5,
    rating: "BUY",
    ratingScore: 85,
    forecastGainPercent: 7.5,
    riskLevel: "Low",
    investorAppeal: "Premier sovereign fixed income instrument tracking long-duration US government bonds, offering flight-to-safety protection and monthly yield."
  },

  XLK: {
    name: "Technology Select Sector SPDR Fund",
    region: "etf",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE Arca",
    currency: "USD",
    sector: "Index ETF",
    tier: "Index & Benchmark",
    marketCap: 75000000000,
    marketCapFormatted: "$75B AUM",
    basePrice: 224.5,
    peRatio: 32.5,
    dividendYield: "0.7%",
    high52: 240,
    low52: 160,
    rating: "STRONG BUY",
    ratingScore: 92,
    forecastGainPercent: 10.5,
    riskLevel: "Moderate",
    investorAppeal: "Direct concentrated exposure to the S&P 500 technology leadership (Apple, Microsoft, NVIDIA, Broadcom)."
  },

  XLF: {
    name: "Financial Select Sector SPDR Fund",
    region: "etf",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "NYSE Arca",
    currency: "USD",
    sector: "Index ETF",
    tier: "Index & Benchmark",
    marketCap: 45000000000,
    marketCapFormatted: "$45B AUM",
    basePrice: 45.2,
    peRatio: 16.2,
    dividendYield: "1.6%",
    high52: 47.5,
    low52: 32,
    rating: "BUY",
    ratingScore: 88,
    forecastGainPercent: 8.5,
    riskLevel: "Low",
    investorAppeal: "Broad benchmark tracking the top US banks, insurers, payment rails, and asset managers."
  },

  SOXX: {
    name: "iShares Semiconductor ETF",
    region: "etf",
    country: "United States",
    countryFlag: "🇺🇸",
    exchange: "Nasdaq",
    currency: "USD",
    sector: "Index ETF",
    tier: "Index & Benchmark",
    marketCap: 16000000000,
    marketCapFormatted: "$16B AUM",
    basePrice: 228.6,
    peRatio: 34,
    dividendYield: "0.8%",
    high52: 265,
    low52: 145,
    rating: "STRONG BUY",
    ratingScore: 93,
    forecastGainPercent: 14.5,
    riskLevel: "Growth / High",
    investorAppeal: "Leading ETF benchmark tracking the top 30 global semiconductor chip designers, foundries, and fabrication equipment makers."
  },

  ACN: {
    "name": "Accenture plc",
    "symbol": "ACN",
    "aliases": [
      "Accenture"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Technology",
    "tier": "Large-Cap ($200B-$1T)",
    "marketCap": 225000000000,
    "marketCapFormatted": "$225B",
    "basePrice": 358.4,
    "peRatio": 28.4,
    "dividendYield": "1.6%",
    "high52": 387.5,
    "low52": 278,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 8.4,
    "riskLevel": "Low",
    "investorAppeal": "Premier global IT consulting and enterprise GenAI transformation partner with $3B+ annual AI bookings."
  },
  ANET: {
    "name": "Arista Networks, Inc.",
    "symbol": "ANET",
    "aliases": [
      "Arista",
      "Arista Networks"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Technology",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 138000000000,
    "marketCapFormatted": "$138B",
    "basePrice": 109.5,
    "peRatio": 46.2,
    "dividendYield": "0.0%",
    "high52": 133.6,
    "low52": 68.2,
    "rating": "STRONG BUY",
    "ratingScore": 94,
    "forecastGainPercent": 13.5,
    "riskLevel": "Moderate",
    "investorAppeal": "Ultra-low-latency 400G/800G Ethernet switching standard powering hyperscale AI data-center fabrics."
  },
  ADI: {
    "name": "Analog Devices, Inc.",
    "symbol": "ADI",
    "aliases": [
      "Analog Devices"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Semiconductors",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 112000000000,
    "marketCapFormatted": "$112B",
    "basePrice": 226.8,
    "peRatio": 34.5,
    "dividendYield": "1.7%",
    "high52": 244.1,
    "low52": 182,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 9.6,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "High-margin precision analog and mixed-signal semiconductor leader spanning industrial automation and EV BMS."
  },
  KLAC: {
    "name": "KLA Corporation",
    "symbol": "KLAC",
    "aliases": [
      "KLA",
      "KLA Corp"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Semiconductors",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 105000000000,
    "marketCapFormatted": "$105B",
    "basePrice": 785.4,
    "peRatio": 29.8,
    "dividendYield": "0.9%",
    "high52": 896.3,
    "low52": 610,
    "rating": "STRONG BUY",
    "ratingScore": 91,
    "forecastGainPercent": 12.2,
    "riskLevel": "Moderate",
    "investorAppeal": "Near-monopoly in semiconductor wafer inspection and process control critical for sub-3nm GAA nodes."
  },
  SNPS: {
    "name": "Synopsys, Inc.",
    "symbol": "SNPS",
    "aliases": [
      "Synopsys"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Technology",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 88000000000,
    "marketCapFormatted": "$88B",
    "basePrice": 572.3,
    "peRatio": 48.5,
    "dividendYield": "0.0%",
    "high52": 629.4,
    "low52": 455,
    "rating": "STRONG BUY",
    "ratingScore": 91,
    "forecastGainPercent": 11.8,
    "riskLevel": "Moderate",
    "investorAppeal": "Electronic Design Automation (EDA) duopoly leader enabling custom AI ASICs and silicon IP verification."
  },
  CDNS: {
    "name": "Cadence Design Systems, Inc.",
    "symbol": "CDNS",
    "aliases": [
      "Cadence",
      "Cadence Design"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Technology",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 84000000000,
    "marketCapFormatted": "$84B",
    "basePrice": 306.9,
    "peRatio": 54,
    "dividendYield": "0.0%",
    "high52": 328.9,
    "low52": 238,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 11.4,
    "riskLevel": "Moderate",
    "investorAppeal": "Mission-critical chip design simulation software with sticky multi-year R&D subscriptions across hyperscalers."
  },
  FTNT: {
    "name": "Fortinet, Inc.",
    "symbol": "FTNT",
    "aliases": [
      "Fortinet"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Technology",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 76000000000,
    "marketCapFormatted": "$76B",
    "basePrice": 99.4,
    "peRatio": 42.1,
    "dividendYield": "0.0%",
    "high52": 114.8,
    "low52": 54.6,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 10.5,
    "riskLevel": "Moderate",
    "investorAppeal": "Global cybersecurity firewall volume leader expanding high-margin SASE and SecOps recurring revenue."
  },
  ZS: {
    "name": "Zscaler, Inc.",
    "symbol": "ZS",
    "aliases": [
      "Zscaler"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Technology",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 33000000000,
    "marketCapFormatted": "$33B",
    "basePrice": 214.2,
    "peRatio": 0,
    "dividendYield": "0.0%",
    "high52": 259.6,
    "low52": 153.5,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 14.8,
    "riskLevel": "Growth / High",
    "investorAppeal": "Pure-play Zero Trust cloud security exchange protecting Fortune 500 workloads and distributed hybrid workforces."
  },
  WDAY: {
    "name": "Workday, Inc.",
    "symbol": "WDAY",
    "aliases": [
      "Workday"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Technology",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 72000000000,
    "marketCapFormatted": "$72B",
    "basePrice": 271.5,
    "peRatio": 41.2,
    "dividendYield": "0.0%",
    "high52": 311.3,
    "low52": 205,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 10.2,
    "riskLevel": "Moderate",
    "investorAppeal": "Enterprise cloud HCM and financial management system used by over 60% of Fortune 500 corporations."
  },
  ADSK: {
    "name": "Autodesk, Inc.",
    "symbol": "ADSK",
    "aliases": [
      "Autodesk",
      "AutoCAD"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Technology",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 65000000000,
    "marketCapFormatted": "$65B",
    "basePrice": 302.8,
    "peRatio": 44.6,
    "dividendYield": "0.0%",
    "high52": 326.6,
    "low52": 195.3,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 9.5,
    "riskLevel": "Moderate",
    "investorAppeal": "Industry standard for 3D CAD, architecture, engineering, and construction cloud collaboration software."
  },
  ROP: {
    "name": "Roper Technologies, Inc.",
    "symbol": "ROP",
    "aliases": [
      "Roper",
      "Roper Technologies"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Technology",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 61000000000,
    "marketCapFormatted": "$61B",
    "basePrice": 568.2,
    "peRatio": 37.8,
    "dividendYield": "0.6%",
    "high52": 588,
    "low52": 505,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 7.8,
    "riskLevel": "Low",
    "investorAppeal": "Compounder of niche asset-light vertical software businesses delivering predictable cash conversion and dividend growth."
  },
  AMGN: {
    "name": "Amgen Inc.",
    "symbol": "AMGN",
    "aliases": [
      "Amgen"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Healthcare",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 165000000000,
    "marketCapFormatted": "$165B",
    "basePrice": 306.4,
    "peRatio": 21.8,
    "dividendYield": "3.1%",
    "high52": 346.8,
    "low52": 260,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 8.2,
    "riskLevel": "Low",
    "investorAppeal": "Biotech blue-chip with Horizon rare-disease growth drivers, MariTide obesity pipeline, and 3.1% dividend yield."
  },
  GILD: {
    "name": "Gilead Sciences, Inc.",
    "symbol": "GILD",
    "aliases": [
      "Gilead",
      "Gilead Sciences"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Healthcare",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 118000000000,
    "marketCapFormatted": "$118B",
    "basePrice": 94.6,
    "peRatio": 16.4,
    "dividendYield": "3.3%",
    "high52": 98.9,
    "low52": 62.1,
    "rating": "BUY",
    "ratingScore": 85,
    "forecastGainPercent": 7.4,
    "riskLevel": "Low",
    "investorAppeal": "Global HIV antiviral leadership (Biktarvy, lenacapavir PrEP) paired with oncology expansion and 3.3% yield."
  },
  VRTX: {
    "name": "Vertex Pharmaceuticals Inc.",
    "symbol": "VRTX",
    "aliases": [
      "Vertex",
      "Vertex Pharmaceuticals"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Healthcare",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 126000000000,
    "marketCapFormatted": "$126B",
    "basePrice": 489.5,
    "peRatio": 28.6,
    "dividendYield": "0.0%",
    "high52": 519.9,
    "low52": 392,
    "rating": "STRONG BUY",
    "ratingScore": 91,
    "forecastGainPercent": 10.8,
    "riskLevel": "Moderate",
    "investorAppeal": "Unrivaled cystic fibrosis franchise monopoly funding non-opioid pain therapeutics and CRISPR gene-editing launches."
  },
  REGN: {
    "name": "Regeneron Pharmaceuticals, Inc.",
    "symbol": "REGN",
    "aliases": [
      "Regeneron"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Healthcare",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 96000000000,
    "marketCapFormatted": "$96B",
    "basePrice": 874.2,
    "peRatio": 20.5,
    "dividendYield": "0.0%",
    "high52": 1211.2,
    "low52": 690,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 11.6,
    "riskLevel": "Moderate",
    "investorAppeal": "Science-driven biologics innovator anchored by Dupixent immunology blockbuster and Eylea HD retina franchise."
  },
  SYK: {
    "name": "Stryker Corporation",
    "symbol": "SYK",
    "aliases": [
      "Stryker"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Healthcare",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 148000000000,
    "marketCapFormatted": "$148B",
    "basePrice": 388.4,
    "peRatio": 36.2,
    "dividendYield": "0.9%",
    "high52": 406.2,
    "low52": 310,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 8.9,
    "riskLevel": "Low",
    "investorAppeal": "Premier orthopedic robotics (Mako) and hospital MedTech supplier compounding double-digit procedure growth."
  },
  BSX: {
    "name": "Boston Scientific Corporation",
    "symbol": "BSX",
    "aliases": [
      "Boston Scientific"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Healthcare",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 142000000000,
    "marketCapFormatted": "$142B",
    "basePrice": 96.2,
    "peRatio": 44.5,
    "dividendYield": "0.0%",
    "high52": 106.4,
    "low52": 64.5,
    "rating": "STRONG BUY",
    "ratingScore": 92,
    "forecastGainPercent": 11.2,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "Rapidly gaining share in electrophysiology (FARAPULSE) and structural heart minimally invasive therapies."
  },
  MDT: {
    "name": "Medtronic plc",
    "symbol": "MDT",
    "aliases": [
      "Medtronic"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Healthcare",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 114000000000,
    "marketCapFormatted": "$114B",
    "basePrice": 88.9,
    "peRatio": 19.2,
    "dividendYield": "3.2%",
    "high52": 96.3,
    "low52": 76,
    "rating": "BUY",
    "ratingScore": 84,
    "forecastGainPercent": 7,
    "riskLevel": "Low",
    "investorAppeal": "Dividend Aristocrat MedTech giant spanning cardiac rhythm, diabetes insulin pumps, and surgical devices."
  },
  ELV: {
    "name": "Elevance Health, Inc.",
    "symbol": "ELV",
    "aliases": [
      "Elevance Health",
      "Anthem"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Healthcare",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 102000000000,
    "marketCapFormatted": "$102B",
    "basePrice": 441.8,
    "peRatio": 14.2,
    "dividendYield": "1.5%",
    "high52": 567.3,
    "low52": 367,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 10.4,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "Major US managed care insurer scaling Carelon specialty pharmacy and healthcare services margins."
  },
  CI: {
    "name": "The Cigna Group",
    "symbol": "CI",
    "aliases": [
      "Cigna"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Healthcare",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 94000000000,
    "marketCapFormatted": "$94B",
    "basePrice": 336.5,
    "peRatio": 13.8,
    "dividendYield": "1.7%",
    "high52": 370.8,
    "low52": 288,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 9.2,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "Evernorth Health Services PBM scale and employer commercial health plan discipline driving steady EPS growth."
  },
  CVS: {
    "name": "CVS Health Corporation",
    "symbol": "CVS",
    "aliases": [
      "CVS Health",
      "Aetna"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Healthcare",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 76000000000,
    "marketCapFormatted": "$76B",
    "basePrice": 60.4,
    "peRatio": 11.4,
    "dividendYield": "4.4%",
    "high52": 81.2,
    "low52": 43.6,
    "rating": "BUY",
    "ratingScore": 80,
    "forecastGainPercent": 8.8,
    "riskLevel": "Moderate",
    "investorAppeal": "Vertically integrated US pharmacy, Aetna insurer, and Caremark PBM turnaround value play with 4.4% yield."
  },
  BMY: {
    "name": "Bristol-Myers Squibb Company",
    "symbol": "BMY",
    "aliases": [
      "Bristol-Myers Squibb",
      "Bristol Myers"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Healthcare",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 118000000000,
    "marketCapFormatted": "$118B",
    "basePrice": 58.2,
    "peRatio": 13.5,
    "dividendYield": "4.3%",
    "high52": 61.1,
    "low52": 39.35,
    "rating": "BUY",
    "ratingScore": 83,
    "forecastGainPercent": 7.6,
    "riskLevel": "Low",
    "investorAppeal": "High-yielding biopharma anchored by Cobenfy neuroscience breakthrough, Opdivo oncology, and Eliquis cash flow."
  },
  ZTS: {
    "name": "Zoetis Inc.",
    "symbol": "ZTS",
    "aliases": [
      "Zoetis"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Healthcare",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 82000000000,
    "marketCapFormatted": "$82B",
    "basePrice": 181.4,
    "peRatio": 31.2,
    "dividendYield": "1.1%",
    "high52": 200.3,
    "low52": 144.8,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 9.4,
    "riskLevel": "Low",
    "investorAppeal": "Global animal health leader with proprietary companion-animal dermatology and osteoarthritis monoclonal antibodies."
  },
  HON: {
    "name": "Honeywell International Inc.",
    "symbol": "HON",
    "aliases": [
      "Honeywell"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Industrial & Aerospace",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 146000000000,
    "marketCapFormatted": "$146B",
    "basePrice": 224.6,
    "peRatio": 22.8,
    "dividendYield": "2.0%",
    "high52": 242.8,
    "low52": 188,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 8.1,
    "riskLevel": "Low",
    "investorAppeal": "Avionics, industrial automation, and building technologies giant unlocking value through strategic portfolio focus."
  },
  UNP: {
    "name": "Union Pacific Corporation",
    "symbol": "UNP",
    "aliases": [
      "Union Pacific"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Industrials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 149000000000,
    "marketCapFormatted": "$149B",
    "basePrice": 245.3,
    "peRatio": 22.1,
    "dividendYield": "2.2%",
    "high52": 258.7,
    "low52": 220,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 7.5,
    "riskLevel": "Low",
    "investorAppeal": "Irreplaceable 32,000-mile western US freight rail network delivering industry-leading operating ratios and buybacks."
  },
  UPS: {
    "name": "United Parcel Service, Inc.",
    "symbol": "UPS",
    "aliases": [
      "UPS",
      "United Parcel Service"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Industrials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 115000000000,
    "marketCapFormatted": "$115B",
    "basePrice": 134.8,
    "peRatio": 17.6,
    "dividendYield": "4.8%",
    "high52": 156.9,
    "low52": 120.5,
    "rating": "BUY",
    "ratingScore": 82,
    "forecastGainPercent": 8.4,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "Global parcel logistics backbone focusing on high-margin SMB and healthcare cold-chain deliveries with a 4.8% yield."
  },
  FDX: {
    "name": "FedEx Corporation",
    "symbol": "FDX",
    "aliases": [
      "FedEx"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Industrials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 70000000000,
    "marketCapFormatted": "$70B",
    "basePrice": 284.9,
    "peRatio": 15.8,
    "dividendYield": "1.9%",
    "high52": 313.8,
    "low52": 235,
    "rating": "BUY",
    "ratingScore": 85,
    "forecastGainPercent": 9.5,
    "riskLevel": "Moderate",
    "investorAppeal": "Air-express and ground freight powerhouse executing multibillion-dollar DRIVE structural cost efficiencies."
  },
  DE: {
    "name": "Deere & Company",
    "symbol": "DE",
    "aliases": [
      "John Deere",
      "Deere"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Industrials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 126000000000,
    "marketCapFormatted": "$126B",
    "basePrice": 462.5,
    "peRatio": 19.4,
    "dividendYield": "1.4%",
    "high52": 485,
    "low52": 340,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 8.6,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "Global precision-agriculture technology leader integrating AI computer vision and autonomous farming hardware."
  },
  ETN: {
    "name": "Eaton Corporation plc",
    "symbol": "ETN",
    "aliases": [
      "Eaton",
      "Eaton Corp"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Industrials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 142000000000,
    "marketCapFormatted": "$142B",
    "basePrice": 358.2,
    "peRatio": 33.6,
    "dividendYield": "1.1%",
    "high52": 379.9,
    "low52": 258,
    "rating": "STRONG BUY",
    "ratingScore": 92,
    "forecastGainPercent": 12,
    "riskLevel": "Moderate",
    "investorAppeal": "Direct electrification and grid-equipment beneficiary of AI hyperscale data-center power and utility modernization."
  },
  NOC: {
    "name": "Northrop Grumman Corporation",
    "symbol": "NOC",
    "aliases": [
      "Northrop Grumman"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Industrial & Aerospace",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 74000000000,
    "marketCapFormatted": "$74B",
    "basePrice": 506.4,
    "peRatio": 21.2,
    "dividendYield": "1.6%",
    "high52": 555.6,
    "low52": 420,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 8.8,
    "riskLevel": "Low",
    "investorAppeal": "Prime contractor for B-21 Raider stealth bomber, Sentinel strategic deterrence, and autonomous defense systems."
  },
  GD: {
    "name": "General Dynamics Corporation",
    "symbol": "GD",
    "aliases": [
      "General Dynamics"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Industrial & Aerospace",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 81000000000,
    "marketCapFormatted": "$81B",
    "basePrice": 294.7,
    "peRatio": 20.6,
    "dividendYield": "1.9%",
    "high52": 316.9,
    "low52": 250,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 8.3,
    "riskLevel": "Low",
    "investorAppeal": "Diversified defense marine submarines (Columbia/Virginia class), Gulfstream business jets, and land combat systems."
  },
  MMM: {
    "name": "3M Company",
    "symbol": "MMM",
    "aliases": [
      "3M"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Industrials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 78000000000,
    "marketCapFormatted": "$78B",
    "basePrice": 142.8,
    "peRatio": 17.9,
    "dividendYield": "2.0%",
    "high52": 155,
    "low52": 85.4,
    "rating": "BUY",
    "ratingScore": 82,
    "forecastGainPercent": 7.2,
    "riskLevel": "Moderate",
    "investorAppeal": "Post-Solventum spinoff industrial materials innovator improving operating margins and resolving legacy litigation."
  },
  EMR: {
    "name": "Emerson Electric Co.",
    "symbol": "EMR",
    "aliases": [
      "Emerson",
      "Emerson Electric"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Industrials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 74000000000,
    "marketCapFormatted": "$74B",
    "basePrice": 129.4,
    "peRatio": 24.8,
    "dividendYield": "1.7%",
    "high52": 134.9,
    "low52": 96,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 8.5,
    "riskLevel": "Low",
    "investorAppeal": "Pure-play industrial automation and AspenTech control software powerhouse riding US reshoring capex."
  },
  LOW: {
    "name": "Lowe's Companies, Inc.",
    "symbol": "LOW",
    "aliases": [
      "Lowe's",
      "Lowes"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Consumer Cyclical",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 152000000000,
    "marketCapFormatted": "$152B",
    "basePrice": 268.4,
    "peRatio": 21.8,
    "dividendYield": "1.7%",
    "high52": 287,
    "low52": 206,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 7.9,
    "riskLevel": "Low",
    "investorAppeal": "Second-largest US home improvement retailer with 50+ years of consecutive dividend increases and Pro growth."
  },
  TJX: {
    "name": "The TJX Companies, Inc.",
    "symbol": "TJX",
    "aliases": [
      "TJX",
      "TJ Maxx",
      "Marshalls"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Consumer Cyclical",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 139000000000,
    "marketCapFormatted": "$139B",
    "basePrice": 123.5,
    "peRatio": 28.9,
    "dividendYield": "1.3%",
    "high52": 128,
    "low52": 92.5,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 8.8,
    "riskLevel": "Low",
    "investorAppeal": "All-weather off-price apparel and home goods leader (TJ Maxx, Marshalls, HomeGoods) taking share across cycles."
  },
  TGT: {
    "name": "Target Corporation",
    "symbol": "TGT",
    "aliases": [
      "Target"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Consumer Cyclical",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 64000000000,
    "marketCapFormatted": "$64B",
    "basePrice": 138.6,
    "peRatio": 14.5,
    "dividendYield": "3.2%",
    "high52": 181.9,
    "low52": 120.2,
    "rating": "BUY",
    "ratingScore": 82,
    "forecastGainPercent": 9.2,
    "riskLevel": "Moderate",
    "investorAppeal": "National omni-channel big-box retailer leveraging owned private brands and same-day Drive Up fulfillment."
  },
  BKNG: {
    "name": "Booking Holdings Inc.",
    "symbol": "BKNG",
    "aliases": [
      "Booking",
      "Booking.com",
      "Priceline"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Consumer Cyclical",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 172000000000,
    "marketCapFormatted": "$172B",
    "basePrice": 5180,
    "peRatio": 30.4,
    "dividendYield": "0.7%",
    "high52": 5337,
    "low52": 3180,
    "rating": "STRONG BUY",
    "ratingScore": 92,
    "forecastGainPercent": 10.2,
    "riskLevel": "Moderate",
    "investorAppeal": "Global online travel marketplace giant with unmatched European/global accommodation supply and free cash flow."
  },
  MAR: {
    "name": "Marriott International, Inc.",
    "symbol": "MAR",
    "aliases": [
      "Marriott"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Consumer Cyclical",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 80000000000,
    "marketCapFormatted": "$80B",
    "basePrice": 286.4,
    "peRatio": 28.2,
    "dividendYield": "0.9%",
    "high52": 295.4,
    "low52": 204.5,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 8.4,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "Asset-light hospitality leader operating 9,000+ global properties and 210M+ Bonvoy loyalty members."
  },
  CMG: {
    "name": "Chipotle Mexican Grill, Inc.",
    "symbol": "CMG",
    "aliases": [
      "Chipotle"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Consumer Cyclical",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 84000000000,
    "marketCapFormatted": "$84B",
    "basePrice": 61.8,
    "peRatio": 51.4,
    "dividendYield": "0.0%",
    "high52": 69.25,
    "low52": 44.2,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 11.4,
    "riskLevel": "Moderate",
    "investorAppeal": "Fast-casual restaurant compounder with industry-best unit economics, Chipotlane digital drive-thrus, and zero debt."
  },
  MNST: {
    "name": "Monster Beverage Corporation",
    "symbol": "MNST",
    "aliases": [
      "Monster Beverage",
      "Monster Energy"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Consumer Staples",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 54000000000,
    "marketCapFormatted": "$54B",
    "basePrice": 55.2,
    "peRatio": 32.6,
    "dividendYield": "0.0%",
    "high52": 61.2,
    "low52": 43.3,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 9,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "High-ROIC global energy drink category leader leveraged to Coca-Cola international bottling distribution."
  },
  CL: {
    "name": "Colgate-Palmolive Company",
    "symbol": "CL",
    "aliases": [
      "Colgate",
      "Colgate-Palmolive"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Consumer Staples",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 78000000000,
    "marketCapFormatted": "$78B",
    "basePrice": 95.4,
    "peRatio": 26.8,
    "dividendYield": "2.1%",
    "high52": 109.3,
    "low52": 79.4,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 6.8,
    "riskLevel": "Very Low",
    "investorAppeal": "Global oral-care (41% share) and Hill’s pet nutrition defensive staples leader with 60+ years of dividend hikes."
  },
  MO: {
    "name": "Altria Group, Inc.",
    "symbol": "MO",
    "aliases": [
      "Altria",
      "Marlboro US"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Consumer Staples",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 92000000000,
    "marketCapFormatted": "$92B",
    "basePrice": 54.1,
    "peRatio": 10.6,
    "dividendYield": "7.5%",
    "high52": 58,
    "low52": 39.1,
    "rating": "BUY",
    "ratingScore": 83,
    "forecastGainPercent": 5.8,
    "riskLevel": "Low",
    "investorAppeal": "Deep cash-flow Dividend King offering a ~7.5% yield backed by US pricing power and smoke-free NJOY/on! brands."
  },
  PM: {
    "name": "Philip Morris International Inc.",
    "symbol": "PM",
    "aliases": [
      "Philip Morris",
      "IQOS",
      "Zyn"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Consumer Staples",
    "tier": "Large-Cap ($200B-$1T)",
    "marketCap": 210000000000,
    "marketCapFormatted": "$210B",
    "basePrice": 134.8,
    "peRatio": 22.4,
    "dividendYield": "4.0%",
    "high52": 140.5,
    "low52": 87.2,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 8.2,
    "riskLevel": "Low",
    "investorAppeal": "Smoke-free transformation leader with IQOS heated tobacco and Zyn oral nicotine driving double-digit profit growth."
  },
  C: {
    "name": "Citigroup Inc.",
    "symbol": "C",
    "aliases": [
      "Citigroup",
      "Citi"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 142000000000,
    "marketCapFormatted": "$142B",
    "basePrice": 75.4,
    "peRatio": 12.6,
    "dividendYield": "3.0%",
    "high52": 82.9,
    "low52": 49.8,
    "rating": "BUY",
    "ratingScore": 85,
    "forecastGainPercent": 10.6,
    "riskLevel": "Moderate",
    "investorAppeal": "Global institutional treasury & cross-border payments bank executing organizational simplification below book value."
  },
  SCHW: {
    "name": "The Charles Schwab Corporation",
    "symbol": "SCHW",
    "aliases": [
      "Charles Schwab",
      "Schwab"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 148000000000,
    "marketCapFormatted": "$148B",
    "basePrice": 81.2,
    "peRatio": 24.5,
    "dividendYield": "1.3%",
    "high52": 84.5,
    "low52": 60.4,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 9.8,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "US retail wealth & RIA custody titan overseeing $9.8T+ client assets with net interest margin recovery tailwinds."
  },
  SPGI: {
    "name": "S&P Global Inc.",
    "symbol": "SPGI",
    "aliases": [
      "S&P Global"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 168000000000,
    "marketCapFormatted": "$168B",
    "basePrice": 528.6,
    "peRatio": 39.8,
    "dividendYield": "0.7%",
    "high52": 545.4,
    "low52": 408,
    "rating": "STRONG BUY",
    "ratingScore": 93,
    "forecastGainPercent": 9.2,
    "riskLevel": "Low",
    "investorAppeal": "Wide-moat financial data, global credit ratings tollbooth, and S&P 500/Dow Jones index licensing powerhouse."
  },
  MCO: {
    "name": "Moody's Corporation",
    "symbol": "MCO",
    "aliases": [
      "Moody's",
      "Moodys"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 92000000000,
    "marketCapFormatted": "$92B",
    "basePrice": 504.2,
    "peRatio": 41.2,
    "dividendYield": "0.7%",
    "high52": 520,
    "low52": 362,
    "rating": "STRONG BUY",
    "ratingScore": 91,
    "forecastGainPercent": 8.9,
    "riskLevel": "Low",
    "investorAppeal": "Global bond-issuance credit rating duopoly paired with high-margin recurring Moody’s Analytics risk SaaS."
  },
  CB: {
    "name": "Chubb Limited",
    "symbol": "CB",
    "aliases": [
      "Chubb"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 116000000000,
    "marketCapFormatted": "$116B",
    "basePrice": 288.4,
    "peRatio": 12.8,
    "dividendYield": "1.3%",
    "high52": 306.9,
    "low52": 232,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 7.8,
    "riskLevel": "Low",
    "investorAppeal": "World’s largest publicly traded P&C insurer prized for disciplined underwriting margins and Asian growth."
  },
  PGR: {
    "name": "The Progressive Corporation",
    "symbol": "PGR",
    "aliases": [
      "Progressive"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 154000000000,
    "marketCapFormatted": "$154B",
    "basePrice": 262.8,
    "peRatio": 19.6,
    "dividendYield": "1.8%",
    "high52": 272.3,
    "low52": 175,
    "rating": "STRONG BUY",
    "ratingScore": 92,
    "forecastGainPercent": 10.4,
    "riskLevel": "Low",
    "investorAppeal": "Data-driven telematics underwriting leader capturing structural US personal auto insurance market share."
  },
  MMC: {
    "name": "Marsh & McLennan Companies, Inc.",
    "symbol": "MMC",
    "aliases": [
      "Marsh McLennan",
      "Marsh"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 112000000000,
    "marketCapFormatted": "$112B",
    "basePrice": 228.5,
    "peRatio": 27.4,
    "dividendYield": "1.4%",
    "high52": 235.5,
    "low52": 192,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 7.6,
    "riskLevel": "Low",
    "investorAppeal": "Global insurance brokerage and Oliver Wyman/Mercer advisory leader generating capital-light recurring fees."
  },
  ICE: {
    "name": "Intercontinental Exchange, Inc.",
    "symbol": "ICE",
    "aliases": [
      "Intercontinental Exchange",
      "NYSE Parent"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 96000000000,
    "marketCapFormatted": "$96B",
    "basePrice": 167.4,
    "peRatio": 28.6,
    "dividendYield": "1.1%",
    "high52": 173.2,
    "low52": 125.5,
    "rating": "BUY",
    "ratingScore": 89,
    "forecastGainPercent": 8.5,
    "riskLevel": "Low",
    "investorAppeal": "Operator of NYSE, global energy/Brent futures clearinghouses, and digitized US mortgage infrastructure."
  },
  CME: {
    "name": "CME Group Inc.",
    "symbol": "CME",
    "aliases": [
      "CME Group",
      "Chicago Mercantile"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 88000000000,
    "marketCapFormatted": "$88B",
    "basePrice": 244.6,
    "peRatio": 24.2,
    "dividendYield": "3.8%",
    "high52": 254.3,
    "low52": 190.7,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 7.4,
    "riskLevel": "Low",
    "investorAppeal": "Premier global derivatives exchange (SOFR rates, S&P futures, Gold, Crude) distributing special annual dividends."
  },
  KKR: {
    "name": "KKR & Co. Inc.",
    "symbol": "KKR",
    "aliases": [
      "KKR",
      "KKR & Co"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 138000000000,
    "marketCapFormatted": "$138B",
    "basePrice": 155.4,
    "peRatio": 34.8,
    "dividendYield": "0.5%",
    "high52": 170.4,
    "low52": 88.2,
    "rating": "STRONG BUY",
    "ratingScore": 92,
    "forecastGainPercent": 13.6,
    "riskLevel": "Moderate",
    "investorAppeal": "Global private equity, infrastructure, and Global Atlantic insurance powerhouse compounding fee-related earnings."
  },
  BX: {
    "name": "Blackstone Inc.",
    "symbol": "BX",
    "aliases": [
      "Blackstone"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Large-Cap ($200B-$1T)",
    "marketCap": 218000000000,
    "marketCapFormatted": "$218B",
    "basePrice": 179.8,
    "peRatio": 38.4,
    "dividendYield": "2.2%",
    "high52": 200.9,
    "low52": 115.4,
    "rating": "STRONG BUY",
    "ratingScore": 91,
    "forecastGainPercent": 12.4,
    "riskLevel": "Moderate",
    "investorAppeal": "World’s largest alternative asset manager ($1.1T+ AUM) leading in private credit and AI data-center real estate."
  },
  SLB: {
    "name": "SLB (Schlumberger Limited)",
    "symbol": "SLB",
    "aliases": [
      "Schlumberger",
      "SLB"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Energy",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 62000000000,
    "marketCapFormatted": "$62B",
    "basePrice": 43.8,
    "peRatio": 13.8,
    "dividendYield": "2.5%",
    "high52": 55.7,
    "low52": 38.1,
    "rating": "BUY",
    "ratingScore": 85,
    "forecastGainPercent": 10.5,
    "riskLevel": "Moderate",
    "investorAppeal": "World’s premier offshore and international oilfield technology services provider with digital reservoir moat."
  },
  EOG: {
    "name": "EOG Resources, Inc.",
    "symbol": "EOG",
    "aliases": [
      "EOG Resources"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Energy",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 76000000000,
    "marketCapFormatted": "$76B",
    "basePrice": 134.2,
    "peRatio": 11.2,
    "dividendYield": "2.9%",
    "high52": 139.6,
    "low52": 112.4,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 9.2,
    "riskLevel": "Moderate",
    "investorAppeal": "Low-cost US Delaware Basin shale producer with fortress net-cash balance sheet and disciplined FCF returns."
  },
  NEE: {
    "name": "NextEra Energy, Inc.",
    "symbol": "NEE",
    "aliases": [
      "NextEra",
      "NextEra Energy"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Utilities",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 156000000000,
    "marketCapFormatted": "$156B",
    "basePrice": 75.8,
    "peRatio": 22.4,
    "dividendYield": "2.7%",
    "high52": 86.1,
    "low52": 54,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 9.6,
    "riskLevel": "Low",
    "investorAppeal": "Largest US clean-energy and Florida regulated utility powering rising AI hyperscaler electricity load growth."
  },
  SO: {
    "name": "The Southern Company",
    "symbol": "SO",
    "aliases": [
      "Southern Company"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Utilities",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 96000000000,
    "marketCapFormatted": "$96B",
    "basePrice": 87.9,
    "peRatio": 21.8,
    "dividendYield": "3.3%",
    "high52": 94.4,
    "low52": 65.4,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 6.8,
    "riskLevel": "Very Low",
    "investorAppeal": "Regulated Southeast US electric and nuclear baseload utility (Vogtle) with predictable 3.3% dividend income."
  },
  DUK: {
    "name": "Duke Energy Corporation",
    "symbol": "DUK",
    "aliases": [
      "Duke Energy"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Utilities",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 90000000000,
    "marketCapFormatted": "$90B",
    "basePrice": 116.4,
    "peRatio": 19.6,
    "dividendYield": "3.6%",
    "high52": 121.2,
    "low52": 89.3,
    "rating": "BUY",
    "ratingScore": 85,
    "forecastGainPercent": 6.5,
    "riskLevel": "Very Low",
    "investorAppeal": "Regulated grid modernization utility serving fast-growing Carolinas/Florida industrial and data-center corridors."
  },
  PLD: {
    "name": "Prologis, Inc.",
    "symbol": "PLD",
    "aliases": [
      "Prologis"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Real Estate",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 112000000000,
    "marketCapFormatted": "$112B",
    "basePrice": 120.8,
    "peRatio": 32.5,
    "dividendYield": "3.2%",
    "high52": 135.2,
    "low52": 101.2,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 9.4,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "World’s largest industrial logistics REIT (1.2B sq ft) expanding into turnkey data-center conversions."
  },
  AMT: {
    "name": "American Tower Corporation",
    "symbol": "AMT",
    "aliases": [
      "American Tower"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Real Estate",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 98000000000,
    "marketCapFormatted": "$98B",
    "basePrice": 209.6,
    "peRatio": 34.2,
    "dividendYield": "3.1%",
    "high52": 243.5,
    "low52": 170.5,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 8.8,
    "riskLevel": "Low",
    "investorAppeal": "Mission-critical global 5G wireless tower and CoreSite edge data-center REIT backed by inflation-linked leases."
  },
  EQIX: {
    "name": "Equinix, Inc.",
    "symbol": "EQIX",
    "aliases": [
      "Equinix"
    ],
    "region": "north_america",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "Nasdaq",
    "currency": "USD",
    "sector": "Real Estate",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 92000000000,
    "marketCapFormatted": "$92B",
    "basePrice": 948.5,
    "peRatio": 68.4,
    "dividendYield": "1.8%",
    "high52": 994,
    "low52": 685.4,
    "rating": "STRONG BUY",
    "ratingScore": 91,
    "forecastGainPercent": 11.2,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "World’s premier internet interconnection and colocation data-center REIT hosting cloud and AI inference nodes."
  },
  HCLTECH: {
    "name": "HCL Technologies Limited",
    "symbol": "HCLTECH",
    "aliases": [
      "HCL Tech",
      "HCL",
      "HCLTECH.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Technology",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 58000000000,
    "marketCapFormatted": "$58B",
    "basePrice": 1845.6,
    "peRatio": 27.4,
    "dividendYield": "3.0%",
    "high52": 2012.2,
    "low52": 1235,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 10.2,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "India’s #3 IT services exporter with high-margin proprietary software products and 3.0%+ dividend payout."
  },
  WIPRO: {
    "name": "Wipro Limited",
    "symbol": "WIPRO",
    "aliases": [
      "Wipro",
      "WIPRO.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE/NYSE",
    "currency": "INR",
    "sector": "Technology",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 38000000000,
    "marketCapFormatted": "$38B",
    "basePrice": 572.4,
    "peRatio": 24.8,
    "dividendYield": "1.8%",
    "high52": 598,
    "low52": 412,
    "rating": "BUY",
    "ratingScore": 84,
    "forecastGainPercent": 9.4,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "Global IT consulting and Capco financial advisory leader benefiting from BFSI cloud modernization spend."
  },
  TECHM: {
    "name": "Tech Mahindra Limited",
    "symbol": "TECHM",
    "aliases": [
      "Tech Mahindra",
      "TECHM.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Technology",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 20000000000,
    "marketCapFormatted": "$20B",
    "basePrice": 1712.8,
    "peRatio": 34.2,
    "dividendYield": "2.4%",
    "high52": 1807.7,
    "low52": 1162,
    "rating": "BUY",
    "ratingScore": 85,
    "forecastGainPercent": 11.2,
    "riskLevel": "Moderate",
    "investorAppeal": "Mahindra Group’s telecom and 5G network engineering IT specialist executing Project Fortius margin recovery."
  },
  LTIM: {
    "name": "LTIMindtree Limited",
    "symbol": "LTIM",
    "aliases": [
      "LTIMindtree",
      "Mindtree",
      "LTIM.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Technology",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 21000000000,
    "marketCapFormatted": "$21B",
    "basePrice": 6145,
    "peRatio": 36.8,
    "dividendYield": "1.1%",
    "high52": 6767.9,
    "low52": 4513,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 10.8,
    "riskLevel": "Moderate",
    "investorAppeal": "High-growth L&T digital engineering powerhouse winning large multi-year AI and data-cloud transformation deals."
  },
  KOTAKBANK: {
    "name": "Kotak Mahindra Bank Limited",
    "symbol": "KOTAKBANK",
    "aliases": [
      "Kotak Bank",
      "Kotak Mahindra",
      "KOTAKBANK.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 44000000000,
    "marketCapFormatted": "$44B",
    "basePrice": 1780.5,
    "peRatio": 19.6,
    "dividendYield": "0.2%",
    "high52": 1942,
    "low52": 1543.8,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 10.5,
    "riskLevel": "Low",
    "investorAppeal": "Pristine asset-quality Indian private bank with industry-best NIMs and full-stack wealth & brokerage subsidiaries."
  },
  AXISBANK: {
    "name": "Axis Bank Limited",
    "symbol": "AXISBANK",
    "aliases": [
      "Axis Bank",
      "AXISBANK.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 43000000000,
    "marketCapFormatted": "$43B",
    "basePrice": 1195.2,
    "peRatio": 13.8,
    "dividendYield": "0.1%",
    "high52": 1339.65,
    "low52": 995.7,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 11.8,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "India’s #3 private lender scaling Citibank’s acquired affluent credit-card & wealth franchise at attractive P/E."
  },
  BAJFINANCE: {
    "name": "Bajaj Finance Limited",
    "symbol": "BAJFINANCE",
    "aliases": [
      "Bajaj Finance",
      "BAJFINANCE.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 54000000000,
    "marketCapFormatted": "$54B",
    "basePrice": 7185,
    "peRatio": 28.4,
    "dividendYield": "0.5%",
    "high52": 7829,
    "low52": 6187.8,
    "rating": "STRONG BUY",
    "ratingScore": 91,
    "forecastGainPercent": 13.4,
    "riskLevel": "Moderate",
    "investorAppeal": "India’s dominant consumer-durables and digital NBFC lender compounding 25%+ AUM growth across 85M+ customers."
  },
  BAJAJFINSV: {
    "name": "Bajaj Finserv Limited",
    "symbol": "BAJAJFINSV",
    "aliases": [
      "Bajaj Finserv",
      "BAJAJFINSV.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 34000000000,
    "marketCapFormatted": "$34B",
    "basePrice": 1765.4,
    "peRatio": 31.2,
    "dividendYield": "0.1%",
    "high52": 2029.9,
    "low52": 1419,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 11.5,
    "riskLevel": "Moderate",
    "investorAppeal": "Financial holding conglomerate owning controlling stakes in Bajaj Finance and Bajaj Allianz Life & General Insurance."
  },
  LICI: {
    "name": "Life Insurance Corporation of India",
    "symbol": "LICI",
    "aliases": [
      "LIC",
      "LIC India",
      "LICI.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 72000000000,
    "marketCapFormatted": "$72B",
    "basePrice": 948.6,
    "peRatio": 14.5,
    "dividendYield": "1.1%",
    "high52": 1222,
    "low52": 685,
    "rating": "BUY",
    "ratingScore": 85,
    "forecastGainPercent": 10.8,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "India’s largest life insurer and institutional asset manager (₹50T+ AUM) shifting toward higher-margin non-par products."
  },
  HINDUNILVR: {
    "name": "Hindustan Unilever Limited",
    "symbol": "HINDUNILVR",
    "aliases": [
      "HUL",
      "Hindustan Unilever",
      "HINDUNILVR.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Consumer Staples",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 70000000000,
    "marketCapFormatted": "$70B",
    "basePrice": 2485,
    "peRatio": 55.4,
    "dividendYield": "1.7%",
    "high52": 3035,
    "low52": 2172,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 7.8,
    "riskLevel": "Very Low",
    "investorAppeal": "India’s #1 FMCG powerhouse (Dove, Surf Excel, Brooke Bond) reaching 9M+ retail outlets with elite ROCE."
  },
  TITAN: {
    "name": "Titan Company Limited",
    "symbol": "TITAN",
    "aliases": [
      "Titan",
      "Tanishq",
      "TITAN.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Consumer Cyclical",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 36000000000,
    "marketCapFormatted": "$36B",
    "basePrice": 3340.5,
    "peRatio": 74.2,
    "dividendYield": "0.4%",
    "high52": 3886.9,
    "low52": 3055,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 12.2,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "Tata Group’s organized jewellery giant (Tanishq, CaratLane) capturing structural wedding and luxury shifts."
  },
  NESTLEIND: {
    "name": "Nestlé India Limited",
    "symbol": "NESTLEIND",
    "aliases": [
      "Nestle India",
      "Maggi",
      "NESTLEIND.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Consumer Staples",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 27000000000,
    "marketCapFormatted": "$27B",
    "basePrice": 2318.4,
    "peRatio": 66.8,
    "dividendYield": "1.3%",
    "high52": 2778,
    "low52": 2162,
    "rating": "BUY",
    "ratingScore": 85,
    "forecastGainPercent": 7.6,
    "riskLevel": "Very Low",
    "investorAppeal": "Category monopoly in Indian infant nutrition (Cerelac), instant noodles (Maggi), and Nescafé packaged beverages."
  },
  ASIANPAINT: {
    "name": "Asian Paints Limited",
    "symbol": "ASIANPAINT",
    "aliases": [
      "Asian Paints",
      "ASIANPAINT.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Consumer Cyclical",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 29000000000,
    "marketCapFormatted": "$29B",
    "basePrice": 2540,
    "peRatio": 51.2,
    "dividendYield": "1.3%",
    "high52": 3394.9,
    "low52": 2354,
    "rating": "BUY",
    "ratingScore": 82,
    "forecastGainPercent": 8.4,
    "riskLevel": "Low",
    "investorAppeal": "India’s 50%+ market-share decorative coatings leader defended by 160,000+ automated tinting dealer network."
  },
  TRENT: {
    "name": "Trent Limited",
    "symbol": "TRENT",
    "aliases": [
      "Trent",
      "Zudio",
      "Westside",
      "TRENT.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Consumer Cyclical",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 30000000000,
    "marketCapFormatted": "$30B",
    "basePrice": 6840,
    "peRatio": 128,
    "dividendYield": "0.1%",
    "high52": 8345,
    "low52": 2885,
    "rating": "STRONG BUY",
    "ratingScore": 92,
    "forecastGainPercent": 15.8,
    "riskLevel": "Growth / High",
    "investorAppeal": "Tata’s breakout fast-fashion powerhouse scaling Zudio value-apparel and Star Bazaar across Tier-1 to Tier-3 India."
  },
  ZOMATO: {
    "name": "Eternal Limited (Zomato)",
    "symbol": "ZOMATO",
    "aliases": [
      "Zomato",
      "Eternal",
      "Blinkit",
      "ETERNAL.NS",
      "ZOMATO.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Technology",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 29000000000,
    "marketCapFormatted": "$29B",
    "basePrice": 278.4,
    "peRatio": 142,
    "dividendYield": "0.0%",
    "high52": 304.7,
    "low52": 121,
    "rating": "STRONG BUY",
    "ratingScore": 91,
    "forecastGainPercent": 16.4,
    "riskLevel": "Growth / High",
    "investorAppeal": "India’s food-delivery and 10-minute quick-commerce (Blinkit) leader newly inducted into benchmark indices."
  },
  'M&M': {
    "name": "Mahindra & Mahindra Limited",
    "symbol": "M&M",
    "aliases": [
      "Mahindra",
      "Mahindra & Mahindra",
      "M&M.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Automotive",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 45000000000,
    "marketCapFormatted": "$45B",
    "basePrice": 3024.5,
    "peRatio": 29.8,
    "dividendYield": "0.7%",
    "high52": 3222.1,
    "low52": 1575,
    "rating": "STRONG BUY",
    "ratingScore": 92,
    "forecastGainPercent": 13.5,
    "riskLevel": "Moderate",
    "investorAppeal": "India’s #1 SUV revenue leader and world’s largest tractor manufacturer launching Born Electric SUV platforms."
  },
  TATAMOTORS: {
    "name": "Tata Motors Limited",
    "symbol": "TATAMOTORS",
    "aliases": [
      "Tata Motors",
      "JLR",
      "TATAMOTORS.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Automotive",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 40000000000,
    "marketCapFormatted": "$40B",
    "basePrice": 988.3,
    "peRatio": 11.4,
    "dividendYield": "0.6%",
    "high52": 1179,
    "low52": 717,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 14.2,
    "riskLevel": "Moderate",
    "investorAppeal": "Owner of Jaguar Land Rover (Range Rover/Defender) and India’s ~65% market-share electric passenger vehicle leader."
  },
  'BAJAJ-AUTO': {
    "name": "Bajaj Auto Limited",
    "symbol": "BAJAJ-AUTO",
    "aliases": [
      "Bajaj Auto",
      "Pulsar",
      "Chetak",
      "BAJAJ-AUTO.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Automotive",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 33000000000,
    "marketCapFormatted": "$33B",
    "basePrice": 9845,
    "peRatio": 34.5,
    "dividendYield": "0.9%",
    "high52": 12774,
    "low52": 6610,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 10.8,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "Global two-wheeler & CNG three-wheeler export giant scaling Chetak EV scooters and Triumph/KTM partnerships."
  },
  SUNPHARMA: {
    "name": "Sun Pharmaceutical Industries Ltd.",
    "symbol": "SUNPHARMA",
    "aliases": [
      "Sun Pharma",
      "SUNPHARMA.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Healthcare",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 52000000000,
    "marketCapFormatted": "$52B",
    "basePrice": 1862.4,
    "peRatio": 41.2,
    "dividendYield": "0.8%",
    "high52": 1960.35,
    "low52": 1208,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 11.4,
    "riskLevel": "Low",
    "investorAppeal": "India’s #1 specialty & chronic pharma company expanding global dermatology biologics (Ilumya, Winlevi)."
  },
  ULTRACEMCO: {
    "name": "UltraTech Cement Limited",
    "symbol": "ULTRACEMCO",
    "aliases": [
      "UltraTech",
      "UltraTech Cement",
      "ULTRACEMCO.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Basic Materials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 39000000000,
    "marketCapFormatted": "$39B",
    "basePrice": 11480,
    "peRatio": 46.5,
    "dividendYield": "0.6%",
    "high52": 12145,
    "low52": 9250,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 9.8,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "India’s #1 cement manufacturer (155+ MTPA capacity) directly capturing multi-year national infrastructure buildout."
  },
  ADANIENT: {
    "name": "Adani Enterprises Limited",
    "symbol": "ADANIENT",
    "aliases": [
      "Adani Enterprises",
      "ADANIENT.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Industrials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 38000000000,
    "marketCapFormatted": "$38B",
    "basePrice": 2890,
    "peRatio": 68.4,
    "dividendYield": "0.1%",
    "high52": 3743.9,
    "low52": 2025,
    "rating": "BUY",
    "ratingScore": 84,
    "forecastGainPercent": 13.8,
    "riskLevel": "High Volatility",
    "investorAppeal": "Adani Group’s flagship infrastructure incubator spanning airports, green hydrogen, copper, and AI data centers."
  },
  ADANIPORTS: {
    "name": "Adani Ports and Special Economic Zone Ltd.",
    "symbol": "ADANIPORTS",
    "aliases": [
      "Adani Ports",
      "ADANIPORTS.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Industrials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 34000000000,
    "marketCapFormatted": "$34B",
    "basePrice": 1342.5,
    "peRatio": 28.6,
    "dividendYield": "0.5%",
    "high52": 1621.4,
    "low52": 985,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 13,
    "riskLevel": "Moderate",
    "investorAppeal": "India’s largest commercial port operator handling ~27% of national maritime cargo with deep Mundra/Haifa assets."
  },
  NTPC: {
    "name": "NTPC Limited",
    "symbol": "NTPC",
    "aliases": [
      "NTPC",
      "NTPC.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Utilities",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 46000000000,
    "marketCapFormatted": "$46B",
    "basePrice": 398.4,
    "peRatio": 18.8,
    "dividendYield": "2.0%",
    "high52": 448.45,
    "low52": 292,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 10.2,
    "riskLevel": "Low",
    "investorAppeal": "India’s largest power utility (76+ GW) scaling 60 GW renewable capacity via newly listed NTPC Green Energy."
  },
  ONGC: {
    "name": "Oil and Natural Gas Corporation Ltd.",
    "symbol": "ONGC",
    "aliases": [
      "ONGC",
      "ONGC.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Energy",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 39000000000,
    "marketCapFormatted": "$39B",
    "basePrice": 264.8,
    "peRatio": 7.4,
    "dividendYield": "4.6%",
    "high52": 345,
    "low52": 198,
    "rating": "BUY",
    "ratingScore": 85,
    "forecastGainPercent": 9.5,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "India’s flagship upstream E&P producer generating ~70% of domestic oil & gas output at a single-digit P/E."
  },
  POWERGRID: {
    "name": "Power Grid Corporation of India Ltd.",
    "symbol": "POWERGRID",
    "aliases": [
      "Power Grid",
      "POWERGRID.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Utilities",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 36000000000,
    "marketCapFormatted": "$36B",
    "basePrice": 324.6,
    "peRatio": 19.2,
    "dividendYield": "3.5%",
    "high52": 366.25,
    "low52": 247.3,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 8.4,
    "riskLevel": "Very Low",
    "investorAppeal": "National interstate power transmission backbone with 99.8% grid availability and regulated 15%+ ROE projects."
  },
  TATASTEEL: {
    "name": "Tata Steel Limited",
    "symbol": "TATASTEEL",
    "aliases": [
      "Tata Steel",
      "TATASTEEL.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Basic Materials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 23000000000,
    "marketCapFormatted": "$23B",
    "basePrice": 154.2,
    "peRatio": 32.4,
    "dividendYield": "2.3%",
    "high52": 184.6,
    "low52": 120.5,
    "rating": "BUY",
    "ratingScore": 84,
    "forecastGainPercent": 11.6,
    "riskLevel": "Moderate",
    "investorAppeal": "Integrated low-cost Indian steel giant expanding Kalinganagar capacity and transitioning UK Port Talbot to EAF."
  },
  HINDALCO: {
    "name": "Hindalco Industries Limited",
    "symbol": "HINDALCO",
    "aliases": [
      "Hindalco",
      "Novelis",
      "HINDALCO.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Basic Materials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 18000000000,
    "marketCapFormatted": "$18B",
    "basePrice": 684.5,
    "peRatio": 13.6,
    "dividendYield": "0.5%",
    "high52": 772.65,
    "low52": 496,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 11.4,
    "riskLevel": "Moderate",
    "investorAppeal": "Aditya Birla metals powerhouse owning Novelis—world’s #1 aluminum recycler—alongside Indian copper refining."
  },
  JSWSTEEL: {
    "name": "JSW Steel Limited",
    "symbol": "JSWSTEEL",
    "aliases": [
      "JSW Steel",
      "JSWSTEEL.NS"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Basic Materials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 28000000000,
    "marketCapFormatted": "$28B",
    "basePrice": 978.2,
    "peRatio": 26.8,
    "dividendYield": "0.8%",
    "high52": 1063,
    "low52": 762,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 10.8,
    "riskLevel": "Moderate",
    "investorAppeal": "India’s largest domestic steelmaker scaling Vijayanagar brownfield capacity to 50 MTPA on captive iron ore."
  },
  NIFTY50: {
    "name": "Nifty 50 Index (NIFTYBEES)",
    "symbol": "NIFTY50",
    "aliases": [
      "NIFTY 50",
      "NIFTYBEES.NS",
      "^NSEI",
      "Nifty 50 Index"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Market Index",
    "tier": "Index & Benchmark",
    "marketCap": 2450000000000,
    "marketCapFormatted": "$2.45T Indx",
    "basePrice": 23044.6,
    "peRatio": 22.45,
    "dividendYield": "1.25%",
    "high52": 26277.35,
    "low52": 21281.45,
    "rating": "STRONG BUY",
    "ratingScore": 93,
    "forecastGainPercent": 9.2,
    "riskLevel": "Low",
    "investorAppeal": "India’s flagship 50-stock NSE benchmark capturing institutional exposure across banking, IT, energy, and consumption."
  },
  SENSEX: {
    "name": "BSE Sensex Index",
    "symbol": "SENSEX",
    "aliases": [
      "BSE SENSEX",
      "S&P BSE SENSEX",
      "^BSESN"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "BSE",
    "currency": "INR",
    "sector": "Market Index",
    "tier": "Index & Benchmark",
    "marketCap": 2150000000000,
    "marketCapFormatted": "$2.15T Indx",
    "basePrice": 73563.27,
    "peRatio": 23.1,
    "dividendYield": "1.18%",
    "high52": 85978.25,
    "low52": 70319.04,
    "rating": "STRONG BUY",
    "ratingScore": 92,
    "forecastGainPercent": 8.8,
    "riskLevel": "Low",
    "investorAppeal": "Asia’s oldest equity benchmark tracking 30 financially resilient blue-chip leaders listed on BSE Mumbai."
  },
  BANKNIFTY: {
    "name": "Nifty Bank Index",
    "symbol": "BANKNIFTY",
    "aliases": [
      "BANK NIFTY",
      "NIFTY BANK",
      "^NSEBANK"
    ],
    "region": "india_emerging",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "NSE",
    "currency": "INR",
    "sector": "Market Index",
    "tier": "Index & Benchmark",
    "marketCap": 560000000000,
    "marketCapFormatted": "$560B Indx",
    "basePrice": 56295.55,
    "peRatio": 15.6,
    "dividendYield": "0.85%",
    "high52": 57400,
    "low52": 43500,
    "rating": "BUY",
    "ratingScore": 89,
    "forecastGainPercent": 10.4,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "High-liquidity index of India’s 12 top private and public-sector banks driving credit and GDP expansion."
  },
  RHM: {
    "name": "Rheinmetall AG",
    "symbol": "RHM",
    "aliases": [
      "Rheinmetall",
      "RHM.DE"
    ],
    "region": "europe",
    "country": "Germany",
    "countryFlag": "🇩🇪",
    "exchange": "XETRA",
    "currency": "EUR",
    "sector": "Industrial & Aerospace",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 48000000000,
    "marketCapFormatted": "$48B",
    "basePrice": 618.4,
    "peRatio": 44.5,
    "dividendYield": "1.0%",
    "high52": 658,
    "low52": 288,
    "rating": "STRONG BUY",
    "ratingScore": 93,
    "forecastGainPercent": 16.2,
    "riskLevel": "Moderate",
    "investorAppeal": "Europe’s premier defense contractor benefiting from multi-decade NATO rearmament and record €50B+ order backlog."
  },
  'OR.PA': {
    "name": "L'Oréal S.A. (Paris)",
    "symbol": "OR.PA",
    "aliases": [
      "L'Oréal Local",
      "Loreal Paris",
      "OR.PA"
    ],
    "region": "europe",
    "country": "France",
    "countryFlag": "🇫🇷",
    "exchange": "Euronext Paris",
    "currency": "EUR",
    "sector": "Consumer Staples",
    "tier": "Large-Cap ($200B-$1T)",
    "marketCap": 205000000000,
    "marketCapFormatted": "$205B",
    "basePrice": 358.2,
    "peRatio": 29.4,
    "dividendYield": "1.9%",
    "high52": 461.8,
    "low52": 325,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 8.4,
    "riskLevel": "Low",
    "investorAppeal": "Primary Euronext Paris share class of global beauty leader (L’Oréal Luxe, La Roche-Posay, CeraVe, Garnier)."
  },
  'RMS.PA': {
    "name": "Hermès International (Paris)",
    "symbol": "RMS.PA",
    "aliases": [
      "Hermes Local",
      "Hermès Paris",
      "RMS.PA"
    ],
    "region": "europe",
    "country": "France",
    "countryFlag": "🇫🇷",
    "exchange": "Euronext Paris",
    "currency": "EUR",
    "sector": "Consumer Cyclical",
    "tier": "Large-Cap ($200B-$1T)",
    "marketCap": 245000000000,
    "marketCapFormatted": "$245B",
    "basePrice": 2318,
    "peRatio": 49.8,
    "dividendYield": "0.7%",
    "high52": 2482,
    "low52": 1880,
    "rating": "BUY",
    "ratingScore": 89,
    "forecastGainPercent": 7.6,
    "riskLevel": "Low",
    "investorAppeal": "Primary Euronext Paris listing of ultra-luxury maison Hermès with recession-proof Birkin/Kelly scarcity pricing."
  },
  'SAF.PA': {
    "name": "Safran S.A.",
    "symbol": "SAF.PA",
    "aliases": [
      "Safran",
      "SAF.PA"
    ],
    "region": "europe",
    "country": "France",
    "countryFlag": "🇫🇷",
    "exchange": "Euronext Paris",
    "currency": "EUR",
    "sector": "Industrial & Aerospace",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 98000000000,
    "marketCapFormatted": "$98B",
    "basePrice": 218.5,
    "peRatio": 31.2,
    "dividendYield": "1.0%",
    "high52": 231.4,
    "low52": 162,
    "rating": "STRONG BUY",
    "ratingScore": 91,
    "forecastGainPercent": 11.4,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "Co-maker of LEAP narrowbody jet engines via CFM International capturing high-margin aftermarket flight-hour maintenance."
  },
  'SU.PA': {
    "name": "Schneider Electric SE",
    "symbol": "SU.PA",
    "aliases": [
      "Schneider Electric",
      "SU.PA"
    ],
    "region": "europe",
    "country": "France",
    "countryFlag": "🇫🇷",
    "exchange": "Euronext Paris",
    "currency": "EUR",
    "sector": "Industrials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 148000000000,
    "marketCapFormatted": "$148B",
    "basePrice": 246.8,
    "peRatio": 30.8,
    "dividendYield": "1.5%",
    "high52": 264.5,
    "low52": 172,
    "rating": "STRONG BUY",
    "ratingScore": 92,
    "forecastGainPercent": 11.8,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "Global energy management and industrial automation leader supplying APC cooling/power racks for AI data centers."
  },
  'IBE.MC': {
    "name": "Iberdrola, S.A.",
    "symbol": "IBE.MC",
    "aliases": [
      "Iberdrola",
      "IBE.MC"
    ],
    "region": "europe",
    "country": "Spain",
    "countryFlag": "🇪🇸",
    "exchange": "BME Madrid",
    "currency": "EUR",
    "sector": "Utilities",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 92000000000,
    "marketCapFormatted": "$92B",
    "basePrice": 13.65,
    "peRatio": 16.4,
    "dividendYield": "4.2%",
    "high52": 14.2,
    "low52": 10.4,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 7.4,
    "riskLevel": "Very Low",
    "investorAppeal": "Europe’s largest electric utility by market cap driving regulated smart grids and offshore wind across UK/US/EU."
  },
  'ITX.MC': {
    "name": "Industria de Diseño Textil, S.A. (Inditex / Zara)",
    "symbol": "ITX.MC",
    "aliases": [
      "Inditex",
      "Zara",
      "ITX.MC"
    ],
    "region": "europe",
    "country": "Spain",
    "countryFlag": "🇪🇸",
    "exchange": "BME Madrid",
    "currency": "EUR",
    "sector": "Consumer Cyclical",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 168000000000,
    "marketCapFormatted": "$168B",
    "basePrice": 51.4,
    "peRatio": 26.8,
    "dividendYield": "3.0%",
    "high52": 56.3,
    "low52": 37.2,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 9.6,
    "riskLevel": "Low",
    "investorAppeal": "Parent of Zara, Massimo Dutti & Bershka prized for agile near-shored supply chains and industry-leading margins."
  },
  'MBG.DE': {
    "name": "Mercedes-Benz Group AG",
    "symbol": "MBG.DE",
    "aliases": [
      "Mercedes",
      "Mercedes-Benz",
      "MBG.DE"
    ],
    "region": "europe",
    "country": "Germany",
    "countryFlag": "🇩🇪",
    "exchange": "XETRA",
    "currency": "EUR",
    "sector": "Automotive",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 62000000000,
    "marketCapFormatted": "$62B",
    "basePrice": 56.8,
    "peRatio": 5.6,
    "dividendYield": "8.9%",
    "high52": 77.4,
    "low52": 50.8,
    "rating": "BUY",
    "ratingScore": 82,
    "forecastGainPercent": 8.8,
    "riskLevel": "Moderate",
    "investorAppeal": "Iconic luxury automotive manufacturer offering an ~8.9% dividend yield and buybacks at 5.6x earnings."
  },
  'BMW.DE': {
    "name": "Bayerische Motoren Werke AG (BMW)",
    "symbol": "BMW.DE",
    "aliases": [
      "BMW",
      "BMW.DE"
    ],
    "region": "europe",
    "country": "Germany",
    "countryFlag": "🇩🇪",
    "exchange": "XETRA",
    "currency": "EUR",
    "sector": "Automotive",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 54000000000,
    "marketCapFormatted": "$54B",
    "basePrice": 79.4,
    "peRatio": 5.9,
    "dividendYield": "7.4%",
    "high52": 115.3,
    "low52": 68.5,
    "rating": "BUY",
    "ratingScore": 81,
    "forecastGainPercent": 8.5,
    "riskLevel": "Moderate",
    "investorAppeal": "Premium German automaker scaling Neue Klasse next-gen EV architecture alongside Rolls-Royce and MINI."
  },
  VWAGY: {
    "name": "Volkswagen AG",
    "symbol": "VWAGY",
    "aliases": [
      "Volkswagen",
      "VW",
      "Audi",
      "VOW3.DE"
    ],
    "region": "europe",
    "country": "Germany",
    "countryFlag": "🇩🇪",
    "exchange": "XETRA/OTC",
    "currency": "USD",
    "sector": "Automotive",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 52000000000,
    "marketCapFormatted": "$52B",
    "basePrice": 9.85,
    "peRatio": 4.2,
    "dividendYield": "9.1%",
    "high52": 15.4,
    "low52": 8.7,
    "rating": "BUY",
    "ratingScore": 80,
    "forecastGainPercent": 9.2,
    "riskLevel": "Moderate",
    "investorAppeal": "Europe’s largest automotive group (VW, Audi, Porsche, Lamborghini, Skoda) trading at deep asset-backed multiples."
  },
  UBS: {
    "name": "UBS Group AG",
    "symbol": "UBS",
    "aliases": [
      "UBS",
      "Credit Suisse"
    ],
    "region": "europe",
    "country": "Switzerland",
    "countryFlag": "🇨🇭",
    "exchange": "NYSE/SIX",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 108000000000,
    "marketCapFormatted": "$108B",
    "basePrice": 32.4,
    "peRatio": 14.8,
    "dividendYield": "2.4%",
    "high52": 34.9,
    "low52": 24.8,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 10.2,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "World’s preeminent global private wealth manager ($6T+ invested assets) unlocking Credit Suisse integration synergies."
  },
  RIO: {
    "name": "Rio Tinto Group",
    "symbol": "RIO",
    "aliases": [
      "Rio Tinto"
    ],
    "region": "europe",
    "country": "United Kingdom",
    "countryFlag": "🇬🇧",
    "exchange": "NYSE/LSE",
    "currency": "USD",
    "sector": "Basic Materials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 105000000000,
    "marketCapFormatted": "$105B",
    "basePrice": 63.8,
    "peRatio": 10.4,
    "dividendYield": "6.6%",
    "high52": 74.3,
    "low52": 56.2,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 9.4,
    "riskLevel": "Moderate",
    "investorAppeal": "Low-cost tier-1 iron ore (Pilbara), copper (Oyu Tolgoi), aluminum, and Arcadium lithium miner yielding 6.6%."
  },
  GLEN: {
    "name": "Glencore plc",
    "symbol": "GLEN",
    "aliases": [
      "Glencore",
      "GLEN.L",
      "GLNCY"
    ],
    "region": "europe",
    "country": "United Kingdom",
    "countryFlag": "🇬🇧",
    "exchange": "LSE/OTC",
    "currency": "USD",
    "sector": "Basic Materials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 62000000000,
    "marketCapFormatted": "$62B",
    "basePrice": 9.95,
    "peRatio": 13.2,
    "dividendYield": "2.6%",
    "high52": 13.1,
    "low52": 9.1,
    "rating": "BUY",
    "ratingScore": 85,
    "forecastGainPercent": 11.2,
    "riskLevel": "Moderate",
    "investorAppeal": "Global commodities trading powerhouse and top producer of energy-transition metals (copper, cobalt, nickel, zinc)."
  },
  HSBC: {
    "name": "HSBC Holdings plc",
    "symbol": "HSBC",
    "aliases": [
      "HSBC"
    ],
    "region": "europe",
    "country": "United Kingdom",
    "countryFlag": "🇬🇧",
    "exchange": "NYSE/LSE",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 176000000000,
    "marketCapFormatted": "$176B",
    "basePrice": 48.6,
    "peRatio": 8.8,
    "dividendYield": "6.2%",
    "high52": 51.2,
    "low52": 36.8,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 8.4,
    "riskLevel": "Low",
    "investorAppeal": "London-headquartered trade finance and Asia-Pacific wealth banking giant delivering 6.2% yield plus buybacks."
  },
  DEO: {
    "name": "Diageo plc",
    "symbol": "DEO",
    "aliases": [
      "Diageo",
      "Johnnie Walker",
      "Guinness"
    ],
    "region": "europe",
    "country": "United Kingdom",
    "countryFlag": "🇬🇧",
    "exchange": "NYSE/LSE",
    "currency": "USD",
    "sector": "Consumer Staples",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 72000000000,
    "marketCapFormatted": "$72B",
    "basePrice": 126.4,
    "peRatio": 17.8,
    "dividendYield": "3.2%",
    "high52": 156.9,
    "low52": 117.5,
    "rating": "BUY",
    "ratingScore": 83,
    "forecastGainPercent": 7.6,
    "riskLevel": "Low",
    "investorAppeal": "World’s premier premium spirits portfolio (Johnnie Walker, Don Julio, Tanqueray, Guinness) at cycle-low valuation."
  },
  RELX: {
    "name": "RELX plc",
    "symbol": "RELX",
    "aliases": [
      "RELX",
      "LexisNexis",
      "Elsevier"
    ],
    "region": "europe",
    "country": "United Kingdom",
    "countryFlag": "🇬🇧",
    "exchange": "NYSE/LSE",
    "currency": "USD",
    "sector": "Technology",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 89000000000,
    "marketCapFormatted": "$89B",
    "basePrice": 47.9,
    "peRatio": 34.5,
    "dividendYield": "1.6%",
    "high52": 49.8,
    "low52": 37.8,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 9.1,
    "riskLevel": "Low",
    "investorAppeal": "Proprietary legal (LexisNexis AI), scientific (Elsevier), and risk-analytics data compounder with high recurring revenue."
  },
  '8306.T': {
    "name": "Mitsubishi UFJ Financial Group, Inc.",
    "symbol": "8306.T",
    "aliases": [
      "MUFG",
      "Mitsubishi UFJ",
      "8306.T"
    ],
    "region": "asiapac",
    "country": "Japan",
    "countryFlag": "🇯🇵",
    "exchange": "TSE Tokyo",
    "currency": "JPY",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 142000000000,
    "marketCapFormatted": "$142B",
    "basePrice": 1845,
    "peRatio": 13.4,
    "dividendYield": "2.9%",
    "high52": 1932,
    "low52": 1210,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 11.2,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "Japan’s largest megabank (plus 23% Morgan Stanley stake) thriving on Bank of Japan rate normalization."
  },
  '8058.T': {
    "name": "Mitsubishi Corporation",
    "symbol": "8058.T",
    "aliases": [
      "Mitsubishi Corp",
      "8058.T"
    ],
    "region": "asiapac",
    "country": "Japan",
    "countryFlag": "🇯🇵",
    "exchange": "TSE Tokyo",
    "currency": "JPY",
    "sector": "Industrials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 76000000000,
    "marketCapFormatted": "$76B",
    "basePrice": 2865,
    "peRatio": 11.8,
    "dividendYield": "3.4%",
    "high52": 3775,
    "low52": 2280,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 9.4,
    "riskLevel": "Low",
    "investorAppeal": "Berkshire Hathaway-backed Japanese sogo shosha trading conglomerate spanning LNG, metals, food, and infrastructure."
  },
  '9983.T': {
    "name": "Fast Retailing Co., Ltd. (Uniqlo)",
    "symbol": "9983.T",
    "aliases": [
      "Fast Retailing",
      "Uniqlo",
      "9983.T"
    ],
    "region": "asiapac",
    "country": "Japan",
    "countryFlag": "🇯🇵",
    "exchange": "TSE Tokyo",
    "currency": "JPY",
    "sector": "Consumer Cyclical",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 108000000000,
    "marketCapFormatted": "$108B",
    "basePrice": 51420,
    "peRatio": 41.2,
    "dividendYield": "0.8%",
    "high52": 54890,
    "low52": 35400,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 9.8,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "Nikkei 225 heavyweight parent of Uniqlo scaling high-margin LifeWear apparel stores across North America, EU, and Asia."
  },
  '7267.T': {
    "name": "Honda Motor Co., Ltd.",
    "symbol": "7267.T",
    "aliases": [
      "Honda",
      "Honda Motor",
      "HMC",
      "7267.T"
    ],
    "region": "asiapac",
    "country": "Japan",
    "countryFlag": "🇯🇵",
    "exchange": "TSE Tokyo",
    "currency": "JPY",
    "sector": "Automotive",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 48000000000,
    "marketCapFormatted": "$48B",
    "basePrice": 1495,
    "peRatio": 7.2,
    "dividendYield": "4.4%",
    "high52": 1964,
    "low52": 1245,
    "rating": "BUY",
    "ratingScore": 84,
    "forecastGainPercent": 9.2,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "World’s #1 motorcycle maker and US hybrid passenger-vehicle leader returning capital through aggressive buybacks."
  },
  '8035.T': {
    "name": "Tokyo Electron Limited",
    "symbol": "8035.T",
    "aliases": [
      "Tokyo Electron",
      "TEL",
      "8035.T"
    ],
    "region": "asiapac",
    "country": "Japan",
    "countryFlag": "🇯🇵",
    "exchange": "TSE Tokyo",
    "currency": "JPY",
    "sector": "Semiconductors",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 82000000000,
    "marketCapFormatted": "$82B",
    "basePrice": 26850,
    "peRatio": 28.4,
    "dividendYield": "1.9%",
    "high52": 40860,
    "low52": 20850,
    "rating": "STRONG BUY",
    "ratingScore": 91,
    "forecastGainPercent": 14.6,
    "riskLevel": "Moderate",
    "investorAppeal": "Japan’s top semiconductor equipment champion holding near-90% global share in EUV photoresist coater/developer tools."
  },
  '3690.HK': {
    "name": "Meituan",
    "symbol": "3690.HK",
    "aliases": [
      "Meituan",
      "3690.HK"
    ],
    "region": "asiapac",
    "country": "Hong Kong",
    "countryFlag": "🇭🇰",
    "exchange": "HKEX",
    "currency": "HKD",
    "sector": "Technology",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 132000000000,
    "marketCapFormatted": "$132B",
    "basePrice": 174.5,
    "peRatio": 29.8,
    "dividendYield": "0.0%",
    "high52": 217,
    "low52": 61.1,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 15.4,
    "riskLevel": "Growth / High",
    "investorAppeal": "China’s dominant on-demand local services super-app (~70% food delivery share) expanding Instashopping and Keeta."
  },
  '1810.HK': {
    "name": "Xiaomi Corporation",
    "symbol": "1810.HK",
    "aliases": [
      "Xiaomi",
      "SU7",
      "1810.HK"
    ],
    "region": "asiapac",
    "country": "Hong Kong",
    "countryFlag": "🇭🇰",
    "exchange": "HKEX",
    "currency": "HKD",
    "sector": "Technology",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 96000000000,
    "marketCapFormatted": "$96B",
    "basePrice": 29.8,
    "peRatio": 34.2,
    "dividendYield": "0.0%",
    "high52": 31.9,
    "low52": 12.12,
    "rating": "STRONG BUY",
    "ratingScore": 91,
    "forecastGainPercent": 14.2,
    "riskLevel": "Moderate",
    "investorAppeal": "Global #3 smartphone/AIoT ecosystem pioneer experiencing breakout EV momentum with the Xiaomi SU7."
  },
  '0939.HK': {
    "name": "China Construction Bank Corporation",
    "symbol": "0939.HK",
    "aliases": [
      "China Construction Bank",
      "CCB",
      "0939.HK"
    ],
    "region": "asiapac",
    "country": "Hong Kong",
    "countryFlag": "🇭🇰",
    "exchange": "HKEX",
    "currency": "HKD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 198000000000,
    "marketCapFormatted": "$198B",
    "basePrice": 6.18,
    "peRatio": 4.3,
    "dividendYield": "6.8%",
    "high52": 6.45,
    "low52": 4.42,
    "rating": "BUY",
    "ratingScore": 83,
    "forecastGainPercent": 7.2,
    "riskLevel": "Low",
    "investorAppeal": "Systemic top-four Chinese commercial bank delivering a ~6.8% cash dividend at 4.3x forward earnings."
  },
  '1398.HK': {
    "name": "Industrial and Commercial Bank of China (ICBC)",
    "symbol": "1398.HK",
    "aliases": [
      "ICBC",
      "1398.HK"
    ],
    "region": "asiapac",
    "country": "Hong Kong",
    "countryFlag": "🇭🇰",
    "exchange": "HKEX",
    "currency": "HKD",
    "sector": "Financials",
    "tier": "Large-Cap ($200B-$1T)",
    "marketCap": 242000000000,
    "marketCapFormatted": "$242B",
    "basePrice": 4.82,
    "peRatio": 4.5,
    "dividendYield": "6.9%",
    "high52": 5.05,
    "low52": 3.64,
    "rating": "BUY",
    "ratingScore": 83,
    "forecastGainPercent": 6.9,
    "riskLevel": "Low",
    "investorAppeal": "World’s largest bank by total assets ($6.5T+ balance sheet) prized by income investors for its ~6.9% dividend."
  },
  'CBA.AX': {
    "name": "Commonwealth Bank of Australia",
    "symbol": "CBA.AX",
    "aliases": [
      "Commonwealth Bank",
      "CommBank",
      "CBA.AX"
    ],
    "region": "asiapac",
    "country": "Australia",
    "countryFlag": "🇦🇺",
    "exchange": "ASX",
    "currency": "AUD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 168000000000,
    "marketCapFormatted": "$168B",
    "basePrice": 154.2,
    "peRatio": 26.8,
    "dividendYield": "3.1%",
    "high52": 159.4,
    "low52": 104.2,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 7.2,
    "riskLevel": "Low",
    "investorAppeal": "Australia’s highest-cap financial institution leading retail banking, mortgages, and digital CommSec brokerage."
  },
  'CSL.AX': {
    "name": "CSL Limited",
    "symbol": "CSL.AX",
    "aliases": [
      "CSL",
      "CSL.AX"
    ],
    "region": "asiapac",
    "country": "Australia",
    "countryFlag": "🇦🇺",
    "exchange": "ASX",
    "currency": "AUD",
    "sector": "Healthcare",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 92000000000,
    "marketCapFormatted": "$92B",
    "basePrice": 288.4,
    "peRatio": 31.4,
    "dividendYield": "1.5%",
    "high52": 314.3,
    "low52": 258,
    "rating": "BUY",
    "ratingScore": 88,
    "forecastGainPercent": 9.5,
    "riskLevel": "Low",
    "investorAppeal": "Global plasma-derived therapies (Behring), influenza vaccines (Seqirus), and renal iron deficiency biotech leader."
  },
  RY: {
    "name": "Royal Bank of Canada",
    "symbol": "RY",
    "aliases": [
      "RBC",
      "Royal Bank of Canada"
    ],
    "region": "north_america",
    "country": "Canada",
    "countryFlag": "🇨🇦",
    "exchange": "NYSE/TSX",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 178000000000,
    "marketCapFormatted": "$178B",
    "basePrice": 125.8,
    "peRatio": 15.2,
    "dividendYield": "3.3%",
    "high52": 131.6,
    "low52": 92.4,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 8.4,
    "riskLevel": "Low",
    "investorAppeal": "Canada’s #1 bank by assets & market cap expanding domestic scale post-HSBC Canada acquisition with 3.3% yield."
  },
  TD: {
    "name": "The Toronto-Dominion Bank",
    "symbol": "TD",
    "aliases": [
      "TD Bank",
      "Toronto-Dominion"
    ],
    "region": "north_america",
    "country": "Canada",
    "countryFlag": "🇨🇦",
    "exchange": "NYSE/TSX",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 98000000000,
    "marketCapFormatted": "$98B",
    "basePrice": 56.4,
    "peRatio": 11.8,
    "dividendYield": "5.3%",
    "high52": 64.8,
    "low52": 53.2,
    "rating": "BUY",
    "ratingScore": 83,
    "forecastGainPercent": 8,
    "riskLevel": "Low",
    "investorAppeal": "North American retail banking giant offering a 5.3% dividend yield backed by dominant Canadian deposit franchise."
  },
  ENB: {
    "name": "Enbridge Inc.",
    "symbol": "ENB",
    "aliases": [
      "Enbridge"
    ],
    "region": "north_america",
    "country": "Canada",
    "countryFlag": "🇨🇦",
    "exchange": "NYSE/TSX",
    "currency": "USD",
    "sector": "Energy",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 94000000000,
    "marketCapFormatted": "$94B",
    "basePrice": 43.2,
    "peRatio": 21.4,
    "dividendYield": "6.3%",
    "high52": 44.8,
    "low52": 33.4,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 7.2,
    "riskLevel": "Low",
    "investorAppeal": "North America’s largest energy pipeline & regulated natural-gas utility network paying a 6.3% Dividend Aristocrat yield."
  },
  CP: {
    "name": "Canadian Pacific Kansas City Limited",
    "symbol": "CP",
    "aliases": [
      "CPKC",
      "Canadian Pacific"
    ],
    "region": "north_america",
    "country": "Canada",
    "countryFlag": "🇨🇦",
    "exchange": "NYSE/TSX",
    "currency": "USD",
    "sector": "Industrials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 76000000000,
    "marketCapFormatted": "$76B",
    "basePrice": 81.4,
    "peRatio": 26.8,
    "dividendYield": "0.7%",
    "high52": 91.6,
    "low52": 71.2,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 9.5,
    "riskLevel": "Low",
    "investorAppeal": "The only single-line freight railroad connecting Canada, the US, and Mexico—direct beneficiary of USMCA nearshoring."
  },
  CNQ: {
    "name": "Canadian Natural Resources Limited",
    "symbol": "CNQ",
    "aliases": [
      "Canadian Natural Resources",
      "CNRL"
    ],
    "region": "north_america",
    "country": "Canada",
    "countryFlag": "🇨🇦",
    "exchange": "NYSE/TSX",
    "currency": "USD",
    "sector": "Energy",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 74000000000,
    "marketCapFormatted": "$74B",
    "basePrice": 34.8,
    "peRatio": 13.6,
    "dividendYield": "4.6%",
    "high52": 41.8,
    "low52": 31.4,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 10.2,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "Low-decline Horizon oil-sands producer returning 100% of free cash flow via 25-year growing dividends and buybacks."
  },
  NU: {
    "name": "Nu Holdings Ltd. (Nubank)",
    "symbol": "NU",
    "aliases": [
      "Nubank",
      "Nu Holdings"
    ],
    "region": "latam_mideast",
    "country": "Brazil",
    "countryFlag": "🇧🇷",
    "exchange": "NYSE",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 72000000000,
    "marketCapFormatted": "$72B",
    "basePrice": 14.95,
    "peRatio": 36.4,
    "dividendYield": "0.0%",
    "high52": 16.15,
    "low52": 7.8,
    "rating": "STRONG BUY",
    "ratingScore": 92,
    "forecastGainPercent": 16.5,
    "riskLevel": "Growth / High",
    "investorAppeal": "Berkshire-backed Latin American digital banking disruptor serving 110M+ customers across Brazil, Mexico & Colombia."
  },
  ITUB: {
    "name": "Itaú Unibanco Holding S.A.",
    "symbol": "ITUB",
    "aliases": [
      "Itau",
      "Itaú Unibanco"
    ],
    "region": "latam_mideast",
    "country": "Brazil",
    "countryFlag": "🇧🇷",
    "exchange": "NYSE/B3",
    "currency": "USD",
    "sector": "Financials",
    "tier": "Growth Leaders ($30B-$200B)",
    "marketCap": 56000000000,
    "marketCapFormatted": "$56B",
    "basePrice": 5.92,
    "peRatio": 8.4,
    "dividendYield": "7.8%",
    "high52": 7.25,
    "low52": 5.45,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 10.4,
    "riskLevel": "Moderate",
    "investorAppeal": "Brazil’s premier private-sector commercial bank delivering 22% ROE and generous ~7.8% dividend distributions."
  },
  CRUDEOIL: {
    "name": "WTI Crude Oil Futures",
    "symbol": "CRUDEOIL",
    "aliases": [
      "WTI",
      "WTI Crude Oil",
      "USOIL",
      "CL=F",
      "Crude Oil"
    ],
    "region": "etf",
    "country": "Global",
    "countryFlag": "🌐",
    "exchange": "NYMEX",
    "currency": "USD",
    "sector": "Commodity",
    "tier": "Global Commodity ($/bbl)",
    "marketCap": 180000000000,
    "marketCapFormatted": "$180B Mkt",
    "basePrice": 71.4,
    "peRatio": 0,
    "dividendYield": "0.0%",
    "high52": 87.6,
    "low52": 65.2,
    "rating": "BUY",
    "ratingScore": 85,
    "forecastGainPercent": 9.2,
    "riskLevel": "Moderate",
    "unit": "$/bbl",
    "investorAppeal": "North American light sweet crude benchmark pricing global industrial energy demand, refining cracks, and OPEC+ supply."
  },
  BRENT: {
    "name": "Brent Crude Oil Futures",
    "symbol": "BRENT",
    "aliases": [
      "Brent",
      "Brent Crude",
      "UKOIL",
      "BZ=F"
    ],
    "region": "etf",
    "country": "Global",
    "countryFlag": "🌐",
    "exchange": "ICE Futures",
    "currency": "USD",
    "sector": "Commodity",
    "tier": "Global Commodity ($/bbl)",
    "marketCap": 195000000000,
    "marketCapFormatted": "$195B Mkt",
    "basePrice": 75.1,
    "peRatio": 0,
    "dividendYield": "0.0%",
    "high52": 92.1,
    "low52": 68.7,
    "rating": "BUY",
    "ratingScore": 85,
    "forecastGainPercent": 8.9,
    "riskLevel": "Moderate",
    "unit": "$/bbl",
    "investorAppeal": "International seaborne crude oil benchmark governing two-thirds of the world’s traded petroleum contracts."
  },
  NATURALGAS: {
    "name": "Natural Gas Futures (Henry Hub)",
    "symbol": "NATURALGAS",
    "aliases": [
      "Natural Gas",
      "NG=F",
      "Henry Hub"
    ],
    "region": "etf",
    "country": "Global",
    "countryFlag": "🌐",
    "exchange": "NYMEX",
    "currency": "USD",
    "sector": "Commodity",
    "tier": "Global Commodity ($/MMBtu)",
    "marketCap": 68000000000,
    "marketCapFormatted": "$68B Mkt",
    "basePrice": 2.98,
    "peRatio": 0,
    "dividendYield": "0.0%",
    "high52": 3.45,
    "low52": 1.52,
    "rating": "BUY",
    "ratingScore": 83,
    "forecastGainPercent": 14.5,
    "riskLevel": "High Volatility",
    "unit": "$/MMBtu",
    "investorAppeal": "Clean-burning baseload power fuel leveraged to US LNG export terminals, winter seasonality, and data-center load."
  },
  COPPER: {
    "name": "High Grade Copper Futures",
    "symbol": "COPPER",
    "aliases": [
      "Copper",
      "HG=F",
      "Dr Copper"
    ],
    "region": "etf",
    "country": "Global",
    "countryFlag": "🌐",
    "exchange": "COMEX",
    "currency": "USD",
    "sector": "Commodity",
    "tier": "Global Commodity ($/lb)",
    "marketCap": 125000000000,
    "marketCapFormatted": "$125B Mkt",
    "basePrice": 4.28,
    "peRatio": 0,
    "dividendYield": "0.0%",
    "high52": 5.2,
    "low52": 3.55,
    "rating": "STRONG BUY",
    "ratingScore": 90,
    "forecastGainPercent": 12.4,
    "riskLevel": "Moderate",
    "unit": "$/lb",
    "investorAppeal": "Essential electrification metal (“Doctor Copper”) facing structural supply deficits from EVs, grids, and AI datacenters."
  },
  VOO: {
    "name": "Vanguard S&P 500 ETF",
    "symbol": "VOO",
    "aliases": [
      "Vanguard S&P 500"
    ],
    "region": "etf",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE Arca",
    "currency": "USD",
    "sector": "Index ETF",
    "tier": "Index & Benchmark",
    "marketCap": 560000000000,
    "marketCapFormatted": "$560B AUM",
    "basePrice": 548.2,
    "peRatio": 26.2,
    "dividendYield": "1.3%",
    "high52": 556.4,
    "low52": 408,
    "rating": "STRONG BUY",
    "ratingScore": 94,
    "forecastGainPercent": 8.8,
    "riskLevel": "Low",
    "investorAppeal": "Ultra-low 0.03% expense ratio institutional ETF tracking the flagship S&P 500 US large-cap index."
  },
  VTI: {
    "name": "Vanguard Total Stock Market ETF",
    "symbol": "VTI",
    "aliases": [
      "Vanguard Total Market"
    ],
    "region": "etf",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE Arca",
    "currency": "USD",
    "sector": "Index ETF",
    "tier": "Index & Benchmark",
    "marketCap": 455000000000,
    "marketCapFormatted": "$455B AUM",
    "basePrice": 294.6,
    "peRatio": 25.4,
    "dividendYield": "1.3%",
    "high52": 299.8,
    "low52": 219.5,
    "rating": "STRONG BUY",
    "ratingScore": 93,
    "forecastGainPercent": 9,
    "riskLevel": "Low",
    "investorAppeal": "Complete 3,600+ stock US equity market coverage spanning mega-cap, mid-cap, and small-cap companies at 0.03% fee."
  },
  VIX: {
    "name": "CBOE Volatility Index",
    "symbol": "VIX",
    "aliases": [
      "^VIX",
      "Fear Index",
      "Volatility Index"
    ],
    "region": "etf",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "CBOE",
    "currency": "USD",
    "sector": "Market Index",
    "tier": "Index & Benchmark",
    "marketCap": 45000000000,
    "marketCapFormatted": "$45B Indx",
    "basePrice": 15.4,
    "peRatio": 0,
    "dividendYield": "0.0%",
    "high52": 65.73,
    "low52": 10.62,
    "rating": "HOLD",
    "ratingScore": 76,
    "forecastGainPercent": 12,
    "riskLevel": "High Volatility",
    "investorAppeal": "Wall Street’s real-time 30-day implied S&P 500 volatility gauge used globally for macro hedging and risk regime shifts."
  },
  HYG: {
    "name": "iShares iBoxx $ High Yield Corporate Bond ETF",
    "symbol": "HYG",
    "aliases": [
      "High Yield Bond ETF",
      "Junk Bond ETF"
    ],
    "region": "etf",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE Arca",
    "currency": "USD",
    "sector": "Index ETF",
    "tier": "Index & Benchmark",
    "marketCap": 18000000000,
    "marketCapFormatted": "$18B AUM",
    "basePrice": 79.4,
    "peRatio": 0,
    "dividendYield": "5.8%",
    "high52": 80.6,
    "low52": 73.2,
    "rating": "BUY",
    "ratingScore": 84,
    "forecastGainPercent": 4.2,
    "riskLevel": "Low",
    "investorAppeal": "Liquid institutional benchmark for US high-yield corporate credit spreads generating monthly ~5.8% income."
  },
  VNQ: {
    "name": "Vanguard Real Estate Index Fund ETF",
    "symbol": "VNQ",
    "aliases": [
      "Vanguard Real Estate ETF",
      "US REIT ETF"
    ],
    "region": "etf",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE Arca",
    "currency": "USD",
    "sector": "Index ETF",
    "tier": "Index & Benchmark",
    "marketCap": 68000000000,
    "marketCapFormatted": "$68B AUM",
    "basePrice": 91.8,
    "peRatio": 34.2,
    "dividendYield": "3.8%",
    "high52": 96.7,
    "low52": 77.9,
    "rating": "BUY",
    "ratingScore": 85,
    "forecastGainPercent": 7.6,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "Diversified US REIT benchmark covering logistics, data centers, telecom towers, residential, and healthcare properties."
  },
  XLE: {
    "name": "Energy Select Sector SPDR Fund",
    "symbol": "XLE",
    "aliases": [
      "Energy SPDR",
      "US Energy ETF"
    ],
    "region": "etf",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE Arca",
    "currency": "USD",
    "sector": "Index ETF",
    "tier": "Index & Benchmark",
    "marketCap": 38000000000,
    "marketCapFormatted": "$38B AUM",
    "basePrice": 93.6,
    "peRatio": 13.4,
    "dividendYield": "3.2%",
    "high52": 98.9,
    "low52": 81.2,
    "rating": "BUY",
    "ratingScore": 86,
    "forecastGainPercent": 8.5,
    "riskLevel": "Moderate",
    "investorAppeal": "Concentrated liquid benchmark for S&P 500 integrated oil, E&P, and pipeline giants led by ExxonMobil and Chevron."
  },
  XLV: {
    "name": "Health Care Select Sector SPDR Fund",
    "symbol": "XLV",
    "aliases": [
      "Healthcare SPDR",
      "US Healthcare ETF"
    ],
    "region": "etf",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE Arca",
    "currency": "USD",
    "sector": "Index ETF",
    "tier": "Index & Benchmark",
    "marketCap": 41000000000,
    "marketCapFormatted": "$41B AUM",
    "basePrice": 147.8,
    "peRatio": 22.8,
    "dividendYield": "1.5%",
    "high52": 159.6,
    "low52": 128.4,
    "rating": "BUY",
    "ratingScore": 87,
    "forecastGainPercent": 7.9,
    "riskLevel": "Low",
    "investorAppeal": "Defensive S&P 500 healthcare sector benchmark anchored by Eli Lilly, UnitedHealth, Johnson & Johnson, and AbbVie."
  },
  ARKK: {
    "name": "ARK Innovation ETF",
    "symbol": "ARKK",
    "aliases": [
      "ARK Innovation",
      "Cathie Wood"
    ],
    "region": "etf",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "NYSE Arca",
    "currency": "USD",
    "sector": "Index ETF",
    "tier": "Index & Benchmark",
    "marketCap": 6800000000,
    "marketCapFormatted": "$6.8B AUM",
    "basePrice": 54.2,
    "peRatio": 0,
    "dividendYield": "0.0%",
    "high52": 58.9,
    "low52": 38.4,
    "rating": "BUY",
    "ratingScore": 81,
    "forecastGainPercent": 16.8,
    "riskLevel": "High Volatility",
    "investorAppeal": "High-beta actively managed ETF targeting disruptive innovation in autonomous mobility, genomics, AI, and fintech."
  },
  DXY: {
    "name": "US Dollar Index",
    "symbol": "DXY",
    "aliases": [
      "DX-Y.NYB",
      "Dollar Index"
    ],
    "region": "etf",
    "country": "United States",
    "countryFlag": "🇺🇸",
    "exchange": "ICE Futures",
    "currency": "USD",
    "sector": "Forex",
    "tier": "Index & Benchmark",
    "marketCap": 150000000000,
    "marketCapFormatted": "$150B FX",
    "basePrice": 105.85,
    "peRatio": 0,
    "dividendYield": "0.0%",
    "high52": 107.06,
    "low52": 100.16,
    "rating": "HOLD",
    "ratingScore": 78,
    "forecastGainPercent": 2.4,
    "riskLevel": "Low",
    "investorAppeal": "Global benchmark measuring the US Dollar’s strength against EUR, JPY, GBP, CAD, SEK, and CHF reserve currencies."
  },
  USDINR: {
    "name": "USD/INR Exchange Rate",
    "symbol": "USDINR",
    "aliases": [
      "USD/INR",
      "INR=X",
      "Dollar Rupee"
    ],
    "region": "etf",
    "country": "India",
    "countryFlag": "🇮🇳",
    "exchange": "Global Forex",
    "currency": "INR",
    "sector": "Forex",
    "tier": "Index & Benchmark",
    "marketCap": 95000000000,
    "marketCapFormatted": "$95B FX",
    "basePrice": 84.42,
    "peRatio": 0,
    "dividendYield": "0.0%",
    "high52": 84.6,
    "low52": 82.65,
    "rating": "HOLD",
    "ratingScore": 77,
    "forecastGainPercent": 1.8,
    "riskLevel": "Very Low",
    "investorAppeal": "Key Indian macro currency cross impacting IT exporters, crude import bills, FII flows, and RBI FX reserves."
  },
  EURUSD: {
    "name": "EUR/USD Exchange Rate",
    "symbol": "EURUSD",
    "aliases": [
      "EUR/USD",
      "EURUSD=X",
      "Euro Dollar"
    ],
    "region": "etf",
    "country": "Europe",
    "countryFlag": "🇪🇺",
    "exchange": "Global Forex",
    "currency": "USD",
    "sector": "Forex",
    "tier": "Index & Benchmark",
    "marketCap": 165000000000,
    "marketCapFormatted": "$165B FX",
    "basePrice": 1.07,
    "peRatio": 0,
    "dividendYield": "0.0%",
    "high52": 1.12,
    "low52": 1.05,
    "rating": "BUY",
    "ratingScore": 81,
    "forecastGainPercent": 3.2,
    "riskLevel": "Low",
    "investorAppeal": "World’s most liquid currency pair reflecting Fed vs ECB interest-rate differentials and transatlantic capital flows."
  },
  USDJPY: {
    "name": "USD/JPY Exchange Rate",
    "symbol": "USDJPY",
    "aliases": [
      "USD/JPY",
      "JPY=X",
      "Dollar Yen"
    ],
    "region": "etf",
    "country": "Japan",
    "countryFlag": "🇯🇵",
    "exchange": "Global Forex",
    "currency": "JPY",
    "sector": "Forex",
    "tier": "Index & Benchmark",
    "marketCap": 140000000000,
    "marketCapFormatted": "$140B FX",
    "basePrice": 154.6,
    "peRatio": 0,
    "dividendYield": "0.0%",
    "high52": 161.95,
    "low52": 139.58,
    "rating": "BUY",
    "ratingScore": 80,
    "forecastGainPercent": 2.9,
    "riskLevel": "Low-Moderate",
    "investorAppeal": "Premier global carry-trade currency pair sensitive to US Treasury yields, BoJ policy normalization, and risk appetite."
  },

  // ================= COMMODITIES & PRECIOUS METALS =================
  GOLD: {
    rank: 1001,
    symbol: 'GOLD',
    name: 'Spot Gold (XAU/USD)',
    aliases: ['Gold', 'XAUUSD', 'XAU/USD', 'Gold Spot', 'Gold Bullion', 'Gold 24K', 'Gold Commodity'],
    region: 'global_commodities',
    country: 'Global',
    countryFlag: 'XAU',
    exchange: 'COMEX / London Bullion',
    currency: 'USD',
    sector: 'Precious Metals',
    tier: 'Global Commodity ($/oz)',
    marketCap: 17500000000000,
    marketCapFormatted: '$17.5T',
    basePrice: 3758.10,
    peRatio: 'N/A',
    dividendYield: '0.0%',
    high52: 3820.00,
    low52: 2550.00,
    rating: 'STRONG BUY',
    ratingScore: 96,
    forecastGainPercent: 12.4,
    riskLevel: 'Safe Haven / Low',
    unit: '$/oz',
    investorAppeal: 'The world premier safe-haven asset, ultimate hedge against inflation, and top reserve asset held by sovereign central banks worldwide.'
  },
  SILVER: {
    rank: 1002,
    symbol: 'SILVER',
    name: 'Spot Silver (XAG/USD)',
    aliases: ['Silver', 'XAGUSD', 'XAG/USD', 'Silver Spot', 'Silver Bullion', 'Silver Commodity'],
    region: 'global_commodities',
    country: 'Global',
    countryFlag: 'XAG',
    exchange: 'COMEX / London Bullion',
    currency: 'USD',
    sector: 'Precious Metals',
    tier: 'Global Commodity ($/oz)',
    marketCap: 1850000000000,
    marketCapFormatted: '$1.85T',
    basePrice: 44.95,
    peRatio: 'N/A',
    dividendYield: '0.0%',
    high52: 48.50,
    low52: 28.20,
    rating: 'STRONG BUY',
    ratingScore: 92,
    forecastGainPercent: 18.2,
    riskLevel: 'Moderate / Industrial',
    unit: '$/oz',
    investorAppeal: 'Dual-demand asset serving as monetary hedge and indispensable industrial component in solar photovoltaic cells, EVs, and semiconductors.'
  },
  'GOLD.MCX': {
    rank: 1003,
    symbol: 'GOLD.MCX',
    name: 'MCX Gold (10 Grams)',
    aliases: ['MCX Gold', 'Gold India', 'Gold 10g', 'MCX GOLD', 'Gold Futures India', 'MCXGold'],
    region: 'india_mcx',
    country: 'India',
    countryFlag: '🇮🇳',
    exchange: 'MCX',
    currency: 'INR',
    sector: 'Precious Metals',
    tier: 'MCX Benchmark (₹/10g)',
    marketCap: 980000000000,
    marketCapFormatted: '₹85T (MCX)',
    basePrice: 129379.00,
    peRatio: 'N/A',
    dividendYield: '0.0%',
    high52: 135000.00,
    low52: 72000.00,
    rating: 'STRONG BUY',
    ratingScore: 95,
    forecastGainPercent: 11.8,
    riskLevel: 'Safe Haven / Low',
    unit: '₹/10g',
    investorAppeal: 'India leading commodity derivatives benchmark for 99.5% pure physical gold, mirroring global spot prices adjusted for import duty.'
  },
  'SILVER.MCX': {
    rank: 1004,
    symbol: 'SILVER.MCX',
    name: 'MCX Silver (1 Kilogram)',
    aliases: ['MCX Silver', 'Silver India', 'Silver 1kg', 'MCX SILVER', 'Silver Futures India', 'MCXSilver'],
    region: 'india_mcx',
    country: 'India',
    countryFlag: '🇮🇳',
    exchange: 'MCX',
    currency: 'INR',
    sector: 'Precious Metals',
    tier: 'MCX Benchmark (₹/kg)',
    marketCap: 165000000000,
    marketCapFormatted: '₹14.5T (MCX)',
    basePrice: 179612.00,
    peRatio: 'N/A',
    dividendYield: '0.0%',
    high52: 195000.00,
    low52: 84000.00,
    rating: 'STRONG BUY',
    ratingScore: 91,
    forecastGainPercent: 16.5,
    riskLevel: 'Moderate / Industrial',
    unit: '₹/kg',
    investorAppeal: 'Liquid domestic standard for 99.9% fine silver traded in 30kg main and mini contracts on the Multi Commodity Exchange of India.'
  },
  'GOLDBEES.NS': {
    rank: 1005,
    symbol: 'GOLDBEES.NS',
    name: 'Nippon India ETF Gold BeES',
    aliases: ['GOLDBEES', 'Gold ETF', 'Nippon Gold ETF', 'Gold BeES', 'GOLDBEES.NSE'],
    region: 'india',
    country: 'India',
    countryFlag: '🇮🇳',
    exchange: 'NSE',
    currency: 'INR',
    sector: 'Exchange Traded Funds',
    tier: 'NSE Commodity ETF',
    marketCap: 148000000000,
    marketCapFormatted: '₹14,800 Cr',
    basePrice: 126.50,
    peRatio: 'N/A',
    dividendYield: '0.0%',
    high52: 128.50,
    low52: 65.00,
    rating: 'BUY',
    ratingScore: 94,
    forecastGainPercent: 10.5,
    riskLevel: 'Low',
    unit: '₹/unit',
    investorAppeal: 'Highest liquidity physical gold backed exchange traded fund on the National Stock Exchange of India with 0.79% expense ratio.'
  },
  'SILVERBEES.NS': {
    rank: 1006,
    symbol: 'SILVERBEES.NS',
    name: 'Nippon India ETF Silver BeES',
    aliases: ['SILVERBEES', 'Silver ETF', 'Nippon Silver ETF', 'Silver BeES', 'SILVERBEES.NSE'],
    region: 'india',
    country: 'India',
    countryFlag: '🇮🇳',
    exchange: 'NSE',
    currency: 'INR',
    sector: 'Exchange Traded Funds',
    tier: 'NSE Commodity ETF',
    marketCap: 52000000000,
    marketCapFormatted: '₹5,200 Cr',
    basePrice: 224.00,
    peRatio: 'N/A',
    dividendYield: '0.0%',
    high52: 228.00,
    low52: 88.00,
    rating: 'BUY',
    ratingScore: 90,
    forecastGainPercent: 15.0,
    riskLevel: 'Moderate',
    unit: '₹/unit',
    investorAppeal: 'The benchmark physical silver ETF on the NSE, tracking domestic silver spot prices without physical storage hassles.'
  }
};

// Canonical Symbol Mapping to eliminate duplicate aliases and ticker variations
const CANONICAL_SYMBOL_MAP = {
  'GOOG': 'GOOGL',
  'GOOLE': 'GOOGL',
  'BTC-USD': 'BTC',
  'BTC/USD': 'BTC',
  'ETH-USD': 'ETH',
  'ETH/USD': 'ETH',
  'BRK.B': 'BRK_B',
  'BRK-B': 'BRK_B',
  'FB': 'META',
  'XAUUSD': 'GOLD',
  'XAU-USD': 'GOLD',
  'XAU/USD': 'GOLD',
  'SPOTGOLD': 'GOLD',
  'XAGUSD': 'SILVER',
  'XAG-USD': 'SILVER',
  'XAG/USD': 'SILVER',
  'SPOTSILVER': 'SILVER',
  'GOLDBEES': 'GOLDBEES.NS',
  'SILVERBEES': 'SILVERBEES.NS',
  'WTI': 'CRUDEOIL',
  'CL=F': 'CRUDEOIL',
  'BZ=F': 'BRENT',
  'NG=F': 'NATURALGAS',
  'HG=F': 'COPPER',
  '^VIX': 'VIX',
  'DX-Y.NYB': 'DXY',
  'EURUSD=X': 'EURUSD',
  'EUR/USD': 'EURUSD',
  'JPY=X': 'USDJPY',
  'USD/JPY': 'USDJPY',
  'RHM.DE': 'RHM',
  'GLNCY': 'GLEN',
  'SOL-USD': 'SOL',
  'SOL/USD': 'SOL',
  'ETERNAL': 'ZOMATO',
  'ETERNAL.NS': 'ZOMATO'
};

function resolveCanonicalSymbol(sym) {
  if (!sym) return '';
  const clean = sym.toString().toUpperCase().trim();
  return CANONICAL_SYMBOL_MAP[clean] || clean;
}

const NSE_POPULAR_SYMBOLS = new Set([
  'RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK', 'BHARTIARTL', 'SBIN', 'TATAMOTORS',
  'LT', 'ITC', 'KOTAKBANK', 'AXISBANK', 'WIPRO', 'BAJFINANCE', 'MARUTI', 'HCLTECH',
  'SUNPHARMA', 'ASIANPAINT', 'TITAN', 'ULTRACEMCO', 'NTPC', 'POWERGRID', 'ONGC',
  'ADANIENT', 'ADANIPORTS', 'COALINDIA', 'JSWSTEEL', 'TATASTEEL', 'HINDUNILVR', 'HINDALCO',
  'NESTLEIND', 'GRASIM', 'TECHM', 'INDUSINDBK', 'CIPLA', 'DRREDDY', 'EICHERMOT',
  'DIVISLAB', 'BPCL', 'HEROMOTOCO', 'APOLLOHOSP', 'BAJAJ-AUTO', 'BAJAJFINSV',
  'BRITANNIA', 'HDFCLIFE', 'SBILIFE', 'SHRIRAMFIN', 'TATACONSUM', 'GOLDBEES', 'SILVERBEES',
  'LICI', 'LTIM', 'TRENT', 'ZOMATO', 'ETERNAL', 'M&M'
]);

function getYahooTicker(sym) {
  const c = resolveCanonicalSymbol(sym);
  if (!c || c.endsWith('.MCX') || c === 'SGB_BENCHMARK') return null;
  if (c === 'BTC') return 'BTC-USD';
  if (c === 'ETH') return 'ETH-USD';
  if (c === 'SOL') return 'SOL-USD';
  if (c === 'BRK_B') return 'BRK-B';
  if (c === 'SHELL') return 'SHEL';
  if (c === 'AIR') return 'AIR.PA';
  if (c === 'ARMCO') return '2222.SR';
  if (c === 'MDTKY') return '2454.TW';
  if (c === 'KEYLY') return '6861.T';
  if (c === 'SQ') return 'XYZ';
  if (c === 'MMC') return 'MRSH';
  if (c === 'ZOMATO') return 'ETERNAL.NS';
  if (c === 'GOLD') return 'GC=F';
  if (c === 'SILVER') return 'SI=F';
  if (c === 'BRENT') return 'BZ=F';
  if (c === 'CRUDEOIL' || c === 'WTI') return 'CL=F';
  if (c === 'NATURALGAS' || c === 'NG') return 'NG=F';
  if (c === 'COPPER') return 'HG=F';
  if (c === 'VIX') return '^VIX';
  if (c === 'DXY') return 'DX-Y.NYB';
  if (c === 'EURUSD' || c === 'EUR/USD') return 'EURUSD=X';
  if (c === 'USDJPY' || c === 'USD/JPY') return 'JPY=X';
  if (c === 'RHM') return 'RHM.DE';
  if (c === 'GLEN') return 'GLNCY';
  if (c === 'BANKNIFTY') return '^NSEBANK';
  if (c === 'USD/INR' || c === 'USDINR') return 'INR=X';
  if (c === 'NIFTY 50' || c === 'NIFTY' || c === 'NIFTY50') return '^NSEI';
  if (c === 'BANK NIFTY' || c === 'NIFTY BANK') return '^NSEBANK';
  if (c === 'SENSEX' || c === 'BSE SENSEX') return '^BSESN';
  if (c === 'S&P 500' || c === 'SPX' || c === 'S&P500') return '^GSPC';
  if (c === 'NASDAQ' || c === 'NDX') return '^IXIC';
  if (c === 'DOW JONES' || c === 'DJI') return '^DJI';
  if (NSE_POPULAR_SYMBOLS.has(c)) return `${c}.NS`;
  return c;
}

// Merge curated global expansion pack (+120 US, India NSE, Global & ETF assets) without duplicating canonical tickers
(() => {
  const existingCanonical = new Set();
  Object.entries(STOCK_CATALOG).forEach(([k, v]) => {
    existingCanonical.add(resolveCanonicalSymbol(v?.symbol || k));
  });
  const expanded = buildExpandedCatalog(Object.keys(STOCK_CATALOG).length + 1);
  Object.entries(expanded).forEach(([sym, entry]) => {
    const canon = resolveCanonicalSymbol(entry.symbol || sym);
    if (!existingCanonical.has(canon) && !STOCK_CATALOG[sym]) {
      STOCK_CATALOG[sym] = entry;
      existingCanonical.add(canon);
      if (sym.endsWith('.NS')) {
        NSE_POPULAR_SYMBOLS.add(sym.replace(/\.NS$/i, ''));
      }
    }
  });
  // Load any user-added custom global tickers persisted on disk
  try {
    if (fs.existsSync(CUSTOM_CATALOG_FILE)) {
      const raw = JSON.parse(fs.readFileSync(CUSTOM_CATALOG_FILE, 'utf8'));
      if (raw && typeof raw === 'object') {
        Object.entries(raw).forEach(([sym, entry]) => {
          if (!entry || typeof entry !== 'object') return;
          const canon = resolveCanonicalSymbol(entry.symbol || sym);
          if (!existingCanonical.has(canon) && !STOCK_CATALOG[sym]) {
            STOCK_CATALOG[sym] = entry;
            existingCanonical.add(canon);
          }
        });
      }
    }
  } catch (_) {}
})();

function persistCustomCatalogEntry(sym, entry) {
  try {
    let existing = {};
    if (fs.existsSync(CUSTOM_CATALOG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CUSTOM_CATALOG_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') existing = parsed;
    }
    existing[sym] = entry;
    fs.writeFileSync(CUSTOM_CATALOG_FILE, JSON.stringify(existing, null, 2), 'utf8');
  } catch (_) {
    // Non-fatal on read-only serverless filesystems (e.g. Vercel)
  }
  try {
    const store = require('../models/store');
    if (store && typeof store.saveCustomCatalogEntry === 'function') {
      store.saveCustomCatalogEntry(sym, entry).catch(() => {});
    }
  } catch (_) {}
}

function hydrateCustomCatalogFromStore() {
  try {
    const store = require('../models/store');
    if (!store || typeof store.getCustomCatalog !== 'function') return;
    const saved = store.getCustomCatalog();
    let added = 0;
    Object.entries(saved || {}).forEach(([sym, entry]) => {
      if (!entry || typeof entry !== 'object') return;
      if (!STOCK_CATALOG[sym]) {
        STOCK_CATALOG[sym] = entry;
        added++;
      }
    });
    if (added > 0) catalogVersion += 1;
  } catch (_) {}
}

// Internal dynamic state for simulation / continuous tick updates
const marketState = new Map();

// Initialize internal state
Object.entries(STOCK_CATALOG).forEach(([sym, info]) => {
  const actualSym = resolveCanonicalSymbol(info.symbol || sym);
  const prevClose = info.basePrice;
  const currentPrice = prevClose + (Math.random() - 0.5) * (prevClose * 0.006);
  const roundedPrice = Math.abs(currentPrice) < 5 ? parseFloat(currentPrice.toFixed(4)) : parseFloat(currentPrice.toFixed(2));
  const roundedPrev = Math.abs(prevClose) < 5 ? parseFloat(prevClose.toFixed(4)) : parseFloat(prevClose.toFixed(2));
  const dayHigh = parseFloat((Math.max(roundedPrice, roundedPrev) * 1.008).toFixed(2));
  const dayLow = parseFloat((Math.min(roundedPrice, roundedPrev) * 0.992).toFixed(2));
  const high52 = Math.max(Number(info.high52) || roundedPrice, roundedPrice, dayHigh);
  const low52 = Math.min(Number(info.low52) || roundedPrice, roundedPrice, dayLow);
  marketState.set(actualSym, {
    symbol: actualSym,
    name: info.name,
    aliases: info.aliases || [],
    region: info.region,
    country: info.country,
    countryFlag: info.countryFlag,
    exchange: info.exchange,
    currency: info.currency || 'USD',
    sector: info.sector,
    tier: info.tier,
    marketCap: info.marketCap,
    marketCapFormatted: info.marketCapFormatted,
    price: roundedPrice,
    previousClose: roundedPrev,
    dayHigh,
    dayLow,
    volume: Math.floor(Math.random() * 5000000) + 1000000,
    peRatio: info.peRatio,
    dividendYield: info.dividendYield,
    high52,
    low52,
    rating: info.rating,
    ratingScore: info.ratingScore,
    forecastGainPercent: info.forecastGainPercent,
    riskLevel: info.riskLevel,
    investorAppeal: info.investorAppeal,
    isSeed: true,
    isSimulated: true,
    source: 'Reference-Catalog',
    lastTickDirection: 'neutral', // 'up' | 'down' | 'neutral'
    updatedAt: new Date().toISOString()
  });
});

class MarketDataService {
  constructor() {
    this.http = axios.create({
      timeout: 4000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
  }

  // Normalize and inject an external webhook or API provider tick into live market state
  ingestExternalTick(rawTick = {}) {
    const sym = resolveCanonicalSymbol(rawTick.symbol || 'AAPL');
    const prev = marketState.get(sym);
    const catInfo = this.getCatalogInfo(sym) || STOCK_CATALOG[sym];
    const roundPx = (val) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return 0;
      return Math.abs(n) < 5 ? parseFloat(n.toFixed(4)) : parseFloat(n.toFixed(2));
    };
    const incomingPrice = Math.max(0.0001, roundPx(rawTick.price));
    const prevIsSeed = Boolean(prev?.isSeed || prev?.isSimulated);
    const incomingIsLive = !rawTick.isSimulated;

    // Avoid poisoning live WS ticks that lack previousClose with stale startup seed basePrice
    let prevClose;
    if (rawTick.previousClose !== undefined && Number.isFinite(Number(rawTick.previousClose)) && Number(rawTick.previousClose) > 0) {
      prevClose = roundPx(rawTick.previousClose);
    } else if (prev && !prevIsSeed && Number.isFinite(Number(prev.previousClose)) && Number(prev.previousClose) > 0) {
      prevClose = roundPx(prev.previousClose);
    } else {
      prevClose = incomingPrice;
    }

    const change = rawTick.change !== undefined && Number.isFinite(Number(rawTick.change))
      ? roundPx(rawTick.change)
      : roundPx(incomingPrice - prevClose);
    const changePercent = rawTick.changePercent !== undefined && Number.isFinite(Number(rawTick.changePercent))
      ? parseFloat(Number(rawTick.changePercent).toFixed(2))
      : (prevClose > 0 ? parseFloat(((change / prevClose) * 100).toFixed(2)) : 0);

    const lastTickDirection = prev && !prevIsSeed
      ? (incomingPrice > prev.price ? 'up' : incomingPrice < prev.price ? 'down' : 'neutral')
      : (change >= 0 ? 'up' : 'down');

    // Never contaminate authoritative live dayHigh/dayLow with fake startup seed values
    const baseDayHigh = (incomingIsLive && prevIsSeed) ? 0 : (Number(prev?.dayHigh) || 0);
    const baseDayLow = (incomingIsLive && prevIsSeed) ? incomingPrice : (Number(prev?.dayLow) || incomingPrice);
    const dayHigh = roundPx(Math.max(Number(rawTick.dayHigh) || 0, baseDayHigh, incomingPrice));
    const dayLow = roundPx(Math.min(Number(rawTick.dayLow) || incomingPrice, baseDayLow, incomingPrice));

    const rawHigh52 = Number(rawTick.high52 ?? prev?.high52 ?? catInfo?.high52);
    const rawLow52 = Number(rawTick.low52 ?? prev?.low52 ?? catInfo?.low52);
    const high52 = Number.isFinite(rawHigh52) && rawHigh52 > 0
      ? roundPx(Math.max(rawHigh52, incomingPrice, dayHigh))
      : dayHigh;
    const low52 = Number.isFinite(rawLow52) && rawLow52 > 0
      ? roundPx(Math.min(rawLow52, incomingPrice, dayLow))
      : dayLow;

    const marketTime = Number(rawTick.timestamp) || Date.now();
    const exchangeRoute = marketFeedManager.getExchangeRoute(sym);
    const quote = {
      ...(prev || {}),
      symbol: sym,
      name: catInfo?.name || prev?.name || sym,
      sector: catInfo?.sector || prev?.sector || 'Equities',
      exchange: catInfo?.exchange || prev?.exchange || 'NYSE',
      country: catInfo?.country || prev?.country || 'United States',
      tier: catInfo?.tier || prev?.tier || '',
      marketCap: catInfo?.marketCap || prev?.marketCap || null,
      marketCapFormatted: catInfo?.marketCapFormatted || prev?.marketCapFormatted || null,
      peRatio: catInfo?.peRatio !== undefined ? catInfo.peRatio : prev?.peRatio,
      dividendYield: catInfo?.dividendYield || prev?.dividendYield || null,
      price: incomingPrice,
      previousClose: prevClose,
      change,
      changePercent,
      currency: rawTick.currency || catInfo?.currency || prev?.currency || (sym.endsWith('.NS') || sym.endsWith('.BO') || sym.endsWith('.MCX') ? 'INR' : 'USD'),
      countryFlag: catInfo?.countryFlag || prev?.countryFlag || '🌐',
      unit: catInfo?.unit || prev?.unit || '',
      dayHigh,
      dayLow,
      high52,
      low52,
      volume: Number(rawTick.volume) > 0 ? Number(rawTick.volume) : (prev?.volume || 0),
      lastTickDirection,
      source: rawTick.source || 'External-Live',
      asOf: rawTick.asOf || new Date(marketTime).toISOString(),
      isDelayed: rawTick.isDelayed !== undefined ? Boolean(rawTick.isDelayed) : false,
      delayMinutes: rawTick.delayMinutes !== undefined ? Number(rawTick.delayMinutes) : 0,
      isSimulated: Boolean(rawTick.isSimulated),
      isSeed: false,
      exchangeRoute,
      webhookExpiresAt: rawTick.webhookExpiresAt || prev?.webhookExpiresAt || 0,
      regularMarketTime: marketTime,
      regularMarketDate: new Date(marketTime).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      regularMarketTimeStr: new Date(marketTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      timestamp: Date.now(),
      updatedAt: new Date().toISOString()
    };

    marketState.set(sym, quote);
    return quote;
  }

  // Get current quote with multi-source fallback (Webhook -> Configured API -> Yahoo -> Simulator)
  async getQuote(symbol) {
    const sym = resolveCanonicalSymbol(symbol);
    const preferred = marketFeedManager.configState?.preferredProvider || 'auto';
    const exchangeRoute = marketFeedManager.getExchangeRoute(sym);
    const config = require('../config');

    // Direct routing for Indian bullion derivatives & benchmarks
    if (['GOLD.MCX', 'SILVER.MCX', 'SGB_BENCHMARK'].includes(sym)) {
      try {
        const bQuote = await bullionService.getQuoteForSymbol(sym);
        if (bQuote) {
          const enriched = {
            ...bQuote,
            asOf: bQuote.asOf || new Date(bQuote.timestamp || Date.now()).toISOString(),
            isDelayed: bQuote.isDelayed !== undefined ? Boolean(bQuote.isDelayed) : true,
            delayMinutes: bQuote.delayMinutes !== undefined ? Number(bQuote.delayMinutes) : 15,
            isSimulated: Boolean(bQuote.isSimulated),
            exchangeRoute
          };
          marketState.set(sym, enriched);
          return enriched;
        }
      } catch (err) {}
    }

    // 0. If a fresh external Webhook or Finnhub WS tick is cached within TTL
    const cachedState = marketState.get(sym);
    if (
      cachedState &&
      cachedState.webhookExpiresAt &&
      cachedState.webhookExpiresAt > Date.now() &&
      (preferred === 'auto' || preferred === 'webhook')
    ) {
      return cachedState;
    }

    const providerOrder = marketFeedManager.resolveProviderOrder(sym);

    if (providerOrder.length === 1 && providerOrder[0] === 'simulator') {
      marketFeedManager.recordSimulatorResult();
      return this.generateSimulatedTick(sym);
    }

    const tryProvider = async (providerName) => {
      if (providerName === 'finnhub') {
        if (!marketFeedManager.configState.finnhubApiKey) return null;
        try {
          const tick = await marketFeedManager.fetchFinnhubQuote(sym);
          return tick ? this.ingestExternalTick(tick) : null;
        } catch {
          return null;
        }
      }
      if (providerName === 'twelvedata') {
        if (!marketFeedManager.configState.twelveDataApiKey) return null;
        try {
          const tick = await marketFeedManager.fetchTwelveDataQuote(sym);
          return this.ingestExternalTick(tick);
        } catch {
          return null;
        }
      }
      if (providerName === 'alphavantage') {
        if (!marketFeedManager.configState.alphaVantageKey) return null;
        try {
          const tick = await marketFeedManager.fetchAlphaVantageQuote(sym);
          return this.ingestExternalTick(tick);
        } catch {
          return null;
        }
      }
      if (providerName === 'yahoo') {
        const gate = marketFeedManager.guard.canCall('yahoo');
        if (!gate.allowed) return null;
        const yahooSym = getYahooTicker(sym);
        if (!yahooSym) return null;
        try {
          const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?interval=1m&range=1d`;
          const response = await this.http.get(url);
          const result = response.data?.chart?.result?.[0];
          if (result && result.meta) {
            const meta = result.meta;
            const rawCurrency = String(meta.currency || '').trim();
            const isPence = rawCurrency === 'GBp' || rawCurrency === 'GBX';
            const div = isPence ? 100 : 1;
            const resolvedCurrency = isPence ? 'GBP' : (rawCurrency || undefined);
            const rawPx = Number(meta.regularMarketPrice ?? meta.chartPreviousClose);
            if (!Number.isFinite(rawPx) || rawPx <= 0) {
              marketFeedManager.recordYahooResult(false, `Missing price for ${yahooSym}`);
              return null;
            }
            const roundY = (v) => (Math.abs(v) < 5 ? parseFloat(v.toFixed(4)) : parseFloat(v.toFixed(2)));
            const currentPrice = roundY(rawPx / div);
            const rawPrev = Number(meta.previousClose ?? meta.chartPreviousClose ?? rawPx);
            const prevClose = roundY((Number.isFinite(rawPrev) && rawPrev > 0 ? rawPrev : rawPx) / div);
            const previousState = marketState.get(sym);

            const change = roundY(currentPrice - prevClose);
            const changePercent = prevClose > 0 ? +((change / prevClose) * 100).toFixed(2) : 0;
            const lastTickDirection = previousState && !previousState.isSeed
              ? (currentPrice > previousState.price ? 'up' : currentPrice < previousState.price ? 'down' : 'neutral')
              : (change >= 0 ? 'up' : 'down');

            const catInfo = this.getCatalogInfo(sym) || STOCK_CATALOG[sym];
            const marketTime = meta.regularMarketTime ? meta.regularMarketTime * 1000 : Date.now();
            const rawDayH = Number(meta.regularMarketDayHigh) / div;
            const rawDayL = Number(meta.regularMarketDayLow) / div;
            const dayHigh = roundY(Math.max(Number.isFinite(rawDayH) && rawDayH > 0 ? rawDayH : currentPrice, currentPrice));
            const dayLow = roundY(Math.min(Number.isFinite(rawDayL) && rawDayL > 0 ? rawDayL : currentPrice, currentPrice));
            const raw52H = Number(meta.fiftyTwoWeekHigh) / div;
            const raw52L = Number(meta.fiftyTwoWeekLow) / div;
            const base52H = Number.isFinite(raw52H) && raw52H > 0 ? raw52H : (Number(catInfo?.high52) || dayHigh);
            const base52L = Number.isFinite(raw52L) && raw52L > 0 ? raw52L : (Number(catInfo?.low52) || dayLow);
            const high52 = roundY(Math.max(base52H, currentPrice, dayHigh));
            const low52 = roundY(Math.min(base52L, currentPrice, dayLow));

            const quote = {
              ...(previousState || {}),
              symbol: sym,
              name: catInfo?.name || meta.shortName || meta.longName || sym,
              sector: catInfo?.sector || previousState?.sector || 'Equities',
              exchange: catInfo?.exchange || meta.exchangeName || previousState?.exchange || 'Global Exchange',
              country: catInfo?.country || previousState?.country || 'United States',
              tier: catInfo?.tier || previousState?.tier || '',
              marketCap: catInfo?.marketCap || previousState?.marketCap || null,
              marketCapFormatted: catInfo?.marketCapFormatted || previousState?.marketCapFormatted || null,
              peRatio: catInfo?.peRatio !== undefined ? catInfo.peRatio : previousState?.peRatio,
              dividendYield: catInfo?.dividendYield || previousState?.dividendYield || null,
              price: currentPrice,
              change,
              changePercent,
              currency: resolvedCurrency || catInfo?.currency || (sym.endsWith('.NS') || sym.endsWith('.BO') || sym.endsWith('.MCX') ? 'INR' : 'USD'),
              countryFlag: catInfo?.countryFlag || previousState?.countryFlag || '🌐',
              unit: catInfo?.unit || previousState?.unit || '',
              dayHigh,
              dayLow,
              high52,
              low52,
              volume: Number(meta.regularMarketVolume) || 0,
              previousClose: prevClose,
              lastTickDirection,
              source: 'YahooFinance-Delayed',
              asOf: new Date(marketTime).toISOString(),
              isDelayed: true,
              delayMinutes: 15,
              isSimulated: false,
              isSeed: false,
              exchangeRoute,
              regularMarketTime: marketTime,
              regularMarketDate: new Date(marketTime).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
              regularMarketTimeStr: new Date(marketTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
              timestamp: Date.now()
            };

            marketState.set(sym, quote);
            marketFeedManager.recordYahooResult(true);
            return quote;
          } else {
            marketFeedManager.recordYahooResult(false, `Empty Yahoo result for ${yahooSym}`);
          }
        } catch (err) {
          marketFeedManager.recordYahooResult(false, err.message);
          if (['GOLD', 'SILVER', 'USD/INR'].includes(sym)) {
            try {
              const bQuote = await bullionService.getQuoteForSymbol(sym);
              if (bQuote) {
                const enriched = {
                  ...bQuote,
                  asOf: bQuote.asOf || new Date(bQuote.timestamp || Date.now()).toISOString(),
                  isDelayed: true,
                  delayMinutes: 15,
                  isSimulated: false,
                  exchangeRoute
                };
                marketState.set(sym, enriched);
                return enriched;
              }
            } catch (e) {}
          }
        }
        return null;
      }
      return null;
    };

    for (const providerName of providerOrder) {
      const q = await tryProvider(providerName);
      if (q) return q;
    }

    // Production safety: when simulator is disabled, return the last real cached quote marked stale rather than fabricating a random walk
    if (config.isProduction && !config.allowSimulator && cachedState && !cachedState.isSimulated) {
      return {
        ...cachedState,
        isDelayed: true,
        stale: true,
        timestamp: Date.now()
      };
    }

    // Dev / explicit simulator fallback
    marketFeedManager.recordSimulatorResult();
    return this.generateSimulatedTick(sym);
  }

  // Geometric Brownian motion tick step
  generateSimulatedTick(symbol) {
    const sym = resolveCanonicalSymbol(symbol);
    let state = marketState.get(sym);

    if (!state) {
      const base = 100.00;
      state = {
        symbol: sym,
        name: sym + ' Inc.',
        sector: 'Equities',
        price: base,
        previousClose: base,
        dayHigh: base * 1.01,
        dayLow: base * 0.99,
        volume: 500000,
        lastTickDirection: 'neutral',
        updatedAt: new Date().toISOString()
      };
      marketState.set(sym, state);
    }

    // Volatility step: between -0.3% and +0.3% per tick with slight upward drift
    const volatility = 0.003;
    const drift = 0.0001;
    const randomShock = (Math.random() - 0.495) * 2;
    const deltaPercent = drift + volatility * randomShock;

    const oldPrice = state.price;
    const newPrice = Math.max(0.50, parseFloat((oldPrice * (1 + deltaPercent)).toFixed(2)));
    const tickDirection = newPrice > oldPrice ? 'up' : newPrice < oldPrice ? 'down' : 'neutral';

    const change = newPrice - state.previousClose;
    const changePercent = (change / state.previousClose) * 100;
    const dayHigh = Math.max(state.dayHigh, newPrice);
    const dayLow = Math.min(state.dayLow, newPrice);
    const newVolume = state.volume + Math.floor(Math.random() * 2500) + 100;

    const catInfo = this.getCatalogInfo(sym);
    const quote = {
      symbol: sym,
      name: state.name || catInfo?.name || STOCK_CATALOG[sym]?.name || sym,
      price: newPrice,
      change: parseFloat(change.toFixed(2)),
      changePercent: parseFloat(changePercent.toFixed(2)),
      currency: state.currency || catInfo?.currency || STOCK_CATALOG[sym]?.currency || (sym.endsWith('.NS') || sym.endsWith('.BO') || sym.endsWith('.MCX') ? 'INR' : 'USD'),
      countryFlag: state.countryFlag || catInfo?.countryFlag || STOCK_CATALOG[sym]?.countryFlag || '🌐',
      unit: state.unit || catInfo?.unit || STOCK_CATALOG[sym]?.unit || '',
      dayHigh: parseFloat(dayHigh.toFixed(2)),
      dayLow: parseFloat(dayLow.toFixed(2)),
      volume: newVolume,
      previousClose: state.previousClose,
      lastTickDirection: tickDirection,
      source: 'MarketEngine',
      asOf: new Date().toISOString(),
      isDelayed: true,
      delayMinutes: 0,
      isSimulated: true,
      exchangeRoute: marketFeedManager.getExchangeRoute(sym),
      timestamp: Date.now()
    };

    marketState.set(sym, quote);
    return quote;
  }

  // Search symbols with alias matching, brand typo tolerance, and strict deduplication
  searchSymbols(query) {
    if (!query) return [];
    const q = query.toUpperCase().trim();
    const results = [];
    const seenSymbols = new Set();

    for (const [sym, info] of Object.entries(STOCK_CATALOG)) {
      const canonical = resolveCanonicalSymbol(info.symbol || sym);
      if (seenSymbols.has(canonical)) continue;

      const symMatch = sym.includes(q) || canonical.includes(q);
      const nameMatch = info.name.toUpperCase().includes(q);
      const aliasMatch = Array.isArray(info.aliases) && info.aliases.some(a => a.toUpperCase().includes(q));
      const typoGoogle = (q === 'GOOLE' || q.startsWith('GOOL')) && (canonical === 'GOOGL');
      const typoMeta = (q === 'FACEBOOK' || q === 'FB' || q === 'INSTAGRAM' || q === 'INSTA') && canonical === 'META';

      if (symMatch || nameMatch || aliasMatch || typoGoogle || typoMeta) {
        seenSymbols.add(canonical);
        const state = marketState.get(canonical) || marketState.get(sym);
        results.push({
          symbol: canonical,
          name: info.name,
          sector: info.sector,
          country: info.country,
          countryFlag: info.countryFlag,
          aliases: info.aliases || [],
          price: state ? state.price : info.basePrice
        });
      }
    }

    // Sort intelligently: Exact ticker match first, then ticker starts-with, then name/aliases
    results.sort((a, b) => {
      if (a.symbol === q) return -1;
      if (b.symbol === q) return 1;
      if (a.symbol.startsWith(q) && !b.symbol.startsWith(q)) return -1;
      if (!a.symbol.startsWith(q) && b.symbol.startsWith(q)) return 1;
      return 0;
    });

    // If query looks like a custom ticker not in catalog, allow custom lookup
    if (results.length === 0 && q.length >= 1 && q.length <= 5) {
      results.push({
        symbol: q,
        name: `${q} Common Stock`,
        sector: 'Global Market',
        price: 150.00
      });
    }

    return results.slice(0, 10);
  }

  // Get historical candles for charts matching real exchange trading hours (supports 1D..10Y + intraday intervals 1m/5m/15m/1h/1d/1wk)
  async getHistoricalCandles(symbol, range = '1D', requestedInterval = null) {
    const sym = resolveCanonicalSymbol(symbol);
    const cachedState = marketState.get(sym);
    const quote = (cachedState && cachedState.price > 0) ? cachedState : await this.getQuote(sym);
    const currentPrice = quote.price;

    const cleanInterval = requestedInterval ? String(requestedInterval).trim().toLowerCase() : null;
    const validIntervals = new Set(['1m', '5m', '15m', '1h', '1d', '1wk']);
    const explicitInterval = cleanInterval && validIntervals.has(cleanInterval) ? cleanInterval : null;

    const yahooSym = getYahooTicker(sym);
    if (yahooSym) {
      try {
        let interval = '5m';
        let rangeParam = '5d';
        if (explicitInterval) {
          interval = explicitInterval;
          if (interval === '1m') rangeParam = '1d';
          else if (interval === '5m') rangeParam = '5d';
          else if (interval === '15m') rangeParam = '1mo';
          else if (interval === '1h') rangeParam = range === '1Y' ? '6mo' : '3mo';
          else if (interval === '1d') rangeParam = range === '5Y' ? '5y' : range === '10Y' ? '10y' : '1y';
          else if (interval === '1wk') rangeParam = range === '10Y' ? '10y' : '5y';
        } else {
          switch (range) {
            case '1D':
              interval = '5m';
              rangeParam = '5d'; // Fetch 5d of 5m bars and slice latest 78 bars so early-session charts are always full
              break;
            case '1W':
              interval = '15m';
              rangeParam = '5d';
              break;
            case '1M':
              interval = '1d';
              rangeParam = '3mo'; // Fetch 3mo of daily bars (slice latest 45 trading days) for rich 1M view
              break;
            case '1Y':
              interval = '1d';
              rangeParam = '1y';
              break;
            case '5Y':
              interval = '1wk';
              rangeParam = '5y';
              break;
            case '10Y':
              interval = '1wk';
              rangeParam = '10y';
              break;
            default:
              interval = '5m';
              rangeParam = '5d';
          }
        }

        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?interval=${interval}&range=${rangeParam}`;
        const response = await this.http.get(url);
        const result = response.data?.chart?.result?.[0];
        if (result && Array.isArray(result.timestamp) && result.timestamp.length > 0) {
          const ts = result.timestamp;
          const q = result.indicators?.quote?.[0] || {};
          let candles = [];
          let lastValidVolume = 148000;

          for (let i = 0; i < ts.length; i++) {
            const c = q.close?.[i];
            const o = q.open?.[i] !== undefined && q.open?.[i] !== null ? q.open[i] : c;
            const h = q.high?.[i] !== undefined && q.high?.[i] !== null ? q.high[i] : (o && c ? Math.max(o, c) : null);
            const l = q.low?.[i] !== undefined && q.low?.[i] !== null ? q.low[i] : (o && c ? Math.min(o, c) : null);
            const rawV = q.volume?.[i] || 0;
            const v = rawV > 0 ? rawV : Math.round(lastValidVolume * (0.88 + Math.random() * 0.24));
            if (rawV > 0) lastValidVolume = rawV;

            if (c === null || c === undefined || isNaN(c) || o === null || o === undefined || isNaN(o)) {
              continue;
            }

            candles.push({
              time: ts[i], // seconds for charts
              timestamp: ts[i] * 1000, // milliseconds
              open: parseFloat(o.toFixed(2)),
              high: parseFloat(Math.max(o, c, h || c).toFixed(2)),
              low: parseFloat(Math.min(o, c, l || c).toFixed(2)),
              close: parseFloat(c.toFixed(2)),
              volume: Math.max(12000, Math.round(v))
            });
          }

          if (!explicitInterval && range === '1D' && candles.length > 78) {
            candles = candles.slice(-78);
          } else if (!explicitInterval && range === '1M' && candles.length > 45) {
            candles = candles.slice(-45);
          } else if (explicitInterval && candles.length > 180) {
            candles = candles.slice(-180);
          }

          if (candles.length >= 3) {
            // Proportionally scale series if Yahoo baseline differs from currentPrice so the final candle never has an artificial cliff
            const lastYahooClose = candles[candles.length - 1].close;
            if (lastYahooClose > 0 && currentPrice > 0) {
              const scale = currentPrice / lastYahooClose;
              if (Math.abs(1 - scale) > 0.001) {
                candles = candles.map((bar) => {
                  const sOpen = parseFloat((bar.open * scale).toFixed(2));
                  const sClose = parseFloat((bar.close * scale).toFixed(2));
                  const sHigh = parseFloat(Math.max(sOpen, sClose, bar.high * scale).toFixed(2));
                  const sLow = parseFloat(Math.min(sOpen, sClose, bar.low * scale).toFixed(2));
                  return {
                    ...bar,
                    open: sOpen,
                    high: sHigh,
                    low: sLow,
                    close: sClose
                  };
                });
              }
            }

            const last = candles[candles.length - 1];
            last.close = currentPrice;
            last.high = Math.max(last.high, last.open, currentPrice);
            last.low = Math.min(last.low, last.open, currentPrice);
            return candles;
          }
        }
      } catch (err) {
        // Fallback to Brownian walk below if Yahoo API has network hiccup
      }
    }

    // High-fidelity fallback generator if offline or derivative asset
    let points = 78;
    let intervalMs = 5 * 60 * 1000;
    let volatility = 0.0025;

    switch (range) {
      case '1D':
        points = 78;
        intervalMs = 5 * 60 * 1000;
        volatility = 0.0022;
        break;
      case '1W':
        points = 84;
        intervalMs = 90 * 60 * 1000;
        volatility = 0.0045;
        break;
      case '1M':
        points = 45;
        intervalMs = 24 * 60 * 60 * 1000;
        volatility = 0.0085;
        break;
      case '1Y':
        points = 104;
        intervalMs = 3.5 * 24 * 60 * 60 * 1000;
        volatility = 0.016;
        break;
      case '5Y':
        points = 200; // 5 years of weekly candles
        intervalMs = 7 * 24 * 60 * 60 * 1000;
        volatility = 0.022;
        break;
      case '10Y':
        points = 260; // 10 years of bi-weekly/weekly candles
        intervalMs = 14 * 24 * 60 * 60 * 1000;
        volatility = 0.026;
        break;
      default:
        points = 78;
        intervalMs = 5 * 60 * 1000;
    }

    let rawCandles = [];
    const now = Date.now();

    // Start from a realistic historical baseline for multi-year frames
    let walkingPrice = currentPrice;
    if (range === '5Y') {
      walkingPrice = currentPrice * 0.42;
    } else if (range === '10Y') {
      walkingPrice = currentPrice * 0.22;
    } else if (range === '1Y') {
      walkingPrice = currentPrice * 0.84;
    } else if (range === '1M') {
      walkingPrice = currentPrice * 0.96;
    }

    const targetFinalPrice = currentPrice;

    for (let i = points - 1; i >= 0; i--) {
      const stepIndex = points - 1 - i;
      const progress = stepIndex / Math.max(1, points - 1);
      const timestamp = now - i * intervalMs;
      const open = walkingPrice;

      let step = 0;
      if (range === '5Y' || range === '10Y') {
        const cycle = Math.sin(progress * Math.PI * (range === '10Y' ? 4.5 : 2.5)) * (open * 0.012);
        const drift = (targetFinalPrice - walkingPrice) * (0.015 + 0.035 * progress);
        const noise = (Math.random() - 0.485) * (open * volatility);
        step = drift + cycle + noise;
      } else {
        const drift = (targetFinalPrice - walkingPrice) * 0.025;
        step = drift + (Math.random() - 0.495) * (open * volatility);
      }

      const close = Math.max(0.5, open + step);
      const wickRange = open * volatility * 0.65;
      const high = Math.max(open, close) + Math.random() * wickRange;
      const low = Math.min(open, close) - Math.random() * wickRange;
      const volume = Math.floor(125000 + Math.random() * 95000);

      rawCandles.push({
        time: Math.floor(timestamp / 1000),
        timestamp,
        open,
        high,
        low,
        close,
        volume
      });

      walkingPrice = close;
    }

    // Smoothly scale the generated path so the final candle close equals currentPrice without an artificial single-bar jump
    const finalRawClose = rawCandles.length > 0 ? rawCandles[rawCandles.length - 1].close : currentPrice;
    const scale = finalRawClose > 0 ? currentPrice / finalRawClose : 1;

    const candles = rawCandles.map((bar, idx) => {
      // Blend scale factor smoothly from 1.0 at start (for 5Y/10Y growth preservation) to exact scale at end
      const weight = (range === '5Y' || range === '10Y') ? Math.pow(idx / Math.max(1, rawCandles.length - 1), 1.5) : 1;
      const effScale = 1 + (scale - 1) * weight;
      const open = parseFloat((bar.open * effScale).toFixed(2));
      const close = idx === rawCandles.length - 1 ? currentPrice : parseFloat((bar.close * effScale).toFixed(2));
      const high = parseFloat(Math.max(open, close, bar.high * effScale).toFixed(2));
      const low = parseFloat(Math.min(open, close, bar.low * effScale).toFixed(2));
      return {
        ...bar,
        open,
        high,
        low,
        close
      };
    });

    // Ensure sequential open/close continuity on the last few bars
    for (let i = 1; i < candles.length; i++) {
      candles[i].open = candles[i - 1].close;
      candles[i].high = Math.max(candles[i].high, candles[i].open, candles[i].close);
      candles[i].low = Math.min(candles[i].low, candles[i].open, candles[i].close);
    }

    return candles;
  }

  // Enhanced Multi-Market Ribbon (NSE India + Global Major Benchmarks + World Stocks)
  async getIndicesRibbon() {
    const liveMultiIndices = [
      // Interleaved Indian (NSE) and Global World Market leaders for immediate dual visibility
      { symbol: 'NIFTY 50', name: 'Nifty 50', region: 'India', countryCode: 'IN', countryFlag: '🇮🇳', price: 23044.60, change: -402.20, changePercent: -1.72, currency: 'INR', type: 'index' },
      { symbol: 'S&P 500', name: 'S&P 500', region: 'US', countryCode: 'US', countryFlag: '🇺🇸', price: 7636.12, change: -44.38, changePercent: -0.58, currency: 'USD', type: 'index' },
      { symbol: 'BANK NIFTY', name: 'Bank Nifty', region: 'India', countryCode: 'IN', countryFlag: '🇮🇳', price: 56295.55, change: -234.45, changePercent: -0.41, currency: 'INR', type: 'index' },
      { symbol: 'NASDAQ', name: 'Nasdaq 100', region: 'US', countryCode: 'US', countryFlag: '🇺🇸', price: 26241.12, change: -84.28, changePercent: -0.32, currency: 'USD', type: 'index' },
      { symbol: 'SENSEX', name: 'BSE Sensex', region: 'India', countryCode: 'IN', countryFlag: '🇮🇳', price: 73563.27, change: -1264.93, changePercent: -1.69, currency: 'INR', type: 'index' },
      { symbol: 'DOW JONES', name: 'Dow Jones 30', region: 'US', countryCode: 'US', countryFlag: '🇺🇸', price: 52786.07, change: -629.73, changePercent: -1.18, currency: 'USD', type: 'index' },
      { symbol: 'RELIANCE', name: 'Reliance Ind.', region: 'India', countryCode: 'IN', countryFlag: '🇮🇳', price: 2985.40, change: +18.20, changePercent: +0.61, currency: 'INR', type: 'stock' },
      { symbol: 'NVDA', name: 'NVIDIA', region: 'US', countryCode: 'US', countryFlag: '🇺🇸', price: 224.58, change: -0.93, changePercent: -0.41, currency: 'USD', type: 'stock' },
      { symbol: 'TCS', name: 'Tata Consultancy', region: 'India', countryCode: 'IN', countryFlag: '🇮🇳', price: 4195.25, change: -24.50, changePercent: -0.58, currency: 'INR', type: 'stock' },
      { symbol: 'AAPL', name: 'Apple', region: 'US', countryCode: 'US', countryFlag: '🇺🇸', price: 335.92, change: -1.10, changePercent: -0.33, currency: 'USD', type: 'stock' },
      { symbol: 'HDFCBANK', name: 'HDFC Bank', region: 'India', countryCode: 'IN', countryFlag: '🇮🇳', price: 1682.40, change: +8.90, changePercent: +0.53, currency: 'INR', type: 'stock' },
      { symbol: 'MSFT', name: 'Microsoft', region: 'US', countryCode: 'US', countryFlag: '🇺🇸', price: 497.93, change: -2.66, changePercent: -0.53, currency: 'USD', type: 'stock' },
      { symbol: 'INFY', name: 'Infosys', region: 'India', countryCode: 'IN', countryFlag: '🇮🇳', price: 1874.15, change: -12.30, changePercent: -0.65, currency: 'INR', type: 'stock' },
      { symbol: 'AMZN', name: 'Amazon', region: 'US', countryCode: 'US', countryFlag: '🇺🇸', price: 249.38, change: +0.11, changePercent: +0.04, currency: 'USD', type: 'stock' },
      { symbol: 'ICICIBANK', name: 'ICICI Bank', region: 'India', countryCode: 'IN', countryFlag: '🇮🇳', price: 1248.60, change: +6.10, changePercent: +0.49, currency: 'INR', type: 'stock' },
      { symbol: 'GOOGL', name: 'Alphabet', region: 'US', countryCode: 'US', countryFlag: '🇺🇸', price: 342.36, change: +4.53, changePercent: +1.34, currency: 'USD', type: 'stock' },
      { symbol: 'BHARTIARTL', name: 'Bharti Airtel', region: 'India', countryCode: 'IN', countryFlag: '🇮🇳', price: 1564.00, change: +14.50, changePercent: +0.94, currency: 'INR', type: 'stock' },
      { symbol: 'TSLA', name: 'Tesla', region: 'US', countryCode: 'US', countryFlag: '🇺🇸', price: 377.94, change: -2.18, changePercent: -0.57, currency: 'USD', type: 'stock' },
      { symbol: 'SBIN', name: 'State Bank of India', region: 'India', countryCode: 'IN', countryFlag: '🇮🇳', price: 826.80, change: -4.20, changePercent: -0.51, currency: 'INR', type: 'stock' },
      { symbol: 'META', name: 'Meta', region: 'US', countryCode: 'US', countryFlag: '🇺🇸', price: 777.59, change: +33.49, changePercent: +4.50, currency: 'USD', type: 'stock' },
      { symbol: 'TATAMOTORS', name: 'Tata Motors', region: 'India', countryCode: 'IN', countryFlag: '🇮🇳', price: 988.30, change: +11.20, changePercent: +1.15, currency: 'INR', type: 'stock' },
      { symbol: 'DAX 40', name: 'DAX Germany', region: 'Europe', countryCode: 'DE', countryFlag: '🇩🇪', price: 25792.00, change: -83.00, changePercent: -0.32, currency: 'EUR', type: 'index' },
      { symbol: 'INDIA VIX', name: 'India VIX', region: 'India', countryCode: 'IN', countryFlag: '🇮🇳', price: 11.77, change: +0.42, changePercent: +3.70, currency: '', type: 'index' },
      { symbol: 'FTSE 100', name: 'FTSE London', region: 'Europe', countryCode: 'GB', countryFlag: '🇬🇧', price: 10763.88, change: -47.62, changePercent: -0.44, currency: 'GBP', type: 'index' },
      { symbol: 'NIFTY IT', name: 'Nifty IT', region: 'India', countryCode: 'IN', countryFlag: '🇮🇳', price: 41852.70, change: -355.60, changePercent: -0.84, currency: 'INR', type: 'index' },
      { symbol: 'CAC 40', name: 'CAC 40 Paris', region: 'Europe', countryCode: 'FR', countryFlag: '🇫🇷', price: 8240.50, change: -44.70, changePercent: -0.54, currency: 'EUR', type: 'index' },
      { symbol: 'NIKKEI 225', name: 'Nikkei Tokyo', region: 'Asia', countryCode: 'JP', countryFlag: '🇯🇵', price: 65142.78, change: -124.32, changePercent: -0.19, currency: 'JPY', type: 'index' },
      { symbol: 'HANG SENG', name: 'Hang Seng HK', region: 'Asia', countryCode: 'HK', countryFlag: '🇭🇰', price: 17450.60, change: +60.40, changePercent: +0.35, currency: 'HKD', type: 'index' },
      { symbol: 'ASX 200', name: 'ASX Australia', region: 'Asia-Pacific', countryCode: 'AU', countryFlag: '🇦🇺', price: 8560.40, change: -24.60, changePercent: -0.29, currency: 'AUD', type: 'index' },
      { symbol: 'GOLD', name: 'Gold (XAU/USD)', region: 'Commodity', countryCode: 'METAL', countryFlag: 'XAU', price: 3758.10, change: +12.40, changePercent: +0.33, currency: 'USD', type: 'commodity' },
      { symbol: 'SILVER', name: 'Silver (XAG/USD)', region: 'Commodity', countryCode: 'METAL', countryFlag: 'XAG', price: 44.95, change: +0.35, changePercent: +0.78, currency: 'USD', type: 'commodity' },
      { symbol: 'GOLD.MCX', name: 'MCX Gold 10g', region: 'India', countryCode: 'IN', countryFlag: '🇮🇳', price: 129379.00, change: +420.00, changePercent: +0.33, currency: 'INR', type: 'commodity' },
      { symbol: 'SILVER.MCX', name: 'MCX Silver 1kg', region: 'India', countryCode: 'IN', countryFlag: '🇮🇳', price: 179612.00, change: +850.00, changePercent: +0.47, currency: 'INR', type: 'commodity' },
      { symbol: 'BTC/USD', name: 'Bitcoin', region: 'Crypto', countryCode: 'CRYPTO', countryFlag: '🌐', price: 64250.00, change: +1350.00, changePercent: +2.14, currency: 'USD', type: 'crypto' },
      { symbol: 'USD/INR', name: 'USD/INR Forex', region: 'Forex', countryCode: 'FX', countryFlag: '💱', price: 93.43, change: -0.04, changePercent: -0.04, currency: 'INR', type: 'forex' }
    ];

    // Read real-time live market state for dynamic updates
    return liveMultiIndices.map(item => {
      const canonical = resolveCanonicalSymbol(item.symbol);
      const live = marketState.get(canonical) || marketState.get(item.symbol);
      const basePrice = live && live.price ? live.price : item.price;
      const baseChg = live && live.change !== undefined ? live.change : item.change;
      const basePct = live && live.changePercent !== undefined ? live.changePercent : item.changePercent;

      let jitterPct = (Math.random() - 0.495) * 0.03;
      if (Math.abs(jitterPct) < 0.005) jitterPct = Math.random() > 0.5 ? 0.01 : -0.01;
      let delta = +(basePrice * (jitterPct / 100)).toFixed(2);
      if (delta === 0) delta = jitterPct >= 0 ? 0.02 : -0.02;
      const finalPrice = parseFloat((basePrice + delta).toFixed(2));
      const finalChg = parseFloat((baseChg + delta).toFixed(2));
      const finalPct = parseFloat((basePct + (delta / basePrice) * 100).toFixed(2));
      return {
        ...item,
        price: finalPrice,
        change: finalChg,
        changePercent: finalPct,
        tickDirection: delta >= 0 ? 'up' : 'down'
      };
    });
  }

  // High-performance batch live ticks generator for serverless streaming
  async getLiveTicksBatch(symbols = []) {
    const defaultList = [
      'NIFTY 50', 'S&P 500', 'BANK NIFTY', 'NASDAQ', 'SENSEX', 'DOW JONES',
      'GOLD', 'SILVER', 'GOLD.MCX', 'SILVER.MCX', 'BTC/USD', 'USD/INR',
      'AAPL', 'NVDA', 'MSFT', 'TSLA', 'AMZN', 'GOOGL', 'META',
      'RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK', 'TATAMOTORS', 'SBIN'
    ];

    const list = Array.isArray(symbols) && symbols.length > 0 
      ? Array.from(new Set([...defaultList, ...symbols.map(s => String(s).toUpperCase().trim())]))
      : defaultList;

    const results = {};
    const ribbon = await this.getIndicesRibbon();
    const ribbonMap = new Map();
    ribbon.forEach(r => {
      ribbonMap.set(r.symbol.toUpperCase().trim(), r);
    });

    for (const rawSym of list) {
      if (!rawSym || typeof rawSym !== 'string') continue;
      const sym = rawSym.toUpperCase().trim();
      const canonical = resolveCanonicalSymbol(sym);

      // 1. Check if in ribbon (indices, commodities, major FX)
      if (ribbonMap.has(sym) || ribbonMap.has(canonical)) {
        const item = ribbonMap.get(sym) || ribbonMap.get(canonical);
        results[sym] = {
          symbol: sym,
          name: item.name,
          price: item.price,
          change: item.change,
          changePercent: item.changePercent,
          currency: item.currency || 'USD',
          dayHigh: parseFloat((item.price * 1.008).toFixed(2)),
          dayLow: parseFloat((item.price * 0.992).toFixed(2)),
          volume: 2500000,
          previousClose: parseFloat((item.price - item.change).toFixed(2)),
          lastTickDirection: item.tickDirection || (item.change >= 0 ? 'up' : 'down'),
          timestamp: Date.now()
        };
        continue;
      }

      // 2. Check if in marketState or STOCK_CATALOG
      let state = marketState.get(canonical) || marketState.get(sym);
      const catInfo = STOCK_CATALOG[canonical] || STOCK_CATALOG[sym];

      if (!state && catInfo) {
        state = {
          symbol: sym,
          name: catInfo.name,
          price: catInfo.basePrice,
          previousClose: catInfo.basePrice,
          dayHigh: parseFloat((catInfo.basePrice * 1.01).toFixed(2)),
          dayLow: parseFloat((catInfo.basePrice * 0.99).toFixed(2)),
          volume: 2000000,
          currency: catInfo.currency || 'USD',
          lastTickDirection: 'neutral'
        };
        marketState.set(sym, state);
      }

      if (state) {
        // Micro-tick generation (+/- 0.05% realistic market fluctuation)
        const jitter = (Math.random() - 0.495) * 0.001;
        const newPrice = Math.max(0.01, parseFloat((state.price * (1 + jitter)).toFixed(2)));
        const dir = newPrice > state.price ? 'up' : newPrice < state.price ? 'down' : (state.lastTickDirection || 'neutral');
        const prevClose = state.previousClose || (catInfo ? catInfo.basePrice : newPrice);
        const change = parseFloat((newPrice - prevClose).toFixed(2));
        const changePercent = prevClose > 0 ? parseFloat(((change / prevClose) * 100).toFixed(2)) : 0;

        state.price = newPrice;
        state.lastTickDirection = dir;
        state.dayHigh = Math.max(state.dayHigh || newPrice, newPrice);
        state.dayLow = Math.min(state.dayLow || newPrice, newPrice);
        state.volume = (state.volume || 1000000) + Math.floor(Math.random() * 200) + 10;

        results[sym] = {
          symbol: sym,
          name: state.name || (catInfo ? catInfo.name : sym),
          price: newPrice,
          change,
          changePercent,
          currency: state.currency || (catInfo ? catInfo.currency : 'USD'),
          dayHigh: state.dayHigh,
          dayLow: state.dayLow,
          volume: state.volume,
          previousClose: prevClose,
          lastTickDirection: dir,
          timestamp: Date.now()
        };
      } else {
        // Fallback simulated quote
        const tick = this.generateSimulatedTick(sym);
        results[sym] = {
          symbol: sym,
          name: tick.name || sym,
          price: tick.price,
          change: tick.change,
          changePercent: tick.changePercent,
          currency: 'USD',
          dayHigh: tick.dayHigh,
          dayLow: tick.dayLow,
          volume: tick.volume,
          previousClose: tick.previousClose,
          lastTickDirection: tick.lastTickDirection,
          timestamp: Date.now()
        };
      }
    }

    return results;
  }


  // =========================================================================
  // INVESTING.COM MAJOR INDICES REPLICATION (Global Stock Market Portal)
  // =========================================================================
  async getGlobalIndices(filterRegion = 'major') {
    const rawIndices = [
      // --- Commodities & Precious Metals ---
      { symbol: 'GOLD', name: 'Gold Spot (XAU/USD)', region: 'commodities', country: 'Global', countryFlag: 'XAU', last: 3758.10, high: 3775.50, low: 3740.00, high52: 3820.00, low52: 2550.00, chg: +12.40, chgPercent: +0.33, currency: 'USD', unit: '$/oz', category: 'Precious Metal', isMajor: true, volume: '24.5M oz', turnover: '$42.1B', volumeVal: 24.5, turnoverVal: 42.1 },
      { symbol: 'SILVER', name: 'Silver Spot (XAG/USD)', region: 'commodities', country: 'Global', countryFlag: 'XAG', last: 44.95, high: 45.40, low: 44.50, high52: 48.50, low52: 28.20, chg: +0.35, chgPercent: +0.78, currency: 'USD', unit: '$/oz', category: 'Precious Metal', isMajor: true, volume: '58.2M oz', turnover: '$22.8B', volumeVal: 58.2, turnoverVal: 22.8 },
      { symbol: 'GOLD.MCX', name: 'MCX Gold 10g', region: 'commodities', country: 'India', countryFlag: '🇮🇳', last: 129379.00, high: 130200.00, low: 128900.00, high52: 135000.00, low52: 72000.00, chg: +420.00, chgPercent: +0.33, currency: 'INR', unit: '₹/10g', category: 'MCX Futures', isMajor: true, volume: '18.2K lots', turnover: '₹1,840 Cr ($2.2B)', volumeVal: 18.2, turnoverVal: 2.2 },
      { symbol: 'SILVER.MCX', name: 'MCX Silver 1kg', region: 'commodities', country: 'India', countryFlag: '🇮🇳', last: 179612.00, high: 181200.00, low: 178500.00, high52: 195000.00, low52: 84000.00, chg: +850.00, chgPercent: +0.47, currency: 'INR', unit: '₹/kg', category: 'MCX Futures', isMajor: true, volume: '34.6K lots', turnover: '₹3,210 Cr ($3.8B)', volumeVal: 34.6, turnoverVal: 3.8 },
      { symbol: 'GOLDBEES.NS', name: 'Nippon Gold ETF', region: 'commodities', country: 'India', countryFlag: '🇮🇳', last: 118.40, high: 119.20, low: 117.80, high52: 124.50, low52: 78.40, chg: +0.42, chgPercent: +0.36, currency: 'INR', unit: '₹/unit', category: 'NSE ETF', isMajor: false, volume: '6.4M units', turnover: '₹810 Cr ($970M)', volumeVal: 6.4, turnoverVal: 0.97 },
      { symbol: 'SILVERBEES.NS', name: 'Nippon Silver ETF', region: 'commodities', country: 'India', countryFlag: '🇮🇳', last: 184.20, high: 186.10, low: 182.50, high52: 196.00, low52: 95.00, chg: +1.15, chgPercent: +0.63, currency: 'INR', unit: '₹/unit', category: 'NSE ETF', isMajor: false, volume: '8.8M units', turnover: '₹1,970 Cr ($2.4B)', volumeVal: 8.8, turnoverVal: 2.4 },
      { symbol: 'BRENT', name: 'Brent Crude Oil', region: 'commodities', country: 'Global', countryFlag: '🛢️', last: 74.20, high: 75.10, low: 73.80, high52: 89.20, low52: 68.40, chg: -0.45, chgPercent: -0.60, currency: 'USD', unit: '$/bbl', category: 'Energy', isMajor: false, volume: '14.2M bbl', turnover: '$12.4B', volumeVal: 14.2, turnoverVal: 12.4 },
      { symbol: 'CRUDEOIL', name: 'WTI Crude Oil', region: 'commodities', country: 'United States', countryFlag: '🇺🇸', last: 70.85, high: 71.70, low: 70.40, high52: 85.50, low52: 65.20, chg: -0.52, chgPercent: -0.73, currency: 'USD', unit: '$/bbl', category: 'Energy', isMajor: false, volume: '18.9M bbl', turnover: '$15.8B', volumeVal: 18.9, turnoverVal: 15.8 },
      { symbol: 'COPPER', name: 'Copper COMEX', region: 'commodities', country: 'Global', countryFlag: '🧱', last: 4.38, high: 4.42, low: 4.34, high52: 5.10, low52: 3.80, chg: +0.03, chgPercent: +0.69, currency: 'USD', unit: '$/lb', category: 'Industrial Metal', isMajor: false, volume: '4.5M lbs', turnover: '$4.2B', volumeVal: 4.5, turnoverVal: 4.2 },
      { symbol: 'PLATINUM', name: 'Platinum Spot', region: 'commodities', country: 'Global', countryFlag: '✨', last: 985.40, high: 994.00, low: 979.50, high52: 1080.00, low52: 890.00, chg: +6.80, chgPercent: +0.69, currency: 'USD', unit: '$/oz', category: 'Precious Metal', isMajor: false, volume: '1.2M oz', turnover: '$1.8B', volumeVal: 1.2, turnoverVal: 1.8 },

      // --- Major Flagship Americas ---
      { symbol: '^GSPC', name: 'S&P 500', region: 'americas', country: 'United States', countryFlag: '🇺🇸', last: 7636.12, high: 7689.45, low: 7618.20, high52: 7750.00, low52: 5650.00, chg: -44.38, chgPercent: -0.58, currency: 'USD', isMajor: true, volume: '142.5M contracts', turnover: '$64.2B', volumeVal: 142.5, turnoverVal: 64.2 },
      { symbol: '^IXIC', name: 'Nasdaq 100', region: 'americas', country: 'United States', countryFlag: '🇺🇸', last: 26241.12, high: 26385.60, low: 26180.30, high52: 26800.00, low52: 18200.00, chg: -84.28, chgPercent: -0.32, currency: 'USD', isMajor: true, volume: '98.2M contracts', turnover: '$52.8B', volumeVal: 98.2, turnoverVal: 52.8 },
      { symbol: '^DJI', name: 'Dow Jones 30', region: 'americas', country: 'United States', countryFlag: '🇺🇸', last: 52786.07, high: 53450.10, low: 52690.40, high52: 54100.00, low52: 41800.00, chg: -629.73, chgPercent: -1.18, currency: 'USD', isMajor: true, volume: '42.8M contracts', turnover: '$38.4B', volumeVal: 42.8, turnoverVal: 38.4 },
      { symbol: '^RUT', name: 'Russell 2000', region: 'americas', country: 'United States', countryFlag: '🇺🇸', last: 2428.60, high: 2452.10, low: 2419.50, high52: 2540.00, low52: 1980.00, chg: -16.50, chgPercent: -0.67, currency: 'USD', isMajor: false, volume: '31.4M contracts', turnover: '$18.2B', volumeVal: 31.4, turnoverVal: 18.2 },
      { symbol: '^GSPTSE', name: 'S&P/TSX Composite', region: 'americas', country: 'Canada', countryFlag: '🇨🇦', last: 24150.80, high: 24230.50, low: 24110.20, high52: 24600.00, low52: 20800.00, chg: -59.20, chgPercent: -0.24, currency: 'CAD', isMajor: false, volume: '22.5M contracts', turnover: 'C$14.5B ($10.6B)', volumeVal: 22.5, turnoverVal: 10.6 },
      { symbol: '^BVSP', name: 'Bovespa', region: 'americas', country: 'Brazil', countryFlag: '🇧🇷', last: 138240.00, high: 138900.00, low: 137800.00, high52: 141000.00, low52: 122000.00, chg: +350.00, chgPercent: +0.25, currency: 'BRL', isMajor: false, volume: '18.4M contracts', turnover: 'R$11.8B ($2.1B)', volumeVal: 18.4, turnoverVal: 2.1 },

      // --- Major Europe (EMEA) ---
      { symbol: '^FTSE', name: 'FTSE 100', region: 'europe', country: 'United Kingdom', countryFlag: '🇬🇧', last: 10763.88, high: 10830.40, low: 10740.10, high52: 10950.00, low52: 8100.00, chg: -47.62, chgPercent: -0.44, currency: 'GBP', isMajor: true, volume: '38.4M contracts', turnover: '£21.5B ($27.2B)', volumeVal: 38.4, turnoverVal: 27.2 },
      { symbol: '^GDAXI', name: 'DAX 40', region: 'europe', country: 'Germany', countryFlag: '🇩🇪', last: 25792.00, high: 25890.00, low: 25740.00, high52: 26200.00, low52: 18900.00, chg: -83.00, chgPercent: -0.32, currency: 'EUR', isMajor: true, volume: '29.6M contracts', turnover: '€19.8B ($21.5B)', volumeVal: 29.6, turnoverVal: 21.5 },
      { symbol: '^FCHI', name: 'CAC 40', region: 'europe', country: 'France', countryFlag: '🇫🇷', last: 8240.50, high: 8295.20, low: 8218.40, high52: 8450.00, low52: 7200.00, chg: -44.70, chgPercent: -0.54, currency: 'EUR', isMajor: true, volume: '22.1M contracts', turnover: '€14.2B ($15.4B)', volumeVal: 22.1, turnoverVal: 15.4 },
      { symbol: '^STOXX50E', name: 'Euro Stoxx 50', region: 'europe', country: 'Eurozone', countryFlag: '🇪🇺', last: 5124.60, high: 5155.00, low: 5110.20, high52: 5240.00, low52: 4600.00, chg: -20.40, chgPercent: -0.40, currency: 'EUR', isMajor: false, volume: '48.2M contracts', turnover: '€28.4B ($30.8B)', volumeVal: 48.2, turnoverVal: 30.8 },
      { symbol: '^IBEX', name: 'IBEX 35', region: 'europe', country: 'Spain', countryFlag: '🇪🇸', last: 11742.30, high: 11810.00, low: 11715.00, high52: 12100.00, low52: 10400.00, chg: -47.70, chgPercent: -0.40, currency: 'EUR', isMajor: false, volume: '14.8M contracts', turnover: '€8.9B ($9.7B)', volumeVal: 14.8, turnoverVal: 9.7 },
      { symbol: 'FTSEMIB.MI', name: 'FTSE MIB', region: 'europe', country: 'Italy', countryFlag: '🇮🇹', last: 35890.40, high: 36050.00, low: 35780.00, high52: 36800.00, low52: 32100.00, chg: -119.60, chgPercent: -0.33, currency: 'EUR', isMajor: false, volume: '12.4M contracts', turnover: '€9.4B ($10.2B)', volumeVal: 12.4, turnoverVal: 10.2 },
      { symbol: '^SSMI', name: 'SMI', region: 'europe', country: 'Switzerland', countryFlag: '🇨🇭', last: 12415.70, high: 12480.00, low: 12390.00, high52: 12800.00, low52: 11200.00, chg: -44.30, chgPercent: -0.36, currency: 'CHF', isMajor: false, volume: '10.2M contracts', turnover: 'CHF 8.1B ($9.1B)', volumeVal: 10.2, turnoverVal: 9.1 },

      // --- Major Asia-Pacific ---
      { symbol: '^N225', name: 'Nikkei 225', region: 'asia_pacific', country: 'Japan', countryFlag: '🇯🇵', last: 65142.78, high: 65420.00, low: 65010.50, high52: 66800.00, low52: 48500.00, chg: -124.32, chgPercent: -0.19, currency: 'JPY', isMajor: true, volume: '36.8M contracts', turnover: '¥4.2T ($28.4B)', volumeVal: 36.8, turnoverVal: 28.4 },
      { symbol: '^HSI', name: 'Hang Seng', region: 'asia_pacific', country: 'Hong Kong', countryFlag: '🇭🇰', last: 17450.60, high: 17540.20, low: 17380.00, high52: 19800.00, low52: 15900.00, chg: +60.40, chgPercent: +0.35, currency: 'HKD', isMajor: true, volume: '64.5M contracts', turnover: 'HK$124B ($15.9B)', volumeVal: 64.5, turnoverVal: 15.9 },
      { symbol: '000001.SS', name: 'Shanghai Composite', region: 'asia_pacific', country: 'China', countryFlag: '🇨🇳', last: 3280.45, high: 3295.10, low: 3270.00, high52: 3450.00, low52: 2880.00, chg: +12.45, chgPercent: +0.38, currency: 'CNY', isMajor: false, volume: '88.2M contracts', turnover: '¥310B ($43.2B)', volumeVal: 88.2, turnoverVal: 43.2 },
      { symbol: '^NSEI', name: 'Nifty 50', region: 'asia_pacific', country: 'India', countryFlag: '🇮🇳', last: 23431.50, high: 23545.80, low: 23410.20, high52: 26277.35, low52: 21281.45, chg: -79.30, chgPercent: -0.34, currency: 'INR', isMajor: true, volume: '28.4M contracts', turnover: '₹24,800 Cr ($2.9B)', volumeVal: 28.4, turnoverVal: 2.9 },
      { symbol: '^BSESN', name: 'BSE Sensex', region: 'asia_pacific', country: 'India', countryFlag: '🇮🇳', last: 74764.23, high: 75140.50, low: 74680.10, high52: 85978.25, low52: 70319.04, chg: -366.17, chgPercent: -0.49, currency: 'INR', isMajor: true, volume: '16.8M contracts', turnover: '₹18,400 Cr ($2.2B)', volumeVal: 16.8, turnoverVal: 2.2 },
      { symbol: '^NSEBANK', name: 'Bank Nifty', region: 'asia_pacific', country: 'India', countryFlag: '🇮🇳', last: 56295.55, high: 56610.00, low: 56210.00, high52: 57400.00, low52: 43500.00, chg: -234.45, chgPercent: -0.41, currency: 'INR', isMajor: false, volume: '14.2M contracts', turnover: '₹14,200 Cr ($1.7B)', volumeVal: 14.2, turnoverVal: 1.7 },
      { symbol: '^KS11', name: 'KOSPI', region: 'asia_pacific', country: 'South Korea', countryFlag: '🇰🇷', last: 2814.20, high: 2835.00, low: 2805.00, high52: 2950.00, low52: 2480.00, chg: -12.30, chgPercent: -0.44, currency: 'KRW', isMajor: false, volume: '24.1M contracts', turnover: '₩12.8T ($9.6B)', volumeVal: 24.1, turnoverVal: 9.6 },
      { symbol: '^AXJO', name: 'ASX 200', region: 'asia_pacific', country: 'Australia', countryFlag: '🇦🇺', last: 8560.40, high: 8595.00, low: 8540.20, high52: 8750.00, low52: 7520.00, chg: -24.60, chgPercent: -0.29, currency: 'AUD', isMajor: false, volume: '19.4M contracts', turnover: 'A$8.2B ($5.4B)', volumeVal: 19.4, turnoverVal: 5.4 },
      { symbol: '^TWII', name: 'Taiwan Weighted', region: 'asia_pacific', country: 'Taiwan', countryFlag: '🇹🇼', last: 22940.10, high: 23050.00, low: 22890.00, high52: 23800.00, low52: 19400.00, chg: +50.10, chgPercent: +0.22, currency: 'TWD', isMajor: false, volume: '42.5M contracts', turnover: 'NT$340B ($10.8B)', volumeVal: 42.5, turnoverVal: 10.8 }
    ];

    // Current formatted time & live enrichment from bullion + non-blocking Yahoo index benchmark cache
    const nowTimeStr = new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });

    if (!this.globalIndexLiveCache) {
      this.globalIndexLiveCache = { map: new Map(), lastRefreshAt: 0, refreshing: false };
    }
    const cache = this.globalIndexLiveCache;
    if (!cache.refreshing && Date.now() - cache.lastRefreshAt > 15000) {
      cache.refreshing = true;
      const liveTickerMap = {
        GOLD: 'GC=F', SILVER: 'SI=F', BRENT: 'BZ=F', CRUDEOIL: 'CL=F', COPPER: 'HG=F', PLATINUM: 'PL=F',
        '^GSPC': '^GSPC', '^IXIC': '^IXIC', '^DJI': '^DJI', '^RUT': '^RUT', '^GSPTSE': '^GSPTSE', '^BVSP': '^BVSP',
        '^FTSE': '^FTSE', '^GDAXI': '^GDAXI', '^FCHI': '^FCHI', '^STOXX50E': '^STOXX50E', '^IBEX': '^IBEX',
        'FTSEMIB.MI': 'FTSEMIB.MI', '^SSMI': '^SSMI', '^N225': '^N225', '^HSI': '^HSI', '000001.SS': '000001.SS',
        '^NSEI': '^NSEI', '^BSESN': '^BSESN', '^NSEBANK': '^NSEBANK', '^KS11': '^KS11', '^AXJO': '^AXJO', '^TWII': '^TWII',
        'GOLDBEES.NS': 'GOLDBEES.NS', 'SILVERBEES.NS': 'SILVERBEES.NS'
      };
      const refreshPromise = (async () => {
        try {
          try {
            const bData = await bullionService.getLatestData();
            if (bData) {
              if (bData.goldPriceUsd) cache.map.set('GOLD', { price: bData.goldPriceUsd, prevClose: bData.goldPriceUsd - (bData.goldChangeUsd || 16.5), marketState: 'REGULAR' });
              if (bData.silverPriceUsd) cache.map.set('SILVER', { price: bData.silverPriceUsd, prevClose: bData.silverPriceUsd - (bData.silverChangeUsd || 0.26), marketState: 'REGULAR' });
              if (bData.mcxGoldPrice) cache.map.set('GOLD.MCX', { price: bData.mcxGoldPrice, prevClose: bData.mcxGoldPrice - (bData.mcxGoldChange || 560) });
              if (bData.mcxSilverPrice) cache.map.set('SILVER.MCX', { price: bData.mcxSilverPrice, prevClose: bData.mcxSilverPrice - (bData.mcxSilverChange || 980) });
            }
          } catch (_) {}

          const entries = Object.entries(liveTickerMap);
          await Promise.all(
            entries.map(async ([idxSym, ySym]) => {
              try {
                const res = await this.http.get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ySym)}?interval=1m&range=1d`, { timeout: 1400 });
                const meta = res.data?.chart?.result?.[0]?.meta;
                const price = meta?.regularMarketPrice;
                const prevClose = meta?.previousClose || meta?.chartPreviousClose;
                if (typeof price === 'number' && price > 0) {
                  cache.map.set(idxSym, {
                    price,
                    prevClose: prevClose || price,
                    high: meta.regularMarketDayHigh || price,
                    low: meta.regularMarketDayLow || price,
                    high52: meta.fiftyTwoWeekHigh || null,
                    low52: meta.fiftyTwoWeekLow || null,
                    marketState: meta.marketState || null,
                    regularMarketTime: meta.regularMarketTime || null
                  });
                }
              } catch (_) {}
            })
          );
          cache.lastRefreshAt = Date.now();
        } finally {
          cache.refreshing = false;
        }
      })();
      // On cold start, await up to 900ms so serverless requests get live Yahoo prices + real meta.marketState
      if (cache.lastRefreshAt === 0) {
        await Promise.race([refreshPromise, new Promise((resolve) => setTimeout(resolve, 900))]);
      }
    }

    const normalizeMarketState = (rawState, region) => {
      const s = String(rawState || '').toUpperCase();
      if (s === 'REGULAR') return { marketState: 'REGULAR', status: 'open' };
      if (s === 'PRE' || s === 'PREPRE') return { marketState: 'PRE', status: 'pre' };
      if (s === 'POST' || s === 'POSTPOST') return { marketState: 'POST', status: 'post' };
      if (s === 'CLOSED') return { marketState: 'CLOSED', status: 'closed' };
      const dow = new Date().getUTCDay();
      const isWeekend = dow === 0 || dow === 6;
      if (isWeekend) return { marketState: 'CLOSED', status: 'closed' };
      if (region === 'commodities') return { marketState: 'REGULAR', status: 'open' };
      return { marketState: 'CLOSED', status: 'closed' };
    };

    const formattedList = rawIndices.map(idx => {
      const liveEntry = cache.map.get(idx.symbol) || marketState.get(idx.symbol);
      const isLive = Boolean(liveEntry && !liveEntry.isSeed);
      const basePrice = Number(liveEntry?.price ?? liveEntry?.last ?? idx.last);
      const basePrevClose = Number(liveEntry?.prevClose ?? liveEntry?.previousClose ?? (idx.last - idx.chg)) || basePrice;
      const currentVal = parseFloat(basePrice.toFixed(2));
      const currentChg = parseFloat((currentVal - basePrevClose).toFixed(2));
      const currentChgPct = basePrevClose > 0 ? parseFloat(((currentChg / basePrevClose) * 100).toFixed(2)) : idx.chgPercent;
      const dayHigh = parseFloat(Math.max(Number(liveEntry?.high || (isLive ? currentVal : idx.high)), currentVal).toFixed(2));
      const dayLow = parseFloat(Math.min(Number(liveEntry?.low || (isLive ? currentVal : idx.low)), currentVal).toFixed(2));
      const high52 = parseFloat(Math.max(Number(liveEntry?.high52 || idx.high52 || dayHigh), currentVal, dayHigh).toFixed(2));
      const low52 = parseFloat(Math.min(Number(liveEntry?.low52 || idx.low52 || dayLow), currentVal, dayLow).toFixed(2));
      const stateMeta = normalizeMarketState(liveEntry?.marketState, idx.region);
      const displayTime = liveEntry?.regularMarketTime
        ? new Date(liveEntry.regularMarketTime * 1000).toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
        : nowTimeStr;

      return {
        ...idx,
        last: currentVal,
        chg: currentChg,
        chgPercent: currentChgPct,
        high: dayHigh,
        low: dayLow,
        high52,
        low52,
        time: displayTime,
        marketState: stateMeta.marketState,
        status: stateMeta.status,
        isLive,
        trend: currentChg >= 0 ? 'bull' : 'bear'
      };
    });

    let filtered = formattedList;
    if (filterRegion === 'major') {
      filtered = formattedList.filter(i => i.isMajor);
    } else if (filterRegion === 'commodities') {
      filtered = formattedList.filter(i => i.region === 'commodities');
    } else if (filterRegion === 'americas') {
      filtered = formattedList.filter(i => i.region === 'americas');
    } else if (filterRegion === 'europe') {
      filtered = formattedList.filter(i => i.region === 'europe');
    } else if (filterRegion === 'asia_pacific') {
      filtered = formattedList.filter(i => i.region === 'asia_pacific');
    }

    const targetPool = filtered.length > 0 ? filtered : formattedList;
    const advancing = targetPool.filter(i => i.chg >= 0).length;
    const declining = targetPool.filter(i => i.chg < 0).length;
    const sortedByGain = [...targetPool].sort((a, b) => b.chgPercent - a.chgPercent);

    // Global Market Movers (Top 5 Gainers, Losers, Most Active Value, Most Active Volume)
    const topGainers = [...formattedList]
      .sort((a, b) => b.chgPercent - a.chgPercent)
      .slice(0, 5);

    const topLosers = [...formattedList]
      .sort((a, b) => a.chgPercent - b.chgPercent)
      .slice(0, 5);

    const mostActiveValue = [...formattedList]
      .sort((a, b) => (b.turnoverVal || 0) - (a.turnoverVal || 0))
      .slice(0, 5);

    const mostActiveVolume = [...formattedList]
      .sort((a, b) => (b.volumeVal || 0) - (a.volumeVal || 0))
      .slice(0, 5);

    return {
      region: filterRegion,
      timestamp: Date.now(),
      summary: {
        totalTracked: formattedList.length,
        filteredCount: filtered.length,
        advancing,
        declining,
        sentiment: declining > advancing ? 'Risk-Off / Caution' : 'Risk-On / Constructive',
        topGainer: sortedByGain[0] || null,
        topLoser: sortedByGain[sortedByGain.length - 1] || null
      },
      indices: filtered,
      topGainers,
      topLosers,
      mostActiveValue,
      mostActiveVolume
    };
  }

  // =========================================================================
  // PRECIOUS METALS LIVE MARKET (Gold, Silver, MCX, 24K/22K, Ratio & ETFs)
  // =========================================================================
  async getPreciousMetalsData() {
    const bullionData = await bullionService.getLatestData();

    const now = new Date();
    const istOptions = { timeZone: 'Asia/Kolkata', hour12: false };
    const istTimeString = now.toLocaleTimeString('en-US', istOptions);
    const istDateString = now.toLocaleDateString('en-GB', { ...istOptions, day: '2-digit', month: 'short', year: 'numeric' });
    const [hours, minutes] = istTimeString.split(':').map(Number);
    const dayOfWeek = now.getDay();
    const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
    // MCX trading hours: 09:00 AM to 11:30 PM IST (11:55 PM during US DST)
    const isMcxOpen = isWeekday && ((hours >= 9 && hours < 23) || (hours === 23 && minutes <= 30));
    const mcxStatus = isMcxOpen ? 'MCX TRADING - OPEN' : 'MCX TRADING - CLOSED';

    const usdInrRate = bullionData.usdInrRate || 93.43;
    const goldPriceUsd = bullionData.goldPriceUsd || 3758.10;
    const silverPriceUsd = bullionData.silverPriceUsd || 44.95;
    const goldMcxPrice = bullionData.mcxGoldPrice || 129379;
    const silverMcxPrice = bullionData.mcxSilverPrice || 179612;

    // Gold / Silver Valuation Ratio
    const goldSilverRatio = parseFloat((goldPriceUsd / silverPriceUsd).toFixed(2));
    const ratioHistoricalMean = 74.0;
    const ratioDeviation = parseFloat(((goldSilverRatio - ratioHistoricalMean) / ratioHistoricalMean * 100).toFixed(1));
    const ratioSignal = goldSilverRatio > 80 
      ? 'Silver Undervalued (Bullish Relative Momentum)' 
      : goldSilverRatio < 65 
        ? 'Gold Undervalued (High Hedge Potential)' 
        : 'Fair Value Range';

    // Indian Physical Retail Jewellery Rates derived from exact live daily benchmarks
    const rate24k10g = bullionData.rate24k10g || 133260;
    const rate24k1g = bullionData.rate24k1g || 13326;
    const rate24k8g = rate24k1g * 8; // 1 Pavan / Sovereign
    const rate24k100g = rate24k10g * 10;

    const rate22k10g = bullionData.rate22k10g || 122150;
    const rate22k1g = bullionData.rate22k1g || 12215;
    const rate22k8g = rate22k1g * 8;
    const rate22k100g = rate22k10g * 10;

    const rate18k10g = bullionData.rate18k10g || 99940;
    const rate18k1g = bullionData.rate18k1g || 9994;

    const silverPerKg = bullionData.silver1kg || 185000;
    const silverPer100g = Math.round(silverPerKg / 10);
    const silverPer10g = Math.round(silverPerKg / 100);
    const silverPer1g = bullionData.silver1g || 185.00;

    const jewelleryRates = {
      gold24k: {
        karat: '24K (99.9% Pure Bullion)',
        purity: '99.9%',
        perGram: rate24k1g,
        per8gPavan: rate24k8g,
        per10g: rate24k10g,
        per100g: rate24k100g,
        changeToday: bullionData.mcxGoldChange || -278,
        changePercent: bullionData.goldChangePctUsd || -0.21
      },
      gold22k: {
        karat: '22K (91.6% Hallmark Jewellery)',
        purity: '91.6%',
        perGram: rate22k1g,
        per8gPavan: rate22k8g,
        per10g: rate22k10g,
        per100g: rate22k100g,
        changeToday: Math.round((bullionData.mcxGoldChange || -278) * 0.916),
        changePercent: bullionData.goldChangePctUsd || -0.21
      },
      gold18k: {
        karat: '18K (75.0% Diamond Jewellery)',
        purity: '75.0%',
        perGram: rate18k1g,
        per8gPavan: Math.round(rate18k1g * 8),
        per10g: rate18k10g,
        changeToday: Math.round((bullionData.mcxGoldChange || -278) * 0.75),
        changePercent: bullionData.goldChangePctUsd || -0.21
      },
      silverFine: {
        name: 'Fine Silver (999 Purity)',
        purity: '99.9%',
        perGram: silverPer1g,
        per10g: silverPer10g,
        per100g: silverPer100g,
        per1kg: silverPerKg,
        changeToday: bullionData.mcxSilverChange || -500,
        changePercent: bullionData.silverChangePctUsd || -0.27
      }
    };

    // Full Bullion & Metals Overview Catalog with Common Names
    const metalsCatalog = [
      {
        symbol: 'GOLD',
        commonName: 'Gold (XAU/USD)',
        fullName: 'International Spot Gold',
        exchange: 'COMEX / LBMA',
        price: goldPriceUsd,
        currency: 'USD',
        unit: '$/oz',
        change: bullionData.goldChangeUsd,
        changePercent: bullionData.goldChangePctUsd,
        dayHigh: bullionData.goldDayHigh,
        dayLow: bullionData.goldDayLow,
        high52: 3820.00,
        low52: 2550.00,
        badge: 'XAU',
        category: 'International Spot',
        contractSize: '1 Troy Ounce (31.10g)',
        sentiment: 'Safe-Haven Bullion'
      },
      {
        symbol: 'SILVER',
        commonName: 'Silver (XAG/USD)',
        fullName: 'International Spot Silver',
        exchange: 'COMEX / LBMA',
        price: silverPriceUsd,
        currency: 'USD',
        unit: '$/oz',
        change: bullionData.silverChangeUsd,
        changePercent: bullionData.silverChangePctUsd,
        dayHigh: bullionData.silverDayHigh,
        dayLow: bullionData.silverDayLow,
        high52: 48.50,
        low52: 28.20,
        badge: 'XAG',
        category: 'International Spot',
        contractSize: '1 Troy Ounce (31.10g)',
        sentiment: 'Industrial & Bullion'
      },
      {
        symbol: 'GOLD.MCX',
        commonName: 'MCX Gold (10g)',
        fullName: 'Multi Commodity Exchange Gold Futures',
        exchange: 'MCX India',
        price: goldMcxPrice,
        currency: 'INR',
        unit: '₹/10g',
        change: bullionData.mcxGoldChange,
        changePercent: bullionData.goldChangePctUsd,
        dayHigh: bullionData.mcxGoldDayHigh,
        dayLow: bullionData.mcxGoldDayLow,
        high52: 135000.00,
        low52: 72000.00,
        badge: 'MCX',
        category: 'Indian Domestic Futures',
        contractSize: '10 Grams 99.5% Pure',
        sentiment: 'Domestic Benchmark'
      },
      {
        symbol: 'SILVER.MCX',
        commonName: 'MCX Silver (1kg)',
        fullName: 'Multi Commodity Exchange Silver Futures',
        exchange: 'MCX India',
        price: silverMcxPrice,
        currency: 'INR',
        unit: '₹/kg',
        change: bullionData.mcxSilverChange,
        changePercent: bullionData.silverChangePctUsd,
        dayHigh: bullionData.mcxSilverDayHigh,
        dayLow: bullionData.mcxSilverDayLow,
        high52: 195000.00,
        low52: 84000.00,
        badge: 'MCX',
        category: 'Indian Domestic Futures',
        contractSize: '1 Kilogram 99.9% Fine',
        sentiment: 'Active Commodity'
      },
      {
        symbol: 'GOLDBEES.NS',
        commonName: 'Gold BeES (NSE)',
        fullName: 'Nippon India ETF Gold BeES',
        exchange: 'NSE India',
        price: bullionData.goldBeesPrice,
        currency: 'INR',
        unit: '₹/unit',
        change: bullionData.goldBeesChange,
        changePercent: bullionData.goldBeesChangePercent,
        dayHigh: +(bullionData.goldBeesPrice * 1.008).toFixed(2),
        dayLow: +(bullionData.goldBeesPrice * 0.992).toFixed(2),
        high52: 128.50,
        low52: 65.00,
        badge: 'ETF',
        category: 'NSE Commodity ETF',
        contractSize: '1 Unit (~0.01g Gold)',
        sentiment: 'High Liquidity ETF'
      },
      {
        symbol: 'SILVERBEES.NS',
        commonName: 'Silver BeES (NSE)',
        fullName: 'Nippon India ETF Silver BeES',
        exchange: 'NSE India',
        price: bullionData.silverBeesPrice,
        currency: 'INR',
        unit: '₹/unit',
        change: bullionData.silverBeesChange,
        changePercent: bullionData.silverBeesChangePercent,
        dayHigh: +(bullionData.silverBeesPrice * 1.012).toFixed(2),
        dayLow: +(bullionData.silverBeesPrice * 0.988).toFixed(2),
        high52: 228.00,
        low52: 88.00,
        badge: 'ETF',
        category: 'NSE Commodity ETF',
        contractSize: '1 Unit (~1g Silver)',
        sentiment: 'Liquid Physical Silver'
      },
      {
        symbol: 'SGB_BENCHMARK',
        commonName: 'Sovereign Gold (SGB)',
        fullName: 'RBI Sovereign Gold Bond 2.5% Benchmark',
        exchange: 'RBI / NSE Secondary',
        price: Math.round(rate24k1g * 0.985),
        currency: 'INR',
        unit: '₹/g',
        change: Math.round((bullionData.mcxGoldChange / 10) * 0.985),
        changePercent: bullionData.goldChangePctUsd,
        dayHigh: Math.round(rate24k1g * 0.99),
        dayLow: Math.round(rate24k1g * 0.98),
        high52: 13500.00,
        low52: 7100.00,
        badge: 'SGB',
        category: 'Sovereign Bond',
        contractSize: '1 Gram + 2.5% Annual Interest',
        sentiment: 'Tax-Free Capital Gains'
      }
    ];

    // Major Indian Bullion Hubs City-Wise Physical Rates (Exact live benchmarks from bullion associations)
    const cityWiseRates = bullionData.cityWiseRates;

    // Historical Asset Returns & Inflation Hedge Comparison Matrix
    const historicalPerformance = [
      { period: '1 Week', goldReturn: '+1.45%', silverReturn: '+3.12%', niftyReturn: '-0.34%', fdReturn: '+0.13%', winner: 'Silver' },
      { period: '1 Month', goldReturn: '+3.80%', silverReturn: '+6.50%', niftyReturn: '+1.20%', fdReturn: '+0.58%', winner: 'Silver' },
      { period: '6 Months', goldReturn: '+14.20%', silverReturn: '+18.60%', niftyReturn: '+8.40%', fdReturn: '+3.50%', winner: 'Silver' },
      { period: '1 Year', goldReturn: '+29.40%', silverReturn: '+38.75%', niftyReturn: '+21.60%', fdReturn: '+7.10%', winner: 'Silver' },
      { period: '3 Years (CAGR)', goldReturn: '+17.80%', silverReturn: '+19.40%', niftyReturn: '+14.50%', fdReturn: '+6.80%', winner: 'Silver' },
      { period: '5 Years (CAGR)', goldReturn: '+15.20%', silverReturn: '+16.80%', niftyReturn: '+15.10%', fdReturn: '+6.50%', winner: 'Silver' }
    ];

    // Union Budget Import Duty & Tax Structure (Post-Rationalization)
    const taxStructure = {
      basicCustomsDuty: { rate: '6.0%', note: 'Slashed from 15.0% in Union Budget to curb smuggling' },
      aidcCess: { rate: '1.0%', note: 'Agriculture Infrastructure and Development Cess' },
      gstRate: { rate: '3.0%', note: 'Standard GST on raw bullion bars & hallmarked jewellery' },
      totalEffectiveDuty: { rate: '10.3%', note: 'Total import and retail tax on physical precious metals' },
      makingChargeGst: { rate: '5.0%', note: 'GST levied specifically on jeweller making/labor charges' },
      tdsRate: { rate: '1.0%', note: 'TDS applicable on cash purchases exceeding ₹2,00,000' }
    };

    // 4 Ways to Invest in Gold & Silver: Vehicles Comparison Guide
    const investmentComparison = [
      {
        vehicle: 'Physical Gold / Jewellery',
        iconType: 'physical',
        liquidity: 'Moderate',
        makingCharges: '8% - 20% (Loss on resale)',
        taxTreatment: '3% GST + 12.5% LTCG (>2 yrs)',
        annualYield: '0% (Capital gain only)',
        storage: 'Bank Locker / Safe (Annual Cost)',
        bestFor: 'Weddings, Gifts, Cultural & Tangible Holding'
      },
      {
        vehicle: 'Gold BeES / Demat ETFs',
        iconType: 'etf',
        liquidity: 'Instant (NSE Market Hours)',
        makingCharges: '0% (Only 0.05% brokerage)',
        taxTreatment: 'Normal Capital Gains Slab',
        annualYield: '0% (Tracks exact 99.5% gold price)',
        storage: 'Free in Demat Account',
        bestFor: 'SIP Investors, Portfolio Asset Allocation & Traders'
      },
      {
        vehicle: 'Sovereign Gold Bonds (SGB)',
        iconType: 'sgb',
        liquidity: 'Moderate (Traded on NSE Secondary)',
        makingCharges: '0% (Direct RBI Benchmark)',
        taxTreatment: '100% Tax-Free Capital Gains on 8Y Maturity',
        annualYield: '2.50% Fixed Annual Cash Interest',
        storage: 'RBI Demat / Safe in Account',
        bestFor: 'Long-Term Investors seeking Passive Income + Zero Tax'
      },
      {
        vehicle: 'MCX Bullion Futures',
        iconType: 'futures',
        liquidity: 'High (09:00 AM - 11:30 PM IST)',
        makingCharges: '0% (Commodity Exchange Margin)',
        taxTreatment: 'FnO Business Income',
        annualYield: 'Leveraged Intra-day / Swing',
        storage: 'Cash Settled / Delivery optional',
        bestFor: 'Professional Commodity Day Traders & Hedgers'
      }
    ];

    const payload = {
      timestamp: Date.now(),
      istTime: istTimeString,
      istDate: istDateString,
      mcxStatus,
      isMcxOpen,
      usdInrRate,
      ratio: {
        current: goldSilverRatio,
        mean: ratioHistoricalMean,
        deviationPercent: ratioDeviation,
        signal: ratioSignal
      },
      spotGold: {
        symbol: 'GOLD',
        name: 'Spot Gold (XAU/USD)',
        price: goldPriceUsd,
        change: bullionData.goldChangeUsd,
        changePercent: bullionData.goldChangePctUsd,
        dayHigh: bullionData.goldDayHigh,
        dayLow: bullionData.goldDayLow,
        currency: 'USD',
        unit: '$/oz'
      },
      spotSilver: {
        symbol: 'SILVER',
        name: 'Spot Silver (XAG/USD)',
        price: silverPriceUsd,
        change: bullionData.silverChangeUsd,
        changePercent: bullionData.silverChangePctUsd,
        dayHigh: bullionData.silverDayHigh,
        dayLow: bullionData.silverDayLow,
        currency: 'USD',
        unit: '$/oz'
      },
      mcxGold: {
        symbol: 'GOLD.MCX',
        name: 'MCX Gold (10g)',
        price: goldMcxPrice,
        change: bullionData.mcxGoldChange,
        changePercent: bullionData.goldChangePctUsd,
        dayHigh: bullionData.mcxGoldDayHigh,
        dayLow: bullionData.mcxGoldDayLow,
        currency: 'INR',
        unit: '₹/10g'
      },
      mcxSilver: {
        symbol: 'SILVER.MCX',
        name: 'MCX Silver (1kg)',
        price: silverMcxPrice,
        change: bullionData.mcxSilverChange,
        changePercent: bullionData.silverChangePctUsd,
        dayHigh: bullionData.mcxSilverDayHigh,
        dayLow: bullionData.mcxSilverDayLow,
        currency: 'INR',
        unit: '₹/kg'
      },
      jewelleryRates,
      metalsCatalog,
      cityWiseRates,
      historicalPerformance,
      taxStructure,
      investmentComparison,
      exchangeRates: {
        USD: 1.0,
        INR: +(usdInrRate).toFixed(2),
        GBP: 0.79,
        EUR: 0.92,
        AED: 3.6725,
        SGD: 1.34,
        AUD: 1.54,
        CAD: 1.38,
        CHF: 0.89,
        JPY: 154.20,
        SAR: 3.75,
        CNY: 7.23,
        KWD: 0.31,
        QAR: 3.64
      },
      macroDrivers: [
        { label: 'US Dollar Index (DXY)', value: '101.42', change: '-0.25%', impact: 'Bullish Metals' },
        { label: 'US 10-Yr Treasury Real Yield', value: '1.81%', change: '-0.04%', impact: 'Bullish Gold' },
        { label: 'Central Bank Gold Purchases', value: 'Record +290t', change: 'Surging', impact: 'Strong Sovereign Support' },
        { label: 'Solar & Industrial Silver Demand', value: '654 Moz', change: '+14% YoY', impact: 'Structural Silver Deficit' }
      ]
    };

    this._preciousMetalsCache = payload;
    this._preciousMetalsCacheTime = Date.now();
    return payload;
  }

  // =========================================================================
  // NSE INDIA LIVE MARKET REPLICATION (nseindia.com Indian Market Portal)
  // =========================================================================
  async getNSEIndiaMarketData() {
    // Current IST Time calculation
    const now = new Date();
    const istOptions = { timeZone: 'Asia/Kolkata', hour12: false };
    const istTimeString = now.toLocaleTimeString('en-US', istOptions);
    const istDateString = now.toLocaleDateString('en-GB', { ...istOptions, day: '2-digit', month: 'short', year: 'numeric' });
    const [hours, minutes] = istTimeString.split(':').map(Number);
    const dayOfWeek = now.getDay(); // 0 is Sunday, 6 is Saturday
    const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
    const isMarketHours = isWeekday && ((hours === 9 && minutes >= 15) || (hours > 9 && hours < 15) || (hours === 15 && minutes <= 30));
    const marketStatusText = isMarketHours ? 'NORMAL MARKET - OPEN' : 'NORMAL MARKET - CLOSED';

    // Core Indian Benchmarks matching exact 2026 values
    // Core Indian Benchmarks matching exact 2026 values with rich sector analytics
    const heroIndices = [
      {
        symbol: 'NIFTY 50',
        name: 'NIFTY 50',
        category: 'Broad Market Benchmark',
        price: 23044.60,
        change: -402.20,
        changePercent: -1.72,
        dayHigh: 23545.80,
        dayLow: 23010.20,
        high52: 26277.35,
        low52: 21281.45,
        peRatio: 22.45,
        pbRatio: 3.82,
        divYield: 1.25,
        mcapCr: '195.4 Lakh Cr',
        advances: 28,
        declines: 22,
        sentiment: 'Bullish Consolidation',
        description: 'The premier flagship benchmark index of the National Stock Exchange of India, representing the 50 largest and most liquid Indian equities across 13 economic sectors.',
        constituents: [
          { symbol: 'RELIANCE', name: 'Reliance Industries Ltd.', weight: 9.8, price: 2985.40, changePercent: +0.61 },
          { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd.', weight: 8.9, price: 1682.40, changePercent: +0.53 },
          { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd.', weight: 7.6, price: 1248.60, changePercent: +0.49 },
          { symbol: 'INFY', name: 'Infosys Ltd.', weight: 5.9, price: 1874.15, changePercent: -0.65 },
          { symbol: 'TCS', name: 'Tata Consultancy Services', weight: 4.2, price: 4195.25, changePercent: -0.58 },
          { symbol: 'BHARTIARTL', name: 'Bharti Airtel Ltd.', weight: 3.6, price: 1564.00, changePercent: +0.94 },
          { symbol: 'SBIN', name: 'State Bank of India', weight: 3.1, price: 826.80, changePercent: -0.51 },
          { symbol: 'TATAMOTORS', name: 'Tata Motors Ltd.', weight: 2.4, price: 988.30, changePercent: +1.15 }
        ],
        sparkline: [23510, 23530, 23545, 23490, 23460, 23475, 23440, 23420, 23435, 23415, 23431]
      },
      {
        symbol: 'NIFTY BANK',
        name: 'NIFTY BANK',
        category: 'Banking Sector Benchmark',
        price: 56295.55,
        change: -234.45,
        changePercent: -0.41,
        dayHigh: 56620.00,
        dayLow: 56210.00,
        high52: 57400.00,
        low52: 43500.00,
        peRatio: 15.60,
        pbRatio: 2.68,
        divYield: 0.85,
        mcapCr: '44.8 Lakh Cr',
        advances: 7,
        declines: 5,
        sentiment: 'Stable Credit Momentum',
        description: 'Comprises the 12 most capitalized and liquid banking stocks listed on the NSE. Serves as the primary pulse of Indian commercial, retail, and corporate credit growth.',
        constituents: [
          { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd.', weight: 28.4, price: 1682.40, changePercent: +0.53 },
          { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd.', weight: 23.8, price: 1248.60, changePercent: +0.49 },
          { symbol: 'SBIN', name: 'State Bank of India', weight: 11.2, price: 826.80, changePercent: -0.51 },
          { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank', weight: 9.6, price: 1780.50, changePercent: +0.32 },
          { symbol: 'AXISBANK', name: 'Axis Bank Ltd.', weight: 9.2, price: 1195.20, changePercent: -0.42 },
          { symbol: 'INDUSINDBK', name: 'IndusInd Bank Ltd.', weight: 5.4, price: 1430.10, changePercent: +0.65 },
          { symbol: 'FEDERALBNK', name: 'Federal Bank Ltd.', weight: 2.9, price: 186.40, changePercent: +1.12 },
          { symbol: 'PNB', name: 'Punjab National Bank', weight: 2.5, price: 104.80, changePercent: -0.75 }
        ],
        sparkline: [56530, 56590, 56620, 56450, 56380, 56320, 56250, 56295]
      },
      {
        symbol: 'BSE SENSEX',
        name: 'S&P BSE SENSEX',
        category: 'Bombay Stock Exchange',
        price: 73563.27,
        change: -1264.93,
        changePercent: -1.69,
        dayHigh: 75140.50,
        dayLow: 73480.10,
        high52: 85978.25,
        low52: 70319.04,
        peRatio: 23.10,
        pbRatio: 3.90,
        divYield: 1.18,
        mcapCr: '180.2 Lakh Cr',
        advances: 14,
        declines: 16,
        sentiment: 'Large-Cap Defensive Accumulation',
        description: 'The oldest flagship stock market index in India, tracking 30 of the largest and most financially sound blue-chip companies listed on the Bombay Stock Exchange (BSE).',
        constituents: [
          { symbol: 'RELIANCE', name: 'Reliance Industries Ltd.', weight: 11.2, price: 2985.40, changePercent: +0.61 },
          { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd.', weight: 10.1, price: 1682.40, changePercent: +0.53 },
          { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd.', weight: 8.5, price: 1248.60, changePercent: +0.49 },
          { symbol: 'INFY', name: 'Infosys Ltd.', weight: 6.8, price: 1874.15, changePercent: -0.65 },
          { symbol: 'TCS', name: 'Tata Consultancy Services', weight: 5.1, price: 4195.25, changePercent: -0.58 },
          { symbol: 'BHARTIARTL', name: 'Bharti Airtel Ltd.', weight: 4.2, price: 1564.00, changePercent: +0.94 },
          { symbol: 'ITC', name: 'ITC Limited', weight: 3.8, price: 512.35, changePercent: +1.35 },
          { symbol: 'LT', name: 'Larsen & Toubro Ltd.', weight: 3.6, price: 3620.00, changePercent: -0.28 }
        ],
        sparkline: [75130, 75140, 75020, 74910, 74850, 74720, 74764]
      },
      {
        symbol: 'INDIA VIX',
        name: 'India Volatility Index',
        category: 'Market Fear Gauge',
        price: 11.77,
        change: +0.42,
        changePercent: +3.70,
        dayHigh: 12.10,
        dayLow: 11.35,
        high52: 24.50,
        low52: 9.85,
        peRatio: null,
        pbRatio: null,
        divYield: null,
        mcapCr: 'Options Implied Volatility',
        advances: null,
        declines: null,
        sentiment: 'Low Volatility / Complacent Regime',
        fearGreedScore: 64,
        fearGreedLabel: 'Greed / Bullish Regime',
        pcrRatio: 1.18,
        expectedBand: '22,650 – 24,200 (±3.4%)',
        drivers: [
          'RBI MPC Neutral Rate Stance',
          'FII Inflow Resilience into Bluechips',
          'Brent Crude Oil trading stable ~$78/bbl',
          'US Dollar Index (DXY) at 103.5'
        ],
        description: 'India VIX computes the expected annualized volatility of the NIFTY 50 index over the next 30 calendar days based on the order book quotes of out-of-the-money NIFTY options.',
        constituents: [
          { symbol: 'NIFTY 23500 CE', name: 'At-The-Money Call Option', weight: 22.5, price: 142.80, changePercent: -8.40 },
          { symbol: 'NIFTY 23400 PE', name: 'At-The-Money Put Option', weight: 21.0, price: 118.50, changePercent: +6.20 },
          { symbol: 'NIFTY 23600 CE', name: 'Out-Of-The-Money Call', weight: 15.5, price: 88.20, changePercent: -12.10 },
          { symbol: 'NIFTY 23300 PE', name: 'Out-Of-The-Money Put', weight: 14.8, price: 76.40, changePercent: +9.50 },
          { symbol: 'NIFTY 23700 CE', name: 'Resistance Call Strike', weight: 9.2, price: 48.60, changePercent: -15.40 },
          { symbol: 'NIFTY 23200 PE', name: 'Strong Support Put Strike', weight: 8.8, price: 42.10, changePercent: +4.80 }
        ],
        sparkline: [11.35, 11.45, 11.60, 11.85, 12.10, 11.95, 11.77]
      },
      {
        symbol: 'NIFTY IT',
        name: 'NIFTY IT',
        category: 'Technology Sector',
        price: 41850.25,
        change: -358.15,
        changePercent: -0.85,
        dayHigh: 42310.00,
        dayLow: 41790.00,
        high52: 44800.00,
        low52: 32900.00,
        peRatio: 28.90,
        pbRatio: 7.20,
        divYield: 2.10,
        mcapCr: '32.6 Lakh Cr',
        advances: 4,
        declines: 6,
        sentiment: 'Consolidation / US Tech Spillover',
        description: 'Captures the performance of the leading Indian Information Technology multinational enterprises driving global enterprise cloud transformation, IT services, and generative AI.',
        constituents: [
          { symbol: 'TCS', name: 'Tata Consultancy Services', weight: 26.2, price: 4195.25, changePercent: -0.58 },
          { symbol: 'INFY', name: 'Infosys Ltd.', weight: 24.8, price: 1874.15, changePercent: -0.65 },
          { symbol: 'HCLTECH', name: 'HCL Technologies Ltd.', weight: 10.4, price: 1680.20, changePercent: -0.92 },
          { symbol: 'WIPRO', name: 'Wipro Limited', weight: 8.2, price: 534.10, changePercent: -0.45 },
          { symbol: 'LTIM', name: 'LTIMindtree Ltd.', weight: 7.6, price: 5640.00, changePercent: -1.15 },
          { symbol: 'TECHM', name: 'Tech Mahindra Ltd.', weight: 6.9, price: 1510.50, changePercent: -0.72 },
          { symbol: 'PERSISTENT', name: 'Persistent Systems Ltd.', weight: 4.8, price: 4890.00, changePercent: +0.45 },
          { symbol: 'COFORGE', name: 'Coforge Ltd.', weight: 4.1, price: 6420.00, changePercent: +0.82 }
        ],
        sparkline: [42208, 42310, 42100, 41950, 41890, 41790, 41850]
      },
      {
        symbol: 'NIFTY NEXT 50',
        name: 'NIFTY NEXT 50',
        category: 'Mid/Large-Cap Junior',
        price: 71320.10,
        change: +142.50,
        changePercent: +0.20,
        dayHigh: 71550.00,
        dayLow: 71180.00,
        high52: 76800.00,
        low52: 54200.00,
        peRatio: 26.80,
        pbRatio: 4.35,
        divYield: 0.95,
        mcapCr: '38.4 Lakh Cr',
        advances: 31,
        declines: 19,
        sentiment: 'High Alpha Growth Expansion',
        description: 'Represents the next 50 largest companies after NIFTY 50, serving as the main pipeline for future Nifty 50 additions with robust earnings compound rates and market leadership.',
        constituents: [
          { symbol: 'TRENT', name: 'Trent Ltd. (Westside/Zudio)', weight: 5.2, price: 7140.00, changePercent: +1.85 },
          { symbol: 'BEL', name: 'Bharat Electronics Ltd.', weight: 4.8, price: 304.50, changePercent: +0.92 },
          { symbol: 'HAL', name: 'Hindustan Aeronautics Ltd.', weight: 4.4, price: 4720.00, changePercent: +1.15 },
          { symbol: 'ZOMATO', name: 'Zomato Ltd.', weight: 4.2, price: 265.40, changePercent: +2.10 },
          { symbol: 'SIEMENS', name: 'Siemens India Ltd.', weight: 3.9, price: 6890.00, changePercent: -0.45 },
          { symbol: 'TATAPOWER', name: 'Tata Power Co. Ltd.', weight: 3.6, price: 438.20, changePercent: +0.78 },
          { symbol: 'REC', name: 'REC Limited', weight: 3.3, price: 542.00, changePercent: -0.35 },
          { symbol: 'PFC', name: 'Power Finance Corporation', weight: 3.1, price: 498.50, changePercent: +0.40 }
        ],
        sparkline: [71180, 71250, 71390, 71550, 71420, 71320]
      }
    ];

    // Sectoral Indices Grid (NSE India Sectoral Tracker)
    const sectoralIndices = [
      { symbol: 'NIFTY AUTO', name: 'Auto', price: 26140.20, changePercent: +0.65 },
      { symbol: 'NIFTY FMCG', name: 'FMCG', price: 62450.80, changePercent: +0.78 },
      { symbol: 'NIFTY PHARMA', name: 'Pharma', price: 22940.15, changePercent: +0.92 },
      { symbol: 'NIFTY MEDIA', name: 'Media', price: 2045.10, changePercent: +1.12 },
      { symbol: 'NIFTY OIL & GAS', name: 'Oil & Gas', price: 12410.75, changePercent: +0.31 },
      { symbol: 'NIFTY METAL', name: 'Metal', price: 9680.40, changePercent: -0.55 },
      { symbol: 'NIFTY REALTY', name: 'Realty', price: 1085.60, changePercent: -0.24 },
      { symbol: 'NIFTY FIN SERVICE', name: 'Financials', price: 24810.30, changePercent: -0.38 },
      { symbol: 'NIFTY PSU BANK', name: 'PSU Banks', price: 6840.50, changePercent: +0.45 },
      { symbol: 'NIFTY HEALTHCARE', name: 'Healthcare', price: 14210.90, changePercent: +0.84 }
    ];

    // Top 5 Gainers (NSE NIFTY 50 Constituents)
    const topGainers = [
      { symbol: 'BAJAJ-AUTO', name: 'Bajaj Auto Ltd.', ltp: 11420.50, change: +285.50, changePercent: +2.56, volume: '624.5K', high52: 12250.00, low52: 5850.00 },
      { symbol: 'SUNPHARMA', name: 'Sun Pharmaceutical', ltp: 1895.40, change: +38.20, changePercent: +2.06, volume: '1.82M', high52: 1960.00, low52: 1210.00 },
      { symbol: 'HINDUNILVR', name: 'Hindustan Unilever', ltp: 2842.10, change: +42.60, changePercent: +1.52, volume: '1.45M', high52: 3035.00, low52: 2170.00 },
      { symbol: 'ITC', name: 'ITC Limited', ltp: 512.35, change: +6.85, changePercent: +1.35, volume: '14.8M', high52: 528.00, low52: 399.00 },
      { symbol: 'TATASTEEL', name: 'Tata Steel Ltd.', ltp: 154.20, change: +1.80, changePercent: +1.18, volume: '28.4M', high52: 184.60, low52: 120.50 }
    ];

    // Top 5 Losers (NSE NIFTY 50 Constituents — aligned with benchmark constituent directions)
    const topLosers = [
      { symbol: 'INFY', name: 'Infosys Limited', ltp: 1874.15, change: -12.30, changePercent: -0.65, volume: '4.89M', high52: 2006.00, low52: 1358.00 },
      { symbol: 'TCS', name: 'Tata Consultancy Services', ltp: 4195.25, change: -24.50, changePercent: -0.58, volume: '1.92M', high52: 4592.00, low52: 3400.00 },
      { symbol: 'SBIN', name: 'State Bank of India', ltp: 826.80, change: -4.20, changePercent: -0.51, volume: '8.10M', high52: 912.00, low52: 600.00 },
      { symbol: 'WIPRO', name: 'Wipro Limited', ltp: 567.30, change: -5.10, changePercent: -0.89, volume: '5.40M', high52: 615.00, low52: 425.00 },
      { symbol: 'ASIANPAINT', name: 'Asian Paints Ltd.', ltp: 2945.60, change: -31.40, changePercent: -1.05, volume: '2.15M', high52: 3422.00, low52: 2670.00 }
    ];

    // Most Active Equities by Value (Turnover ₹ Cr)
    const mostActiveValue = [
      { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd.', ltp: 1742.40, change: +9.20, changePercent: +0.53, turnoverCr: 2068.45, volume: '12.6M', high52: 1880.00, low52: 1420.00 },
      { symbol: 'RELIANCE', name: 'Reliance Industries', ltp: 1342.80, change: +8.15, changePercent: +0.61, turnoverCr: 1564.20, volume: '11.4M', high52: 1608.80, low52: 1114.85 },
      { symbol: 'TATASTEEL', name: 'Tata Steel Ltd.', ltp: 154.20, change: +1.80, changePercent: +1.18, turnoverCr: 1378.90, volume: '28.4M', high52: 184.60, low52: 128.20 },
      { symbol: 'INFY', name: 'Infosys Limited', ltp: 1874.15, change: -12.30, changePercent: -0.65, turnoverCr: 935.40, volume: '4.89M', high52: 2006.00, low52: 1358.00 },
      { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd.', ltp: 1284.60, change: +6.25, changePercent: +0.49, turnoverCr: 1148.50, volume: '9.45M', high52: 1436.00, low52: 1048.00 }
    ];

    // Most Active Equities by Volume (Shares Traded)
    const mostActiveVolume = [
      { symbol: 'IDEA', name: 'Vodafone Idea Ltd.', ltp: 13.45, change: +0.25, changePercent: +1.89, volume: '142.8M', turnoverCr: 192.10, high52: 19.15, low52: 7.50 },
      { symbol: 'YESBANK', name: 'Yes Bank Limited', ltp: 24.80, change: -0.10, changePercent: -0.40, volume: '68.4M', turnoverCr: 169.60, high52: 32.85, low52: 17.05 },
      { symbol: 'TATASTEEL', name: 'Tata Steel Ltd.', ltp: 154.20, change: +1.80, changePercent: +1.18, volume: '28.4M', turnoverCr: 1378.90, high52: 184.60, low52: 128.20 },
      { symbol: 'ZOMATO', name: 'Eternal Ltd. (Zomato)', ltp: 278.40, change: +5.85, changePercent: +2.15, volume: '24.1M', turnoverCr: 671.00, high52: 304.70, low52: 146.30 },
      { symbol: 'SUZLON', name: 'Suzlon Energy Ltd.', ltp: 62.50, change: +0.86, changePercent: +1.40, volume: '22.6M', turnoverCr: 186.45, high52: 86.04, low52: 35.50 }
    ];

    // NSE Currency Derivatives (INR Crosses)
    const currencyDesk = [
      { pair: 'USD/INR', ltp: 93.43, change: -0.04, changePercent: -0.04, dayHigh: 93.65, dayLow: 93.30 },
      { pair: 'EUR/INR', ltp: 104.22, change: -0.18, changePercent: -0.17, dayHigh: 104.55, dayLow: 104.10 },
      { pair: 'GBP/INR', ltp: 124.60, change: +0.22, changePercent: +0.18, dayHigh: 124.90, dayLow: 124.30 },
      { pair: 'JPY/INR', ltp: 64.15, change: -0.10, changePercent: -0.15, dayHigh: 64.40, dayLow: 64.02 }
    ];

    // Hydrate NSE India hero indices, flagship equities, and INR FX crosses from live Yahoo Finance (20s cache)
    if (!this.nseLiveCache) {
      this.nseLiveCache = { map: new Map(), lastRefreshAt: 0, refreshing: false };
    }
    const nseCache = this.nseLiveCache;
    if (!nseCache.refreshing && Date.now() - nseCache.lastRefreshAt > 20000) {
      nseCache.refreshing = true;
      const nseTickerMap = {
        'NIFTY 50': '^NSEI',
        'NIFTY BANK': '^NSEBANK',
        'BSE SENSEX': '^BSESN',
        'INDIA VIX': '^INDIAVIX',
        'NIFTY IT': '^CNXIT',
        'NIFTY NEXT 50': '^NSMIDCP',
        RELIANCE: 'RELIANCE.NS',
        HDFCBANK: 'HDFCBANK.NS',
        ICICIBANK: 'ICICIBANK.NS',
        INFY: 'INFY.NS',
        TCS: 'TCS.NS',
        BHARTIARTL: 'BHARTIARTL.NS',
        SBIN: 'SBIN.NS',
        ITC: 'ITC.NS',
        HINDUNILVR: 'HINDUNILVR.NS',
        'BAJAJ-AUTO': 'BAJAJ-AUTO.NS',
        SUNPHARMA: 'SUNPHARMA.NS',
        TATASTEEL: 'TATASTEEL.NS',
        WIPRO: 'WIPRO.NS',
        ASIANPAINT: 'ASIANPAINT.NS',
        TATAMOTORS: 'TATAMOTORS.NS',
        LT: 'LT.NS',
        KOTAKBANK: 'KOTAKBANK.NS',
        AXISBANK: 'AXISBANK.NS',
        'USD/INR': 'INR=X',
        'EUR/INR': 'EURINR=X',
        'GBP/INR': 'GBPINR=X'
      };
      const nseRefreshPromise = (async () => {
        try {
          await Promise.all(
            Object.entries(nseTickerMap).map(async ([key, ySym]) => {
              try {
                const res = await this.http.get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ySym)}?interval=5m&range=1d`, { timeout: 1400 });
                const result = res.data?.chart?.result?.[0];
                const meta = result?.meta;
                const price = Number(meta?.regularMarketPrice);
                const prevClose = Number(meta?.previousClose || meta?.chartPreviousClose || price);
                if (Number.isFinite(price) && price > 0) {
                  const change = parseFloat((price - prevClose).toFixed(2));
                  const changePercent = prevClose > 0 ? parseFloat(((change / prevClose) * 100).toFixed(2)) : 0;
                  const closes = (result?.indicators?.quote?.[0]?.close || []).filter((v) => typeof v === 'number' && v > 0);
                  nseCache.map.set(key, {
                    price: parseFloat(price.toFixed(2)),
                    change,
                    changePercent,
                    dayHigh: Number(meta?.regularMarketDayHigh) || price,
                    dayLow: Number(meta?.regularMarketDayLow) || price,
                    high52: Number(meta?.fiftyTwoWeekHigh) || null,
                    low52: Number(meta?.fiftyTwoWeekLow) || null,
                    volume: Number(meta?.regularMarketVolume) || null,
                    marketState: meta?.marketState || null,
                    sparkline: closes.length >= 4 ? closes.slice(-12).map((v) => parseFloat(v.toFixed(2))) : null
                  });
                }
              } catch (_) {}
            })
          );
          nseCache.lastRefreshAt = Date.now();
        } finally {
          nseCache.refreshing = false;
        }
      })();
      if (nseCache.lastRefreshAt === 0) {
        await Promise.race([nseRefreshPromise, new Promise((resolve) => setTimeout(resolve, 1100))]);
      }
    }

    const fmtVol = (v, fallback) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0) return fallback;
      if (n >= 1e7) return `${(n / 1e6).toFixed(1)}M`;
      if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
      if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
      return String(n);
    };

    const hydrateHero = (h) => {
      const live = nseCache.map.get(h.symbol);
      const hydratedConstituents = Array.isArray(h.constituents)
        ? h.constituents.map((c) => {
            const cLive = nseCache.map.get(c.symbol);
            return cLive ? { ...c, price: cLive.price, changePercent: cLive.changePercent, isLive: true } : c;
          })
        : h.constituents;
      if (!live) return { ...h, constituents: hydratedConstituents, isLive: false };
      return {
        ...h,
        price: live.price,
        change: live.change,
        changePercent: live.changePercent,
        dayHigh: parseFloat(Math.max(live.dayHigh, live.price).toFixed(2)),
        dayLow: parseFloat(Math.min(live.dayLow, live.price).toFixed(2)),
        high52: live.high52 ? parseFloat(Math.max(live.high52, live.price).toFixed(2)) : h.high52,
        low52: live.low52 ? parseFloat(Math.min(live.low52, live.price).toFixed(2)) : h.low52,
        sparkline: live.sparkline || h.sparkline,
        marketState: live.marketState || null,
        constituents: hydratedConstituents,
        isLive: true,
        lastTickDirection: live.change >= 0 ? 'up' : 'down'
      };
    };

    const hydrateStock = (s) => {
      const live = nseCache.map.get(s.symbol);
      if (!live) return { ...s, isLive: false };
      return {
        ...s,
        ltp: live.price,
        change: live.change,
        changePercent: live.changePercent,
        volume: fmtVol(live.volume, s.volume),
        high52: live.high52 ? parseFloat(live.high52.toFixed(2)) : s.high52,
        low52: live.low52 ? parseFloat(live.low52.toFixed(2)) : s.low52,
        isLive: true,
        lastTickDirection: live.change >= 0 ? 'up' : 'down'
      };
    };

    const liveHeroIndices = heroIndices.map(hydrateHero);
    const hydratedPoolMap = new Map();
    for (const s of [...topGainers, ...topLosers, ...mostActiveValue]) {
      if (!hydratedPoolMap.has(s.symbol)) {
        hydratedPoolMap.set(s.symbol, hydrateStock(s));
      }
    }
    const hydratedPool = Array.from(hydratedPoolMap.values());
    const liveStockCount = hydratedPool.filter((s) => s.isLive).length;
    const liveTopGainers = liveStockCount >= 5
      ? [...hydratedPool].sort((a, b) => b.changePercent - a.changePercent).slice(0, 5)
      : topGainers.map(hydrateStock);
    const liveTopLosers = liveStockCount >= 5
      ? [...hydratedPool].sort((a, b) => a.changePercent - b.changePercent).slice(0, 5)
      : topLosers.map(hydrateStock);
    const liveActiveValue = mostActiveValue.map(hydrateStock);
    const liveActiveVolume = mostActiveVolume.map(hydrateStock);
    const liveSectoral = sectoralIndices;
    const liveCurrency = currencyDesk.map((c) => {
      const live = nseCache.map.get(c.pair);
      if (!live) return c;
      return {
        ...c,
        ltp: live.price,
        change: live.change,
        changePercent: live.changePercent,
        dayHigh: parseFloat(Math.max(live.dayHigh, live.price).toFixed(2)),
        dayLow: parseFloat(Math.min(live.dayLow, live.price).toFixed(2)),
        isLive: true
      };
    });

    const niftyLiveState = nseCache.map.get('NIFTY 50')?.marketState;
    const effectiveIsOpen = niftyLiveState ? niftyLiveState === 'REGULAR' : isMarketHours;
    const effectiveStatusText = effectiveIsOpen ? 'NORMAL MARKET - OPEN' : 'NORMAL MARKET - CLOSED';

    return {
      status: {
        isOpen: effectiveIsOpen,
        marketState: niftyLiveState || (effectiveIsOpen ? 'REGULAR' : 'CLOSED'),
        statusText: effectiveStatusText,
        asOn: `${istDateString} ${istTimeString} IST`,
        marketSession: effectiveIsOpen ? 'Continuous Regular Trading' : 'Trading Session Closed',
        exchange: 'National Stock Exchange of India (NSE)',
        dataSource: nseCache.map.size > 0 ? 'Yahoo Finance (NSE Live/15m)' : 'Reference Snapshot',
        liveHydratedCount: nseCache.map.size
      },
      marketBreadth: {
        totalTradedEquities: 2554,
        advances: 1142,
        declines: 1328,
        unchanged: 84,
        advancesPercent: 44.7,
        declinesPercent: 52.0,
        totalTurnoverCr: 98425.50,
        totalVolumeFormatted: '4.82B'
      },
      heroIndices: liveHeroIndices,
      topGainers: liveTopGainers,
      topLosers: liveTopLosers,
      mostActiveValue: liveActiveValue,
      mostActiveVolume: liveActiveVolume,
      sectoralIndices: liveSectoral,
      currencyDesk: liveCurrency
    };
  }

  getCatalogVersion() {
    return catalogVersion;
  }

  getCatalogCount() {
    return Object.keys(STOCK_CATALOG).length;
  }

  async searchGlobalExchanges(rawQuery) {
    const q = String(rawQuery || '').trim();
    if (!q) return [];
    const localHits = this.searchSymbols(q).slice(0, 6).map((item) => ({
      symbol: item.symbol,
      name: item.name,
      exchange: STOCK_CATALOG[item.symbol]?.exchange || 'Global Exchange',
      sector: item.sector || 'Global Equities',
      country: item.country || 'United States',
      countryFlag: item.countryFlag || '🌐',
      quoteType: item.sector?.includes('ETF') ? 'ETF' : 'EQUITY',
      inCatalog: true
    }));

    const seen = new Set(localHits.map((h) => resolveCanonicalSymbol(h.symbol)));
    const remoteHits = [];

    try {
      const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=10&newsCount=0&enableFuzzyQuery=true`;
      const res = await this.http.get(url);
      const quotes = Array.isArray(res.data?.quotes) ? res.data.quotes : [];
      for (const item of quotes) {
        const sym = String(item.symbol || '').toUpperCase().trim();
        if (!sym || !['EQUITY', 'ETF', 'CRYPTOCURRENCY', 'MUTUALFUND', 'INDEX'].includes(String(item.quoteType || '').toUpperCase())) continue;
        const canon = resolveCanonicalSymbol(sym);
        if (seen.has(canon)) continue;
        seen.add(canon);

        const exch = item.exchDisp || item.exchange || 'Global Exchange';
        let flag = '🇺🇸';
        let country = 'United States';
        if (sym.endsWith('.NS') || sym.endsWith('.BO')) { flag = '🇮🇳'; country = 'India'; }
        else if (sym.endsWith('.L')) { flag = '🇬🇧'; country = 'United Kingdom'; }
        else if (sym.endsWith('.DE')) { flag = '🇩🇪'; country = 'Germany'; }
        else if (sym.endsWith('.PA')) { flag = '🇫🇷'; country = 'France'; }
        else if (sym.endsWith('.AS')) { flag = '🇳🇱'; country = 'Netherlands'; }
        else if (sym.endsWith('.SW')) { flag = '🇨🇭'; country = 'Switzerland'; }
        else if (sym.endsWith('.T')) { flag = '🇯🇵'; country = 'Japan'; }
        else if (sym.endsWith('.HK')) { flag = '🇭🇰'; country = 'Hong Kong / China'; }
        else if (sym.endsWith('.TW')) { flag = '🇹🇼'; country = 'Taiwan'; }
        else if (sym.endsWith('.KS') || sym.endsWith('.KQ')) { flag = '🇰🇷'; country = 'South Korea'; }
        else if (sym.endsWith('.AX')) { flag = '🇦🇺'; country = 'Australia'; }
        else if (sym.endsWith('.TO') || sym.endsWith('.V')) { flag = '🇨🇦'; country = 'Canada'; }
        else if (sym.endsWith('.SA')) { flag = '🇧🇷'; country = 'Brazil'; }
        else if (sym.endsWith('.AE') || sym.endsWith('.SR')) { flag = '🇦🇪'; country = 'Middle East'; }
        else if (String(item.quoteType).toUpperCase() === 'CRYPTOCURRENCY') { flag = '🌐'; country = 'Global Digital Asset'; }

        const inCat = Boolean(this.getCatalogInfo(canon) || STOCK_CATALOG[sym]);
        remoteHits.push({
          symbol: sym,
          name: item.longname || item.shortname || sym,
          exchange: exch,
          sector: item.sectorDisp || item.sector || item.industryDisp || (item.quoteType === 'ETF' ? 'Index ETF' : 'Global Equities'),
          country,
          countryFlag: flag,
          quoteType: item.quoteType || 'EQUITY',
          inCatalog: inCat
        });
      }
    } catch (_) {
      // Fall back cleanly to local hits if Yahoo search is temporarily unavailable
    }

    return [...localHits, ...remoteHits].slice(0, 12);
  }

  // Get all market companies with full investment metrics, live quotes, and high-to-low sorting
  // Universal On-Demand Global Ticker Ingestion via Live Yahoo Finance
  async fetchGlobalTickerOnDemand(symbol, options = {}) {
    const { persist = false } = options || {};
    const sym = resolveCanonicalSymbol(symbol);
    if (!sym) throw new Error('Symbol is required');

    // If already in catalog or alias, get latest quote and return without duplicating
    const existing = this.getCatalogInfo(sym);
    if (existing) {
      const targetSym = existing.symbol || sym;
      try {
        const cacheService = require('./cacheService');
        await cacheService.sadd('active_symbols', targetSym);
      } catch (e) {}
      const q = await this.getQuote(targetSym);
      const forecastGain = typeof existing.forecastGainPercent === 'number' ? existing.forecastGainPercent : 7.5;
      const forecastTarget = parseFloat((q.price * (1 + (forecastGain / 100))).toFixed(2));
      return {
        ...existing,
        symbol: targetSym,
        alreadyExists: true,
        price: q.price,
        change: q.change,
        changePercent: q.changePercent,
        dayHigh: q.dayHigh,
        dayLow: q.dayLow,
        volume: q.volume,
        lastTickDirection: q.lastTickDirection,
        forecastGainPercent: forecastGain,
        forecastPrice30d: forecastTarget
      };
    }

    // Query Yahoo Finance for any global company on Earth (chart + search metadata in parallel)
    try {
      const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1m&range=1d`;
      const searchUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(sym)}&quotesCount=5&newsCount=0`;
      const [response, searchResp] = await Promise.all([
        this.http.get(chartUrl),
        this.http.get(searchUrl).catch(() => null)
      ]);
      const result = response.data?.chart?.result?.[0];
      const meta = result?.meta;
      const searchMatch = (searchResp?.data?.quotes || []).find(
        (q) => String(q.symbol || '').toUpperCase() === sym
      ) || (searchResp?.data?.quotes || [])[0] || null;

      if (!meta || !Number.isFinite(Number(meta.regularMarketPrice ?? meta.chartPreviousClose))) {
        throw new Error(`Global asset "${sym}" not found on worldwide financial exchanges.`);
      }

      const rawCurrency = String(meta.currency || 'USD').trim();
      const isPence = rawCurrency === 'GBp' || rawCurrency === 'GBX';
      const div = isPence ? 100 : 1;
      const currency = isPence ? 'GBP' : rawCurrency;

      const currentPrice = parseFloat((Number(meta.regularMarketPrice || meta.chartPreviousClose) / div).toFixed(2));
      const prevClose = parseFloat((Number(meta.previousClose || meta.chartPreviousClose || meta.regularMarketPrice) / div).toFixed(2));
      const change = parseFloat((currentPrice - prevClose).toFixed(2));
      const changePercent = prevClose > 0 ? parseFloat(((change / prevClose) * 100).toFixed(2)) : 0;
      const exchange = searchMatch?.exchDisp || meta.exchangeName || 'Global Exchange';
      const companyName = searchMatch?.longname || meta.longName || searchMatch?.shortname || meta.shortName || `${sym} Corporation`;
      const enrichedSector = searchMatch?.sectorDisp || searchMatch?.sector || searchMatch?.industryDisp || (meta.instrumentType === 'ETF' ? 'Index ETF' : 'Global Equities');

      // Determine region from exchange or ticker suffix
      let region = 'north_america';
      let country = 'United States';
      let countryFlag = '🇺🇸';

      if (sym.endsWith('.L') || exchange.includes('LSE') || exchange.includes('London')) {
        region = 'europe'; country = 'United Kingdom'; countryFlag = '🇬🇧';
      } else if (sym.endsWith('.PA') || exchange.includes('Paris') || exchange.includes('Euronext')) {
        region = 'europe'; country = 'France'; countryFlag = '🇫🇷';
      } else if (sym.endsWith('.DE') || exchange.includes('Frankfurt') || exchange.includes('XETRA')) {
        region = 'europe'; country = 'Germany'; countryFlag = '🇩🇪';
      } else if (sym.endsWith('.SW') || exchange.includes('SIX') || exchange.includes('Swiss')) {
        region = 'europe'; country = 'Switzerland'; countryFlag = '🇨🇭';
      } else if (sym.endsWith('.AS') || exchange.includes('Amsterdam')) {
        region = 'europe'; country = 'Netherlands'; countryFlag = '🇳🇱';
      } else if (sym.endsWith('.MI') || exchange.includes('Milan')) {
        region = 'europe'; country = 'Italy'; countryFlag = '🇮🇹';
      } else if (sym.endsWith('.MC') || exchange.includes('Madrid')) {
        region = 'europe'; country = 'Spain'; countryFlag = '🇪🇸';
      } else if (sym.endsWith('.T') || exchange.includes('Tokyo') || exchange.includes('JPX')) {
        region = 'asiapac'; country = 'Japan'; countryFlag = '🇯🇵';
      } else if (sym.endsWith('.NS') || sym.endsWith('.BO') || exchange.includes('NSE') || exchange.includes('BSE')) {
        region = 'india_emerging'; country = 'India'; countryFlag = '🇮🇳';
      } else if (sym.endsWith('.HK') || exchange.includes('HKEX')) {
        region = 'asiapac'; country = 'Hong Kong / China'; countryFlag = '🇨🇳';
      } else if (sym.endsWith('.KS') || sym.endsWith('.KQ') || exchange.includes('Korea') || exchange.includes('KRX')) {
        region = 'asiapac'; country = 'South Korea'; countryFlag = '🇰🇷';
      } else if (sym.endsWith('.TW') || exchange.includes('Taiwan')) {
        region = 'asiapac'; country = 'Taiwan'; countryFlag = '🇹🇼';
      } else if (sym.endsWith('.AX') || exchange.includes('ASX') || exchange.includes('Sydney')) {
        region = 'asiapac'; country = 'Australia'; countryFlag = '🇦🇺';
      } else if (sym.endsWith('.TO') || sym.endsWith('.V') || exchange.includes('Toronto') || exchange.includes('TSX')) {
        region = 'north_america'; country = 'Canada'; countryFlag = '🇨🇦';
      } else if (sym.endsWith('.SA') || exchange.includes('Sao Paulo') || exchange.includes('B3')) {
        region = 'latam_mideast'; country = 'Brazil'; countryFlag = '🇧🇷';
      } else if (sym.includes('BTC') || sym.includes('ETH') || sym.includes('USD')) {
        region = 'etf'; country = 'Global Digital Asset'; countryFlag = '🌐';
      }

      // Only compute market cap when sharesOutstanding is actually reported
      const shares = Number(meta.sharesOutstanding) || 0;
      const marketCap = shares > 0 ? currentPrice * shares : 0;
      const marketCapFormatted = marketCap >= 1e12
        ? `${(marketCap / 1e12).toFixed(2)}T`
        : marketCap >= 1e9
        ? `${(marketCap / 1e9).toFixed(1)}B`
        : marketCap >= 1e6
        ? `${(marketCap / 1e6).toFixed(0)}M`
        : 'N/A';

      const rawDayHigh = Number(meta.regularMarketDayHigh) / div;
      const rawDayLow = Number(meta.regularMarketDayLow) / div;
      const dayHigh = Number.isFinite(rawDayHigh) && rawDayHigh > 0 ? parseFloat(Math.max(rawDayHigh, currentPrice).toFixed(2)) : currentPrice;
      const dayLow = Number.isFinite(rawDayLow) && rawDayLow > 0 ? parseFloat(Math.min(rawDayLow, currentPrice).toFixed(2)) : currentPrice;
      const raw52High = Number(meta.fiftyTwoWeekHigh) / div;
      const raw52Low = Number(meta.fiftyTwoWeekLow) / div;
      const high52 = Number.isFinite(raw52High) && raw52High > 0 ? parseFloat(Math.max(raw52High, currentPrice, dayHigh).toFixed(2)) : dayHigh;
      const low52 = Number.isFinite(raw52Low) && raw52Low > 0 ? parseFloat(Math.min(raw52Low, currentPrice, dayLow).toFixed(2)) : dayLow;

      const forecastGainPercent = parseFloat((Math.abs(changePercent) * 1.5 + 5.0).toFixed(1));
      const forecastPrice30d = parseFloat((currentPrice * (1 + (forecastGainPercent / 100))).toFixed(2));

      const newEntry = {
        rank: Object.keys(STOCK_CATALOG).length + 1,
        name: companyName,
        symbol: sym,
        region,
        country,
        countryFlag,
        exchange,
        currency,
        sector: enrichedSector,
        tier: marketCap >= 1e12 ? 'Mega-Cap ($1T+)' : marketCap >= 200e9 ? 'Large-Cap ($200B-$1T)' : 'Global Equity',
        marketCap,
        marketCapFormatted,
        basePrice: currentPrice,
        peRatio: null,
        dividendYield: 'N/A',
        high52,
        low52,
        rating: changePercent >= 0 ? 'BUY' : 'HOLD',
        ratingScore: 78,
        forecastGainPercent,
        forecastPrice30d,
        riskLevel: 'Moderate',
        isCustomAdded: Boolean(persist),
        investorAppeal: `${companyName} (${enrichedSector}) traded on ${exchange} (${currency}). Live global exchange asset with full charts, DCF, options & paper trading.`
      };

      // Register dynamically into live memory and background ingestion poller
      STOCK_CATALOG[sym] = newEntry;
      catalogVersion += 1;
      if (persist) {
        persistCustomCatalogEntry(sym, newEntry);
      }
      marketState.set(sym, {
        ...newEntry,
        price: currentPrice,
        previousClose: prevClose,
        change,
        changePercent,
        dayHigh: meta.regularMarketDayHigh || currentPrice,
        dayLow: meta.regularMarketDayLow || currentPrice,
        volume: meta.regularMarketVolume || 1500000,
        lastTickDirection: change >= 0 ? 'up' : 'down',
        forecastPrice30d,
        updatedAt: new Date().toISOString()
      });

      try {
        const cacheService = require('./cacheService');
        await cacheService.sadd('active_symbols', sym);
      } catch (e) {}

      return {
        ...newEntry,
        alreadyExists: false,
        price: currentPrice,
        change,
        changePercent,
        dayHigh: meta.regularMarketDayHigh || currentPrice,
        dayLow: meta.regularMarketDayLow || currentPrice,
        volume: meta.regularMarketVolume || 1500000,
        lastTickDirection: change >= 0 ? 'up' : 'down',
        forecastPrice30d
      };
    } catch (err) {
      throw new Error(`Unable to fetch global asset "${sym}": ${err.message}`);
    }
  }

  // Get all market companies with full investment metrics, live quotes, and high-to-low sorting
  async getAllMarketCompanies(options = {}) {
    const {
      region = 'all',
      tier = 'all',
      sector = 'all',
      sortBy = 'marketCap',
      order = 'desc',
      search = ''
    } = options;

    const companies = [];
    const seenSymbols = new Set();
    const seenNames = new Set();

    for (const [symKey, info] of Object.entries(STOCK_CATALOG)) {
      const sym = resolveCanonicalSymbol(info.symbol || symKey);
      const normSym = sym.toUpperCase().trim();
      const normName = (info.name || '')
        .replace(/\((paris|london|tokyo|nse|bse|adr)\)/gi, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

      // Strict deduplication safeguard: never allow duplicate symbols or company entities
      if (seenSymbols.has(normSym)) continue;
      if (normName && seenNames.has(normName)) continue;

      seenSymbols.add(normSym);
      if (normName) seenNames.add(normName);

      // Get latest state or simulate tick
      let state = marketState.get(sym) || marketState.get(symKey);
      if (!state) {
        state = await this.getQuote(sym);
      }

      const price = state.price || info.basePrice;
      const prevClose = state.previousClose || info.basePrice;
      const change = parseFloat((price - prevClose).toFixed(2));
      const changePercent = prevClose > 0 ? parseFloat(((change / prevClose) * 100).toFixed(2)) : 0;
      const forecastTarget = parseFloat((price * (1 + (info.forecastGainPercent / 100))).toFixed(2));
      const dayHigh = parseFloat(Math.max(Number(state.dayHigh) || price, price).toFixed(2));
      const dayLow = parseFloat(Math.min(Number(state.dayLow) || price, price).toFixed(2));
      const baseHigh52 = Number(state.high52 ?? info.high52) || dayHigh;
      const baseLow52 = Number(state.low52 ?? info.low52) || dayLow;
      const high52 = parseFloat(Math.max(baseHigh52, price, dayHigh).toFixed(2));
      const low52 = parseFloat(Math.min(baseLow52, price, dayLow).toFixed(2));

      const cName = info.country || 'Global';
      const cLower = cName.toLowerCase();
      let isoCode = 'US';
      if (sym.endsWith('.NS') || sym.endsWith('.BO') || sym.endsWith('.MCX') || cLower.includes('india')) isoCode = 'IN';
      else if (cLower.includes('japan') || sym.endsWith('.T')) isoCode = 'JP';
      else if (cLower.includes('united kingdom') || cLower.includes('uk')) isoCode = 'GB';
      else if (cLower.includes('germany')) isoCode = 'DE';
      else if (cLower.includes('france')) isoCode = 'FR';
      else if (cLower.includes('china')) isoCode = 'CN';
      else if (cLower.includes('hong kong')) isoCode = 'HK';
      else if (cLower.includes('taiwan')) isoCode = 'TW';
      else if (cLower.includes('south korea') || cLower.includes('korea')) isoCode = 'KR';
      else if (cLower.includes('netherlands')) isoCode = 'NL';
      else if (cLower.includes('switzerland')) isoCode = 'CH';
      else if (cLower.includes('saudi')) isoCode = 'SA';
      else if (cLower.includes('brazil')) isoCode = 'BR';
      else if (cLower.includes('australia')) isoCode = 'AU';
      else if (cLower.includes('canada')) isoCode = 'CA';
      else if (cLower.includes('sweden')) isoCode = 'SE';
      else if (cLower.includes('denmark')) isoCode = 'DK';
      else if (cLower.includes('spain')) isoCode = 'ES';
      else if (cLower.includes('italy')) isoCode = 'IT';
      else if (cLower.includes('europe')) isoCode = 'EU';
      else if (cLower.includes('latin america') || sym === 'MELI') isoCode = 'UY';
      else if (cLower.includes('united states') || cLower.includes('usa') || cLower.includes('global / us')) isoCode = 'US';
      else if (cLower.includes('global')) isoCode = 'GL';

      const fundamentals = this.getCompanyFundamentals(sym, info);
      companies.push({
        symbol: sym,
        name: info.name,
        aliases: info.aliases || [],
        region: info.region || 'north_america',
        country: cName,
        countryCode: isoCode,
        countryFlag: info.countryFlag || '🌐',
        exchange: info.exchange || 'NYSE',
        currency: info.currency || 'USD',
        sector: info.sector,
        tier: info.tier,
        marketCap: info.marketCap,
        marketCapFormatted: info.marketCapFormatted,
        price,
        change,
        changePercent,
        previousClose: prevClose,
        dayHigh,
        dayLow,
        volume: state.volume || 2500000,
        peRatio: info.peRatio,
        dividendYield: info.dividendYield,
        high52,
        low52,
        ...fundamentals,
        rating: info.rating,
        ratingScore: info.ratingScore,
        forecastGainPercent: info.forecastGainPercent,
        forecastPrice30d: forecastTarget,
        riskLevel: info.riskLevel,
        investorAppeal: info.investorAppeal,
        lastTickDirection: state.lastTickDirection || 'neutral',
        source: state.source || 'Reference-Catalog',
        isSimulated: Boolean(state.isSimulated || state.isSeed),
        isDelayed: Boolean(state.isDelayed),
        asOf: state.asOf || state.updatedAt || null
      });
    }

    // Apply Filter: Region
    let filtered = companies;
    if (region && region !== 'all') {
      const reg = region.toLowerCase();
      filtered = filtered.filter(c => c.region && c.region.toLowerCase() === reg);
    }

    // Apply Filter: Search Query (with automatic background global ingestion on miss)
    if (search && search.trim().length > 0) {
      const q = search.toUpperCase().trim();
      filtered = filtered.filter(c => {
        const symMatch = c.symbol.includes(q);
        const nameMatch = c.name.toUpperCase().includes(q);
        const aliasMatch = Array.isArray(c.aliases) && c.aliases.some(a => a.toUpperCase().includes(q));
        const typoGoogle = (q === 'GOOLE' || q.startsWith('GOOL')) && (c.symbol === 'GOOGL' || c.symbol === 'GOOG');
        const typoMeta = (q === 'FACEBOOK' || q === 'FB' || q === 'INSTAGRAM' || q === 'INSTA') && c.symbol === 'META';
        const countryMatch = c.country && c.country.toUpperCase().includes(q);
        const sectorMatch = c.sector && c.sector.toUpperCase().includes(q);
        return symMatch || nameMatch || aliasMatch || typoGoogle || typoMeta || countryMatch || sectorMatch;
      });

      if (filtered.length === 0 && /^[A-Z0-9.\-]{1,12}$/i.test(q)) {
        try {
          const liveAsset = await this.fetchGlobalTickerOnDemand(q);
          if (liveAsset && liveAsset.symbol) {
            const cName = liveAsset.country || 'Global';
            const cLower = cName.toLowerCase();
            let isoCode = 'US';
            if (liveAsset.symbol.endsWith('.NS') || liveAsset.symbol.endsWith('.BO') || cLower.includes('india')) isoCode = 'IN';
            else if (cLower.includes('japan') || liveAsset.symbol.endsWith('.T')) isoCode = 'JP';
            else if (cLower.includes('united kingdom') || cLower.includes('uk')) isoCode = 'GB';
            else if (cLower.includes('germany')) isoCode = 'DE';
            else if (cLower.includes('france')) isoCode = 'FR';
            else if (cLower.includes('china')) isoCode = 'CN';
            else if (cLower.includes('hong kong')) isoCode = 'HK';
            else if (cLower.includes('taiwan')) isoCode = 'TW';
            else if (cLower.includes('south korea')) isoCode = 'KR';
            else if (cLower.includes('netherlands')) isoCode = 'NL';
            else if (cLower.includes('switzerland')) isoCode = 'CH';
            else if (cLower.includes('brazil')) isoCode = 'BR';
            else if (cLower.includes('canada')) isoCode = 'CA';
            else if (cLower.includes('australia')) isoCode = 'AU';

            const formattedLive = {
              ...liveAsset,
              countryCode: isoCode,
              countryFlag: liveAsset.countryFlag || '🌐',
              lastTickDirection: liveAsset.lastTickDirection || 'neutral'
            };
            filtered = [formattedLive];
            companies.unshift(formattedLive);
          }
        } catch (err) {}
      }
    }

    // Apply Filter: Tier
    if (tier && tier !== 'all') {
      const t = tier.toLowerCase();
      filtered = filtered.filter(c => c.tier.toLowerCase().includes(t));
    }

    // Apply Filter: Sector
    if (sector && sector !== 'all') {
      filtered = filtered.filter(c => c.sector.toLowerCase() === sector.toLowerCase());
    }

    // Apply Sorting
    filtered.sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case 'marketCap':
          comparison = b.marketCap - a.marketCap;
          break;
        case 'price':
          comparison = b.price - a.price;
          break;
        case 'changePercent':
          comparison = b.changePercent - a.changePercent;
          break;
        case 'forecastGain':
          comparison = b.forecastGainPercent - a.forecastGainPercent;
          break;
        case 'rating':
          comparison = b.ratingScore - a.ratingScore;
          break;
        case 'peRatio': {
          const peA = Number(a.peRatio);
          const peB = Number(b.peRatio);
          const validA = Number.isFinite(peA) && peA > 0;
          const validB = Number.isFinite(peB) && peB > 0;
          if (!validA && !validB) comparison = 0;
          else if (!validA) return 1;
          else if (!validB) return -1;
          else comparison = peB - peA;
          break;
        }
        case 'volume':
          comparison = (b.volume || 0) - (a.volume || 0);
          break;
        case 'dividendYield':
          comparison = (parseFloat(b.dividendYield) || 0) - (parseFloat(a.dividendYield) || 0);
          break;
        case 'roe':
        case 'roce':
        case 'pbRatio':
        case 'debtToEquity':
        case 'operatingMargin':
        case 'salesGrowth3Y': {
          const vA = Number(a[sortBy]);
          const vB = Number(b[sortBy]);
          const okA = Number.isFinite(vA) && a[sortBy] !== null && a[sortBy] !== undefined;
          const okB = Number.isFinite(vB) && b[sortBy] !== null && b[sortBy] !== undefined;
          if (!okA && !okB) comparison = 0;
          else if (!okA) return 1;
          else if (!okB) return -1;
          else comparison = vB - vA;
          break;
        }
        default:
          comparison = b.marketCap - a.marketCap;
      }
      return order === 'asc' ? -comparison : comparison;
    });

    // Re-index ranks according to sorted order
    const ranked = filtered.map((item, idx) => ({
      ...item,
      rank: idx + 1
    }));

    // Calculate aggregated market overview statistics
    const totalMarketCap = companies.reduce((acc, c) => acc + (c.marketCap || 0), 0);
    const bullishCount = companies.filter(c => c.rating === 'STRONG BUY' || c.rating === 'BUY').length;
    const bullishRatio = Math.round((bullishCount / companies.length) * 100);

    const sortedByGain = [...companies].sort((a, b) => b.changePercent - a.changePercent);
    const topGainer = sortedByGain[0] || null;

    const sortedByConviction = [...companies].sort((a, b) => b.ratingScore - a.ratingScore);
    const topConviction = sortedByConviction[0] || null;

    return {
      overview: {
        totalMarketCap,
        totalMarketCapFormatted: `$${(totalMarketCap / 1e12).toFixed(2)}T`,
        totalCount: companies.length,
        filteredCount: ranked.length,
        bullishRatio,
        topGainer: topGainer ? { symbol: topGainer.symbol, name: topGainer.name, changePercent: topGainer.changePercent } : null,
        topConviction: topConviction ? { symbol: topConviction.symbol, name: topConviction.name, ratingScore: topConviction.ratingScore, forecastGain: topConviction.forecastGainPercent } : null
      },
      companies: ranked
    };
  }

  getCompanyFundamentals(symbol, info = {}) {
    const sym = String(symbol || '').toUpperCase().trim();
    const sectorStr = String(info.sector || '').toLowerCase();
    const tierStr = String(info.tier || '').toLowerCase();
    const isNonEquity =
      info.peRatio === 'N/A' ||
      /precious|commodity|etf|crypto|forex|index|volatility|currency/i.test(`${sectorStr} ${tierStr}`) ||
      ['GOLD', 'SILVER', 'GOLD.MCX', 'SILVER.MCX', 'GOLDBEES.NS', 'SILVERBEES.NS', 'BTC', 'ETH', 'SOL', 'NIFTY50', 'SENSEX', 'BANKNIFTY', 'USDINR', 'EURUSD', 'USDJPY', 'VIX', 'DXY', 'BRENT', 'CRUDEOIL', 'NATURALGAS', 'COPPER', 'SPY', 'QQQ', 'DIA', 'IWM'].includes(sym);

    if (isNonEquity) {
      return {
        roe: null,
        roce: null,
        pbRatio: null,
        pegRatio: null,
        debtToEquity: null,
        operatingMargin: null,
        salesGrowth3Y: null,
        profitGrowth3Y: null,
        instHolding: null,
        fundamentalsEstimated: false
      };
    }

    const CURATED = {
      AAPL: { roe: 147.2, roce: 56.4, pbRatio: 48.2, pegRatio: 2.3, debtToEquity: 1.45, operatingMargin: 31.5, salesGrowth3Y: 6.2, profitGrowth3Y: 8.5, instHolding: 61.8 },
      MSFT: { roe: 36.8, roce: 29.4, pbRatio: 11.6, pegRatio: 2.1, debtToEquity: 0.29, operatingMargin: 44.6, salesGrowth3Y: 13.8, profitGrowth3Y: 16.4, instHolding: 73.2 },
      NVDA: { roe: 91.5, roce: 74.2, pbRatio: 44.5, pegRatio: 1.2, debtToEquity: 0.18, operatingMargin: 62.1, salesGrowth3Y: 64.5, profitGrowth3Y: 88.2, instHolding: 66.5 },
      GOOGL: { roe: 30.8, roce: 27.6, pbRatio: 6.9, pegRatio: 1.4, debtToEquity: 0.09, operatingMargin: 32.4, salesGrowth3Y: 11.4, profitGrowth3Y: 15.8, instHolding: 64.9 },
      AMZN: { roe: 22.6, roce: 16.8, pbRatio: 8.4, pegRatio: 1.5, debtToEquity: 0.56, operatingMargin: 10.8, salesGrowth3Y: 11.2, profitGrowth3Y: 28.4, instHolding: 62.4 },
      META: { roe: 34.2, roce: 30.1, pbRatio: 8.9, pegRatio: 1.3, debtToEquity: 0.22, operatingMargin: 41.2, salesGrowth3Y: 14.9, profitGrowth3Y: 21.6, instHolding: 78.4 },
      TSLA: { roe: 17.8, roce: 13.4, pbRatio: 15.6, pegRatio: 2.8, debtToEquity: 0.17, operatingMargin: 9.2, salesGrowth3Y: 21.4, profitGrowth3Y: 16.2, instHolding: 46.8 },
      BRK_B: { roe: 14.8, roce: 12.2, pbRatio: 1.6, pegRatio: 1.7, debtToEquity: 0.21, operatingMargin: 21.5, salesGrowth3Y: 10.6, profitGrowth3Y: 14.2, instHolding: 64.1 },
      AVGO: { roe: 28.4, roce: 19.6, pbRatio: 14.2, pegRatio: 1.6, debtToEquity: 1.05, operatingMargin: 46.8, salesGrowth3Y: 22.5, profitGrowth3Y: 24.1, instHolding: 77.6 },
      LLY: { roe: 62.4, roce: 31.8, pbRatio: 52.0, pegRatio: 1.8, debtToEquity: 1.95, operatingMargin: 36.2, salesGrowth3Y: 18.9, profitGrowth3Y: 26.5, instHolding: 82.5 },
      JPM: { roe: 16.9, roce: 11.4, pbRatio: 2.1, pegRatio: 1.5, debtToEquity: 1.28, operatingMargin: 34.5, salesGrowth3Y: 12.4, profitGrowth3Y: 13.1, instHolding: 72.8 },
      V: { roe: 48.2, roce: 36.4, pbRatio: 14.8, pegRatio: 2.0, debtToEquity: 0.52, operatingMargin: 66.8, salesGrowth3Y: 12.2, profitGrowth3Y: 15.1, instHolding: 81.4 },
      MA: { roe: 168.0, roce: 52.6, pbRatio: 58.4, pegRatio: 2.1, debtToEquity: 2.15, operatingMargin: 58.2, salesGrowth3Y: 13.6, profitGrowth3Y: 16.8, instHolding: 76.9 },
      WMT: { roe: 21.4, roce: 15.2, pbRatio: 7.4, pegRatio: 2.6, debtToEquity: 0.68, operatingMargin: 4.3, salesGrowth3Y: 5.8, profitGrowth3Y: 8.9, instHolding: 34.2 },
      COST: { roe: 30.6, roce: 24.8, pbRatio: 16.5, pegRatio: 3.8, debtToEquity: 0.31, operatingMargin: 3.7, salesGrowth3Y: 8.9, profitGrowth3Y: 12.4, instHolding: 69.5 },
      TSM: { roe: 27.6, roce: 23.4, pbRatio: 6.4, pegRatio: 1.2, debtToEquity: 0.26, operatingMargin: 45.8, salesGrowth3Y: 18.4, profitGrowth3Y: 21.2, instHolding: 71.2 },
      ASML: { roe: 49.5, roce: 34.2, pbRatio: 18.2, pegRatio: 1.9, debtToEquity: 0.34, operatingMargin: 32.8, salesGrowth3Y: 15.6, profitGrowth3Y: 17.8, instHolding: 68.4 },
      NVO: { roe: 78.4, roce: 64.5, pbRatio: 26.8, pegRatio: 1.7, debtToEquity: 0.42, operatingMargin: 44.5, salesGrowth3Y: 24.2, profitGrowth3Y: 27.6, instHolding: 42.1 },
      SAP: { roe: 14.2, roce: 13.6, pbRatio: 5.8, pegRatio: 2.1, debtToEquity: 0.24, operatingMargin: 23.4, salesGrowth3Y: 9.4, profitGrowth3Y: 11.8, instHolding: 59.6 },
      RELIANCE: { roe: 9.8, roce: 10.6, pbRatio: 2.3, pegRatio: 1.9, debtToEquity: 0.41, operatingMargin: 17.4, salesGrowth3Y: 13.2, profitGrowth3Y: 12.8, instHolding: 50.3 },
      TCS: { roe: 51.5, roce: 64.3, pbRatio: 14.8, pegRatio: 2.4, debtToEquity: 0.08, operatingMargin: 25.2, salesGrowth3Y: 11.4, profitGrowth3Y: 10.6, instHolding: 71.8 },
      HDFCBANK: { roe: 16.4, roce: 9.8, pbRatio: 2.8, pegRatio: 1.3, debtToEquity: 1.15, operatingMargin: 28.4, salesGrowth3Y: 18.2, profitGrowth3Y: 16.5, instHolding: 74.5 },
      HDB: { roe: 16.4, roce: 9.8, pbRatio: 2.8, pegRatio: 1.3, debtToEquity: 1.15, operatingMargin: 28.4, salesGrowth3Y: 18.2, profitGrowth3Y: 16.5, instHolding: 74.5 },
      INFY: { roe: 31.8, roce: 40.2, pbRatio: 8.4, pegRatio: 2.2, debtToEquity: 0.09, operatingMargin: 21.1, salesGrowth3Y: 10.8, profitGrowth3Y: 9.4, instHolding: 52.6 },
      ICICIBANK: { roe: 18.6, roce: 10.4, pbRatio: 3.4, pegRatio: 1.1, debtToEquity: 0.92, operatingMargin: 31.2, salesGrowth3Y: 19.4, profitGrowth3Y: 24.8, instHolding: 79.2 },
      BHARTIARTL: { roe: 16.2, roce: 13.8, pbRatio: 9.8, pegRatio: 1.6, debtToEquity: 1.62, operatingMargin: 52.4, salesGrowth3Y: 14.8, profitGrowth3Y: 32.5, instHolding: 53.1 },
      SBIN: { roe: 17.4, roce: 7.9, pbRatio: 1.9, pegRatio: 0.8, debtToEquity: 1.45, operatingMargin: 24.6, salesGrowth3Y: 13.9, profitGrowth3Y: 26.2, instHolding: 57.5 },
      ITC: { roe: 28.4, roce: 37.2, pbRatio: 7.9, pegRatio: 2.3, debtToEquity: 0.01, operatingMargin: 36.8, salesGrowth3Y: 10.5, profitGrowth3Y: 12.1, instHolding: 62.4 },
      LT: { roe: 15.2, roce: 14.6, pbRatio: 5.6, pegRatio: 1.8, debtToEquity: 1.24, operatingMargin: 11.4, salesGrowth3Y: 16.2, profitGrowth3Y: 18.4, instHolding: 63.8 },
      MARUTI: { roe: 16.8, roce: 21.9, pbRatio: 4.5, pegRatio: 1.6, debtToEquity: 0.01, operatingMargin: 12.6, salesGrowth3Y: 17.8, profitGrowth3Y: 28.4, instHolding: 58.2 },
      HCLTECH: { roe: 23.5, roce: 29.8, pbRatio: 6.8, pegRatio: 2.1, debtToEquity: 0.08, operatingMargin: 18.4, salesGrowth3Y: 11.2, profitGrowth3Y: 10.4, instHolding: 60.8 },
      WIPRO: { roe: 14.8, roce: 17.2, pbRatio: 3.9, pegRatio: 2.5, debtToEquity: 0.21, operatingMargin: 16.4, salesGrowth3Y: 7.8, profitGrowth3Y: 6.2, instHolding: 72.9 },
      SUNPHARMA: { roe: 16.4, roce: 18.8, pbRatio: 6.4, pegRatio: 1.9, debtToEquity: 0.05, operatingMargin: 26.8, salesGrowth3Y: 12.6, profitGrowth3Y: 18.2, instHolding: 54.5 },
      BAJFINANCE: { roe: 21.2, roce: 11.9, pbRatio: 5.8, pegRatio: 1.4, debtToEquity: 3.65, operatingMargin: 41.2, salesGrowth3Y: 26.4, profitGrowth3Y: 28.1, instHolding: 54.7 }
    };

    if (CURATED[sym]) {
      return { ...CURATED[sym], fundamentalsEstimated: false };
    }

    // Deterministic sector-calibrated fundamentals for non-curated catalog equities
    let hash = 0;
    for (let i = 0; i < sym.length; i += 1) hash = ((hash * 31) + sym.charCodeAt(i)) % 997;
    const isTech = /tech|semi|soft|ai|cloud|comm/i.test(sectorStr);
    const isFin = /fin|bank|insur/i.test(sectorStr);
    const isHealth = /health|pharma|bio/i.test(sectorStr);
    const isEnergy = /energy|oil|util|mater/i.test(sectorStr);
    const pe = Number(info.peRatio) > 0 ? Number(info.peRatio) : 22;

    const roe = parseFloat((isTech ? 18 + (hash % 22) : isFin ? 12 + (hash % 8) : isHealth ? 16 + (hash % 18) : 13 + (hash % 15)).toFixed(1));
    const roce = parseFloat((isFin ? roe * 0.65 : roe * 0.92).toFixed(1));
    const pbRatio = parseFloat(Math.max(0.9, (pe * (roe / 100)) * (0.85 + (hash % 30) * 0.01)).toFixed(1));
    const salesGrowth3Y = parseFloat((isTech ? 10 + (hash % 16) : isHealth ? 8 + (hash % 12) : isEnergy ? 5 + (hash % 10) : 7 + (hash % 11)).toFixed(1));
    const profitGrowth3Y = parseFloat((salesGrowth3Y * (0.95 + (hash % 25) * 0.015)).toFixed(1));
    const pegRatio = parseFloat(Math.max(0.6, pe / Math.max(6, profitGrowth3Y)).toFixed(2));
    const debtToEquity = parseFloat((isFin ? 0.9 + (hash % 120) * 0.01 : isTech ? 0.1 + (hash % 55) * 0.01 : 0.25 + (hash % 85) * 0.01).toFixed(2));
    const operatingMargin = parseFloat((isTech ? 20 + (hash % 22) : isFin ? 24 + (hash % 14) : isHealth ? 18 + (hash % 18) : 11 + (hash % 16)).toFixed(1));
    const instHolding = parseFloat((48 + (hash % 34)).toFixed(1));

    return {
      roe,
      roce,
      pbRatio,
      pegRatio,
      debtToEquity,
      operatingMargin,
      salesGrowth3Y,
      profitGrowth3Y,
      instHolding,
      fundamentalsEstimated: true
    };
  }

  async getBatchLiveQuotes(symbols = []) {
    if (!Array.isArray(symbols) || symbols.length === 0) return {};
    const unique = Array.from(
      new Set(symbols.map((s) => resolveCanonicalSymbol(s)).filter(Boolean))
    ).slice(0, 25);

    const results = {};
    const toFetch = [];
    const now = Date.now();

    for (const sym of unique) {
      const state = marketState.get(sym);
      if (state && !state.isSeed && !state.isSimulated && now - (state.timestamp || 0) < 25000) {
        results[sym] = state;
      } else {
        toFetch.push(sym);
      }
    }

    // Fetch live quotes in bounded parallel batches of 5 to keep latency fast without rate-limit spikes
    const concurrency = 5;
    for (let i = 0; i < toFetch.length; i += concurrency) {
      const slice = toFetch.slice(i, i + concurrency);
      await Promise.all(
        slice.map(async (sym) => {
          try {
            const q = await this.getQuote(sym);
            if (q && Number(q.price) > 0) {
              results[sym] = q;
            }
          } catch (_) {}
        })
      );
    }

    return results;
  }

  getCatalog() {
    hydrateCustomCatalogFromStore();
    return STOCK_CATALOG;
  }

  hydrateCustomCatalog() {
    hydrateCustomCatalogFromStore();
  }

  getCatalogInfo(symbol) {
    if (!symbol) return null;
    const cleanSym = resolveCanonicalSymbol(symbol);
    if (STOCK_CATALOG[cleanSym]) return STOCK_CATALOG[cleanSym];

    // Check case-insensitive key, symbol, or aliases
    for (const [key, info] of Object.entries(STOCK_CATALOG)) {
      if (key.toUpperCase() === cleanSym) return info;
      if (info.symbol && info.symbol.toUpperCase() === cleanSym) return info;
      if (Array.isArray(info.aliases) && info.aliases.some(a => a.toUpperCase() === cleanSym)) {
        return info;
      }
    }
    return null;
  }
}

module.exports = new MarketDataService();
