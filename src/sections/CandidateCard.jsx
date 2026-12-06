import { useMemo, useState, useEffect } from 'react';
import { useStore, useDerived, colorOf, updateRole } from '../state/store.jsx';
import { cellSummary, NOT_ESTABLISHED, LEVEL } from '../lib/mapper.js';
import { remapCandidate } from '../lib/processCandidate.js';
import { formatPeriod } from '../lib/dates.js';
import { toLines } from '../lib/text.js';
import { DECISIONS } from '../lib/session.js';
import { Fingerprint, EvidenceItem, setEvidenceStatus, evidenceFill, TYPE_LABEL } from '../components/ui.jsx';

const KINDS = [
  { id: 'responsibility', label: 'Responsibility' },
  { id: 'activity', label: 'Professional activity' },
  { id: 'deliverable', label: 'Deliverable' },
  { id: 'outcome', label: 'Reported outcome' },
];

function Timeline({ cand, selectedRole, linkedRoles, onSelect }) {
  const dated = cand.roles.filter((r) => r.start != null);
  if (!dated.length) return <p className="small mut">No employment dates are stated, so no timeline can be drawn.</p>;
  const min = Math.floor(Math.min(...dated.map((r) => r.start)));
  const max = Math.ceil(Math.max(...dated.map((r) => r.end)));
  const W = 760;
  const L = 8;
  const rowH = 30;
  const H = dated.length * rowH + 30;
  const x = (v) => L + ((v - min) / Math.max(1, max - min)) * (W - L * 2);
  const years = [];
  for (let y = min; y <= max; y++) years.push(y);
  const step = years.length > 14 ? 2 : 1;
  const sorted = dated.slice().sort((a, b) => a.start - b.start);
  return (
    <svg className="timeline" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Career timeline">
      {years.filter((_, i) => i % step === 0).map((y) => (
        <g key={y}>
          <line x1={x(y)} x2={x(y)} y1={0} y2={H - 18} stroke="var(--line)" />
          <text x={x(y) + 3} y={H - 4} fontSize="10.5" fill="var(--mut)">{y}</text>
        </g>
      ))}
      {sorted.map((r, i) => {
        const on = selectedRole === r.id;
        const linked = linkedRoles.has(r.id);
        const y = i * rowH + 4;
        const w = Math.max(6, x(r.end) - x(r.start));
        const fill = linked ? 'var(--sage-deep)' : on ? 'var(--sage)' : '#cfd6c8';
        return (
          <g key={r.id} className="bar" tabIndex={0} role="button" aria-pressed={on} aria-label={`${r.title}${r.org ? ` at ${r.org}` : ''}, ${formatPeriod(r)}`} onClick={() => onSelect(on ? null : r.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(on ? null : r.id))} opacity={selectedRole && !on ? 0.45 : 1}>
            <rect x={x(r.start)} y={y} width={w} height={rowH - 12} rx={4} fill={fill} stroke={on ? 'var(--ink)' : 'none'} strokeWidth={1.5} strokeDasharray={r.approx ? '4 3' : undefined} />
            <text x={Math.min(x(r.start) + 6, W - 200)} y={y + 13} fontSize="11.5" fill={linked || on ? '#fff' : 'var(--ink)'} style={{ pointerEvents: 'none' }}>
              {w > 120 ? `${r.title}${r.org && w > 260 ? ` · ${r.org}` : ''}` : ''}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function RoleEditor({ cand, onDone }) {
  const { dispatch } = useStore();
  const { competencies, rules } = useDerived();
  const [roles, setRoles] = useState(cand.roles.map((r) => ({ ...r, s: r.start != null ? Math.floor(r.start) : '', e: r.current ? 'present' : r.end != null ? Math.floor(r.end - 0.01) : '' })));
  const save = () => {
    let c = cand;
    roles.forEach((r) => {
      const start = r.s === '' ? null : Number(r.s);
      const current = String(r.e).toLowerCase() === 'present';
      const end = current ? cand.roles.find((x) => x.id === r.id)?.end ?? new Date().getFullYear() + 1 : r.e === '' ? null : Number(r.e) + 0.99;
      const orig = cand.roles.find((x) => x.id === r.id);
      const changedDates = Math.floor(orig.start ?? -1) !== (start ?? -1) || (orig.current !== current) || (!current && Math.floor((orig.end ?? 0) - 0.01) !== Math.floor((end ?? 0) - 0.01));
      c = updateRole(c, r.id, { title: r.title, org: r.org || null, ...(changedDates ? { start, end, current, approx: true } : {}) }, rules);
    });
    const remapped = remapCandidate(c, { competencies, rules });
    const years = remapped.roles.filter((r) => r.start != null && r.end != null);
    dispatch({ type: 'candidate/update', id: cand.id, update: () => ({ ...remapped, yearsExperience: years.length ? Math.round(unionYearsLocal(years) * 10) / 10 : null }) });
    onDone();
  };
  const set = (i, k, v) => setRoles((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div className="col" style={{ background: 'var(--bg)', padding: 12, borderRadius: 8 }}>
      <div className="edit-grid tiny mut"><span>Title</span><span>Organisation</span><span>From (year)</span><span>To (year / present)</span><span /></div>
      {roles.map((r, i) => (
        <div key={r.id} className="edit-grid">
          <input type="text" value={r.title} onChange={(e) => set(i, 'title', e.target.value)} aria-label="Role title" />
          <input type="text" value={r.org || ''} onChange={(e) => set(i, 'org', e.target.value)} aria-label="Organisation" />
          <input type="text" value={r.s} onChange={(e) => set(i, 's', e.target.value)} aria-label="Start year" />
          <input type="text" value={r.e} onChange={(e) => set(i, 'e', e.target.value)} aria-label="End year" />
          <span className="tiny mut">line {r.line}</span>
        </div>
      ))}
      <p className="tiny mut">Corrections re-run the evidence mapping for this candidate. Your confirmations and rejections are kept.</p>
      <div className="row"><button className="btn sm pri" onClick={save}>Save corrections</button><button className="btn sm" onClick={onDone}>Cancel</button></div>
    </div>
  );
}

function unionYearsLocal(roles) {
  const iv = roles.map((r) => [r.start, r.end]).sort((a, b) => a[0] - b[0]);
  let t = 0;
  let cur = null;
  for (const [a, b] of iv) {
    if (!cur) cur = [a, b];
    else if (a <= cur[1]) cur[1] = Math.max(cur[1], b);
    else { t += cur[1] - cur[0]; cur = [a, b]; }
  }
  return cur ? t + cur[1] - cur[0] : t;
}

export default function CandidateCard() {
  const { state, dispatch } = useStore();
  const { okCandidates, requirements, competenceById, categoryById, competencies } = useDerived();
  const cand = okCandidates.find((c) => c.id === state.cardCandidateId) || okCandidates[0];
  const [comp, setComp] = useState(state.cardContext?.competenceId || null);
  const [role, setRole] = useState(null);
  const [editRoles, setEditRoles] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [showOther, setShowOther] = useState(false);
  useEffect(() => {
    setComp(state.cardContext?.competenceId || null);
    setRole(null);
    setEditRoles(false);
  }, [cand?.id, state.cardContext]);

  const linkedRoles = useMemo(() => new Set(cand && comp ? cand.evidence.filter((e) => e.competenceId === comp && e.status !== 'rejected' && e.roleId).map((e) => e.roleId) : []), [cand, comp]);
  if (!cand) return <div className="page"><div className="panel empty">No candidate selected.</div></div>;

  const idx = okCandidates.indexOf(cand);
  const recent = cand.roles.find((r) => r.id === cand.mostRecentRoleId);
  const decision = state.decisions[cand.id];
  const mappedBy = {};
  cand.evidence.filter((e) => e.status !== 'rejected').forEach((e) => (mappedBy[e.statementId] ||= []).push(e));
  const visibleStatements = cand.statements.filter((s) => !s.passive && !s.isSkills && (!role || s.roleId === role));
  const compEvidence = comp ? cand.evidence.filter((e) => e.competenceId === comp && (!role || e.roleId === role)) : [];
  const hitLines = new Set(compEvidence.map((e) => e.line));
  const addManual = (s, competenceId) => {
    const id = `${cand.id}:${s.id}:${competenceId}:manual`;
    if (cand.evidence.some((e) => e.id === id)) return;
    const kindType = { outcome: 'outcome', deliverable: 'deliverable', activity: 'activity', responsibility: 'activity' }[s.kind] || 'mentioned';
    const e = { id, candidateId: cand.id, competenceId, statementId: s.id, roleId: s.roleId, type: kindType, quote: s.text, source: s.source, line: s.line, section: s.section, rule: { kind: 'manual', matched: null, detail: 'Mapped manually by the recruiter' }, uncertain: false, uncertainReason: null, status: 'confirmed' };
    dispatch({ type: 'candidate/update', id: cand.id, update: (c) => ({ ...c, evidence: [...c.evidence, e] }) });
  };
  const go = (d) => {
    const n = okCandidates[idx + d];
    if (n) dispatch({ type: 'openCard', id: n.id, context: comp ? { competenceId: comp } : null });
  };

  return (
    <div className="page">
      <div className="row wrap">
        <button className="btn sm" onClick={() => dispatch({ type: 'navigate', section: 'workspace' })}>← Back to workspace</button>
        <span className="mut small">Application {idx + 1} of {okCandidates.length}</span>
        <button className="btn sm" onClick={() => go(-1)} disabled={idx <= 0} aria-label="Previous candidate">‹</button>
        <button className="btn sm" onClick={() => go(1)} disabled={idx >= okCandidates.length - 1} aria-label="Next candidate">›</button>
        <span className="spacer" />
        {cand.source === 'demo' && <span className="modebadge">Synthetic CV</span>}
        <button className="link small" onClick={() => { if (confirm(`Remove ${cand.label} from this session?`)) dispatch({ type: 'candidate/remove', id: cand.id }); }}>Remove candidate</button>
      </div>

      <div className="card-grid">
        <div className="col" style={{ gap: 16 }}>
          <section className="panel col">
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <div className="grow">
                <h1>{cand.label}</h1>
                <div className="mut small mono">{cand.fileName}</div>
              </div>
              <Fingerprint cand={cand} requirements={requirements} competenceById={competenceById} categoryById={categoryById} size={16} highlight={comp} />
            </div>
            <div className="overview">
              <div><span className="label">Most recent title</span><b>{recent ? recent.title : 'Not stated'}</b>{recent?.org && <span className="small mut">{recent.org}</span>}</div>
              <div><span className="label">Documented years</span><b>{cand.yearsExperience ?? 'Not stated'}</b><span className="small mut">from stated dates</span></div>
              <div><span className="label">Domains stated</span><b style={{ fontSize: 13.5 }}>{cand.domains.length ? cand.domains.join(', ') : 'Not stated'}</b></div>
              <div><span className="label">Context</span><b style={{ fontSize: 13.5 }}>{cand.enterprise}</b></div>
            </div>
            {(cand.warnings || []).map((w) => <div key={w} className="notice warn small">{w}</div>)}
          </section>

          <section className="panel col">
            <div className="row"><h2>Competencies</h2><span className="small mut">Select one to see where it appears in the career</span></div>
            <div className="chips">
              {requirements.map((r) => {
                const c = competenceById[r.competenceId];
                const s = cellSummary(cand.evidence.filter((e) => e.competenceId === r.competenceId));
                return (
                  <button key={r.competenceId} className="chip" aria-pressed={comp === r.competenceId} onClick={() => setComp(comp === r.competenceId ? null : r.competenceId)} title={s.type ? TYPE_LABEL[s.type] : NOT_ESTABLISHED}>
                    <i style={{ background: evidenceFill(colorOf(c, categoryById), s.level), outline: s.level ? 'none' : '1px solid var(--line-strong)' }} />
                    {c.name}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="panel col">
            <div className="row">
              <h2>Career timeline</h2>
              <span className="small mut">{role ? 'Evidence filtered to the selected role' : 'Select a role to filter its evidence'}</span>
              <span className="spacer" />
              <button className="link small" onClick={() => setEditRoles((v) => !v)}>{editRoles ? 'Close corrections' : 'Correct extracted roles'}</button>
            </div>
            <Timeline cand={cand} selectedRole={role} linkedRoles={linkedRoles} onSelect={setRole} />
            <div className="rolelist">
              {cand.roles.map((r) => (
                <button key={r.id} aria-pressed={role === r.id} className={linkedRoles.has(r.id) ? 'linked' : ''} onClick={() => setRole(role === r.id ? null : r.id)}>
                  <span><b style={{ fontWeight: 500 }}>{r.title}</b>{r.org ? ` · ${r.org}` : ''}{r.corrected && <span className="tiny mut"> · corrected</span>}</span>
                  <span className="small mut">{formatPeriod(r)}</span>
                  {r.domains?.length > 0 && <span className="tiny mut">{r.domains.join(', ')}</span>}
                </button>
              ))}
            </div>
            {editRoles && <RoleEditor cand={cand} onDone={() => setEditRoles(false)} />}
          </section>

          {comp && (
            <section className="panel col">
              <div className="row"><span className="swatch" style={{ background: colorOf(competenceById[comp], categoryById), marginTop: 0 }} /><h2>{competenceById[comp].name}</h2><span className="small mut">{role ? 'in the selected role' : 'all roles'}</span></div>
              {compEvidence.length === 0 ? <p className="notice">{NOT_ESTABLISHED}{role ? ' for this role' : ''}.</p> : compEvidence.map((e) => <EvidenceItem key={e.id} e={e} cand={cand} competence={competenceById[comp]} color={colorOf(competenceById[comp], categoryById)} onStatus={(x, s) => setEvidenceStatus(dispatch, cand, x, s)} />)}
            </section>
          )}

          <section className="panel col">
            <div className="row"><h2>Evidence map</h2><span className="small mut">Statements as written, grouped by what they describe. Activities and outcomes are not linked unless the CV links them.</span></div>
            <div className="evmap">
              {KINDS.map((k) => {
                const list = visibleStatements.filter((s) => s.kind === k.id);
                return (
                  <div key={k.id}>
                    <div className="colh label">{k.label} · {list.length}</div>
                    {list.length === 0 && <p className="small mut" style={{ paddingTop: 6 }}>None stated</p>}
                    {list.map((s) => {
                      const maps = mappedBy[s.id] || [];
                      const hl = comp && maps.some((m) => m.competenceId === comp);
                      return (
                        <div key={s.id} className={`stmt${hl ? ' hl' : ''}`}>
                          <span className="serif">{s.text}</span>
                          <div className="tags">
                            {maps.map((m) => (
                              <span key={m.id} className="tag" style={{ background: colorOf(competenceById[m.competenceId], categoryById), opacity: m.uncertain && m.status === 'auto' ? 0.55 : 1 }} title={`${TYPE_LABEL[m.type]}${m.uncertain && m.status === 'auto' ? ' — uncertain' : ''}`}>
                                {competenceById[m.competenceId]?.short || competenceById[m.competenceId]?.name}
                              </span>
                            ))}
                          </div>
                          <div className="row tiny mut">
                            <span className="mono">line {s.line}</span>
                            <select defaultValue="" aria-label="Map this statement to a competence" style={{ fontSize: 11, padding: '1px 4px' }} onChange={(e) => { if (e.target.value) addManual(s, e.target.value); e.target.value = ''; }}>
                              <option value="">Map…</option>
                              {competencies.filter((c) => !maps.some((m) => m.competenceId === c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
            {visibleStatements.some((s) => s.kind === 'other') && (
              <div>
                <button className="link small" onClick={() => setShowOther((v) => !v)}>{showOther ? 'Hide' : 'Show'} {visibleStatements.filter((s) => s.kind === 'other').length} descriptive statements</button>
                {showOther && visibleStatements.filter((s) => s.kind === 'other').map((s) => <div key={s.id} className="stmt"><span className="serif">{s.text}</span><span className="tiny mut mono">line {s.line}</span></div>)}
              </div>
            )}
          </section>

          <section className="panel col">
            <div className="row"><h2>Original document</h2><span className="spacer" /><button className="link small" onClick={() => setShowOriginal((v) => !v)}>{showOriginal ? 'Hide' : 'Show'} extracted text</button></div>
            {showOriginal && (
              <div className="original" aria-label="Extracted document text">
                {toLines(cand.text).map((l, i) => <div key={i} className={hitLines.has(i + 1) ? 'hit' : ''}><span>{i + 1}</span><span>{l || ' '}</span></div>)}
              </div>
            )}
          </section>
        </div>

        <aside className="col" style={{ gap: 16, position: 'sticky', top: 74 }}>
          <section className="panel col">
            <h2>Recruiter decision</h2>
            <p className="tiny mut">Only you make this decision. It can be changed at any time.</p>
            <div className="decisions">
              {DECISIONS.map((d) => (
                <button key={d.id} className="btn sm" aria-pressed={decision?.value === d.id} onClick={() => dispatch({ type: 'decision/set', id: cand.id, value: decision?.value === d.id ? null : d.id })}>{d.label}</button>
              ))}
            </div>
            {decision?.value && <button className="link small" onClick={() => dispatch({ type: 'decision/set', id: cand.id, value: null })}>Reverse decision</button>}
            <label className="col small">Notes
              <textarea rows={5} value={decision?.note || ''} onChange={(e) => dispatch({ type: 'decision/note', id: cand.id, note: e.target.value })} placeholder="Your notes on documented evidence, questions to ask…" />
            </label>
            {decision?.history?.length > 0 && (
              <div className="tiny mut">
                <div className="label">History</div>
                {decision.history.slice(-6).reverse().map((h, i) => <div key={i}>{new Date(h.at).toLocaleString()} — {h.value ? DECISIONS.find((d) => d.id === h.value)?.label : 'Decision reversed'}</div>)}
              </div>
            )}
          </section>
          <section className="panel col small">
            <h3>Mapping summary</h3>
            {requirements.map((r) => {
              const c = competenceById[r.competenceId];
              const ev = cand.evidence.filter((e) => e.competenceId === r.competenceId);
              const s = cellSummary(ev);
              return (
                <div key={r.competenceId} className="row">
                  <i style={{ width: 11, height: 11, borderRadius: 3, display: 'inline-block', background: evidenceFill(colorOf(c, categoryById), s.level) }} />
                  <span className="grow">{c.name}</span>
                  <span className="mut tiny">{s.type ? TYPE_LABEL[s.type].replace(' described', '').replace('Competence ', '') : 'Not established'}{s.pending ? ` · ${s.pending} to check` : ''}</span>
                </div>
              );
            })}
          </section>
        </aside>
      </div>
    </div>
  );
}

export { LEVEL };
