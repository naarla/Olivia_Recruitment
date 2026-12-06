import { describe, it, expect } from 'vitest';
import ontology from '../src/data/ontology/senior-ux-enterprise.json';
import serviceDesigner from '../src/data/ontology/service-designer.json';
import rules from '../src/data/ontology/shared-rules.json';
import { findRange, unionYears, formatPeriod } from '../src/lib/dates.js';
import { parseCV } from '../src/lib/cvParser.js';
import { mapEvidence, cellSummary, compileCompetencies, compileRules, statementKind } from '../src/lib/mapper.js';
import { processCandidate, remapCandidate } from '../src/lib/processCandidate.js';
import { analyseJobDescription } from '../src/lib/jdParser.js';
import { candidateScript, competenceScript, cellScript } from '../src/lib/narration.js';
import { serializeSession, parseSession, decisionsCsv } from '../src/lib/session.js';
import { DEMO_CANDIDATES } from '../src/data/demo/candidates.js';
import { DEMO_JOB_DESCRIPTION } from '../src/data/demo/jobDescription.js';

const C = ontology.competencies;
const REF = new Date('2026-12-05');

describe('ontology', () => {
  it('every competence has the required fields and a stable unique id', () => {
    for (const d of [ontology, serviceDesigner]) {
      const ids = new Set();
      for (const c of d.competencies) {
        expect(ids.has(c.id)).toBe(false);
        ids.add(c.id);
        for (const k of ['definition', 'related', 'synonyms', 'activities', 'deliverables', 'outcomeExamples', 'cvEvidence', 'color']) expect(c[k], `${c.id}.${k}`).toBeTruthy();
        expect(d.categories.some((x) => x.id === c.category)).toBe(true);
      }
    }
  });
  it('uses the specified semantic palette', () => {
    const byName = Object.fromEntries(ontology.categories.map((c) => [c.name, c.color]));
    expect(byName).toMatchObject({ 'Interaction design': '#34688F', 'Design systems': '#478052', Research: '#8260AB', 'Visual design': '#168E96', 'Service design': '#6868B0', 'Engineering collaboration': '#C16B3C' });
  });
});

describe('dates', () => {
  it('parses stated ranges in several formats and never invents missing dates', () => {
    expect(findRange('Senior UX Designer — Acme  Jan 2020 – Present', REF)).toMatchObject({ current: true, approx: false });
    expect(findRange('Designer | Org | 2016 - 2020', REF)).toMatchObject({ start: 2016, approx: true });
    expect(findRange('Designer, 03/2018 – 06/2020', REF).start).toBeCloseTo(2018 + 2 / 12);
    expect(findRange('Designer at Org (2019–present)', REF).current).toBe(true);
    expect(findRange('Led a team of five designers', REF)).toBeNull();
  });
  it('counts overlapping years once', () => {
    expect(unionYears([[2010, 2015], [2014, 2016], [2018, 2019]])).toBeCloseTo(7);
  });
  it('formats periods', () => {
    expect(formatPeriod({ start: 2020, end: 2027, current: true, approx: true })).toBe('2020 – present');
  });
});

describe('CV parsing', () => {
  const cv = `Jane Example\n\nSummary\nDesigner of enterprise software.\n\nExperience\nSenior UX Designer — Northwind Bank\nMar 2021 – Present\n• Ran card sorting with 24 case workers to restructure the portal navigation.\n• Reduced case handling time from 14 to 9 minutes after the new task flow launched.\n\nAcme Logistics\nUX Designer, 06/2017 – 02/2021\n* Conducted contextual interviews with 18 warehouse supervisors.\n\nSkills\nFigma, WCAG, design systems\n\nEducation\nMA Interaction Design`;
  const p = parseCV(cv, { rules, refDate: REF, fileName: 'jane.txt' });
  it('identifies roles, organisations and dates', () => {
    expect(p.roles.map((r) => [r.title, r.org])).toEqual([['Senior UX Designer', 'Northwind Bank'], ['UX Designer', 'Acme Logistics']]);
    expect(p.roles[0].current).toBe(true);
    expect(p.yearsExperience).toBeGreaterThan(9);
  });
  it('keeps statements with source references and role context', () => {
    const s = p.statements.find((x) => x.text.startsWith('Ran card sorting'));
    expect(s.roleId).toBe('r1');
    expect(s.source).toMatch(/^jane\.txt, line \d+$/);
    expect(p.statements.find((x) => x.text.startsWith('Conducted')).roleId).toBe('r2');
    expect(p.statements.find((x) => x.section === 'skills').isSkills).toBe(true);
  });
  it('does not treat the name line as a statement', () => {
    expect(p.statements.some((x) => x.text === 'Jane Example')).toBe(false);
  });
});

describe('deterministic evidence mapping', () => {
  const K = compileCompetencies(C);
  const R = compileRules(rules);
  const roles = [{ id: 'r1', title: 'Senior UX Designer', function: 'design' }, { id: 'r2', title: 'Software Engineer', function: 'engineering' }];
  const st = (id, text, extra = {}) => ({ id, text, line: 1, section: 'experience', roleId: 'r1', source: `cv, line ${id}`, ...extra });
  const ev = mapEvidence({
    candidateId: 'X',
    roles,
    competencies: C,
    rules,
    statements: [
      st('1', 'Skills: information architecture, wireframing.', { isSkills: true, roleId: null, section: 'skills' }),
      st('2', 'Ran card sorting with 24 case workers to restructure the portal navigation.'),
      st('3', 'Delivered a new navigation model and taxonomy for 300 policy documents.'),
      st('4', 'Tree test success increased from 54% to 81% after the restructure.'),
      st('5', 'Tested the release workflow with the QA team before each deployment.', { roleId: 'r2' }),
    ],
  });
  const ia = (sid) => ev.find((e) => e.statementId === sid && e.competenceId === 'ux.information-architecture');
  it('distinguishes the four evidence categories', () => {
    expect(ia('1').type).toBe('mentioned');
    expect(ia('2').type).toBe('activity');
    expect(ia('3').type).toBe('deliverable');
    expect(ia('4').type).toBe('outcome');
  });
  it('stores the source quotation and mapping rule for every association', () => {
    for (const e of ev) {
      expect(e.quote.length).toBeGreaterThan(5);
      expect(e.source).toBeTruthy();
      expect(e.rule.detail).toBeTruthy();
    }
  });
  it('flags ambiguous terminology and non-design role context as uncertain', () => {
    const t = ev.filter((e) => e.statementId === '5');
    expect(t.length).toBeGreaterThan(0);
    expect(t.every((e) => e.uncertain)).toBe(true);
  });
  it('aggregates a cell without scoring; rejected mappings drop out; missing evidence is level 0', () => {
    const cell = ev.filter((e) => e.competenceId === 'ux.information-architecture');
    expect(cellSummary(cell)).toMatchObject({ level: 4, type: 'outcome' });
    const rejected = cell.map((e) => (e.type === 'outcome' ? { ...e, status: 'rejected' } : e));
    expect(cellSummary(rejected).type).toBe('deliverable');
    expect(cellSummary([])).toMatchObject({ level: 0, type: null });
  });
  it('classifies statements for the evidence map', () => {
    expect(statementKind('Responsible for the design of internal tools.', R, K)).toBe('responsibility');
    expect(statementKind('Produced a service blueprint for the mortgage service.', R, K)).toBe('deliverable');
    expect(statementKind('Facilitated journey mapping workshops.', R, K)).toBe('activity');
    expect(statementKind('Inbound calls fell by 20% after launch.', R, K)).toBe('outcome');
  });
});

describe('job description analysis', () => {
  const a = analyseJobDescription(DEMO_JOB_DESCRIPTION, C);
  it('proposes requirements with their source and keeps them unvalidated', () => {
    expect(a.title).toBe('Senior UX Designer, Enterprise Products');
    const ds = a.proposals.find((p) => p.competenceId === 'ux.design-systems');
    expect(ds.proposedPriority).toBe('essential');
    expect(ds.quote).toMatch(/design system/i);
    expect(a.proposals.find((p) => p.competenceId === 'ux.service-design').proposedPriority).toBe('desirable');
  });
  it('reports requirement lines it could not map', () => {
    expect(a.unmapped.some((u) => /regulated industries/.test(u.quote))).toBe(true);
  });
});

describe('demonstration data through the real pipeline', () => {
  const cands = DEMO_CANDIDATES.map((c) => processCandidate({ ...c, competencies: C, rules, refDate: REF }));
  it('has at least 30 varied synthetic profiles', () => {
    expect(cands.length).toBeGreaterThanOrEqual(30);
    expect(cands.every((c) => c.status === 'ok')).toBe(true);
    const contexts = new Set(cands.map((c) => c.enterprise));
    expect(contexts.has('Enterprise')).toBe(true);
    expect(contexts.has('Consumer')).toBe(true);
    expect(cands.some((c) => c.roles.length === 0)).toBe(true); // missing information
    expect(cands.some((c) => c.evidence.some((e) => e.uncertain))).toBe(true);
  });
  it('produces different fingerprints (no two identical across all candidates)', () => {
    const fp = cands.map((c) => C.map((k) => cellSummary(c.evidence.filter((e) => e.competenceId === k.id)).level).join(''));
    expect(new Set(fp).size).toBeGreaterThan(25);
  });
  it('narration uses documented evidence only and no evaluative language', () => {
    const reqs = C.map((c) => ({ competenceId: c.id, priority: 'essential' }));
    const byId = Object.fromEntries(C.map((c) => [c.id, c]));
    const segs = [
      ...candidateScript(cands[0], 0, reqs, byId),
      ...competenceScript(C[0], cands, (c) => cands.indexOf(c)),
      ...cellScript(cands[1], 1, C[3]),
    ];
    const text = segs.map((s) => s.text).join(' ').toLowerCase();
    for (const w of [' strong ', ' weak ', 'excellent', ' best ', ' fit ', 'suitab', 'score', 'rank', 'recommend', ' match']) expect(text.includes(w), w).toBe(false);
    for (const s of segs.filter((x) => x.evidenceId)) {
      const e = cands.flatMap((c) => c.evidence).find((x) => x.id === s.evidenceId);
      expect(s.text).toContain(e.quote.replace(/[.;:\s]+$/, ''));
      expect(s.candidateId).toBe(e.candidateId);
      expect(s.competenceId).toBe(e.competenceId);
    }
  });
  it('re-mapping keeps recruiter confirmations and rejections', () => {
    const c = cands[0];
    const target = c.evidence[0];
    const corrected = { ...c, evidence: c.evidence.map((e) => (e.id === target.id ? { ...e, status: 'rejected' } : e)) };
    const again = remapCandidate(corrected, { competencies: C, rules });
    expect(again.evidence.find((e) => e.id === target.id).status).toBe('rejected');
  });
  it('reports documents without readable text instead of inventing content', () => {
    const r = processCandidate({ id: 'E', fileName: 'scan.pdf', text: '   ', competencies: C, rules });
    expect(r.status).toBe('error');
    expect(r.evidence).toEqual([]);
  });
});

describe('session', () => {
  const state = {
    mode: 'real',
    position: { title: 'Pos, "quoted"' },
    candidates: [{ id: 'C001', label: 'A, B', fileName: 'a.pdf' }, { id: 'C002', label: 'C', fileName: 'c.docx' }],
    decisions: { C001: { value: 'call', note: 'line1\nline2', at: '2026-01-01T00:00:00Z', history: [] } },
    selectedForComparison: [],
    order: ['C001', 'C002'],
  };
  it('round-trips JSON', () => {
    const back = parseSession(serializeSession(state));
    expect(back.candidates.length).toBe(2);
    expect(back.decisions.C001.value).toBe('call');
  });
  it('rejects foreign files', () => {
    expect(() => parseSession('{"foo":1}')).toThrow();
    expect(() => parseSession('not json')).toThrow();
  });
  it('exports recruiter decisions as escaped CSV', () => {
    const csv = decisionsCsv(state);
    expect(csv.split('\r\n')[0]).toBe('Application,Candidate,Source file,Decision,Notes,Decided at,Position');
    expect(csv).toContain('1,"A, B",a.pdf,Call,"line1\nline2"');
    expect(csv).toContain('2,C,c.docx,Undecided');
  });
});
