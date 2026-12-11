// Real Global Exchange Market Hours & 2026-2027 Exchange Holiday Calendars
// Uses Intl.DateTimeFormat for exact timezone-aware daylight-saving calculations

const EXCHANGE_HOLIDAYS = [
  // US (NYSE / NASDAQ)
  { date: '2026-01-01', exchange: 'NYSE / NASDAQ', country: 'US', name: "New Year's Day" },
  { date: '2026-01-19', exchange: 'NYSE / NASDAQ', country: 'US', name: 'Martin Luther King Jr. Day' },
  { date: '2026-02-16', exchange: 'NYSE / NASDAQ', country: 'US', name: "Presidents' Day" },
  { date: '2026-04-03', exchange: 'NYSE / NASDAQ', country: 'US', name: 'Good Friday' },
  { date: '2026-05-25', exchange: 'NYSE / NASDAQ', country: 'US', name: 'Memorial Day' },
  { date: '2026-06-19', exchange: 'NYSE / NASDAQ', country: 'US', name: 'Juneteenth National Independence Day' },
  { date: '2026-07-03', exchange: 'NYSE / NASDAQ', country: 'US', name: 'Independence Day (Observed)' },
  { date: '2026-09-07', exchange: 'NYSE / NASDAQ', country: 'US', name: 'Labor Day' },
  { date: '2026-11-26', exchange: 'NYSE / NASDAQ', country: 'US', name: 'Thanksgiving Day' },
  { date: '2026-12-25', exchange: 'NYSE / NASDAQ', country: 'US', name: 'Christmas Day' },
  { date: '2027-01-01', exchange: 'NYSE / NASDAQ', country: 'US', name: "New Year's Day" },
  { date: '2027-01-18', exchange: 'NYSE / NASDAQ', country: 'US', name: 'Martin Luther King Jr. Day' },
  { date: '2027-02-15', exchange: 'NYSE / NASDAQ', country: 'US', name: "Presidents' Day" },
  { date: '2027-03-26', exchange: 'NYSE / NASDAQ', country: 'US', name: 'Good Friday' },
  { date: '2027-05-31', exchange: 'NYSE / NASDAQ', country: 'US', name: 'Memorial Day' },
  { date: '2027-06-18', exchange: 'NYSE / NASDAQ', country: 'US', name: 'Juneteenth (Observed)' },
  { date: '2027-07-05', exchange: 'NYSE / NASDAQ', country: 'US', name: 'Independence Day (Observed)' },
  { date: '2027-09-06', exchange: 'NYSE / NASDAQ', country: 'US', name: 'Labor Day' },
  { date: '2027-11-25', exchange: 'NYSE / NASDAQ', country: 'US', name: 'Thanksgiving Day' },
  { date: '2027-12-24', exchange: 'NYSE / NASDAQ', country: 'US', name: 'Christmas Day (Observed)' },

  // India (NSE / BSE)
  { date: '2026-01-26', exchange: 'NSE / BSE', country: 'IN', name: 'Republic Day' },
  { date: '2026-03-03', exchange: 'NSE / BSE', country: 'IN', name: 'Holi' },
  { date: '2026-04-03', exchange: 'NSE / BSE', country: 'IN', name: 'Good Friday' },
  { date: '2026-04-14', exchange: 'NSE / BSE', country: 'IN', name: 'Dr. B. R. Ambedkar Jayanti' },
  { date: '2026-05-01', exchange: 'NSE / BSE', country: 'IN', name: 'Maharashtra Day' },
  { date: '2026-10-02', exchange: 'NSE / BSE', country: 'IN', name: 'Mahatma Gandhi Jayanti' },
  { date: '2026-10-20', exchange: 'NSE / BSE', country: 'IN', name: 'Dussehra' },
  { date: '2026-11-09', exchange: 'NSE / BSE', country: 'IN', name: 'Diwali (Balipratipada)' },
  { date: '2026-11-24', exchange: 'NSE / BSE', country: 'IN', name: 'Guru Nanak Jayanti' },
  { date: '2026-12-25', exchange: 'NSE / BSE', country: 'IN', name: 'Christmas Day' },
  { date: '2027-01-26', exchange: 'NSE / BSE', country: 'IN', name: 'Republic Day' },
  { date: '2027-03-22', exchange: 'NSE / BSE', country: 'IN', name: 'Holi' },
  { date: '2027-03-26', exchange: 'NSE / BSE', country: 'IN', name: 'Good Friday' },
  { date: '2027-04-14', exchange: 'NSE / BSE', country: 'IN', name: 'Dr. B. R. Ambedkar Jayanti' },
  { date: '2027-08-15', exchange: 'NSE / BSE', country: 'IN', name: 'Independence Day' },
  { date: '2027-10-02', exchange: 'NSE / BSE', country: 'IN', name: 'Mahatma Gandhi Jayanti' },
  { date: '2027-10-29', exchange: 'NSE / BSE', country: 'IN', name: 'Diwali (Laxmi Pujan)' },
  { date: '2027-12-25', exchange: 'NSE / BSE', country: 'IN', name: 'Christmas Day' }
];

const EXCHANGE_SPECS = [
  {
    id: 'US',
    name: 'NYSE / NASDAQ',
    country: 'US',
    timeZone: 'America/New_York',
    tzLabel: 'ET',
    hoursLabel: '09:30 – 16:00 ET',
    preOpenMin: 4 * 60,
    openMin: 9 * 60 + 30,
    closeMin: 16 * 60,
    postCloseMin: 20 * 60
  },
  {
    id: 'IN',
    name: 'NSE / BSE',
    country: 'IN',
    timeZone: 'Asia/Kolkata',
    tzLabel: 'IST',
    hoursLabel: '09:15 – 15:30 IST',
    preOpenMin: 9 * 60,
    openMin: 9 * 60 + 15,
    closeMin: 15 * 60 + 30,
    postCloseMin: 16 * 60
  },
  {
    id: 'UK',
    name: 'LSE (London)',
    country: 'GB',
    timeZone: 'Europe/London',
    tzLabel: 'GMT/BST',
    hoursLabel: '08:00 – 16:30 UK',
    preOpenMin: 7 * 60 + 50,
    openMin: 8 * 60,
    closeMin: 16 * 60 + 30,
    postCloseMin: 16 * 60 + 35
  },
  {
    id: 'JP',
    name: 'TSE (Tokyo)',
    country: 'JP',
    timeZone: 'Asia/Tokyo',
    tzLabel: 'JST',
    hoursLabel: '09:00 – 15:30 JST',
    preOpenMin: 8 * 60,
    openMin: 9 * 60,
    closeMin: 15 * 60 + 30,
    postCloseMin: 15 * 60 + 30
  },
  {
    id: 'COMEX',
    name: 'COMEX Bullion',
    country: 'GL',
    timeZone: 'America/New_York',
    tzLabel: 'ET',
    hoursLabel: 'Sun 18:00 – Fri 17:00 ET',
    is24x5: true
  }
];

function getZonedParts(date, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  const parts = {};
  for (const p of fmt.formatToParts(date)) {
    parts[p.type] = p.value;
  }
  const hour = Number(parts.hour === '24' ? 0 : parts.hour || 0);
  const minute = Number(parts.minute || 0);
  return {
    dateIso: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: parts.weekday, // Mon..Sun
    hour,
    minute,
    totalMinutes: hour * 60 + minute,
    localTime: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  };
}

function getExchangeSessions(now = new Date()) {
  return EXCHANGE_SPECS.map((ex) => {
    const z = getZonedParts(now, ex.timeZone);
    const isWeekend = z.weekday === 'Sat' || z.weekday === 'Sun';

    if (ex.is24x5) {
      const closedWindow =
        (z.weekday === 'Fri' && z.totalMinutes >= 17 * 60) ||
        z.weekday === 'Sat' ||
        (z.weekday === 'Sun' && z.totalMinutes < 18 * 60);
      return {
        id: ex.id,
        name: ex.name,
        country: ex.country,
        status: closedWindow ? 'CLOSED' : 'OPEN',
        detail: closedWindow ? 'Weekend Maintenance' : '24×5 Spot Active',
        localTime: `${z.localTime} ${ex.tzLabel}`,
        hoursLabel: ex.hoursLabel,
        dateIso: z.dateIso
      };
    }

    const holiday = EXCHANGE_HOLIDAYS.find((h) => h.country === ex.country && h.date === z.dateIso);
    if (holiday) {
      return {
        id: ex.id,
        name: ex.name,
        country: ex.country,
        status: 'HOLIDAY',
        detail: holiday.name,
        localTime: `${z.localTime} ${ex.tzLabel}`,
        hoursLabel: ex.hoursLabel,
        dateIso: z.dateIso
      };
    }

    if (isWeekend) {
      return {
        id: ex.id,
        name: ex.name,
        country: ex.country,
        status: 'CLOSED',
        detail: 'Weekend',
        localTime: `${z.localTime} ${ex.tzLabel}`,
        hoursLabel: ex.hoursLabel,
        dateIso: z.dateIso
      };
    }

    let status = 'CLOSED';
    let detail = 'After Session';
    if (z.totalMinutes >= ex.openMin && z.totalMinutes < ex.closeMin) {
      status = 'OPEN';
      detail = 'Regular Session';
    } else if (z.totalMinutes >= ex.preOpenMin && z.totalMinutes < ex.openMin) {
      status = 'PRE-MARKET';
      detail = 'Pre-Open Session';
    } else if (z.totalMinutes >= ex.closeMin && z.totalMinutes < ex.postCloseMin) {
      status = 'AFTER-HOURS';
      detail = 'Extended Hours';
    }

    return {
      id: ex.id,
      name: ex.name,
      country: ex.country,
      status,
      detail,
      localTime: `${z.localTime} ${ex.tzLabel}`,
      hoursLabel: ex.hoursLabel,
      dateIso: z.dateIso
    };
  });
}

function getUpcomingHolidays(now = new Date(), limit = 10) {
  const todayIso = now.toISOString().slice(0, 10);
  return EXCHANGE_HOLIDAYS
    .filter((h) => h.date >= todayIso)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limit);
}

module.exports = {
  getExchangeSessions,
  getUpcomingHolidays,
  EXCHANGE_HOLIDAYS
};
