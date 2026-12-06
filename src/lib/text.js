// Text utilities shared by the CV and job-description parsers. Pure functions, no DOM.

export const BULLET_RE = /^\s*(?:[•▪◦●○■□➢➤►▶✓✔\-–—*·]|\d{1,2}[.)])\s+/;

export function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Normalise extracted document text into trimmed lines, keeping line numbers stable. */
export function toLines(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/ /g, ' ')
    .replace(/[‐‑]/g, '-')
    .replace(/\t/g, '  ')
    .split('\n')
    .map((l) => l.replace(/\s+$/g, ''));
}

export function isBullet(line) {
  return BULLET_RE.test(line);
}

export function stripBullet(line) {
  return line.replace(BULLET_RE, '').trim();
}

/** Split a paragraph into sentences without breaking decimals, abbreviations or initials. */
export function splitSentences(text) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return [];
  const out = [];
  let start = 0;
  const re = /([.!?;])\s+(?=[A-Z0-9“"(])/g;
  let m;
  while ((m = re.exec(t))) {
    const before = t.slice(Math.max(0, m.index - 4), m.index + 1);
    if (/\b(e\.g|i\.e|etc|vs|approx|incl|Inc|Ltd|Co|Dr|Mr|Ms|St)\.$/i.test(before)) continue;
    if (/\b[A-Z]\.$/.test(before)) continue;
    out.push(t.slice(start, m.index + 1).trim());
    start = m.index + m[0].length;
  }
  out.push(t.slice(start).trim());
  return out.filter((s) => s.length > 1);
}

/**
 * Build a term regex. Short all-caps acronyms (UX, IA, CSS) match case-sensitively;
 * everything else is case-insensitive. Hyphen/space variants and simple plurals match.
 */
export function termRegex(term, { strict = false } = {}) {
  const acronym = /^[A-Z0-9/&]{2,5}$/.test(term) && /[A-Z]/.test(term);
  const body = term
    .trim()
    .split(/[\s-]+/)
    .map(escapeRe)
    .join('[\\s-]?');
  const plural = acronym || strict ? '(?:s)?' : '(?:s|es|ing)?';
  return new RegExp(`(?<![\\w])${body}${plural}(?![\\w])`, acronym ? 'g' : 'gi');
}

export function firstMatch(re, text) {
  re.lastIndex = 0;
  const m = re.exec(text);
  re.lastIndex = 0;
  return m ? m[0] : null;
}

export function containsAny(text, terms) {
  const lower = text.toLowerCase();
  return terms.filter((t) => {
    const re = new RegExp(`(?<![a-z])${escapeRe(t.toLowerCase())}(?![a-z])`);
    return re.test(lower);
  });
}

export function round1(n) {
  return Math.round(n * 10) / 10;
}
