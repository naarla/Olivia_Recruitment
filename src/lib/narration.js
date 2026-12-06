// Builds Auditory Zoom scripts exclusively from documented evidence and structured facts.
// No evaluative language: no "strong", "good", "fit", "match", no ranking words.
import { formatPeriod } from './dates.js';
import { cellSummary, EVIDENCE_TYPES, NOT_ESTABLISHED } from './mapper.js';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const TYPE_LABEL = Object.fromEntries(EVIDENCE_TYPES.map((t) => [t.id, t.label.toLowerCase()]));

export function roleLabel(role) {
  if (!role) return null;
  return `${role.title}${role.org ? ` at ${role.org}` : ''}`;
}

function spokenPeriod(role) {
  if (!role || role.start == null) return '';
  return formatPeriod(role).replace('–', 'to');
}

export function candidateName(cand, index) {
  return `Application ${index + 1}, ${cand.label}`;
}

export function liveEvidence(cand, competenceId) {
  return cand.evidence.filter((e) => e.competenceId === competenceId && e.status !== 'rejected');
}

function evidenceSentence(cand, e) {
  const role = cand.roles.find((r) => r.id === e.roleId);
  const where = role ? `In the role ${roleLabel(role)}${role.start != null ? `, ${spokenPeriod(role)}` : ''}` : `In the ${e.section} section`;
  const unc = e.uncertain && e.status !== 'confirmed' ? ` This mapping is uncertain. ${e.uncertainReason}` : '';
  return `${cap(TYPE_LABEL[e.type])}. ${where}, the CV states: ${e.quote.replace(/[.;:\s]+$/, '')}.${unc}`;
}

/** Candidate-level zoom: a concise factual overview of documented experience. */
export function candidateScript(cand, index, requirements, competenceById) {
  const segs = [];
  const recent = cand.roles.find((r) => r.id === cand.mostRecentRoleId);
  const facts = [
    `${candidateName(cand, index)}.`,
    recent ? `Most recent role stated: ${roleLabel(recent)}${recent.start != null ? `, ${spokenPeriod(recent)}` : ''}.` : 'No dated role is stated.',
    cand.yearsExperience != null ? `Stated roles cover ${cand.yearsExperience} years across ${cand.roles.length} ${cand.roles.length === 1 ? 'role' : 'roles'}.` : '',
    cand.enterprise && cand.enterprise !== 'Not stated' ? `Context stated: ${cand.enterprise.toLowerCase()}.` : '',
  ].filter(Boolean);
  segs.push({ id: `${cand.id}:overview`, candidateId: cand.id, competenceId: null, evidenceId: null, text: facts.join(' ') });
  const missing = [];
  for (const req of requirements) {
    const ev = liveEvidence(cand, req.competenceId);
    const name = competenceById[req.competenceId]?.name || req.competenceId;
    if (!ev.length) {
      missing.push(name);
      continue;
    }
    const sum = cellSummary(ev);
    const top = ev.find((e) => e.type === sum.type && (!e.uncertain || e.status === 'confirmed')) || ev[0];
    segs.push({ id: `${cand.id}:${req.competenceId}`, candidateId: cand.id, competenceId: req.competenceId, evidenceId: top.id, text: `${name}: ${evidenceSentence(cand, top)}` });
  }
  if (missing.length) segs.push({ id: `${cand.id}:missing`, candidateId: cand.id, competenceId: null, evidenceId: null, text: `${NOT_ESTABLISHED}: ${missing.join(', ')}.` });
  return segs;
}

/** Competence-level zoom: evidence across candidates, in their existing order. */
export function competenceScript(competence, candidates, indexOf) {
  const segs = [{ id: `${competence.id}:intro`, candidateId: null, competenceId: competence.id, evidenceId: null, text: `${competence.name}. ${competence.oneLiner || competence.definition}` }];
  const without = [];
  for (const cand of candidates) {
    const ev = liveEvidence(cand, competence.id);
    if (!ev.length) {
      without.push(cand);
      continue;
    }
    const sum = cellSummary(ev);
    const top = ev.find((e) => e.type === sum.type && (!e.uncertain || e.status === 'confirmed')) || ev[0];
    segs.push({ id: `${cand.id}:${competence.id}`, candidateId: cand.id, competenceId: competence.id, evidenceId: top.id, text: `${candidateName(cand, indexOf(cand))}: ${evidenceSentence(cand, top)}` });
  }
  if (without.length) segs.push({ id: `${competence.id}:none`, candidateId: null, competenceId: competence.id, evidenceId: null, text: `${NOT_ESTABLISHED} for ${without.length} of ${candidates.length} applications.` });
  return segs;
}

/** Evidence-level zoom: every evidence statement behind one cell, with its context. */
export function cellScript(cand, index, competence) {
  const ev = liveEvidence(cand, competence.id);
  if (!ev.length) {
    return [{ id: `${cand.id}:${competence.id}:none`, candidateId: cand.id, competenceId: competence.id, evidenceId: null, text: `${candidateName(cand, index)}, ${competence.name}: ${NOT_ESTABLISHED}.` }];
  }
  return ev.map((e, k) => ({
    id: e.id,
    candidateId: cand.id,
    competenceId: competence.id,
    evidenceId: e.id,
    text: `${k === 0 ? `${candidateName(cand, index)}, ${competence.name}. ` : ''}${evidenceSentence(cand, e)} Source: ${e.source}.`,
  }));
}
