/**
 * Academic calendar rules for Sala Smart.
 *
 * - The academic year starts in November and has 10 teaching months (Nov -> Aug).
 * - Two five-month blocks, each followed by a major examination:
 *     Months 1-5  (Nov, Dec, Jan, Feb, Mar)  -> Semester 1 Examination (early April)
 *     Months 6-10 (Apr, May, Jun, Jul, Aug)  -> Semester 2 Examination (early September)
 * - Monthly academic performance reports exist for every month and are
 *   highlighted every November (start of the school year).
 */

const MONTHS = [
  { index: 1, cal: 10, en: 'November', kh: 'វិច្ឆិកា', semester: 1 },
  { index: 2, cal: 11, en: 'December', kh: 'ធ្នូ', semester: 1 },
  { index: 3, cal: 0, en: 'January', kh: 'មករា', semester: 1 },
  { index: 4, cal: 1, en: 'February', kh: 'កុម្ភៈ', semester: 1 },
  { index: 5, cal: 2, en: 'March', kh: 'មីនា', semester: 1 },
  { index: 6, cal: 3, en: 'April', kh: 'មេសា', semester: 2 },
  { index: 7, cal: 4, en: 'May', kh: 'ឧសភា', semester: 2 },
  { index: 8, cal: 5, en: 'June', kh: 'មិថុនា', semester: 2 },
  { index: 9, cal: 6, en: 'July', kh: 'កក្កដា', semester: 2 },
  { index: 10, cal: 7, en: 'August', kh: 'សីហា', semester: 2 },
];

function currentAcademicYear(date = new Date()) {
  const m = date.getMonth();
  const y = date.getFullYear();
  return m >= 10 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

function monthIndexOf(date = new Date()) {
  const found = MONTHS.find((m) => m.cal === date.getMonth());
  return found ? found.index : null; // null in September / October (school vacation)
}

function calendarFor(year) {
  const startYear = Number(String(year).split('-')[0]);
  return {
    year,
    start_year: startYear,
    months: MONTHS.map((m) => ({
      index: m.index,
      en: m.en,
      kh: m.kh,
      semester: m.semester,
      calendar_year: m.cal >= 10 ? startYear : startYear + 1,
      calendar_month: m.cal + 1,
    })),
    exams: [
      { semester: 1, after_month: 5, start: `${startYear + 1}-04-01`, end: `${startYear + 1}-04-07` },
      { semester: 2, after_month: 10, start: `${startYear + 1}-09-01`, end: `${startYear + 1}-09-07` },
    ],
  };
}

/** Parse period keys: month-3 | exam-1 | sem-2 | year */
function parsePeriod(str) {
  const s = String(str || 'month-1');
  if (s === 'year') return { type: 'year', n: 0, key: 'year' };
  const m = s.match(/^(month|exam|sem)-(\d+)$/);
  if (!m) return { type: 'month', n: 1, key: 'month-1' };
  const n = Number(m[2]);
  if (m[1] === 'month') return { type: 'month', n: Math.min(10, Math.max(1, n)), key: `month-${Math.min(10, Math.max(1, n))}` };
  const sem = n === 2 ? 2 : 1;
  return { type: m[1], n: sem, key: `${m[1]}-${sem}` };
}

function periodLabel(period, year) {
  const p = typeof period === 'string' ? parsePeriod(period) : period;
  const cal = calendarFor(year || currentAcademicYear());
  if (p.type === 'month') {
    const m = cal.months[p.n - 1];
    return { en: `Monthly Report - ${m.en}`, kh: `របាយការណ៍ប្រចាំខែ ${m.kh}` };
  }
  if (p.type === 'exam') {
    return { en: `Semester ${p.n} Examination`, kh: `ការប្រឡងឆមាសទី ${p.n}` };
  }
  if (p.type === 'sem') {
    return { en: `Semester ${p.n} Average`, kh: `មធ្យមភាគឆមាសទី ${p.n}` };
  }
  return { en: 'Yearly Average', kh: 'មធ្យមភាគប្រចាំឆ្នាំ' };
}

function fmtDate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

module.exports = {
  MONTHS,
  currentAcademicYear,
  monthIndexOf,
  calendarFor,
  parsePeriod,
  periodLabel,
  fmtDate,
};
