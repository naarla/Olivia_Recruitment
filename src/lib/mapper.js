// Deterministic evidence mapping. Every association stores the source quotation and the
// rule that produced it. Evidence types describe what kind of evidence is documented;
// they are never a measure of proficiency or suitability.
import { termRegex, firstMatch, containsAny } from './text.js';

export const EVIDENCE_TYPES = [
  { id: 'mentioned', level: 1, label: 'Competence mentioned' },
  { id: 'activity', level: 2, label: 'Professional activity described' },
  { id: 'deliverable', level: 3, label: 'Deliverable described' },
  { id: 'outcome', level: 4, label: 'Outcome reported' },
];
export const LEVEL = { mentioned: 1, activity: 2, deliverable: 3, outcome: 4 };
export const NOT_ESTABLISHED = 'Not established in this CV';

const GENERIC_DELIVERABLES = /\b(report|map|library|prototype|guidelines?|specifications?|specs|blueprint|wireframes?|mock-?ups?|toolkit|playbook|personas?|flows?|screens?|kit|documentation|audit|framework|strategy|roadmap|dashboard|templates?)\b/i;

/** Compile the matching rules for a competence list once. */
export function compileCompetencies(competencies) {
  return competencies.map((c) => ({
    c,
    strong: (c.synonyms || []).concat(c.name ? [c.name] : []).map((t) => ({ t, re: termRegex(t) })),
    amb: (c.ambiguousTerms || []).map((a) => ({ t: a.term, reason: a.reason, re: termRegex(a.term, { strict: true }) })),
    deliv: (c.deliverables || []).map((t) => ({ t, re: termRegex(t) })),
    phrase: (c.phrasePatterns || []).map((p) => ({ t: p, re: new RegExp(p, 'i') })),
  }));
}

export function compileRules(rules) {
  return {
    rules,
    outcome: rules.outcomePatterns.map((p) => new RegExp(p, 'i')),
    resp: rules.responsibilityPatterns.map((p) => new RegExp(p, 'i')),
    actionVerbs: new Set(rules.actionVerbs.map((v) => v.toLowerCase())),
    delivVerbs: rules.deliverableVerbs.map((v) => v.toLowerCase()),
  };
}

function leadingVerb(text, R) {
  const words = text.replace(/^[“"(]/, '').split(/\s+/).slice(0, 3).map((w) => w.toLowerCase().replace(/[^a-z-]/g, ''));
  // Allow "I designed", "Was responsible", "Co-led", "Jointly designed".
  const candidates = [words[0], words[1]].filter(Boolean);
  for (const w of candidates) {
    const base = w.replace(/^co-/, '');
    if (R.actionVerbs.has(base) || R.actionVerbs.has(w)) return w;
  }
  return null;
}

function outcomeMatch(text, R) {
  for (const re of R.outcome) {
    const m = text.match(re);
    if (m) return m[0];
  }
  return null;
}

/** Classify a statement's kind for the evidence map: responsibility, activity, deliverable, outcome. */
export function statementKind(text, R, compiled) {
  if (outcomeMatch(text, R)) return 'outcome';
  const verb = leadingVerb(text, R);
  const hasDeliv = compiled.some((k) => k.deliv.some((d) => firstMatch(d.re, text))) || GENERIC_DELIVERABLES.test(text);
  if (hasDeliv && verb && R.delivVerbs.includes(verb.replace(/^co-/, ''))) return 'deliverable';
  if (R.resp.some((re) => re.test(text.trim()))) return 'responsibility';
  if (verb) return 'activity';
  return 'other';
}

const DESIGN_CATEGORIES_FOR_ENGINEERING = new Set(['ux.frontend-collaboration', 'ux.design-systems', 'ux.accessibility']);

function roleContextConcern(role, c, rules) {
  if (!role) return null;
  const f = role.function;
  const label = rules.roleFunctions.find((x) => x.id === f)?.label || 'other';
  if (f === 'marketing' || f === 'service' || f === 'other') {
    return `Stated in a ${label.toLowerCase()} role (“${role.title}”); the professional context may differ.`;
  }
  if (f === 'engineering' && !DESIGN_CATEGORIES_FOR_ENGINEERING.has(c.id)) {
    return `Stated in an engineering role (“${role.title}”); the professional context may differ.`;
  }
  return null;
}

/**
 * Map statements to competencies.
 * @returns {Array} evidence records: { id, candidateId, competenceId, statementId, roleId, type, quote,
 *   source, rule: { kind, matched, detail }, uncertain, uncertainReason, status }
 */
export function mapEvidence({ candidateId, statements, roles, competencies, rules, compiled, compiledRules }) {
  const K = compiled || compileCompetencies(competencies);
  const R = compiledRules || compileRules(rules);
  const roleById = Object.fromEntries((roles || []).map((r) => [r.id, r]));
  const out = [];
  for (const s of statements) {
    if (s.passive) continue; // education, languages, interests: not mapped
    const text = s.text;
    const verb = leadingVerb(text, R);
    const outcome = outcomeMatch(text, R);
    for (const k of K) {
      const strong = k.strong.find((x) => firstMatch(x.re, text));
      const phrase = k.phrase.find((x) => x.re.test(text));
      const deliv = k.deliv.find((x) => firstMatch(x.re, text));
      const amb = !strong && !phrase && !deliv ? k.amb.find((x) => firstMatch(x.re, text)) : null;
      if (!strong && !phrase && !deliv && !amb) continue;

      const matchedTerm = strong ? firstMatch(strong.re, text) : deliv ? firstMatch(deliv.re, text) : phrase ? text.match(phrase.re)[0] : firstMatch(amb.re, text);
      let type = 'mentioned';
      const parts = [];
      if (strong) parts.push(`term “${firstMatch(strong.re, text)}” (${k.c.name} terminology)`);
      if (phrase) parts.push(`activity pattern “${text.match(phrase.re)[0]}”`);
      if (deliv) parts.push(`deliverable “${firstMatch(deliv.re, text)}”`);
      if (amb) parts.push(`ambiguous term “${firstMatch(amb.re, text)}”`);
      let kind = strong ? 'terminology' : phrase ? 'activity-pattern' : deliv ? 'deliverable-pattern' : 'ambiguous-term';

      if (s.isSkills) {
        kind = 'skills-list';
        parts.push('listed in a skills section');
      } else if (outcome && (strong || phrase || deliv)) {
        type = 'outcome';
        parts.push(`outcome phrase “${outcome}” in the same statement`);
      } else if (deliv && (verb && R.delivVerbs.includes(verb.replace(/^co-/, '')))) {
        type = 'deliverable';
        parts.push(`production verb “${verb}”`);
      } else if (deliv && !verb && /^[A-Z]/.test(text) && text.split(/\s+/).length < 14) {
        type = 'deliverable';
        parts.push('statement names a deliverable');
      } else if (phrase || (verb && (strong || amb))) {
        type = 'activity';
        if (verb) parts.push(`action verb “${verb}”`);
      }

      const role = s.roleId ? roleById[s.roleId] : null;
      let uncertainReason = null;
      if (amb) uncertainReason = amb.reason;
      else if (type !== 'mentioned' || kind !== 'skills-list') uncertainReason = roleContextConcern(role, k.c, rules);
      if (role) parts.push(`role context “${role.title}”`);
      else parts.push(`section “${s.section}”`);

      out.push({
        id: `${candidateId}:${s.id}:${k.c.id}`,
        candidateId,
        competenceId: k.c.id,
        statementId: s.id,
        roleId: s.roleId || null,
        type,
        quote: text,
        source: s.source,
        line: s.line,
        section: s.section,
        rule: { kind, matched: matchedTerm, detail: parts.join(' + ') },
        uncertain: !!uncertainReason,
        uncertainReason,
        status: 'auto',
      });
    }
  }
  return out;
}

/** Aggregate one matrix cell. Rejected mappings are excluded; confirmed ones are never uncertain. */
export function cellSummary(evidence) {
  const live = evidence.filter((e) => e.status !== 'rejected');
  if (!live.length) return { level: 0, type: null, count: 0, uncertainOnly: false, pending: 0 };
  const certain = live.filter((e) => !e.uncertain || e.status === 'confirmed');
  const pool = certain.length ? certain : live;
  const top = pool.reduce((a, e) => (LEVEL[e.type] > LEVEL[a.type] ? e : a), pool[0]);
  return {
    level: certain.length ? LEVEL[top.type] : 1,
    type: certain.length ? top.type : 'mentioned',
    count: live.length,
    uncertainOnly: !certain.length,
    pending: live.filter((e) => e.uncertain && e.status === 'auto').length,
  };
}

export function enterpriseContext(text, rules) {
  const e = containsAny(text, rules.enterpriseMarkers).length;
  const c = containsAny(text, rules.consumerMarkers).length;
  if (!e && !c) return 'Not stated';
  if (e && c) return e >= c * 2 ? 'Mostly enterprise' : c >= e * 2 ? 'Mostly consumer' : 'Enterprise and consumer';
  return e ? 'Enterprise' : 'Consumer';
}
