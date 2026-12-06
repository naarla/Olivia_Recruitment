import { useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useStore, useDerived, colorOf, PRIORITIES } from '../state/store.jsx';
import { cellSummary, NOT_ESTABLISHED } from '../lib/mapper.js';
import { candidateScript, competenceScript, cellScript, roleLabel } from '../lib/narration.js';
import { Narrator, LocalSpeechEngine, ElevenLabsEngine, waitForVoices, preferredVoice, elevenLabsAvailable } from '../lib/speech.js';
import { formatPeriod } from '../lib/dates.js';
import { DECISIONS } from '../lib/session.js';
import { evidenceFill, TYPE_LABEL, Legend, Fingerprint, EvidenceItem, setEvidenceStatus } from '../components/ui.jsx';
import AuditoryZoom from '../components/AuditoryZoom.jsx';

const COL_W = 34;
const ROW_H = 30;

function useNarration(mode) {
  const [narr, setNarr] = useState({ playing: false, index: 0, segments: [], rate: 1, charIndex: 0, key: null });
  const narratorRef = useRef(null);
  if (!narratorRef.current) narratorRef.current = new Narrator({ onState: (s) => setNarr({ ...s }) });
  const [voice, setVoice] = useState(undefined); // undefined = checking, null = none
  const [enhanced, setEnhanced] = useState(false);
  const [enhancedOk, setEnhancedOk] = useState(false);

  useEffect(() => {
    let alive = true;
    waitForVoices().then((v) => alive && setVoice(preferredVoice(v)));
    return () => {
      alive = false;
      narratorRef.current.stop();
    };
  }, []);
  const [enhancedMsg, setEnhancedMsg] = useState(null);
  useEffect(() => {
    if (mode !== 'demo') {
      setEnhancedOk(false);
      setEnhanced(false);
    }
  }, [mode]);
  // The optional external voice is only probed when the recruiter asks for it, in demo mode.
  const requestEnhanced = useCallback(async (on) => {
    setEnhancedMsg(null);
    if (!on) return setEnhanced(false);
    const ok = await elevenLabsAvailable();
    setEnhancedOk(ok);
    setEnhanced(ok);
    if (!ok) setEnhancedMsg('The enhanced voice adapter is not running or has no server-side key. See README → Optional ElevenLabs adapter.');
  }, []);
  useEffect(() => {
    const n = narratorRef.current;
    if (enhanced && enhancedOk && mode === 'demo') n.setEngine(new ElevenLabsEngine());
    else if (voice) n.setEngine(new LocalSpeechEngine(voice));
    else n.setEngine(null);
  }, [voice, enhanced, enhancedOk, mode]);

  const useRemote = enhanced && enhancedOk && mode === 'demo';
  const available = useRemote || !!voice;
  const engineName = useRemote ? 'ElevenLabs (synthetic demo data)' : voice ? `${voice.name} · on this device` : voice === undefined ? 'checking local voices…' : 'none';
  const unavailableReason = voice === undefined ? 'Checking for local voices…' : 'No verified local voice is available on this device, so offline narration is disabled. Candidate information is never sent to an external voice service.';
  return { narr, narrator: narratorRef.current, available, engineName, unavailableReason, enhanced, setEnhanced: requestEnhanced, enhancedAllowed: mode === 'demo', enhancedMsg };
}

export default function Workspace() {
  const { state, dispatch } = useStore();
  const { okCandidates, requirements, competenceById, categoryById } = useDerived();
  const ws = state.workspace;
  const [hover, setHover] = useState({ c: null, k: null });
  const [orderMode, setOrderMode] = useState('intake');
  const [showOnly, setShowOnly] = useState('all');
  const wrapRef = useRef(null);
  const { narr, narrator, available, engineName, unavailableReason, enhanced, setEnhanced, enhancedAllowed, enhancedMsg } = useNarration(state.mode);

  // Stable candidate order unless the recruiter explicitly changes it.
  const columns = useMemo(() => {
    let list = okCandidates;
    if (showOnly === 'selected') list = list.filter((c) => state.selectedForComparison.includes(c.id));
    if (showOnly === 'undecided') list = list.filter((c) => !state.decisions[c.id]?.value);
    if (orderMode === 'name') list = list.slice().sort((a, b) => a.label.localeCompare(b.label));
    if (orderMode === 'decision') {
      const rank = { call: 0, 'further-evidence': 1, hold: 2, 'not-a-fit': 3 };
      list = list.slice().sort((a, b) => (rank[state.decisions[a.id]?.value] ?? 9) - (rank[state.decisions[b.id]?.value] ?? 9));
    }
    return list;
  }, [okCandidates, orderMode, showOnly, state.selectedForComparison, state.decisions]);
  const intakeIndex = useMemo(() => Object.fromEntries(okCandidates.map((c, i) => [c.id, i])), [okCandidates]);
  const rows = useMemo(() => requirements.filter((r) => ws.rowsShown === 'all' || r.priority === 'essential'), [requirements, ws.rowsShown]);

  const summaries = useMemo(() => {
    const out = {};
    for (const c of okCandidates) {
      const by = {};
      for (const e of c.evidence) (by[e.competenceId] ||= []).push(e);
      out[c.id] = Object.fromEntries(requirements.map((r) => [r.competenceId, cellSummary(by[r.competenceId] || [])]));
    }
    return out;
  }, [okCandidates, requirements]);

  // ----- zoom level and narration script -----
  const candById = useMemo(() => Object.fromEntries(okCandidates.map((c) => [c.id, c])), [okCandidates]);
  const zoom = useMemo(() => {
    if (ws.cell && candById[ws.cell.candidateId] && competenceById[ws.cell.competenceId]) {
      const cand = candById[ws.cell.candidateId];
      const comp = competenceById[ws.cell.competenceId];
      return { level: 'evidence', title: `${cand.label} · ${comp.name}`, key: `cell:${cand.id}:${comp.id}:${cand.evidence.length}`, segments: cellScript(cand, intakeIndex[cand.id], comp) };
    }
    if (ws.focusCandidate && candById[ws.focusCandidate]) {
      const cand = candById[ws.focusCandidate];
      return { level: 'candidate', title: `${cand.label} · documented experience`, key: `cand:${cand.id}:${requirements.length}`, segments: candidateScript(cand, intakeIndex[cand.id], requirements, competenceById) };
    }
    if (ws.focusCompetence && competenceById[ws.focusCompetence]) {
      const comp = competenceById[ws.focusCompetence];
      const sel = state.selectedForComparison.length ? columns.filter((c) => state.selectedForComparison.includes(c.id)) : columns;
      return { level: 'competence', title: `${comp.name} · ${state.selectedForComparison.length ? `${sel.length} selected candidates` : `${sel.length} candidates in view`}`, key: `comp:${comp.id}:${sel.map((c) => c.id).join(',')}`, segments: competenceScript(comp, sel, (c) => intakeIndex[c.id]) };
    }
    return { level: 'none', title: 'Nothing selected', key: 'none', segments: [] };
  }, [ws.cell, ws.focusCandidate, ws.focusCompetence, candById, competenceById, requirements, intakeIndex, columns, state.selectedForComparison]);

  // Stop narration whenever the recruiter changes focus.
  useEffect(() => {
    if (narr.key !== zoom.key) narrator.load(zoom.segments, zoom.key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom.key]);

  const speaking = narr.playing || narr.index > 0 ? narr.segments[narr.index] : null;
  const speakingCell = speaking && speaking.candidateId && speaking.competenceId ? `${speaking.candidateId}|${speaking.competenceId}` : null;

  // Move the visual highlight with the narration, preserving surrounding context.
  useEffect(() => {
    if (!speakingCell || !narr.playing) return;
    const el = wrapRef.current?.querySelector(`[data-cell="${CSS.escape(speakingCell)}"]`);
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (speaking?.evidenceId) document.getElementById(`ev-${speaking.evidenceId}`)?.scrollIntoView({ block: 'nearest' });
  }, [speakingCell, narr.playing, speaking?.evidenceId]);

  // ----- restore scroll position -----
  useLayoutEffect(() => {
    if (wrapRef.current) {
      wrapRef.current.style.scrollBehavior = 'auto';
      wrapRef.current.scrollLeft = ws.scrollLeft;
      wrapRef.current.scrollTop = ws.scrollTop;
      wrapRef.current.style.scrollBehavior = '';
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const scrollTimer = useRef(null);
  const onScroll = () => {
    clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => {
      if (wrapRef.current) dispatch({ type: 'workspace/set', patch: { scrollLeft: wrapRef.current.scrollLeft, scrollTop: wrapRef.current.scrollTop } });
    }, 200);
  };

  const setWs = useCallback((patch) => dispatch({ type: 'workspace/set', patch }), [dispatch]);
  const clickCandidate = (id) => setWs({ focusCandidate: ws.focusCandidate === id && !ws.cell ? null : id, cell: null });
  const clickCompetence = (id) => setWs({ focusCompetence: ws.focusCompetence === id && !ws.cell ? null : id, cell: null, focusCandidate: null });
  const clickCell = (cid, kid) => {
    const same = ws.cell && ws.cell.candidateId === cid && ws.cell.competenceId === kid;
    setWs(same ? { cell: null } : { cell: { candidateId: cid, competenceId: kid }, focusCandidate: cid, focusCompetence: kid });
  };

  // ----- keyboard: V narrate, Esc cancel, arrows move -----
  useEffect(() => {
    const onKey = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        if (available && zoom.segments.length) narrator.toggle();
      } else if (e.key === 'Escape') {
        if (narr.playing || narr.index > 0) narrator.stop();
        else setWs({ cell: null, focusCandidate: null, focusCompetence: null });
      } else if (ws.cell && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        const ci = columns.findIndex((c) => c.id === ws.cell.candidateId);
        const ri = rows.findIndex((r) => r.competenceId === ws.cell.competenceId);
        const nc = Math.max(0, Math.min(columns.length - 1, ci + (e.key === 'ArrowRight') - (e.key === 'ArrowLeft')));
        const nr = Math.max(0, Math.min(rows.length - 1, ri + (e.key === 'ArrowDown') - (e.key === 'ArrowUp')));
        const cand = columns[nc];
        const req = rows[nr];
        if (cand && req) {
          setWs({ cell: { candidateId: cand.id, competenceId: req.competenceId }, focusCandidate: cand.id, focusCompetence: req.competenceId });
          wrapRef.current?.querySelector(`[data-cell="${CSS.escape(`${cand.id}|${req.competenceId}`)}"]`)?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [available, zoom.segments.length, narrator, narr.playing, narr.index, ws.cell, columns, rows, setWs]);

  if (!okCandidates.length || !requirements.length) {
    return (
      <div className="page">
        <h1>Visual intelligence workspace</h1>
        <div className="panel empty">
          {!requirements.length ? <p>Set up the position first: extract or add requirements in <button className="link" onClick={() => dispatch({ type: 'navigate', section: 'setup' })}>Position setup</button>.</p> : null}
          {!okCandidates.length ? <p style={{ marginTop: 8 }}>Upload CVs in <button className="link" onClick={() => dispatch({ type: 'navigate', section: 'upload' })}>Candidate upload</button>, or load the demonstration data from the Session menu.</p> : null}
        </div>
      </div>
    );
  }

  // ----- matrix grid -----
  const LEFT = 230;
  const gridTemplateColumns = `${LEFT}px repeat(${columns.length}, ${COL_W}px)`;
  const cells = [];
  cells.push(
    <div key="corner" className="mx-corner" style={{ gridColumn: 1, gridRow: 1 }}>
      <span className="label">Position requirements</span>
      <span className="tiny mut">{state.position.confirmed ? 'Confirmed fingerprint' : 'Proposed — confirm in setup'}</span>
    </div>,
  );
  columns.forEach((c, i) => {
    const focus = ws.focusCandidate === c.id;
    const hov = hover.c === c.id;
    const d = state.decisions[c.id]?.value;
    cells.push(
      <button
        key={`h-${c.id}`}
        className={`mx-colhead${focus ? ' band-focus' : hov ? ' band-hover' : ''}${state.selectedForComparison.includes(c.id) ? ' cmp' : ''}`}
        style={{ gridColumn: i + 2, gridRow: 1 }}
        onMouseEnter={() => setHover((h) => ({ ...h, c: c.id }))}
        onMouseLeave={() => setHover((h) => ({ ...h, c: null }))}
        onClick={() => clickCandidate(c.id)}
        aria-pressed={focus}
        aria-label={`Application ${intakeIndex[c.id] + 1}, ${c.label}${d ? `, decision ${DECISIONS.find((x) => x.id === d)?.label}` : ''}`}
        title={c.label}
      >
        <span className="nm">{c.label}</span>
        <span className="num">{intakeIndex[c.id] + 1}</span>
        <span className={`dec ${d || ''}`} />
      </button>,
    );
  });
  let rowIdx = 2;
  PRIORITIES.forEach((p) => {
    const group = rows.filter((r) => r.priority === p.id);
    if (!group.length) return;
    cells.push(
      <div key={`g-${p.id}`} className="mx-group label" style={{ gridColumn: 1, gridRow: rowIdx }}>{p.label}</div>,
      <div key={`gf-${p.id}`} style={{ gridColumn: `2 / span ${columns.length}`, gridRow: rowIdx }} />,
    );
    rowIdx++;
    group.forEach((r) => {
      const comp = competenceById[r.competenceId];
      const color = colorOf(comp, categoryById);
      const rFocus = ws.focusCompetence === r.competenceId;
      const rHov = hover.k === r.competenceId;
      cells.push(
        <button
          key={`r-${r.competenceId}`}
          className={`mx-rowhead${rFocus ? ' band-focus' : rHov ? ' band-hover' : ''}`}
          style={{ gridColumn: 1, gridRow: rowIdx, height: ROW_H }}
          onClick={() => clickCompetence(r.competenceId)}
          onMouseEnter={() => setHover((h) => ({ ...h, k: r.competenceId }))}
          onMouseLeave={() => setHover((h) => ({ ...h, k: null }))}
          aria-pressed={rFocus}
          title={comp.oneLiner || comp.definition}
        >
          <span className="sw" style={{ background: color }} />
          <span className="rn">{comp.name}</span>
          {!r.validated && <span className="pr">proposed</span>}
        </button>,
      );
      columns.forEach((c, i) => {
        const s = summaries[c.id]?.[r.competenceId] || { level: 0 };
        const colF = ws.focusCandidate === c.id;
        const colH = hover.c === c.id;
        const band = (colF && rFocus) ? 'band-both' : colF || rFocus ? 'band-focus' : colH || rHov ? 'band-hover' : '';
        const key = `${c.id}|${r.competenceId}`;
        const sel = ws.cell && ws.cell.candidateId === c.id && ws.cell.competenceId === r.competenceId;
        const label = `${c.label}, ${comp.name}: ${s.type ? TYPE_LABEL[s.type] : NOT_ESTABLISHED}${s.uncertainOnly ? ', uncertain mapping only' : ''}${s.count ? `, ${s.count} statements` : ''}`;
        cells.push(
          <div key={key} className={`mx-cellwrap ${band}`} style={{ gridColumn: i + 2, gridRow: rowIdx, height: ROW_H }} onMouseEnter={() => setHover({ c: c.id, k: r.competenceId })} onMouseLeave={() => setHover({ c: null, k: null })}>
            <button
              className={`mx-cell${sel ? ' sel' : ''}${speakingCell === key ? ' speaking' : ''}`}
              data-cell={key}
              style={{ background: evidenceFill(color, s.level) }}
              onClick={() => clickCell(c.id, r.competenceId)}
              aria-label={label}
              title={label}
              aria-pressed={!!sel}
            />
          </div>,
        );
      });
      rowIdx++;
    });
  });

  const fCand = ws.focusCandidate ? candById[ws.focusCandidate] : null;
  const fComp = ws.focusCompetence ? competenceById[ws.focusCompetence] : null;

  return (
    <div className="page wide">
      <div className="ws-head">
        <h1>Visual intelligence workspace</h1>
        <span className="mut small">{columns.length} candidates · {rows.length} requirements · no scores, no ranking</span>
        <span className="spacer" />
        <label className="row small">Order
          <select value={orderMode} onChange={(e) => setOrderMode(e.target.value)}>
            <option value="intake">Intake order</option>
            <option value="name">Name (A–Z)</option>
            <option value="decision">Recruiter decision</option>
          </select>
        </label>
        <label className="row small">Show
          <select value={showOnly} onChange={(e) => setShowOnly(e.target.value)}>
            <option value="all">All candidates</option>
            <option value="selected">Selected for comparison ({state.selectedForComparison.length})</option>
            <option value="undecided">Without a decision</option>
          </select>
        </label>
        <div className="seg" role="group" aria-label="Requirements shown">
          <button aria-pressed={ws.rowsShown === 'all'} onClick={() => setWs({ rowsShown: 'all' })}>All requirements</button>
          <button aria-pressed={ws.rowsShown === 'essential'} onClick={() => setWs({ rowsShown: 'essential' })}>Essential</button>
        </div>
      </div>
      <Legend color="#56684f" />
      <div className="ws">
        <div className="matrix-wrap" ref={wrapRef} onScroll={onScroll}>
          <div className="matrix" style={{ gridTemplateColumns }} role="grid" aria-label="Competence evidence matrix">
            {cells}
          </div>
        </div>
        <aside className="side" aria-label="Focus and evidence">
          <AuditoryZoom
            narr={narr}
            narrator={narrator}
            level={{ evidence: 'evidence', candidate: 'candidate', competence: 'competence', none: 'select something' }[zoom.level]}
            title={zoom.title}
            available={available}
            unavailableReason={unavailableReason}
            engineName={engineName}
            enhanced={enhanced}
            onEnhanced={setEnhanced}
            enhancedAllowed={enhancedAllowed}
            enhancedMsg={enhancedMsg}
          />
          {zoom.level === 'evidence' && <CellPanel cand={candById[ws.cell.candidateId]} comp={competenceById[ws.cell.competenceId]} activeEvidence={speaking?.evidenceId} />}
          {zoom.level === 'candidate' && <CandidatePreview cand={fCand} />}
          {zoom.level === 'competence' && <CompetencePanel comp={fComp} columns={columns} summaries={summaries} activeCand={speaking?.candidateId} />}
          {zoom.level === 'none' && (
            <div className="panel col small">
              <h3>How to read the matrix</h3>
              <p className="mut">Each column is one candidate's evidence fingerprint, in intake order. Each row is a requirement of the position. Hue shows the competence category; depth of colour shows the type of documented evidence — never proficiency.</p>
              <p className="mut">Hover to scan, click a name or a requirement to keep it in focus, click a cell to read the original statements.</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function CellPanel({ cand, comp, activeEvidence }) {
  const { dispatch, state } = useStore();
  const { categoryById } = useDerived();
  const color = colorOf(comp, categoryById);
  const ev = cand.evidence.filter((e) => e.competenceId === comp.id);
  return (
    <div className="panel col">
      <div className="row">
        <span className="swatch" style={{ background: color, marginTop: 0 }} />
        <div className="grow">
          <h3>{comp.name}</h3>
          <div className="small mut">{cand.label}</div>
        </div>
        <button className="btn sm" onClick={() => dispatch({ type: 'openCard', id: cand.id, context: { competenceId: comp.id } })}>Evidence card →</button>
      </div>
      {ev.length === 0 ? (
        <p className="notice">{NOT_ESTABLISHED}. This does not mean the competence is absent — only that this CV does not document it in recognisable terms.</p>
      ) : (
        ev.map((e) => <EvidenceItem key={e.id} e={e} cand={cand} competence={comp} color={color} active={activeEvidence === e.id} onStatus={(x, s) => setEvidenceStatus(dispatch, cand, x, s)} />)
      )}
      {state.mode === 'demo' && <p className="tiny mut">Synthetic demonstration CV.</p>}
    </div>
  );
}

function CandidatePreview({ cand }) {
  const { state, dispatch } = useStore();
  const { requirements, competenceById, categoryById } = useDerived();
  const recent = cand.roles.find((r) => r.id === cand.mostRecentRoleId);
  const sel = state.selectedForComparison.includes(cand.id);
  const d = state.decisions[cand.id];
  return (
    <div className="panel col">
      <div className="row">
        <div className="grow">
          <h3>{cand.label}</h3>
          <div className="small mut">{recent ? roleLabel(recent) : 'No dated role stated'}</div>
        </div>
        {d?.value && <span className="pill ok">{DECISIONS.find((x) => x.id === d.value)?.label}</span>}
      </div>
      <Fingerprint cand={cand} requirements={requirements} competenceById={competenceById} categoryById={categoryById} size={14} />
      <div className="small">
        <div><span className="mut">Stated years:</span> {cand.yearsExperience ?? 'Not stated'}</div>
        <div><span className="mut">Context:</span> {cand.enterprise}</div>
        <div><span className="mut">Domains stated:</span> {cand.domains.length ? cand.domains.join(', ') : 'Not stated'}</div>
      </div>
      <div className="col" style={{ gap: 4 }}>
        {cand.roles.map((r) => (
          <div key={r.id} className="small"><b style={{ fontWeight: 500 }}>{r.title}</b>{r.org ? ` · ${r.org}` : ''} <span className="mut">· {formatPeriod(r)}</span></div>
        ))}
        {!cand.roles.length && <div className="small mut">No dated professional roles were recognised.</div>}
      </div>
      <div className="row wrap">
        <button className="btn sm pri" onClick={() => dispatch({ type: 'openCard', id: cand.id, context: state.workspace.focusCompetence ? { competenceId: state.workspace.focusCompetence } : null })}>Open evidence card</button>
        <button className="btn sm" aria-pressed={sel} onClick={() => dispatch({ type: 'compare/toggle', id: cand.id })}>{sel ? 'Selected for comparison ✓' : 'Select for comparison'}</button>
      </div>
    </div>
  );
}

function CompetencePanel({ comp, columns, summaries, activeCand }) {
  const { dispatch } = useStore();
  const { categoryById } = useDerived();
  const color = colorOf(comp, categoryById);
  const counts = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
  columns.forEach((c) => counts[summaries[c.id]?.[comp.id]?.level || 0]++);
  return (
    <div className="panel col">
      <div className="row"><span className="swatch" style={{ background: color, marginTop: 0 }} /><h3>{comp.name}</h3></div>
      <p className="small mut">{comp.oneLiner || comp.definition}</p>
      <div className="small">
        {[4, 3, 2, 1].map((l) => <div key={l} className="row"><i style={{ width: 12, height: 12, borderRadius: 3, background: evidenceFill(color, l), display: 'inline-block' }} /> {['', 'Competence mentioned', 'Activity described', 'Deliverable described', 'Outcome reported'][l]}: {counts[l]}</div>)}
        <div className="row"><i style={{ width: 12, height: 12, borderRadius: 3, background: evidenceFill(color, 0), display: 'inline-block' }} /> {NOT_ESTABLISHED}: {counts[0]}</div>
      </div>
      <div className="label">Evidence in candidate order</div>
      {columns.map((c) => {
        const ev = c.evidence.filter((e) => e.competenceId === comp.id && e.status !== 'rejected');
        if (!ev.length) return null;
        const s = summaries[c.id][comp.id];
        const top = ev.find((e) => e.type === s.type) || ev[0];
        return (
          <button key={c.id} className={`evi${activeCand === c.id ? ' active' : ''}`} style={{ border: 0, background: 'none', textAlign: 'left', borderTop: '1px solid var(--line)' }} onClick={() => dispatch({ type: 'workspace/set', patch: { cell: { candidateId: c.id, competenceId: comp.id }, focusCandidate: c.id } })}>
            <span className="evmeta"><b style={{ color: 'var(--ink)', fontWeight: 500 }}>{c.label}</b> · {TYPE_LABEL[s.type]}{s.uncertainOnly ? ' · uncertain' : ''}</span>
            <span className="quote small">{top.quote}</span>
          </button>
        );
      })}
    </div>
  );
}
