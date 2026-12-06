// Turns extracted CV text into a candidate record. Runs in a Web Worker for bulk imports
// and on the main thread in tests. Pure: same input, same output.
import { parseCV, detectDomains } from './cvParser.js';
import { mapEvidence, compileCompetencies, compileRules, statementKind, enterpriseContext } from './mapper.js';

export const MIN_TEXT_CHARS = 80;

export function processCandidate({ id, label, fileName, fileType, text, source = 'upload', competencies, rules, refDate, compiled, compiledRules }) {
  const base = { id, label: label || fileName || id, fileName, fileType, source, text };
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length < MIN_TEXT_CHARS) {
    return {
      ...base,
      status: 'error',
      error: clean.length === 0 ? 'No readable text was found in this document.' : 'Very little readable text was found; the document may be incomplete.',
      roles: [], statements: [], evidence: [], domains: [], enterprise: 'Not stated', yearsExperience: null, mostRecentRoleId: null,
    };
  }
  const K = compiled || compileCompetencies(competencies);
  const R = compiledRules || compileRules(rules);
  const parsed = parseCV(text, { rules, refDate: refDate ? new Date(refDate) : new Date(), fileName });
  const statements = parsed.statements.map((s) => ({ ...s, kind: s.passive || s.isSkills ? 'other' : statementKind(s.text, R, K) }));
  const roles = parsed.roles.map((r) => {
    const own = statements.filter((s) => s.roleId === r.id).map((s) => s.text).join(' ');
    return { ...r, domains: detectDomains(`${r.org || ''} ${own}`, rules) };
  });
  const evidence = mapEvidence({ candidateId: id, statements, roles, competencies, rules, compiled: K, compiledRules: R });
  const activeText = statements.filter((s) => !s.passive).map((s) => s.text).join(' ') + ' ' + roles.map((r) => `${r.title} ${r.org || ''}`).join(' ');
  return {
    ...base,
    status: 'ok',
    error: null,
    roles,
    statements,
    evidence,
    domains: [...new Set(roles.flatMap((r) => r.domains).concat(detectDomains(activeText, rules)))],
    enterprise: enterpriseContext(activeText, rules),
    yearsExperience: parsed.yearsExperience,
    mostRecentRoleId: parsed.mostRecentRoleId,
    warnings: [
      ...(parsed.roles.length === 0 ? ['No dated professional roles were recognised. Evidence is shown without role context.'] : []),
      ...(parsed.roles.some((r) => r.title === 'Title not stated') ? ['A role title could not be recognised.'] : []),
    ],
  };
}

/**
 * Re-map an existing candidate after the position's competencies change, keeping recruiter
 * corrections (confirmed/rejected/manual mappings) where the same statement and competence remain.
 */
export function remapCandidate(cand, { competencies, rules, compiled, compiledRules }) {
  if (cand.status !== 'ok') return cand;
  const K = compiled || compileCompetencies(competencies);
  const R = compiledRules || compileRules(rules);
  const fresh = mapEvidence({ candidateId: cand.id, statements: cand.statements, roles: cand.roles, competencies, rules, compiled: K, compiledRules: R });
  const prior = Object.fromEntries(cand.evidence.map((e) => [e.id, e]));
  const ids = new Set(competencies.map((c) => c.id));
  const kept = fresh.map((e) => (prior[e.id] && prior[e.id].status !== 'auto' ? { ...e, status: prior[e.id].status } : e));
  const manual = cand.evidence.filter((e) => e.rule.kind === 'manual' && ids.has(e.competenceId) && !kept.some((k) => k.id === e.id));
  return { ...cand, evidence: kept.concat(manual) };
}
