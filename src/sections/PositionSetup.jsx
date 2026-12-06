import { useMemo, useState } from 'react';
import { useStore, useDerived, colorOf, PRIORITIES } from '../state/store.jsx';
import { useActions } from '../state/actions.js';
import { DISCIPLINES } from '../data/ontology/index.js';
import { suggestDiscipline } from '../lib/jdParser.js';
import { extractFile } from '../lib/extract.js';

const SECTION_LABEL = { essential: 'Requirements section', desirable: 'Nice-to-have section', responsibilities: 'Responsibilities section', context: 'Context section', none: 'Unlabelled text' };

function CompetenceEditor({ c, onClose }) {
  const { dispatch } = useStore();
  const [name, setName] = useState(c.name);
  const [syn, setSyn] = useState((c.synonyms || []).join(', '));
  const save = () => {
    const synonyms = syn.split(',').map((s) => s.trim()).filter(Boolean);
    const patch = { name: name.trim() || c.name, synonyms };
    dispatch({ type: c.custom ? 'competence/updateCustom' : 'competence/override', id: c.id, patch });
    onClose();
  };
  return (
    <div className="col" style={{ gridColumn: '2 / -1', background: 'var(--bg)', padding: 12, borderRadius: 8 }}>
      <label className="col small">
        Name used for this position
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="col small">
        Terminology and synonyms used for evidence mapping (comma-separated)
        <textarea rows={3} value={syn} onChange={(e) => setSyn(e.target.value)} />
      </label>
      <p className="tiny mut">Changes apply to this position only and re-map all candidates. The library itself is not modified.</p>
      <div className="row">
        <button className="btn sm pri" onClick={save}>Save</button>
        <button className="btn sm" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}

function AddCustom({ discipline, onDone }) {
  const { dispatch } = useStore();
  const [name, setName] = useState('');
  const [category, setCategory] = useState(discipline.categories[0].id);
  const [syn, setSyn] = useState('');
  const [def, setDef] = useState('');
  const [priority, setPriority] = useState('desirable');
  const add = () => {
    if (!name.trim()) return;
    const id = `custom.${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    const cat = discipline.categories.find((c) => c.id === category);
    const synonyms = [name.trim(), ...syn.split(',').map((s) => s.trim()).filter(Boolean)];
    dispatch({
      type: 'competence/addCustom',
      competence: { id, custom: true, name: name.trim(), short: name.trim(), category, color: cat.color, definition: def || 'Defined by the recruiter for this position.', oneLiner: def || 'Defined by the recruiter for this position.', related: [], synonyms, ambiguousTerms: [], phrasePatterns: [], activities: [], deliverables: [], outcomeExamples: [], cvEvidence: [], visual: null },
    });
    dispatch({ type: 'req/add', id, priority, origin: 'custom competence' });
    onDone();
  };
  return (
    <div className="col" style={{ background: 'var(--bg)', padding: 14, borderRadius: 8 }}>
      <div className="row wrap">
        <input type="text" placeholder="Competence name" value={name} onChange={(e) => setName(e.target.value)} />
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Semantic category">
          {discipline.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Priority">
          {PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </div>
      <input type="text" placeholder="Synonyms and alternative terms, comma-separated" value={syn} onChange={(e) => setSyn(e.target.value)} />
      <input type="text" placeholder="One-sentence professional definition (optional)" value={def} onChange={(e) => setDef(e.target.value)} />
      <div className="row">
        <button className="btn sm pri" onClick={add} disabled={!name.trim()}>Add competence</button>
        <button className="btn sm" onClick={onDone}>Cancel</button>
      </div>
    </div>
  );
}

export default function PositionSetup() {
  const { state, dispatch } = useStore();
  const { discipline, competencies, competenceById, categoryById, requirements } = useDerived();
  const { analyseJD, toast } = useActions();
  const pos = state.position;
  const [text, setText] = useState(pos.jdText);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [addingCustom, setAddingCustom] = useState(false);
  const [libPick, setLibPick] = useState('');
  const suggested = useMemo(() => suggestDiscipline(text, DISCIPLINES), [text]);
  const unvalidated = requirements.filter((r) => !r.validated).length;
  const notInPosition = competencies.filter((c) => !requirements.some((r) => r.competenceId === c.id));

  const onFile = async (file) => {
    if (!file) return;
    setBusy(true);
    const res = await extractFile(file);
    setBusy(false);
    if (!res.ok) return toast(res.error, 'error');
    setText(res.text);
    dispatch({ type: 'position/set', patch: { jdFileName: file.name } });
    toast(`Text extracted from ${file.name}. Review it, then analyse.`);
  };

  const analyse = () => {
    if (text.trim().length < 40) return toast('The job description is too short to analyse.', 'warn');
    const a = analyseJD(text, pos.jdFileName);
    toast(`${a.proposals.length} requirements proposed from the job description. Classify each one to validate it.`);
  };

  let lastPriority = null;
  return (
    <div className="page">
      <div className="row" style={{ alignItems: 'baseline' }}>
        <h1>Position setup</h1>
        <span className="mut">Describe the position, then validate every requirement yourself.</span>
      </div>

      <div className="grid2">
        <section className="panel col" aria-labelledby="jd-h">
          <h2 id="jd-h">Job description</h2>
          <textarea rows={14} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the job description here, or upload a PDF, DOCX or TXT file." aria-label="Job description text" />
          <div className="row wrap">
            <label className="btn sm">
              Upload job description…
              <input type="file" accept=".pdf,.docx,.txt" className="sr-only" onChange={(e) => { onFile(e.target.files[0]); e.target.value = ''; }} />
            </label>
            {pos.jdFileName && <span className="small mut">{pos.jdFileName}</span>}
            {busy && <span className="small mut">Extracting text locally…</span>}
          </div>
          <div className="row wrap">
            <label className="row small">
              Professional discipline
              <select value={pos.disciplineId} onChange={(e) => dispatch({ type: 'position/set', patch: { disciplineId: e.target.value } })}>
                {DISCIPLINES.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
              </select>
            </label>
            {suggested && suggested !== pos.disciplineId && (
              <button className="link small" onClick={() => dispatch({ type: 'position/set', patch: { disciplineId: suggested } })}>
                The text uses {DISCIPLINES.find((d) => d.id === suggested).title} terminology — switch?
              </button>
            )}
          </div>
          <div className="row">
            <button className="btn pri" onClick={analyse} disabled={!text.trim()}>Extract requirements</button>
            {pos.analysis && <span className="small mut">Last analysed: {pos.analysis.proposals.length} proposals, {pos.analysis.unmapped.length} unmapped lines</span>}
          </div>
        </section>

        <section className="panel col" aria-labelledby="lib-h">
          <h2 id="lib-h">{discipline.title}</h2>
          <p className="mut small">{discipline.position.context}</p>
          <div className="label" style={{ marginTop: 8 }}>Competence library · {competencies.length} competencies</div>
          <div className="chips">
            {competencies.map((c) => (
              <span key={c.id} className="chip" title={c.definition}>
                <i style={{ background: colorOf(c, categoryById) }} />
                {c.name}
                {c.custom && <span className="tiny mut">custom</span>}
                {c.edited && <span className="tiny mut">edited</span>}
              </span>
            ))}
          </div>
          <div className="legend" style={{ marginTop: 6 }}>
            {discipline.categories.map((c) => (
              <span key={c.id}><i style={{ background: c.color }} />{c.name}</span>
            ))}
          </div>
        </section>
      </div>

      <section className="panel col" aria-labelledby="fp-h">
        <div className="row wrap">
          <h2 id="fp-h">Position fingerprint</h2>
          <span className="spacer" />
          {requirements.length > 0 && (pos.confirmed ? <span className="pill ok">Confirmed {new Date(pos.confirmedAt).toLocaleString()}</span> : <span className="pill warn">{unvalidated ? `${unvalidated} proposals not yet classified` : 'Not yet confirmed'}</span>)}
        </div>
        {requirements.length === 0 ? (
          <p className="empty">Extract requirements from a job description, or add competencies from the library below.</p>
        ) : (
          <>
            <p className="small mut">Each proposal shows where it came from. A proposed priority only becomes part of the fingerprint when you classify it or confirm the fingerprint.</p>
            <div className="reqlist">
              {requirements.map((r) => {
                const c = competenceById[r.competenceId];
                const gap = lastPriority && lastPriority !== r.priority;
                lastPriority = r.priority;
                return (
                  <div key={r.competenceId} style={{ display: 'contents' }}>
                    {gap && <div className="groupgap" />}
                    <div className="req">
                      <span className="swatch" style={{ background: colorOf(c, categoryById) }} />
                      <div>
                        <div>{c.name}</div>
                        <div className="tiny mut">{categoryById[c.category]?.name}{c.custom ? ' · custom' : ''}</div>
                      </div>
                      <div className="col" style={{ gap: 4 }}>
                        <div className="seg" role="group" aria-label={`Priority for ${c.name}`}>
                          {PRIORITIES.map((p) => (
                            <button key={p.id} aria-pressed={r.priority === p.id && r.validated} style={r.priority === p.id && !r.validated ? { background: 'var(--warn-soft)' } : undefined} onClick={() => dispatch({ type: 'req/priority', id: r.competenceId, priority: p.id })}>
                              {p.label}
                            </button>
                          ))}
                        </div>
                        {!r.validated && <span className="tiny" style={{ color: 'var(--warn)' }}>Proposed: {r.proposedPriority} — choose to validate</span>}
                      </div>
                      <div className="src">
                        {r.source ? (
                          <>
                            <span className="quote">{r.source.quote}</span>
                            <div className="tiny mut">{SECTION_LABEL[r.source.section]} · line {r.source.line} · matched “{r.source.matched}”{r.source.ambiguous ? ' · ambiguous term, please check' : ''}</div>
                          </>
                        ) : (
                          <span className="mut small">{r.origin}</span>
                        )}
                      </div>
                      <div className="row">
                        <button className="link small" onClick={() => setEditing(editing === c.id ? null : c.id)}>Modify</button>
                        <button className="link small" onClick={() => dispatch({ type: 'req/remove', id: r.competenceId })}>Remove</button>
                      </div>
                      {editing === c.id && <CompetenceEditor c={c} onClose={() => setEditing(null)} />}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {pos.analysis?.unmapped?.length > 0 && (
          <div className="col" style={{ marginTop: 10 }}>
            <div className="label">Requirement lines not mapped to the library</div>
            {pos.analysis.unmapped.map((u) => (
              <div key={u.line} className="row wrap small" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}>
                <span className="quote grow">{u.quote}</span>
                <select defaultValue="" aria-label="Map this line to a competence" onChange={(e) => { if (e.target.value) dispatch({ type: 'req/add', id: e.target.value, priority: u.section === 'desirable' ? 'desirable' : 'essential', origin: 'mapped by recruiter', source: { quote: u.quote, section: u.section, line: u.line, matched: 'recruiter mapping' } }); e.target.value = ''; }}>
                  <option value="">Map to competence…</option>
                  {notInPosition.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            ))}
          </div>
        )}

        <div className="row wrap" style={{ marginTop: 12 }}>
          <select value={libPick} onChange={(e) => setLibPick(e.target.value)} aria-label="Add a competence from the library">
            <option value="">Add competence from library…</option>
            {notInPosition.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button className="btn sm" disabled={!libPick} onClick={() => { dispatch({ type: 'req/add', id: libPick, priority: 'desirable' }); setLibPick(''); }}>Add</button>
          <button className="btn sm" onClick={() => setAddingCustom(true)}>New custom competence…</button>
          <span className="spacer" />
          {unvalidated > 0 && <button className="btn sm" onClick={() => dispatch({ type: 'req/validateAll' })}>Accept all proposals as shown</button>}
          <button className="btn pri" disabled={!requirements.length} onClick={() => { dispatch({ type: 'position/confirm' }); toast('Position fingerprint confirmed.'); }}>
            Confirm position fingerprint
          </button>
        </div>
        {addingCustom && <AddCustom discipline={discipline} onDone={() => setAddingCustom(false)} />}
      </section>
      <div className="row">
        <span className="spacer" />
        <button className="btn" onClick={() => dispatch({ type: 'navigate', section: 'comprehension' })}>Next: understand the position →</button>
      </div>
    </div>
  );
}
