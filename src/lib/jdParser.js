// Job description analysis. Proposes requirements from the text; every proposal stays
// unvalidated until the recruiter classifies it. Nothing is prioritised silently.
import { toLines, isBullet, stripBullet, firstMatch, containsAny } from './text.js';
import { compileCompetencies } from './mapper.js';

const SECTION_KINDS = [
  ['essential', /(must[- ]haves?|requirements?|required|essential|what you (bring|have|need)|you (have|bring|are)|qualifications|minimum|about you|who you are|skills (and|&) experience|experience you)/i],
  ['desirable', /(nice[- ]to[- ]haves?|bonus|plus|desirable|preferred|ideally|it would be great|good to have|extra credit|advantage)/i],
  ['responsibilities', /(responsibilit|what you('| wi)ll do|you will|the role|your role|day[- ]to[- ]day|key tasks|what you do|in this role)/i],
  ['context', /(about (us|the team|the company)|who we are|our team|company|benefits|what we offer|perks|how to apply|location|salary)/i],
];

function sectionKind(line) {
  const t = stripBullet(line).replace(/[:#*]+$/g, '').trim();
  if (!t || t.length > 70 || isBullet(line) && t.length > 40) return null;
  if (/[.]$/.test(t) && t.split(/\s+/).length > 6) return null;
  for (const [kind, re] of SECTION_KINDS) if (re.test(t)) return kind;
  return null;
}

const PROPOSAL = { essential: 'essential', desirable: 'desirable', responsibilities: 'desirable', context: 'optional', none: 'optional' };

export function suggestDiscipline(text, disciplines) {
  let best = null;
  for (const d of disciplines) {
    const n = containsAny(text, d.titleTerms || []).length;
    if (n && (!best || n > best.n)) best = { id: d.id, n };
  }
  return best?.id || null;
}

/**
 * @returns {{ title, lines, proposals: Array<{competenceId, proposedPriority, section, quote, line, matched}>, unmapped: Array<{quote, section, line}> }}
 */
export function analyseJobDescription(text, competencies) {
  const lines = toLines(text);
  const K = compileCompetencies(competencies);
  let kind = 'none';
  let title = null;
  const statements = [];
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const m = line.match(/^(job title|title|role|position)\s*[:\-–]\s*(.+)$/i);
    if (m && !title) {
      title = m[2].trim();
      return;
    }
    const sk = sectionKind(line);
    if (sk) {
      kind = sk;
      return;
    }
    if (!title && statements.length === 0 && line.length < 90 && !/[.]$/.test(line)) {
      title = stripBullet(line);
      return;
    }
    statements.push({ text: stripBullet(line), section: kind, line: i + 1, bullet: isBullet(line) });
  });

  const proposals = [];
  const mappedLines = new Set();
  for (const k of K) {
    let best = null;
    for (const s of statements) {
      const strong = k.strong.find((x) => firstMatch(x.re, s.text));
      const deliv = k.deliv.find((x) => firstMatch(x.re, s.text));
      const phrase = k.phrase.find((x) => x.re.test(s.text));
      const amb = k.amb.find((x) => firstMatch(x.re, s.text));
      const hit = strong || deliv || phrase;
      if (!hit && !amb) continue;
      const rank = { essential: 4, responsibilities: 3, desirable: 2, none: 1, context: 0 }[s.section] + (hit ? 0.5 : 0);
      if (!best || rank > best.rank) {
        best = {
          rank,
          competenceId: k.c.id,
          proposedPriority: PROPOSAL[s.section] || 'optional',
          section: s.section,
          quote: s.text,
          line: s.line,
          matched: hit ? (strong ? firstMatch(strong.re, s.text) : deliv ? firstMatch(deliv.re, s.text) : s.text.match(phrase.re)[0]) : firstMatch(amb.re, s.text),
          ambiguous: !hit,
        };
      }
      if (hit) mappedLines.add(s.line);
    }
    if (best) {
      delete best.rank;
      proposals.push(best);
    }
  }
  const unmapped = statements
    .filter((s) => (s.section === 'essential' || s.section === 'desirable' || s.section === 'responsibilities') && !mappedLines.has(s.line) && s.text.length > 12)
    .map((s) => ({ quote: s.text, section: s.section, line: s.line }));

  return { title: title || 'Untitled position', proposals, unmapped, statementCount: statements.length };
}
