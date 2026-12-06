import { useState } from 'react';
import { useStore, useDerived } from '../state/store.jsx';
import { useActions, cancelledUploads } from '../state/actions.js';
import { ACCEPTED, MAX_FILES } from '../lib/extract.js';

const STATUS = {
  queued: ['Queued', ''],
  extracting: ['Extracting text', ''],
  processing: ['Mapping evidence', ''],
  done: ['Imported', 'ok'],
  error: ['Error', 'err'],
  'needs-ocr': ['Needs additional processing', 'warn'],
};

export default function Upload() {
  const { state, dispatch } = useStore();
  const { ordered } = useDerived();
  const { uploadFiles } = useActions();
  const [over, setOver] = useState(false);
  const ups = state.uploads;
  const n = (s) => ups.filter((u) => u.status === s).length;
  const finished = n('done') + n('error') + n('needs-ocr');
  const pct = ups.length ? Math.round((finished / ups.length) * 100) : 0;
  const active = ups.length - finished;
  const uncertainTotal = ordered.reduce((a, c) => a + (c.evidence || []).filter((e) => e.uncertain && e.status === 'auto').length, 0);

  const onDrop = (e) => {
    e.preventDefault();
    setOver(false);
    if (e.dataTransfer.files?.length) uploadFiles(e.dataTransfer.files);
  };

  return (
    <div className="page">
      <div className="row" style={{ alignItems: 'baseline' }}>
        <h1>Candidate upload</h1>
        <span className="mut">Documents are read in this browser. Nothing is sent anywhere.</span>
      </div>
      {state.mode === 'demo' && (
        <div className="notice warn">
          This session contains synthetic demonstration data. To keep demonstration and real candidates apart, start a <button className="link" onClick={() => dispatch({ type: 'session/new' })}>new review session</button> before uploading real CVs.
        </div>
      )}
      <div
        className={`drop${over ? ' over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        <p className="serif" style={{ fontSize: 17 }}>Drop CVs here</p>
        <p className="small mut" style={{ margin: '6px 0 14px' }}>PDF, DOCX or TXT · up to {MAX_FILES} documents per session</p>
        <label className="btn pri">
          Choose files…
          <input type="file" multiple accept={ACCEPTED} className="sr-only" onChange={(e) => { uploadFiles(e.target.files); e.target.value = ''; }} />
        </label>
      </div>

      {ups.length > 0 && (
        <section className="panel col" aria-live="polite">
          <div className="counts">
            <div><span className="label">Files</span><b>{ups.length}</b></div>
            <div><span className="label">In progress</span><b>{active}</b></div>
            <div><span className="label">Imported</span><b>{n('done')}</b></div>
            <div><span className="label">Need processing</span><b>{n('needs-ocr')}</b></div>
            <div><span className="label">Errors</span><b>{n('error')}</b></div>
            <div className="spacer" />
            {active === 0 && <button className="btn sm" onClick={() => dispatch({ type: 'uploads/clearFinished' })}>Hide imported files</button>}
          </div>
          <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Processing progress"><i style={{ width: `${pct}%` }} /></div>
          <table className="filetable">
            <thead><tr><th>Document</th><th>Status</th><th>Details</th><th /></tr></thead>
            <tbody>
              {ups.map((u) => {
                const [label, cls] = STATUS[u.status] || [u.status, ''];
                const cand = state.candidates.find((c) => c.id === u.candidateId);
                return (
                  <tr key={u.key}>
                    <td>{u.name}<div className="tiny mut">{(u.size / 1024).toFixed(0)} KB</div></td>
                    <td><span className={`pill ${cls}`}>{label}</span></td>
                    <td className="small">
                      {u.error && <div style={{ color: u.status === 'needs-ocr' ? 'var(--warn)' : 'var(--err)' }}>{u.error}</div>}
                      {cand?.status === 'ok' && <div className="mut">{cand.roles.length} roles · {cand.statements.length} statements · {cand.evidence.length} evidence mappings{cand.evidence.some((e) => e.uncertain) ? ` · ${cand.evidence.filter((e) => e.uncertain && e.status === 'auto').length} uncertain` : ''}</div>}
                      {(u.warnings || []).map((w) => <div key={w} style={{ color: 'var(--warn)' }}>{w}</div>)}
                    </td>
                    <td className="row">
                      {cand?.status === 'ok' && <button className="link small" onClick={() => dispatch({ type: 'openCard', id: cand.id })}>Review / correct</button>}
                      <button className="link small" onClick={() => { cancelledUploads.add(u.key); cand ? dispatch({ type: 'candidate/remove', id: cand.id }) : dispatch({ type: 'uploads/remove', key: u.key }); }}>Remove</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      <section className="panel col">
        <div className="row">
          <h2>Candidates in this session</h2>
          <span className="spacer" />
          {uncertainTotal > 0 && <span className="pill warn">{uncertainTotal} uncertain mappings to review</span>}
        </div>
        {ordered.length === 0 ? (
          <p className="empty">No candidates yet.</p>
        ) : (
          <table className="filetable">
            <thead><tr><th>#</th><th>Candidate</th><th>Most recent role stated</th><th>Stated years</th><th>Source</th><th /></tr></thead>
            <tbody>
              {ordered.map((c, i) => {
                const recent = c.roles?.find((r) => r.id === c.mostRecentRoleId);
                return (
                  <tr key={c.id}>
                    <td className="mut">{i + 1}</td>
                    <td>{c.label}{c.status !== 'ok' && <div className="small" style={{ color: 'var(--err)' }}>{c.error}</div>}</td>
                    <td>{recent ? `${recent.title}${recent.org ? `, ${recent.org}` : ''}` : <span className="mut">Not stated</span>}</td>
                    <td>{c.yearsExperience != null ? c.yearsExperience : <span className="mut">Not stated</span>}</td>
                    <td className="mono">{c.fileName}</td>
                    <td className="row">
                      {c.status === 'ok' && <button className="link small" onClick={() => dispatch({ type: 'openCard', id: c.id })}>Review</button>}
                      <button className="link small" onClick={() => dispatch({ type: 'candidate/remove', id: c.id })}>Remove</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
      {ordered.length > 0 && (
        <div className="row"><span className="spacer" /><button className="btn pri" onClick={() => dispatch({ type: 'navigate', section: 'workspace' })}>Open the visual workspace →</button></div>
      )}
    </div>
  );
}
