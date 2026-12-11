/**
 * AuraTrade Institutional Catalog Expansion Pack (+127 Curated Global, US, India NSE & ETF Assets)
 * Automatically merged into STOCK_CATALOG at startup so every company gets full live quotes,
 * multi-timeframe charts, deep company intel, 5-year financials & DCF valuation, options chains,
 * AI predictions, screener filters, watchlists, alerts, and paper trading.
 */

const REGION_META = {
  US: { region: 'north_america', country: 'United States', countryFlag: '🇺🇸', currency: 'USD' },
  IN: { region: 'india_emerging', country: 'India', countryFlag: '🇮🇳', currency: 'INR', exchange: 'NSE' },
  DE: { region: 'europe', country: 'Germany', countryFlag: '🇩🇪', currency: 'EUR', exchange: 'XETRA' },
  GB: { region: 'europe', country: 'United Kingdom', countryFlag: '🇬🇧', currency: 'GBP', exchange: 'LSE' },
  FR: { region: 'europe', country: 'France', countryFlag: '🇫🇷', currency: 'EUR', exchange: 'Euronext Paris' },
  NL: { region: 'europe', country: 'Netherlands', countryFlag: '🇳🇱', currency: 'EUR', exchange: 'Euronext Amsterdam' },
  JP: { region: 'asiapac', country: 'Japan', countryFlag: '🇯🇵', currency: 'JPY', exchange: 'TSE' },
  TW: { region: 'asiapac', country: 'Taiwan', countryFlag: '🇹🇼', currency: 'TWD', exchange: 'TWSE' },
  KR: { region: 'asiapac', country: 'South Korea', countryFlag: '🇰🇷', currency: 'KRW', exchange: 'KRX' },
  SG: { region: 'asiapac', country: 'Singapore', countryFlag: '🇸🇬', currency: 'USD', exchange: 'NYSE' },
  CN: { region: 'asiapac', country: 'China', countryFlag: '🇨🇳', currency: 'USD', exchange: 'NYSE' },
  AU: { region: 'asiapac', country: 'Australia', countryFlag: '🇦🇺', currency: 'AUD', exchange: 'ASX' },
  AE: { region: 'latam_mideast', country: 'UAE', countryFlag: '🇦🇪', currency: 'AED', exchange: 'DFM' },
  ETF: { region: 'etf', country: 'United States', countryFlag: '🇺🇸', currency: 'USD' }
};

function fmtCap(capUsd, currency) {
  const sym = currency === 'INR' ? '₹' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : currency === 'JPY' ? '¥' : '$';
  if (capUsd >= 1e12) return `${sym}${(capUsd / 1e12).toFixed(2)}T`;
  if (capUsd >= 1e9) return `${sym}${(capUsd / 1e9).toFixed(1)}B`;
  return `${sym}${(capUsd / 1e6).toFixed(0)}M`;
}

function inferTier(capUsd, isEtf) {
  if (isEtf) return 'Index & Sector ETF';
  if (capUsd >= 200e9) return 'Large-Cap ($200B-$1T)';
  if (capUsd >= 50e9) return 'Large-Cap ($50B-$200B)';
  if (capUsd >= 10e9) return 'Mid-Large Cap ($10B-$50B)';
  return 'Growth Mid-Cap ($2B-$10B)';
}

/**
 * Tuple format:
 * [symbol, name, regCode, exchange, sector, capBillions, basePrice, pe, divYield, high52, low52, rating, score, gainPct, risk, appeal, aliases?]
 */
const EXPANSION_ROWS = [
  // =========================================================================
  // 1. INDIA NSE NIFTY NEXT 50 & HIGH-CONVICTION LEADERS (54)
  // =========================================================================
  ['TRENT.NS', 'Trent Limited', 'IN', 'NSE', 'Consumer Retail', 28.5, 6280, 118.4, '0.1%', 8345, 4490, 'STRONG BUY', 90, 12.6, 'Growth / High', 'Tata Group retail powerhouse scaling Zudio & Westside with industry-leading same-store sales growth.', ['Zudio', 'Tata Trent']],
  ['ETERNAL.NS', 'Eternal Limited (Zomato)', 'IN', 'NSE', 'Consumer Tech', 26.8, 248, 145.0, '0.0%', 304, 189, 'STRONG BUY', 89, 13.8, 'Growth / High', 'India food-delivery and Blinkit quick-commerce leader capturing rapid urban convenience demand.', ['Zomato', 'Blinkit']],
  ['SWIGGY.NS', 'Swiggy Limited', 'IN', 'NSE', 'Consumer Tech', 11.4, 412, null, '0.0%', 617, 315, 'BUY', 81, 11.4, 'High Growth / Volatile', 'Dual food delivery and Instamart quick-commerce platform expanding dark-store density across India.', ['Instamart']],
  ['HAL.NS', 'Hindustan Aeronautics Ltd', 'IN', 'NSE', 'Aerospace & Defense', 34.2, 4380, 36.2, '0.9%', 5674, 3046, 'STRONG BUY', 92, 12.1, 'Moderate', 'Premier Indian aerospace defense prime with multi-year Tejas fighter and helicopter order book.', ['HAL']],
  ['BEL.NS', 'Bharat Electronics Ltd', 'IN', 'NSE', 'Aerospace & Defense', 27.6, 318, 44.8, '0.7%', 341, 221, 'STRONG BUY', 91, 11.5, 'Moderate', 'Defense electronics monopoly supplying radar, EW systems, and tactical avionics for Make-in-India.', ['BEL']],
  ['JIOFIN.NS', 'Jio Financial Services Ltd', 'IN', 'NSE', 'Financial Services', 21.4, 286, 112.0, '0.0%', 394, 198, 'BUY', 84, 10.8, 'Moderate / Growth', 'Reliance-backed NBFC, payments, and BlackRock asset management joint venture.', ['JioFin', 'Jio Financial']],
  ['INDIGO.NS', 'InterGlobe Aviation Ltd (IndiGo)', 'IN', 'NSE', 'Airlines & Travel', 22.8, 4960, 26.4, '0.0%', 5265, 3510, 'STRONG BUY', 88, 10.2, 'Moderate', 'Dominant 62% Indian domestic aviation market share with expanding international Airbus fleet.', ['IndiGo']],
  ['DLF.NS', 'DLF Limited', 'IN', 'NSE', 'Real Estate', 21.5, 745, 58.2, '0.7%', 967, 601, 'BUY', 84, 9.8, 'Moderate', 'India largest listed luxury residential developer and Grade-A commercial office REIT portfolio.', ['DLF']],
  ['VBL.NS', 'Varun Beverages Limited', 'IN', 'NSE', 'Consumer Staples', 22.4, 542, 68.5, '0.2%', 681, 419, 'STRONG BUY', 89, 11.2, 'Moderate', 'PepsiCo largest franchise bottler outside the US with rapid Africa and India distribution growth.', ['Pepsi India']],
  ['PIDILITIND.NS', 'Pidilite Industries Ltd', 'IN', 'NSE', 'Specialty Chemicals', 17.8, 2980, 74.2, '0.5%', 3415, 2620, 'BUY', 85, 8.6, 'Low / Quality', 'Unrivaled consumer adhesives moat via Fevicol, Dr. Fixit, and waterproofing franchises.', ['Fevicol', 'Pidilite']],
  ['SIEMENS.NS', 'Siemens Limited India', 'IN', 'NSE', 'Industrial Tech', 24.5, 5840, 78.6, '0.2%', 8129, 4880, 'BUY', 86, 10.4, 'Moderate', 'Grid modernization, rail electrification, and smart factory automation leader in India.', ['Siemens India']],
  ['DIXON.NS', 'Dixon Technologies (India)', 'IN', 'NSE', 'Electronics Manufacturing', 10.6, 14950, 124.0, '0.0%', 19148, 8620, 'STRONG BUY', 90, 14.5, 'Growth / High', 'Flagship PLI electronics EMS champion manufacturing smartphones, laptops, and consumer appliances.', ['Dixon']],
  ['IRCTC.NS', 'Indian Railway Catering & Tourism', 'IN', 'NSE', 'Travel & Internet', 7.4, 785, 48.2, '0.8%', 1138, 656, 'BUY', 82, 9.2, 'Moderate', 'Monopoly online railway ticketing, catering, and Rail Neer platform with 80%+ digital margins.', ['IRCTC']],
  ['POLICYBZR.NS', 'PB Fintech Limited (Policybazaar)', 'IN', 'NSE', 'Fintech & Insurance', 8.9, 1640, 215.0, '0.0%', 2246, 1155, 'BUY', 84, 12.0, 'Growth / High', 'India dominant online insurance and credit marketplace scaling high-margin renewal commissions.', ['Policybazaar', 'Paisabazaar']],
  ['MAZDOCK.NS', 'Mazagon Dock Shipbuilders', 'IN', 'NSE', 'Aerospace & Defense', 11.8, 2480, 41.5, '0.9%', 2930, 1120, 'STRONG BUY', 88, 11.8, 'Moderate / Growth', 'Premier naval shipyard building Scorpene submarines and stealth destroyers for the Indian Navy.', ['Mazagon Dock']],
  ['POLYCAB.NS', 'Polycab India Limited', 'IN', 'NSE', 'Electrical Equipment', 10.4, 5860, 46.8, '0.5%', 7605, 4555, 'BUY', 86, 10.5, 'Moderate', 'India #1 wires and cables manufacturer benefiting from power transmission and real estate capex.', ['Polycab']],
  ['SUZLON.NS', 'Suzlon Energy Limited', 'IN', 'NSE', 'Renewable Energy', 9.2, 57.5, 62.4, '0.0%', 86.0, 37.9, 'BUY', 83, 13.4, 'High Growth / Volatile', 'Turnaround wind turbine leader capturing India 500 GW renewable energy grid expansion.', ['Suzlon']],
  ['CHOLAFIN.NS', 'Cholamandalam Investment & Finance', 'IN', 'NSE', 'Financial Services', 14.2, 1435, 29.4, '0.1%', 1652, 1140, 'STRONG BUY', 88, 10.6, 'Moderate', 'Murugappa Group diversified vehicle, SME, and housing finance compounder with pristine asset quality.', ['Chola Finance']],
  ['ABB.NS', 'ABB India Limited', 'IN', 'NSE', 'Industrial Tech', 14.5, 5760, 64.5, '0.6%', 9149, 4890, 'BUY', 85, 9.9, 'Moderate', 'Electrification, motion drives, and industrial robotics leader serving Indian data centers and factories.', ['ABB India']],
  ['TVSMOTOR.NS', 'TVS Motor Company Ltd', 'IN', 'NSE', 'Automotive & EV', 14.1, 2510, 52.8, '0.3%', 2958, 1980, 'STRONG BUY', 88, 10.8, 'Moderate', 'Fastest-growing Indian two-wheeler & iQube electric scooter OEM expanding global exports.', ['TVS Motor']],
  ['HAVELLS.NS', 'Havells India Limited', 'IN', 'NSE', 'Consumer Electricals', 11.6, 1565, 66.2, '0.6%', 2106, 1410, 'BUY', 84, 8.9, 'Low / Quality', 'Premium FMEG brand spanning switchgear, cables, lighting, and Lloyd air conditioners.', ['Havells']],
  ['BHEL.NS', 'Bharat Heavy Electricals Ltd', 'IN', 'NSE', 'Power & Industrials', 8.8, 214, 142.0, '0.1%', 335, 176, 'HOLD', 76, 8.4, 'Moderate / Cyclical', 'State-owned thermal power equipment, rail propulsion, and grid transformer engineering giant.', ['BHEL']],
  ['GAIL.NS', 'GAIL (India) Limited', 'IN', 'NSE', 'Energy & Utilities', 14.6, 188, 12.4, '3.1%', 246, 150, 'BUY', 83, 8.5, 'Low / Income', 'India national natural gas pipeline transmission utility and petrochemical processor.', ['GAIL']],
  ['IOC.NS', 'Indian Oil Corporation Ltd', 'IN', 'NSE', 'Energy & Refining', 22.1, 134, 9.8, '5.4%', 186, 111, 'BUY', 81, 7.6, 'Low / Income', 'India largest downstream oil refiner and fuel marketing network offering high dividend yield.', ['Indian Oil']],
  ['BPCL.NS', 'Bharat Petroleum Corp Ltd', 'IN', 'NSE', 'Energy & Refining', 14.9, 291, 9.2, '4.8%', 376, 234, 'BUY', 82, 8.2, 'Low / Income', 'High-efficiency Indian refiner and retail fuel distributor with strong free cash flow.', ['BPCL']],
  ['VEDL.NS', 'Vedanta Limited', 'IN', 'NSE', 'Metals & Mining', 20.4, 442, 16.5, '6.8%', 527, 362, 'BUY', 83, 9.4, 'Moderate / Cyclical', 'Diversified zinc, aluminum, oil, and silver producer undergoing value-unlocking demerger.', ['Vedanta']],
  ['SHREECEM.NS', 'Shree Cement Limited', 'IN', 'NSE', 'Building Materials', 12.1, 28450, 56.4, '0.4%', 30737, 23500, 'HOLD', 79, 7.5, 'Low / Quality', 'Cost-efficient Indian cement producer with industry-leading green power captive capacity.', ['Shree Cement']],
  ['GODREJCP.NS', 'Godrej Consumer Products', 'IN', 'NSE', 'Consumer Staples', 13.8, 1145, 58.6, '1.3%', 1541, 979, 'BUY', 83, 8.8, 'Low / Defensive', 'Household insecticides, personal care, and emerging-markets FMCG leader.', ['Godrej Consumer']],
  ['DABUR.NS', 'Dabur India Limited', 'IN', 'NSE', 'Consumer Staples', 10.7, 512, 48.2, '1.1%', 672, 458, 'HOLD', 78, 7.8, 'Low / Defensive', 'Ayurvedic healthcare, oral care, and Real fruit juice FMCG franchise with deep rural reach.', ['Dabur']],
  ['MARICO.NS', 'Marico Limited', 'IN', 'NSE', 'Consumer Staples', 9.9, 652, 52.1, '1.5%', 736, 515, 'BUY', 82, 8.4, 'Low / Defensive', 'Parachute and Saffola market leader scaling digital-first personal care & healthy foods.', ['Marico']],
  ['ICICIGI.NS', 'ICICI Lombard General Insurance', 'IN', 'NSE', 'Insurance', 10.6, 1810, 36.8, '0.6%', 2301, 1595, 'BUY', 85, 9.5, 'Low / Quality', 'India largest private general insurer across motor, health, and corporate risk lines.', ['ICICI Lombard']],
  ['SBILIFE.NS', 'SBI Life Insurance Company', 'IN', 'NSE', 'Insurance', 18.2, 1540, 68.4, '0.2%', 1936, 1372, 'STRONG BUY', 88, 10.2, 'Low / Quality', 'Bank-backed life insurance leader leveraging SBI massive branch network with lowest expense ratio.', ['SBI Life']],
  ['HDFCLIFE.NS', 'HDFC Life Insurance Company', 'IN', 'NSE', 'Insurance', 16.9, 668, 81.2, '0.3%', 761, 511, 'BUY', 85, 9.6, 'Low / Quality', 'Innovative private life insurer leading in protection, annuities, and ULIP wealth products.', ['HDFC Life']],
  ['AMBUJACEM.NS', 'Ambuja Cements Limited', 'IN', 'NSE', 'Building Materials', 15.8, 542, 34.6, '0.4%', 706, 453, 'BUY', 83, 9.8, 'Moderate', 'Adani Group flagship cement platform rapidly expanding pan-India clinker & grinding capacity.', ['Ambuja Cement']],
  ['PERSISTENT.NS', 'Persistent Systems Limited', 'IN', 'NSE', 'IT Services & AI', 10.2, 5580, 64.5, '0.5%', 6788, 3232, 'STRONG BUY', 90, 12.8, 'Growth / High', 'Fastest-growing mid-tier Indian digital engineering and GenAI product engineering firm.', ['Persistent']],
  ['COFORGE.NS', 'Coforge Limited', 'IN', 'NSE', 'IT Services & AI', 6.4, 7920, 58.2, '1.0%', 10026, 4291, 'BUY', 86, 11.4, 'Growth / Moderate', 'Specialized travel, insurance, and banking cloud transformation engineering leader.', ['Coforge']],
  ['LTIM.NS', 'LTIMindtree Limited', 'IN', 'NSE', 'IT Services & AI', 17.5, 4980, 31.8, '1.3%', 6767, 4513, 'BUY', 84, 9.6, 'Moderate', 'L&T Group Tier-1 IT services powerhouse combining enterprise ERP with cloud & data analytics.', ['LTIMindtree']],
  ['MPHASIS.NS', 'Mphasis Limited', 'IN', 'NSE', 'IT Services & AI', 5.8, 2590, 29.4, '2.1%', 3237, 2190, 'HOLD', 79, 8.2, 'Moderate', 'Blackstone-backed banking and capital markets cloud modernization specialist.', ['Mphasis']],
  ['DMART.NS', 'Avenue Supermarts Ltd (DMart)', 'IN', 'NSE', 'Consumer Retail', 29.4, 3820, 88.5, '0.0%', 5484, 3340, 'BUY', 85, 9.5, 'Moderate', 'Everyday-low-price Indian hypermarket leader with owned store real estate and high inventory turns.', ['DMart']],
  ['BAJAJHLDNG.NS', 'Bajaj Holdings & Investment', 'IN', 'NSE', 'Financial Services', 15.6, 11850, 18.9, '1.1%', 12770, 7890, 'BUY', 85, 9.2, 'Low / Quality', 'Core investment holding company owning major stakes in Bajaj Auto and Bajaj Finserv.', ['Bajaj Holdings']],
  ['TATAPOWER.NS', 'Tata Power Company Limited', 'IN', 'NSE', 'Renewable Energy', 14.8, 392, 32.4, '0.5%', 494, 326, 'BUY', 86, 10.6, 'Moderate', 'Integrated Indian utility scaling solar manufacturing, EV charging stations, and distribution.', ['Tata Power']],
  ['PFC.NS', 'Power Finance Corporation', 'IN', 'NSE', 'Financial Services', 16.5, 424, 6.8, '3.2%', 580, 357, 'BUY', 85, 10.4, 'Moderate / Value', 'Maharatna sovereign-backed power & renewable infrastructure lender trading at deep value P/E.', ['PFC']],
  ['RECLTD.NS', 'REC Limited', 'IN', 'NSE', 'Financial Services', 14.1, 452, 7.6, '3.5%', 654, 357, 'BUY', 85, 10.8, 'Moderate / Value', 'Premier Indian grid, solar, and transmission financing NBFC with strong RoE and dividend payout.', ['REC']],
  ['SHRIRAMFIN.NS', 'Shriram Finance Limited', 'IN', 'NSE', 'Financial Services', 14.6, 658, 14.8, '1.5%', 730, 438, 'STRONG BUY', 88, 10.9, 'Moderate', 'Nifty 50 commercial vehicle and MSME lending powerhouse with wide rural net interest margins.', ['Shriram Finance']],
  ['BANKBARODA.NS', 'Bank of Baroda', 'IN', 'NSE', 'Banking', 13.9, 228, 6.1, '3.3%', 299, 190, 'BUY', 83, 9.1, 'Moderate / Value', 'Top Indian PSU universal bank with strong corporate credit growth and clean asset quality.', ['BoB', 'Bank of Baroda']],
  ['PNB.NS', 'Punjab National Bank', 'IN', 'NSE', 'Banking', 13.1, 98.5, 7.8, '1.5%', 142, 85.4, 'HOLD', 79, 8.6, 'Moderate', 'Major Indian public-sector retail & agricultural bank benefiting from improved NPA recoveries.', ['PNB']],
  ['NAUKRI.NS', 'Info Edge (India) Limited', 'IN', 'NSE', 'Consumer Tech', 11.4, 7420, 96.0, '0.3%', 9194, 5400, 'BUY', 85, 10.4, 'Growth / Moderate', 'Operator of Naukri.com, 99acres, and Jeevansathi plus strategic stakes in Eternal & PB Fintech.', ['Naukri', 'Info Edge']],
  ['MUTHOOTFIN.NS', 'Muthoot Finance Limited', 'IN', 'NSE', 'Gold & Financial Services', 10.8, 2280, 18.6, '1.1%', 2445, 1580, 'STRONG BUY', 89, 11.2, 'Moderate', 'India largest gold-loan NBFC directly benefiting from rising domestic bullion prices and demand.', ['Muthoot Finance']],
  ['LODHA.NS', 'Macrotech Developers (Lodha)', 'IN', 'NSE', 'Real Estate', 14.1, 1210, 48.5, '0.2%', 1650, 1035, 'BUY', 84, 10.5, 'Moderate / Growth', 'Mumbai and Pune premier residential & industrial logistics park developer.', ['Lodha']],
  ['MAXHEALTH.NS', 'Max Healthcare Institute Ltd', 'IN', 'NSE', 'Healthcare', 12.2, 1065, 78.4, '0.1%', 1227, 745, 'STRONG BUY', 88, 10.8, 'Low / Quality', 'Leading North India tertiary hospital chain with highest ARPOB and aggressive bed expansion.', ['Max Healthcare']],
  ['COCHINSHIP.NS', 'Cochin Shipyard Limited', 'IN', 'NSE', 'Aerospace & Defense', 5.2, 1680, 54.0, '0.6%', 2979, 1180, 'BUY', 82, 11.5, 'High Growth / Volatile', 'Builder of India indigenous aircraft carrier INS Vikrant and green maritime vessels.', ['Cochin Shipyard']],
  ['RVNL.NS', 'Rail Vikas Nigam Limited', 'IN', 'NSE', 'Infrastructure', 9.8, 396, 58.4, '0.5%', 647, 240, 'BUY', 82, 11.2, 'High Growth / Volatile', 'Railway electrification, metro rail, and Vande Bharat execution arm of Indian Railways.', ['RVNL']],
  ['IRFC.NS', 'Indian Railway Finance Corp', 'IN', 'NSE', 'Financial Services', 20.8, 136, 26.8, '1.1%', 229, 108, 'HOLD', 78, 8.8, 'Moderate', 'Dedicated zero-NPA sovereign financing arm for Indian Railways rolling stock and tracks.', ['IRFC']],
  ['TATAELXSI.NS', 'Tata Elxsi Limited', 'IN', 'NSE', 'IT Services & AI', 4.6, 6240, 48.2, '1.1%', 9082, 5480, 'HOLD', 80, 9.2, 'Moderate', 'Specialized automotive SDV, medical device, and media embedded design engineering leader.', ['Tata Elxsi']],

  // =========================================================================
  // 2. US HIGH-GROWTH AI, QUANTUM, CLOUD, FINTECH, ENERGY & CONSUMER (46)
  // =========================================================================
  ['APP', 'AppLovin Corporation', 'US', 'Nasdaq', 'AI & AdTech', 112.0, 332.5, 68.4, '0.0%', 525.1, 60.7, 'STRONG BUY', 94, 15.8, 'Growth / High', 'AXON AI mobile gaming and e-commerce ad engine delivering explosive EBITDA margins above 60%.', ['AppLovin']],
  ['SOFI', 'SoFi Technologies, Inc.', 'US', 'Nasdaq', 'Fintech', 15.8, 14.6, 46.2, '0.0%', 18.4, 6.0, 'BUY', 85, 13.2, 'High Growth / Volatile', 'All-in-one digital bank and Galileo fintech infrastructure platform achieving GAAP profitability.', ['SoFi']],
  ['RIVN', 'Rivian Automotive, Inc.', 'US', 'Nasdaq', 'Automotive & EV', 14.2, 13.8, null, '0.0%', 18.9, 8.3, 'HOLD', 75, 11.5, 'High Growth / Volatile', 'Electric adventure SUV & Amazon delivery van maker backed by Volkswagen software JV.', ['Rivian']],
  ['LCID', 'Lucid Group, Inc.', 'US', 'Nasdaq', 'Automotive & EV', 7.8, 2.65, null, '0.0%', 4.4, 1.9, 'HOLD', 71, 9.8, 'High Risk / Speculative', 'Ultra-long-range luxury EV powertrain manufacturer launching the Gravity SUV.', ['Lucid Motors']],
  ['DUOL', 'Duolingo, Inc.', 'US', 'Nasdaq', 'Consumer Tech', 16.4, 368.0, 142.0, '0.0%', 441.8, 145.1, 'STRONG BUY', 90, 13.4, 'Growth / High', 'Gamified global language, math, and music learning platform scaling Max AI subscriptions.', ['Duolingo']],
  ['HIMS', 'Hims & Hers Health, Inc.', 'US', 'NYSE', 'Digital Healthcare', 9.2, 41.8, 64.0, '0.0%', 72.9, 10.6, 'BUY', 86, 14.8, 'High Growth / Volatile', 'Direct-to-consumer personalized telehealth platform scaling dermatology, mental health, and weight loss.', ['Hims']],
  ['VST', 'Vistra Corp.', 'US', 'NYSE', 'Power & AI Energy', 48.5, 142.8, 24.5, '0.6%', 199.8, 66.5, 'STRONG BUY', 92, 13.6, 'Growth / Moderate', 'Independent nuclear & gas power producer powering US hyperscale AI data center electricity demand.', ['Vistra']],
  ['CEG', 'Constellation Energy Corp.', 'US', 'Nasdaq', 'Power & AI Energy', 78.4, 248.5, 29.8, '0.6%', 352.0, 155.6, 'STRONG BUY', 93, 12.9, 'Moderate / Growth', 'Largest carbon-free US nuclear power fleet with long-term hyperscaler data center PPAs.', ['Constellation Energy']],
  ['GEV', 'GE Vernova Inc.', 'US', 'NYSE', 'Power & Industrials', 96.2, 352.0, 58.2, '0.3%', 447.5, 115.0, 'STRONG BUY', 91, 13.1, 'Growth / Moderate', 'Grid electrification, gas turbine, and power infrastructure giant spun out from General Electric.', ['GE Vernova']],
  ['AXON', 'Axon Enterprise, Inc.', 'US', 'Nasdaq', 'Defense & GovTech', 46.8, 612.0, 118.0, '0.0%', 715.9, 271.2, 'STRONG BUY', 92, 12.4, 'Growth / Moderate', 'Public-safety cloud, body-camera, TASER, and AI Draft One evidence software monopoly.', ['Axon', 'Taser']],
  ['DECK', 'Deckers Outdoor Corporation', 'US', 'NYSE', 'Consumer Brands', 26.4, 174.5, 27.8, '0.0%', 223.9, 126.1, 'STRONG BUY', 89, 11.2, 'Moderate', 'Owner of hyper-growth HOKA running shoes and UGG lifestyle footwear with 55%+ gross margins.', ['HOKA', 'UGG', 'Deckers']],
  ['MRVL', 'Marvell Technology, Inc.', 'US', 'Nasdaq', 'Semiconductors', 76.5, 88.4, 54.2, '0.3%', 127.5, 53.2, 'STRONG BUY', 91, 14.0, 'Growth / High', 'Custom AI XPU silicon and 800G optical data center interconnect leader for hyperscalers.', ['Marvell']],
  ['OKTA', 'Okta, Inc.', 'US', 'Nasdaq', 'Cybersecurity', 17.6, 102.4, 42.5, '0.0%', 118.2, 70.6, 'BUY', 83, 10.2, 'Moderate / Growth', 'Independent cloud identity and zero-trust single sign-on security leader for enterprises.', ['Okta']],
  ['TTD', 'The Trade Desk, Inc.', 'US', 'Nasdaq', 'AI & AdTech', 38.4, 78.2, 76.5, '0.0%', 141.5, 65.4, 'BUY', 87, 12.8, 'Growth / High', 'Leading independent programmatic Connected TV and open-internet demand-side advertising platform.', ['Trade Desk']],
  ['ROKU', 'Roku, Inc.', 'US', 'Nasdaq', 'Streaming & Media', 11.8, 81.4, null, '0.0%', 104.9, 48.3, 'HOLD', 78, 10.6, 'High Growth / Volatile', 'America #1 TV streaming operating system monetizing 85M+ households via CTV ad inventory.', ['Roku']],
  ['DKNG', 'DraftKings Inc.', 'US', 'Nasdaq', 'Consumer Tech', 21.6, 44.2, 62.0, '0.0%', 53.6, 28.7, 'BUY', 84, 12.1, 'High Growth / Volatile', 'Top US online sportsbook and iGaming operator scaling live micro-betting and margin leverage.', ['DraftKings']],
  ['DASH', 'DoorDash, Inc.', 'US', 'Nasdaq', 'Consumer Tech', 78.2, 188.5, 92.0, '0.0%', 215.2, 99.3, 'STRONG BUY', 89, 11.8, 'Growth / Moderate', 'Dominant 67% US local delivery network expanding rapidly into grocery, retail, and Wolt Europe.', ['DoorDash']],
  ['U', 'Unity Software Inc.', 'US', 'NYSE', 'Software & Gaming', 9.8, 24.4, null, '0.0%', 30.8, 13.9, 'HOLD', 75, 10.4, 'High Growth / Volatile', 'Real-time 3D game engine and industrial digital twin platform rebuilding its Vector ad stack.', ['Unity']],
  ['AFRM', 'Affirm Holdings, Inc.', 'US', 'Nasdaq', 'Fintech', 19.4, 61.2, null, '0.0%', 82.5, 22.3, 'BUY', 84, 13.5, 'High Growth / Volatile', 'Transparent Buy-Now-Pay-Later commerce network partnered with Amazon, Shopify, and Apple Pay.', ['Affirm']],
  ['UPST', 'Upstart Holdings, Inc.', 'US', 'Nasdaq', 'Fintech', 6.4, 68.5, null, '0.0%', 96.4, 20.6, 'HOLD', 76, 12.8, 'High Risk / Speculative', 'AI-driven consumer credit underwriting marketplace partnering with 100+ banks and credit unions.', ['Upstart']],
  ['FICO', 'Fair Isaac Corporation', 'US', 'NYSE', 'Financial Data', 46.2, 1895.0, 82.5, '0.0%', 2402.5, 1105.0, 'STRONG BUY', 91, 10.8, 'Low / Quality', 'Mission-critical FICO credit score monopoly with unmatched pricing power across US lending.', ['FICO']],
  ['MSCI', 'MSCI Inc.', 'US', 'NYSE', 'Financial Data', 45.8, 584.0, 41.2, '1.1%', 642.5, 440.2, 'BUY', 87, 9.4, 'Low / Quality', 'Global equity index benchmark and institutional portfolio risk analytics franchise.', ['MSCI']],
  ['CPRT', 'Copart, Inc.', 'US', 'Nasdaq', 'Industrial Tech', 54.6, 56.8, 38.4, '0.0%', 64.4, 48.6, 'BUY', 87, 9.2, 'Low / Quality', 'Global online salvage vehicle auction duopoly with fortress balance sheet and owned land bank.', ['Copart']],
  ['ODFL', 'Old Dominion Freight Line', 'US', 'Nasdaq', 'Logistics', 39.2, 184.0, 32.8, '0.6%', 233.3, 160.5, 'BUY', 85, 8.9, 'Low / Quality', 'Best-in-class North American LTL freight carrier with industry-low operating ratio.', ['Old Dominion']],
  ['URI', 'United Rentals, Inc.', 'US', 'NYSE', 'Industrials', 45.4, 694.0, 18.2, '0.9%', 896.9, 578.0, 'BUY', 86, 10.1, 'Moderate', 'World largest equipment rental fleet capturing US reshoring, data center, and infrastructure spend.', ['United Rentals']],
  ['PWR', 'Quanta Services, Inc.', 'US', 'NYSE', 'Power & Industrials', 44.8, 304.0, 42.6, '0.1%', 365.9, 227.1, 'STRONG BUY', 90, 11.6, 'Moderate', 'Premier North American electric grid, substation, and renewable transmission engineering contractor.', ['Quanta Services']],
  ['PH', 'Parker-Hannifin Corporation', 'US', 'NYSE', 'Industrials', 84.5, 656.0, 26.8, '1.0%', 718.0, 485.0, 'BUY', 87, 9.4, 'Low / Quality', 'Motion, hydraulics, and aerospace filtration powerhouse with 68+ years of dividend increases.', ['Parker Hannifin']],
  ['TT', 'Trane Technologies plc', 'US', 'NYSE', 'Industrials', 83.2, 368.0, 33.4, '0.9%', 422.0, 286.0, 'STRONG BUY', 89, 10.2, 'Low / Quality', 'Commercial HVAC and liquid cooling leader for high-density AI data centers and smart buildings.', ['Trane']],
  ['CARR', 'Carrier Global Corporation', 'US', 'NYSE', 'Industrials', 59.4, 68.5, 25.4, '1.3%', 83.3, 54.6, 'BUY', 84, 9.1, 'Moderate', 'Pure-play global climate, heat pump, and cold-chain refrigeration leader.', ['Carrier']],
  ['CAVA', 'CAVA Group, Inc.', 'US', 'NYSE', 'Consumer Dining', 11.6, 101.2, 175.0, '0.0%', 172.4, 59.5, 'BUY', 86, 13.8, 'Growth / High', 'Category-defining Mediterranean fast-casual chain replicating Chipotle unit economics nationwide.', ['CAVA']],
  ['ONON', 'On Holding AG', 'US', 'NYSE', 'Consumer Brands', 16.8, 52.4, 68.0, '0.0%', 64.1, 29.8, 'STRONG BUY', 89, 12.6, 'Growth / High', 'Swiss-engineered CloudTec performance running and lifestyle brand gaining global market share.', ['On Running']],
  ['LULU', 'Lululemon Athletica Inc.', 'US', 'Nasdaq', 'Consumer Brands', 41.2, 338.0, 23.4, '0.0%', 423.3, 226.0, 'BUY', 85, 10.4, 'Moderate', 'Premium technical athletic apparel icon expanding menswear, footwear, and China stores.', ['Lululemon']],
  ['CELH', 'Celsius Holdings, Inc.', 'US', 'Nasdaq', 'Consumer Staples', 8.4, 35.8, 42.0, '0.0%', 98.8, 21.1, 'BUY', 82, 12.2, 'High Growth / Volatile', 'PepsiCo-distributed zero-sugar functional energy drink disruptor acquiring Alani Nu.', ['Celsius']],
  ['WING', 'Wingstop Inc.', 'US', 'Nasdaq', 'Consumer Dining', 8.2, 284.0, 74.0, '0.4%', 433.8, 221.0, 'BUY', 85, 11.4, 'Growth / High', 'Asset-light 98%-franchised digital chicken wing chain with 21 consecutive years of comp growth.', ['Wingstop']],
  ['DXCM', 'DexCom, Inc.', 'US', 'Nasdaq', 'Healthcare & MedTech', 31.8, 81.4, 48.2, '0.0%', 142.0, 62.3, 'BUY', 85, 11.6, 'Moderate / Growth', 'Continuous glucose monitoring (G7 & Stelo OTC) medtech leader addressing diabetes and metabolic health.', ['Dexcom']],
  ['PODD', 'Insulet Corporation', 'US', 'Nasdaq', 'Healthcare & MedTech', 19.2, 274.0, 64.8, '0.0%', 294.0, 161.5, 'BUY', 86, 10.9, 'Growth / Moderate', 'Tubeless Omnipod 5 automated insulin delivery system leader with sticky recurring pod revenue.', ['Insulet']],
  ['FSLR', 'First Solar, Inc.', 'US', 'Nasdaq', 'Renewable Energy', 18.2, 170.5, 13.8, '0.0%', 306.7, 138.0, 'BUY', 85, 12.4, 'Moderate / Cyclical', 'Largest US thin-film utility-scale solar manufacturer insulated by domestic manufacturing credits.', ['First Solar']],
  ['IONQ', 'IonQ, Inc.', 'US', 'NYSE', 'Quantum Computing', 6.8, 31.4, null, '0.0%', 54.7, 6.2, 'BUY', 81, 16.5, 'High Risk / Speculative', 'Trapped-ion quantum computing pioneer available across AWS Braket, Azure, and Google Cloud.', ['IonQ']],
  ['RKLB', 'Rocket Lab USA, Inc.', 'US', 'Nasdaq', 'Aerospace & Space', 10.4, 21.8, null, '0.0%', 33.3, 3.5, 'STRONG BUY', 88, 15.4, 'High Growth / Volatile', 'Second most frequent US orbital launch provider scaling Neutron medium-lift rocket and satellites.', ['Rocket Lab']],
  ['ASTS', 'AST SpaceMobile, Inc.', 'US', 'Nasdaq', 'Aerospace & Space', 8.2, 27.6, null, '0.0%', 39.1, 2.0, 'BUY', 82, 15.8, 'High Risk / Speculative', 'Direct-to-smartphone space-based cellular broadband network partnered with AT&T, Verizon, and Vodafone.', ['AST SpaceMobile']],
  ['CVNA', 'Carvana Co.', 'US', 'NYSE', 'Consumer Tech', 44.6, 212.0, 74.0, '0.0%', 285.3, 68.2, 'BUY', 85, 13.6, 'High Growth / Volatile', 'Vertically integrated e-commerce used vehicle retailer delivering dramatic unit-profit turnaround.', ['Carvana']],
  ['TOST', 'Toast, Inc.', 'US', 'NYSE', 'Fintech & SaaS', 21.8, 38.4, 88.0, '0.0%', 44.3, 21.2, 'BUY', 86, 11.9, 'Growth / Moderate', 'Cloud POS, payments, and payroll operating system powering 127,000+ restaurants.', ['Toast']],
  ['HUBS', 'HubSpot, Inc.', 'US', 'NYSE', 'Enterprise SaaS', 34.5, 668.0, 82.0, '0.0%', 881.1, 448.6, 'STRONG BUY', 89, 11.5, 'Growth / Moderate', 'AI-native CRM, marketing, and Breeze agent platform dominating SMB and mid-market enterprises.', ['HubSpot']],
  ['CYBR', 'CyberArk Software Ltd.', 'US', 'Nasdaq', 'Cybersecurity', 18.6, 378.0, 108.0, '0.0%', 415.0, 224.0, 'STRONG BUY', 90, 12.1, 'Growth / Moderate', 'Global leader in privileged access management and machine-identity security.', ['CyberArk']],
  ['IOT', 'Samsara Inc.', 'US', 'NYSE', 'Industrial AI & IoT', 25.4, 45.2, 145.0, '0.0%', 61.9, 30.2, 'STRONG BUY', 88, 12.8, 'Growth / High', 'Connected Operations Cloud bringing AI video telematics and IoT telemetry to physical fleets.', ['Samsara']],
  ['ELF', 'e.l.f. Beauty, Inc.', 'US', 'NYSE', 'Consumer Brands', 4.6, 82.4, 24.8, '0.0%', 221.8, 66.5, 'BUY', 83, 12.6, 'High Growth / Volatile', 'Disruptive prestige-quality mass cosmetics brand capturing Gen-Z and international share.', ['elf Beauty']],

  // =========================================================================
  // 3. CORE INSTITUTIONAL ETFs & DIGITAL/BULLION TRUSTS (4)
  // =========================================================================
  ['SCHD', 'Schwab U.S. Dividend Equity ETF', 'ETF', 'NYSE Arca', 'Dividend ETF', 68.5, 28.4, 16.4, '3.6%', 29.7, 24.8, 'STRONG BUY', 90, 8.4, 'Low / Income', 'Tracks 100 high-quality US dividend growers with 0.06% expense ratio and strong cash-flow screens.', ['Schwab Dividend ETF']],
  ['IBIT', 'iShares Bitcoin Trust ETF', 'ETF', 'Nasdaq', 'Digital Asset ETF', 54.2, 54.8, null, '0.0%', 61.8, 28.2, 'BUY', 86, 16.0, 'High Risk / Speculative', 'BlackRock flagship spot Bitcoin ETF providing institutional brokerage exposure to BTC.', ['BlackRock Bitcoin ETF']],
  ['SLV', 'iShares Silver Trust', 'ETF', 'NYSE Arca', 'Precious Metals ETF', 15.8, 29.4, null, '0.0%', 31.8, 22.1, 'BUY', 85, 10.6, 'Moderate', 'Physically backed silver bullion ETF tracking LBMA spot silver prices.', ['Silver ETF']],
  ['SMH', 'VanEck Semiconductor ETF', 'ETF', 'Nasdaq', 'Sector ETF', 24.6, 242.0, 31.5, '0.5%', 283.1, 195.0, 'STRONG BUY', 91, 13.2, 'Growth / High', 'Concentrated basket of the 25 largest global chip leaders including NVDA, TSM, AVGO, and ASML.', ['Semiconductor ETF']],

  // =========================================================================
  // 4. GLOBAL BLUE CHIPS — EUROPE, ASIA-PACIFIC & MIDDLE EAST (23)
  // =========================================================================
  ['RHM.DE', 'Rheinmetall AG', 'DE', 'XETRA', 'Aerospace & Defense', 58.4, 1345.0, 56.2, '0.7%', 1483.0, 437.0, 'STRONG BUY', 93, 14.2, 'Growth / Moderate', 'Europe premier land defense, ammunition, and armored vehicle champion surging on NATO rearmament.', ['Rheinmetall']],
  ['RR.L', 'Rolls-Royce Holdings plc', 'GB', 'LSE', 'Aerospace & Defense', 82.4, 7.65, 28.4, '0.8%', 8.18, 3.85, 'STRONG BUY', 91, 12.2, 'Moderate', 'Widebody jet engine, defense propulsion, and Small Modular Nuclear Reactor (SMR) turnaround icon.', ['Rolls Royce']],
  ['ADYEN.AS', 'Adyen N.V.', 'NL', 'Euronext Amsterdam', 'Fintech & Payments', 52.8, 1640.0, 48.5, '0.0%', 1875.0, 1020.0, 'STRONG BUY', 89, 11.4, 'Moderate / Growth', 'Single-platform global enterprise payment processor serving Uber, Spotify, Microsoft, and McDonald.', ['Adyen']],
  ['AIR.PA', 'Airbus SE', 'FR', 'Euronext Paris', 'Aerospace & Defense', 138.0, 164.5, 31.2, '1.2%', 177.4, 124.8, 'STRONG BUY', 89, 10.5, 'Low / Quality', 'World #1 commercial aircraft manufacturer with an 8,600+ jet backlog stretching into the 2030s.', ['Airbus']],
  ['BNP.PA', 'BNP Paribas S.A.', 'FR', 'Euronext Paris', 'Banking', 91.5, 75.4, 7.8, '6.4%', 79.8, 56.2, 'BUY', 84, 8.8, 'Low / Income', 'Eurozone largest universal & corporate investment bank offering high dividend yield and buybacks.', ['BNP Paribas']],
  ['INGA.AS', 'ING Groep N.V.', 'NL', 'Euronext Amsterdam', 'Banking', 59.8, 17.8, 8.6, '5.9%', 18.9, 13.8, 'BUY', 84, 8.9, 'Low / Income', 'Leading European digital retail and wholesale bank returning excess capital aggressively.', ['ING Bank']],
  ['IFX.DE', 'Infineon Technologies AG', 'DE', 'XETRA', 'Semiconductors', 48.2, 34.8, 24.2, '1.0%', 39.4, 27.8, 'BUY', 85, 10.6, 'Moderate', 'Global #1 automotive microcontroller and SiC/GaN power semiconductor leader for EVs and AI servers.', ['Infineon']],
  ['ADS.DE', 'adidas AG', 'DE', 'XETRA', 'Consumer Brands', 45.6, 238.0, 42.0, '0.8%', 263.8, 188.0, 'BUY', 86, 10.2, 'Moderate', 'Global athletic footwear and sportswear powerhouse resurging on Samba/Gazelle terrace momentum.', ['Adidas']],
  ['BARC.L', 'Barclays PLC', 'GB', 'LSE', 'Banking', 56.2, 3.04, 8.2, '2.8%', 3.16, 1.72, 'BUY', 84, 9.4, 'Moderate / Value', 'UK retail, US credit card, and global investment banking giant re-rating on RoTE expansion.', ['Barclays']],
  ['BP.L', 'BP p.l.c.', 'GB', 'LSE', 'Energy & Oil', 88.5, 4.38, 10.6, '5.4%', 5.42, 3.65, 'HOLD', 79, 7.8, 'Low / Income', 'Integrated global energy major refocusing capital on high-margin upstream oil, gas, and LNG.', ['BP']],
  ['BA.L', 'BAE Systems plc', 'GB', 'LSE', 'Aerospace & Defense', 61.8, 15.9, 24.6, '2.1%', 17.2, 11.4, 'STRONG BUY', 90, 10.8, 'Low / Quality', 'UK & NATO defense prime spanning fighter jets, submarines, cyber, and electronic warfare.', ['BAE Systems']],
  ['LSEG.L', 'London Stock Exchange Group', 'GB', 'LSE', 'Financial Data', 76.4, 114.2, 32.4, '1.1%', 121.8, 88.4, 'STRONG BUY', 88, 9.6, 'Low / Quality', 'Global financial data, FTSE Russell indices, and Microsoft-partnered trading analytics powerhouse.', ['LSEG']],
  ['2317.TW', 'Hon Hai Precision (Foxconn)', 'TW', 'TWSE', 'AI Hardware & EMS', 78.4, 178.0, 15.6, '3.1%', 234.5, 105.0, 'STRONG BUY', 90, 12.6, 'Moderate', 'World largest electronics and NVIDIA GB200 AI liquid-cooled server rack manufacturer.', ['Foxconn', 'Hon Hai']],
  ['000660.KS', 'SK hynix Inc.', 'KR', 'KRX', 'Semiconductors', 102.5, 204000, 9.4, '0.8%', 248500, 144700, 'STRONG BUY', 93, 14.8, 'Growth / High', 'Global #1 High-Bandwidth Memory (HBM3E/HBM4) leader supplying NVIDIA AI accelerators.', ['SK Hynix']],
  ['6861.T', 'Keyence Corporation', 'JP', 'TSE', 'Industrial Tech', 101.2, 62800, 38.2, '0.5%', 76000, 56500, 'BUY', 87, 9.2, 'Low / Quality', 'Fabless factory automation sensors and machine vision giant boasting 50%+ operating margins.', ['Keyence']],
  ['6501.T', 'Hitachi, Ltd.', 'JP', 'TSE', 'Industrial Tech', 118.6, 3840, 27.4, '1.1%', 4380, 2650, 'STRONG BUY', 90, 11.2, 'Moderate', 'Global grid modernization (Hitachi Energy), rail mobility, and Lumada industrial AI leader.', ['Hitachi']],
  ['7974.T', 'Nintendo Co., Ltd.', 'JP', 'TSE', 'Gaming & Media', 88.4, 10850, 32.5, '1.8%', 11800, 7250, 'STRONG BUY', 89, 11.8, 'Moderate', 'Iconic global gaming IP powerhouse entering the next-generation Switch 2 hardware cycle.', ['Nintendo']],
  ['SE', 'Sea Limited', 'SG', 'NYSE', 'Consumer Tech', 74.2, 128.5, 64.0, '0.0%', 147.7, 51.4, 'STRONG BUY', 90, 13.4, 'Growth / High', 'Southeast Asia #1 e-commerce (Shopee), gaming (Garena), and digital banking (Monee) leader.', ['Shopee', 'Sea']],
  ['GRAB', 'Grab Holdings Limited', 'SG', 'Nasdaq', 'Consumer Tech', 19.4, 4.82, 72.0, '0.0%', 5.72, 2.98, 'BUY', 84, 12.2, 'Growth / Moderate', 'Southeast Asia super-app spanning ride-hailing, food delivery, and digital financial services.', ['Grab']],
  ['CPNG', 'Coupang, Inc.', 'KR', 'NYSE', 'E-Commerce', 42.8, 23.8, 48.0, '0.0%', 26.9, 17.5, 'BUY', 86, 11.4, 'Moderate / Growth', 'South Korea Rocket Delivery e-commerce leader scaling Taiwan expansion and Farfetch luxury.', ['Coupang']],
  ['XPEV', 'XPeng Inc.', 'CN', 'NYSE', 'Automotive & EV', 19.6, 20.8, null, '0.0%', 27.1, 6.55, 'BUY', 83, 14.2, 'High Growth / Volatile', 'Smart autonomous-driving Chinese EV innovator backed by Volkswagen architecture partnership.', ['XPeng']],
  ['WDS.AX', 'Woodside Energy Group Ltd', 'AU', 'ASX', 'Energy & LNG', 29.8, 24.4, 11.8, '6.2%', 31.2, 21.8, 'BUY', 82, 8.2, 'Low / Income', 'Australia largest independent oil and Asia-Pacific LNG supplier with strong dividend yield.', ['Woodside']],
  ['EMAAR.AE', 'Emaar Properties PJSC', 'AE', 'DFM', 'Real Estate', 31.4, 13.1, 9.6, '4.5%', 14.2, 7.6, 'STRONG BUY', 89, 11.4, 'Moderate', 'Developer of Burj Khalifa and Dubai Mall capturing record Dubai luxury real estate & tourism boom.', ['Emaar']]
];

function buildExpandedCatalog(startRank = 311) {
  const result = {};
  let rank = startRank;
  for (const row of EXPANSION_ROWS) {
    const [
      symbol, name, regCode, exchange, sector, capBillions, basePrice,
      peRatio, dividendYield, high52, low52, rating, ratingScore,
      forecastGainPercent, riskLevel, investorAppeal, aliases
    ] = row;
    const meta = REGION_META[regCode] || REGION_META.US;
    const marketCap = Math.round(capBillions * 1e9);
    const isEtf = regCode === 'ETF';
    result[symbol] = {
      rank: rank++,
      symbol,
      name,
      aliases: Array.isArray(aliases) ? aliases : [],
      region: meta.region,
      country: meta.country,
      countryFlag: meta.countryFlag,
      exchange: exchange || meta.exchange || 'NYSE',
      currency: meta.currency,
      sector,
      tier: inferTier(marketCap, isEtf),
      marketCap,
      marketCapFormatted: fmtCap(marketCap, meta.currency),
      basePrice,
      peRatio,
      dividendYield,
      high52,
      low52,
      rating,
      ratingScore,
      forecastGainPercent,
      riskLevel,
      investorAppeal
    };
  }
  return result;
}

module.exports = {
  EXPANSION_ROWS,
  buildExpandedCatalog
};
