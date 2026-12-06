import { useState } from 'react';
import { useStore, useDerived, colorOf, PRIORITIES } from '../state/store.jsx';
import { TypeChip, CompetenceGlyph, Legend } from '../components/ui.jsx';

function RelationshipMap({ items, competenceById, categoryById, focus, onFocus }) {
  const W = 520;
  const H = 360;
  const cx = W / 2;
  const cy = H / 2;
  const R = 130;
  const pos = Object.fromEntries(items.map((r, i) => {
    const a = (i / items.length) * Math.PI * 2 - Math.PI / 2;
    return [r.competenceId, { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), a }];
  }));
  const ids = new Set(items.map((r) => r.competenceId));
  const edges = [];
  items.forEach((r) => (competenceById[r.competenceId].related || []).forEach((t) => {
    if (ids.has(t) && r.competenceId < t) edges.push([r.competenceId, t]);
    else if (ids.has(t) && !(competenceById[t].related || []).includes(r.competenceId)) edges.push([r.competenceId, t]);
  }));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W }} role="img" aria-label="Relationships between the position's competencies">
      {edges.map(([a, b]) => {
        const on = focus && (focus === a || focus === b);
        return <line key={a + b} x1={pos[a].x} y1={pos[a].y} x2={pos[b].x} y2={pos[b].y} stroke={on ? 'var(--ink-2)' : 'var(--line-strong)'} strokeWidth={on ? 1.6 : 1} style={{ transition: 'stroke 0.2s' }} />;
      })}
      {items.map((r) => {
        const c = competenceById[r.competenceId];
        const p = pos[r.competenceId];
        const right = Math.cos(p.a) >= -0.01;
        const rad = r.priority === 'essential' ? 9 : r.priority === 'desirable' ? 7 : 5;
        const dim = focus && focus !== r.competenceId && !(competenceById[focus]?.related || []).includes(r.competenceId) && !(c.related || []).includes(focus);
        return (
          <g key={r.competenceId} tabIndex={0} role="button" aria-label={`${c.name}, ${r.priority}`} onClick={() => onFocus(focus === r.competenceId ? null : r.competenceId)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onFocus(r.competenceId)} style={{ cursor: 'pointer', opacity: dim ? 0.35 : 1, transition: 'opacity 0.2s' }}>
            <circle cx={p.x} cy={p.y} r={rad} fill={colorOf(c, categoryById)} />
            <text x={p.x + (right ? 14 : -14)} y={p.y + 4} textAnchor={right ? 'start' : 'end'} fontSize="12.5" fill="var(--ink)">{c.name}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Understand() {
  const { discipline, requirements, competenceById, categoryById } = useDerived();
  const { state } = useStore();
  const [focus, setFocus] = useState(null);
  const items = requirements.length ? requirements : discipline.competencies.map((c) => ({ competenceId: c.id, priority: 'optional' }));
  return (
    <div className="grid2">
      <div className="col" style={{ gap: 16 }}>
        <div>
          <div className="label">Professional context</div>
          <p className="serif" style={{ fontSize: 15.5, marginTop: 6 }}>{discipline.position.context}</p>
        </div>
        <div>
          <div className="label">Core responsibilities</div>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
            {discipline.position.responsibilities.map((r) => <li key={r} style={{ marginBottom: 3 }}>{r}</li>)}
          </ul>
        </div>
        <div>
          <div className="label">Capabilities in this position{state.position.confirmed ? '' : ' · proposed'}</div>
          {PRIORITIES.map((p) => {
            const list = requirements.filter((r) => r.priority === p.id);
            if (!list.length) return null;
            return (
              <div key={p.id} style={{ marginTop: 8 }}>
                <div className="small mut">{p.label}</div>
                <div className="chips" style={{ marginTop: 4 }}>
                  {list.map((r) => (
                    <button key={r.competenceId} className="chip" aria-pressed={focus === r.competenceId} onClick={() => setFocus(focus === r.competenceId ? null : r.competenceId)}>
                      <i style={{ background: colorOf(competenceById[r.competenceId], categoryById) }} />
                      {competenceById[r.competenceId].name}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          {!requirements.length && <p className="small mut" style={{ marginTop: 6 }}>No requirements yet — the map shows the whole library.</p>}
        </div>
        <div>
          <div className="label">Relevant types of professional experience</div>
          {discipline.position.experienceTypes.map((x) => (
            <div key={x.name} className="evtype">
              <b style={{ fontWeight: 500 }}>{x.name}</b>
              <span className="small mut">{x.description}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="col">
        <div className="label">How the capabilities relate</div>
        <RelationshipMap items={items} competenceById={competenceById} categoryById={categoryById} focus={focus} onFocus={setFocus} />
        {focus && (
          <div className="notice">
            <b style={{ fontWeight: 500 }}>{competenceById[focus].name}.</b> {competenceById[focus].oneLiner}
            <div className="small mut" style={{ marginTop: 4 }}>Related: {(competenceById[focus].related || []).map((id) => competenceById[id]?.name).filter(Boolean).join(', ') || 'none recorded'}</div>
          </div>
        )}
        <p className="tiny mut">Larger dots are essential requirements. Lines connect competencies the library records as related.</p>
      </div>
    </div>
  );
}

function Recognise() {
  const { requirements, competencies, competenceById, categoryById } = useDerived();
  const { state, dispatch } = useStore();
  const list = requirements.length ? requirements.map((r) => competenceById[r.competenceId]) : competencies;
  const [sel, setSel] = useState(list[0]?.id);
  const c = competenceById[sel] || list[0];
  if (!c) return <p className="empty">No competencies defined.</p>;
  const color = colorOf(c, categoryById);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '240px minmax(0,1fr)', gap: 24 }}>
      <div className="complist" role="listbox" aria-label="Competencies">
        {list.map((x) => (
          <button key={x.id} aria-pressed={x.id === c.id} onClick={() => setSel(x.id)}>
            <span className="swatch" style={{ background: colorOf(x, categoryById), marginTop: 0 }} />
            {x.name}
          </button>
        ))}
      </div>
      <div className="col" style={{ gap: 16 }}>
        <div className="row" style={{ alignItems: 'flex-start', gap: 20 }}>
          <div className="grow col">
            <div className="label" style={{ color }}>{categoryById[c.category]?.name}</div>
            <h2>{c.name}</h2>
            <p className="serif" style={{ fontSize: 16 }}>{c.oneLiner}</p>
            <p className="small mut">{c.definition}</p>
          </div>
          {c.visual && <div title="Visual example"><CompetenceGlyph kind={c.visual} color={color} /></div>}
        </div>
        <div>
          <div className="label">How it may appear in a CV</div>
          {(c.cvEvidence || []).length ? c.cvEvidence.map((ev) => (
            <div key={ev.text} className="evtype">
              <TypeChip type={ev.type} color={color} />
              <span className="quote">{ev.text}</span>
            </div>
          )) : <p className="small mut">No examples recorded for this custom competence. Terms used for mapping: {(c.synonyms || []).join(', ')}</p>}
        </div>
        <div className="grid2">
          <div>
            <div className="label">Typical deliverables</div>
            <div className="chips" style={{ marginTop: 6 }}>{(c.deliverables || []).map((d) => <span key={d} className="chip">{d}</span>)}</div>
          </div>
          <div>
            <div className="label">Common activities</div>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18 }} className="small">{(c.activities || []).map((d) => <li key={d}>{d}</li>)}</ul>
          </div>
        </div>
        <div className="grid2">
          <div>
            <div className="label">Also written as</div>
            <p className="small mut" style={{ marginTop: 6 }}>{(c.synonyms || []).slice(0, 14).join(' · ')}</p>
          </div>
          <div>
            <div className="label">Related competencies</div>
            <div className="chips" style={{ marginTop: 6 }}>
              {(c.related || []).filter((id) => competenceById[id]).map((id) => (
                <button key={id} className="chip" onClick={() => setSel(id)}>
                  <i style={{ background: colorOf(competenceById[id], categoryById) }} />
                  {competenceById[id].name}
                </button>
              ))}
            </div>
          </div>
        </div>
        <Legend color={color} />
        {state.candidates.length > 0 && (
          <div><button className="btn" onClick={() => { dispatch({ type: 'workspace/set', patch: { focusCompetence: c.id, focusCandidate: null, cell: null } }); dispatch({ type: 'navigate', section: 'workspace' }); }}>Compare this competence across candidates →</button></div>
        )}
      </div>
    </div>
  );
}

export default function Comprehension() {
  const [tab, setTab] = useState('understand');
  return (
    <div className="page">
      <div className="row" style={{ alignItems: 'baseline' }}>
        <h1>Position comprehension</h1>
        <span className="mut">Practical recognition of evidence, not a course.</span>
      </div>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'understand'} onClick={() => setTab('understand')}>Understand the position</button>
        <button role="tab" aria-selected={tab === 'recognise'} onClick={() => setTab('recognise')}>Recognise competence</button>
      </div>
      <section className="panel" role="tabpanel">{tab === 'understand' ? <Understand /> : <Recognise />}</section>
    </div>
  );
}
