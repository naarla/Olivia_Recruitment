// In-memory session store. Nothing is persisted to browser storage automatically.
import { createContext, useContext, useMemo, useReducer, useRef, useCallback } from 'react';
import { DISCIPLINES, RULES, getDiscipline } from '../data/ontology/index.js';
import { roleFunction } from '../lib/cvParser.js';

export const PRIORITIES = [
  { id: 'essential', label: 'Essential' },
  { id: 'desirable', label: 'Desirable' },
  { id: 'optional', label: 'Optional' },
];

export function emptyPosition(disciplineId = DISCIPLINES[0].id) {
  return {
    title: '',
    jdText: '',
    jdFileName: null,
    disciplineId,
    analysis: null,
    requirements: [],
    customCompetencies: [],
    overrides: {},
    confirmed: false,
    confirmedAt: null,
  };
}

export const initialState = {
  mode: 'empty', // 'empty' | 'demo' | 'real'
  position: emptyPosition(),
  candidates: [],
  order: [],
  decisions: {},
  selectedForComparison: [],
  uploads: [],
  section: 'setup',
  cardCandidateId: null,
  cardContext: null,
  workspace: { scrollLeft: 0, scrollTop: 0, focusCandidate: null, focusCompetence: null, cell: null, rowsShown: 'all' },
  toast: null,
};

/** Library competencies for the discipline with recruiter overrides, plus custom competencies. */
export function effectiveCompetencies(position) {
  const d = getDiscipline(position.disciplineId);
  const lib = d.competencies.map((c) => {
    const o = position.overrides[c.id];
    if (!o) return c;
    return { ...c, ...o, synonyms: o.synonyms || c.synonyms, edited: true };
  });
  return lib.concat(position.customCompetencies || []);
}

function reorderedRequirements(reqs) {
  const rank = { essential: 0, desirable: 1, optional: 2 };
  return reqs.slice().sort((a, b) => rank[a.priority] - rank[b.priority]);
}

function reducer(state, a) {
  switch (a.type) {
    case 'navigate':
      return { ...state, section: a.section };
    case 'openCard':
      return { ...state, section: 'card', cardCandidateId: a.id, cardContext: a.context || null };
    case 'toast':
      return { ...state, toast: a.toast ? { id: Date.now(), ...a.toast } : null };

    // ----- position -----
    case 'position/set':
      return { ...state, position: { ...state.position, ...a.patch } };
    case 'position/analysis': {
      const reqs = a.analysis.proposals.map((p) => ({
        competenceId: p.competenceId,
        priority: p.proposedPriority,
        proposedPriority: p.proposedPriority,
        validated: false,
        origin: 'job description',
        source: { quote: p.quote, section: p.section, line: p.line, matched: p.matched, ambiguous: p.ambiguous },
      }));
      return {
        ...state,
        mode: state.mode === 'empty' ? 'real' : state.mode,
        position: { ...state.position, title: a.analysis.title, analysis: a.analysis, requirements: reorderedRequirements(reqs), confirmed: false },
      };
    }
    case 'req/priority': {
      const requirements = state.position.requirements.map((r) => (r.competenceId === a.id ? { ...r, priority: a.priority, validated: true } : r));
      return { ...state, position: { ...state.position, requirements: reorderedRequirements(requirements), confirmed: false } };
    }
    case 'req/validateAll':
      return { ...state, position: { ...state.position, requirements: state.position.requirements.map((r) => ({ ...r, validated: true })) } };
    case 'req/add': {
      if (state.position.requirements.some((r) => r.competenceId === a.id)) return state;
      const r = { competenceId: a.id, priority: a.priority || 'desirable', validated: true, origin: a.origin || 'added by recruiter', source: a.source || null };
      return { ...state, position: { ...state.position, requirements: reorderedRequirements([...state.position.requirements, r]), confirmed: false } };
    }
    case 'req/remove':
      return { ...state, position: { ...state.position, requirements: state.position.requirements.filter((r) => r.competenceId !== a.id), confirmed: false } };
    case 'req/move': {
      const list = state.position.requirements.slice();
      const i = list.findIndex((r) => r.competenceId === a.id);
      const j = i + a.delta;
      if (i < 0 || j < 0 || j >= list.length || list[j].priority !== list[i].priority) return state;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...state, position: { ...state.position, requirements: list } };
    }
    case 'position/confirm':
      return { ...state, position: { ...state.position, confirmed: true, confirmedAt: new Date().toISOString(), requirements: state.position.requirements.map((r) => ({ ...r, validated: true })) } };
    case 'competence/override':
      return { ...state, position: { ...state.position, overrides: { ...state.position.overrides, [a.id]: { ...(state.position.overrides[a.id] || {}), ...a.patch } }, confirmed: false } };
    case 'competence/addCustom':
      return { ...state, position: { ...state.position, customCompetencies: [...state.position.customCompetencies, a.competence], confirmed: false } };
    case 'competence/updateCustom':
      return { ...state, position: { ...state.position, customCompetencies: state.position.customCompetencies.map((c) => (c.id === a.id ? { ...c, ...a.patch } : c)), confirmed: false } };
    case 'competence/removeCustom':
      return {
        ...state,
        position: {
          ...state.position,
          customCompetencies: state.position.customCompetencies.filter((c) => c.id !== a.id),
          requirements: state.position.requirements.filter((r) => r.competenceId !== a.id),
        },
      };

    // ----- candidates -----
    case 'uploads/add':
      return { ...state, uploads: [...state.uploads, ...a.files], mode: state.mode === 'empty' ? 'real' : state.mode };
    case 'uploads/update':
      return { ...state, uploads: state.uploads.map((u) => (u.key === a.key ? { ...u, ...a.patch } : u)) };
    case 'uploads/remove':
      return { ...state, uploads: state.uploads.filter((u) => u.key !== a.key) };
    case 'uploads/clearFinished':
      return { ...state, uploads: state.uploads.filter((u) => !['done', 'removed'].includes(u.status)) };
    case 'candidates/add': {
      const existing = new Set(state.candidates.map((c) => c.id));
      const fresh = a.candidates.filter((c) => !existing.has(c.id));
      return { ...state, candidates: [...state.candidates, ...fresh], order: [...state.order, ...fresh.map((c) => c.id)] };
    }
    case 'candidates/replaceAll':
      return { ...state, candidates: a.candidates };
    case 'candidate/update':
      return { ...state, candidates: state.candidates.map((c) => (c.id === a.id ? a.update(c) : c)) };
    case 'candidate/remove':
      return {
        ...state,
        candidates: state.candidates.filter((c) => c.id !== a.id),
        order: state.order.filter((x) => x !== a.id),
        selectedForComparison: state.selectedForComparison.filter((x) => x !== a.id),
        uploads: state.uploads.filter((u) => u.candidateId !== a.id),
        decisions: Object.fromEntries(Object.entries(state.decisions).filter(([k]) => k !== a.id)),
        workspace: { ...state.workspace, focusCandidate: state.workspace.focusCandidate === a.id ? null : state.workspace.focusCandidate, cell: state.workspace.cell?.candidateId === a.id ? null : state.workspace.cell },
        cardCandidateId: state.cardCandidateId === a.id ? null : state.cardCandidateId,
        section: state.section === 'card' && state.cardCandidateId === a.id ? 'workspace' : state.section,
      };
    case 'candidates/clear':
      return { ...state, candidates: [], order: [], decisions: {}, selectedForComparison: [], uploads: [], cardCandidateId: null, workspace: initialState.workspace, mode: state.mode === 'demo' ? 'real' : state.mode };
    case 'order/set':
      return { ...state, order: a.order };
    case 'compare/toggle': {
      const s = new Set(state.selectedForComparison);
      s.has(a.id) ? s.delete(a.id) : s.add(a.id);
      return { ...state, selectedForComparison: state.order.filter((id) => s.has(id)) };
    }

    // ----- decisions (always recruiter-initiated) -----
    case 'decision/set': {
      const prev = state.decisions[a.id] || { value: null, note: '', history: [] };
      const at = new Date().toISOString();
      const next = { ...prev, value: a.value, at, history: [...prev.history, { value: a.value, at }] };
      return { ...state, decisions: { ...state.decisions, [a.id]: next } };
    }
    case 'decision/note': {
      const prev = state.decisions[a.id] || { value: null, note: '', history: [] };
      return { ...state, decisions: { ...state.decisions, [a.id]: { ...prev, note: a.note } } };
    }

    // ----- workspace view state (restored when returning) -----
    case 'workspace/set':
      return { ...state, workspace: { ...state.workspace, ...a.patch } };

    // ----- session -----
    case 'session/load':
      return { ...initialState, ...a.session, section: a.section || 'workspace', uploads: [], workspace: initialState.workspace };
    case 'mode/set':
      return { ...state, mode: a.mode };
    case 'session/new':
      return { ...initialState, position: emptyPosition() };
    default:
      return state;
  }
}

const Ctx = createContext(null);

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const getState = useCallback(() => stateRef.current, []);
  const value = useMemo(() => ({ state, dispatch, getState }), [state, getState]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  return useContext(Ctx);
}

/** Derived data used across sections. */
export function useDerived() {
  const { state } = useStore();
  return useMemo(() => {
    const discipline = getDiscipline(state.position.disciplineId);
    const competencies = effectiveCompetencies(state.position);
    const competenceById = Object.fromEntries(competencies.map((c) => [c.id, c]));
    const categoryById = Object.fromEntries(discipline.categories.map((c) => [c.id, c]));
    const ordered = state.order.map((id) => state.candidates.find((c) => c.id === id)).filter(Boolean);
    const okCandidates = ordered.filter((c) => c.status === 'ok');
    const requirements = state.position.requirements.filter((r) => competenceById[r.competenceId]);
    return { discipline, competencies, competenceById, categoryById, ordered, okCandidates, requirements, rules: RULES };
  }, [state.position, state.order, state.candidates]);
}

export function colorOf(competence, categoryById) {
  return competence?.color || categoryById[competence?.category]?.color || '#7c8a80';
}

export function updateRole(cand, roleId, patch, rules) {
  const roles = cand.roles.map((r) => (r.id === roleId ? { ...r, ...patch, function: patch.title ? roleFunction(patch.title, rules) : r.function, corrected: true } : r));
  return { ...cand, roles, corrected: true };
}
