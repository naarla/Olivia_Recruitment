import { useEffect, useRef, useState } from 'react';
import { useStore, useDerived } from './state/store.jsx';
import { useActions } from './state/actions.js';
import PositionSetup from './sections/PositionSetup.jsx';
import Comprehension from './sections/Comprehension.jsx';
import Upload from './sections/Upload.jsx';
import Workspace from './sections/Workspace.jsx';
import CandidateCard from './sections/CandidateCard.jsx';

const SECTIONS = [
  { id: 'setup', label: 'Position setup' },
  { id: 'comprehension', label: 'Position comprehension' },
  { id: 'upload', label: 'Candidate upload' },
  { id: 'workspace', label: 'Visual workspace' },
  { id: 'card', label: 'Evidence review' },
];

function SessionMenu() {
  const { state, dispatch } = useStore();
  const { loadDemo, exportSession, importSession, exportCsv } = useActions();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  const act = (fn) => () => {
    setOpen(false);
    fn();
  };
  const hasData = state.candidates.length > 0 || state.position.jdText;
  return (
    <div className="menu" ref={ref}>
      <button className="btn sm" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Session ▾
      </button>
      {open && (
        <div className="menu-pop" role="menu">
          <button role="menuitem" onClick={act(() => { if (!hasData || confirm('Start a new review session? Unsaved work in this session will be cleared.')) dispatch({ type: 'session/new' }); })}>New review session</button>
          <button role="menuitem" onClick={act(() => { if (!hasData || confirm('Load synthetic demonstration data? The current session will be replaced.')) loadDemo(); })}>Load demo data</button>
          {state.mode === 'demo' && <button role="menuitem" onClick={act(loadDemo)}>Reset demonstration data</button>}
          <hr />
          <button role="menuitem" onClick={act(exportSession)} disabled={!hasData}>Export session (JSON)</button>
          <label role="menuitem">
            Import previous session…
            <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { setOpen(false); if (e.target.files[0]) importSession(e.target.files[0]); e.target.value = ''; }} />
          </label>
          <button role="menuitem" onClick={act(exportCsv)} disabled={!state.candidates.length}>Export recruiter decisions (CSV)</button>
          <hr />
          <button role="menuitem" className="danger" disabled={!state.candidates.length} onClick={act(() => { if (confirm(`Remove all ${state.candidates.length} candidates and their decisions from this session? This cannot be undone unless you exported the session.`)) dispatch({ type: 'candidates/clear' }); })}>Clear all candidate data</button>
        </div>
      )}
    </div>
  );
}

function Toast() {
  const { state, dispatch } = useStore();
  const t = state.toast;
  useEffect(() => {
    if (!t) return;
    const h = setTimeout(() => dispatch({ type: 'toast', toast: null }), t.kind === 'error' || t.kind === 'warn' ? 9000 : 6000);
    return () => clearTimeout(h);
  }, [t, dispatch]);
  if (!t) return null;
  return (
    <div className={`toast ${t.kind}`} role="status" aria-live="polite">
      <span>{t.text}</span>
      <button onClick={() => dispatch({ type: 'toast', toast: null })} aria-label="Dismiss">✕</button>
    </div>
  );
}

/** Re-map all candidates when the position's competence definitions change. */
function RemapWatcher() {
  const { state } = useStore();
  const { remapAll } = useActions();
  const sig = JSON.stringify([state.position.disciplineId, state.position.overrides, state.position.customCompetencies.map((c) => [c.id, c.name, c.synonyms])]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    remapAll();
  }, [sig, remapAll]);
  return null;
}

export default function App() {
  const { state, dispatch } = useStore();
  const { okCandidates, requirements } = useDerived();
  const { loadDemo } = useActions();
  const cur = state.section;
  const decided = Object.values(state.decisions).filter((d) => d.value).length;

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <b>Olivia</b>
          <span>Human capacity in hiring</span>
        </div>
        <nav className="nav" aria-label="Sections">
          {SECTIONS.map((s, i) => (
            <button
              key={s.id}
              aria-current={cur === s.id ? 'page' : undefined}
              disabled={s.id === 'card' && !state.cardCandidateId && !okCandidates.length}
              onClick={() => (s.id === 'card' ? dispatch({ type: 'openCard', id: state.cardCandidateId || okCandidates[0]?.id, context: state.cardContext }) : dispatch({ type: 'navigate', section: s.id }))}
            >
              <span className="n">{i + 1}</span>
              {s.label}
            </button>
          ))}
        </nav>
        <div className="spacer" />
        {state.mode === 'demo' && <span className="modebadge" title="Synthetic, fictional data. Kept separate from real candidate sessions.">Demonstration data</span>}
        {state.mode === 'real' && <span className="modebadge real" title="Processed locally in this browser. Not persisted automatically.">Local session</span>}
        {state.mode === 'empty' && (
          <button className="btn sm" onClick={loadDemo}>Load demo data</button>
        )}
        <SessionMenu />
      </header>
      <div className="statusline" aria-live="polite">
        <span>{state.position.title || 'No position yet'}</span>
        <span>{requirements.length} requirements {requirements.length ? (state.position.confirmed ? '· fingerprint confirmed' : '· proposals awaiting confirmation') : ''}</span>
        <span>{okCandidates.length} candidates</span>
        <span>{decided} recruiter decisions</span>
        <span className="spacer" />
        <span>Processed locally · no automated scoring or ranking</span>
      </div>
      <main className="main" id="main">
        {cur === 'setup' && <PositionSetup />}
        {cur === 'comprehension' && <Comprehension />}
        {cur === 'upload' && <Upload />}
        {cur === 'workspace' && <Workspace />}
        {cur === 'card' && <CandidateCard />}
      </main>
      <Toast />
      <RemapWatcher />
    </div>
  );
}
