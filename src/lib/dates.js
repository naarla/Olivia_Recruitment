// Employment date extraction. Only dates the document states are used; nothing is inferred.

const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5,
  jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const MONTH_RE = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const YEAR_RE = '(?:19[6-9]\\d|20[0-4]\\d)';
const DATE_RE = `(?:${MONTH_RE}\\.?\\s+${YEAR_RE}|(?:0?[1-9]|1[0-2])[/.](?:${YEAR_RE})|${YEAR_RE}[-/.](?:0[1-9]|1[0-2])|${YEAR_RE})`;
const OPEN_RE = '(?:present|current|now|today|ongoing|to date|date)';
export const RANGE_RE = new RegExp(
  `(${DATE_RE})\\s*(?:–|—|-|−|to|until|till|through)\\s*(${DATE_RE}|${OPEN_RE})`,
  'i',
);
export const SINCE_RE = new RegExp(`\\b(?:since|from)\\s+(${DATE_RE})\\b`, 'i');

export function parseDate(s) {
  if (!s) return null;
  const t = s.trim().toLowerCase().replace(/\.$/, '');
  let m = t.match(new RegExp(`^(${MONTH_RE})\\.?\\s+(${YEAR_RE})$`, 'i'));
  if (m) return { year: +m[2], month: MONTHS[m[1].slice(0, m[1].startsWith('sept') ? 4 : 3)] || MONTHS[m[1]], approx: false };
  m = t.match(new RegExp(`^(0?[1-9]|1[0-2])[/.](${YEAR_RE})$`));
  if (m) return { year: +m[2], month: +m[1], approx: false };
  m = t.match(new RegExp(`^(${YEAR_RE})[-/.](0[1-9]|1[0-2])$`));
  if (m) return { year: +m[1], month: +m[2], approx: false };
  m = t.match(new RegExp(`^(${YEAR_RE})$`));
  if (m) return { year: +m[1], month: null, approx: true };
  return null;
}

export function toDecimal(d, isEnd) {
  if (!d) return null;
  if (d.month == null) return d.year + (isEnd ? 0.99 : 0);
  return d.year + (d.month - 1) / 12 + (isEnd ? 1 / 12 : 0);
}

export function refDecimal(refDate = new Date()) {
  return refDate.getFullYear() + refDate.getMonth() / 12 + 1 / 12;
}

/** Find a stated date range in a line. Returns null when none is stated. */
export function findRange(line, refDate) {
  const m = line.match(RANGE_RE);
  if (m) {
    const a = parseDate(m[1]);
    const open = new RegExp(`^${OPEN_RE}$`, 'i').test(m[2].trim());
    const b = open ? null : parseDate(m[2]);
    if (!a || (!open && !b)) return null;
    const start = toDecimal(a, false);
    const end = open ? refDecimal(refDate) : toDecimal(b, true);
    if (end < start) return null;
    return { start, end, current: open, approx: a.approx || (!!b && b.approx), text: m[0], index: m.index };
  }
  const s = line.match(SINCE_RE);
  if (s) {
    const a = parseDate(s[1]);
    if (!a) return null;
    return { start: toDecimal(a, false), end: refDecimal(refDate), current: true, approx: a.approx, text: s[0], index: s.index };
  }
  return null;
}

export function formatPeriod(role) {
  if (role.start == null) return 'Dates not stated';
  const f = (x) => {
    const y = Math.floor(x + 1e-6);
    const mo = Math.round((x - y) * 12);
    return role.approx ? String(y) : `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Math.min(11, mo)]} ${y}`;
  };
  return `${f(role.start)} – ${role.current ? 'present' : f(role.end - (role.approx ? 0.99 : 1 / 12))}`;
}

/** Total years covered by the stated date ranges, counting overlaps once. */
export function unionYears(intervals) {
  const iv = intervals.filter((x) => x && x[0] != null && x[1] != null).sort((a, b) => a[0] - b[0]);
  let total = 0;
  let cur = null;
  for (const [a, b] of iv) {
    if (!cur) cur = [a, b];
    else if (a <= cur[1]) cur[1] = Math.max(cur[1], b);
    else {
      total += cur[1] - cur[0];
      cur = [a, b];
    }
  }
  if (cur) total += cur[1] - cur[0];
  return total;
}
