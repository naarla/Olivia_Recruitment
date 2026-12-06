import { EVIDENCE_TYPES, NOT_ESTABLISHED, cellSummary } from '../lib/mapper.js';
import { formatPeriod } from '../lib/dates.js';
import { colorOf } from '../state/store.jsx';

const MIX = [0, 26, 50, 75, 100];

/** Hue = competence category; saturation (mix with the neutral ground) = evidence type. */
export function evidenceFill(color, level) {
  if (!level) return 'var(--empty-cell)';
  return `color-mix(in srgb, ${color} ${MIX[level]}%, #f5f2ea)`;
}

export const TYPE_LABEL = Object.fromEntries(EVIDENCE_TYPES.map((t) => [t.id, t.label]));

export function TypeChip({ type, color }) {
  const lvl = EVIDENCE_TYPES.find((t) => t.id === type)?.level || 0;
  return (
    <span className="typechip">
      <i style={{ background: evidenceFill(color, lvl) }} />
      {TYPE_LABEL[type] || NOT_ESTABLISHED}
    </span>
  );
}

export function Legend({ color = '#34688F' }) {
  return (
    <div className="legend" aria-label="Evidence type legend">
      <span>
        <i style={{ background: evidenceFill(color, 0) }} />
        {NOT_ESTABLISHED}
      </span>
      {EVIDENCE_TYPES.map((t) => (
        <span key={t.id}>
          <i style={{ background: evidenceFill(color, t.level) }} />
          {t.label}
        </span>
      ))}
    </div>
  );
}

export function Fingerprint({ cand, requirements, competenceById, categoryById, size = 12, highlight }) {
  let last = null;
  return (
    <div className="fingerprint" role="img" aria-label={`Evidence fingerprint for ${cand.label}`}>
      {requirements.map((r) => {
        const c = competenceById[r.competenceId];
        const s = cellSummary(cand.evidence.filter((e) => e.competenceId === r.competenceId));
        const gap = last && last !== r.priority;
        last = r.priority;
        return (
          <i
            key={r.competenceId}
            title={`${c.name}: ${s.type ? TYPE_LABEL[s.type] : NOT_ESTABLISHED}`}
            style={{ width: size, height: size, marginLeft: gap ? 6 : 0, background: evidenceFill(colorOf(c, categoryById), s.level), outline: highlight === r.competenceId ? '2px solid var(--ink)' : 'none', outlineOffset: 1 }}
          />
        );
      })}
    </div>
  );
}

export function EvidenceItem({ e, cand, competence, color, active, onStatus, compact }) {
  const role = cand.roles.find((r) => r.id === e.roleId);
  return (
    <div className={`evi${active ? ' active' : ''}`} id={`ev-${e.id}`}>
      <div className="evmeta">
        <TypeChip type={e.type} color={color} />
        {e.status === 'confirmed' && <span className="pill ok">Confirmed by recruiter</span>}
        {e.status === 'rejected' && <span className="pill err">Rejected by recruiter</span>}
        {e.rule.kind === 'manual' && <span className="pill">Added by recruiter</span>}
      </div>
      <p className="quote">{e.quote}</p>
      <div className="evmeta">
        <span>{role ? `${role.title}${role.org ? ` · ${role.org}` : ''} · ${formatPeriod(role)}` : `Section: ${e.section}`}</span>
      </div>
      <div className="evmeta mono">{e.source}</div>
      {!compact && <div className="rule">Rule: {e.rule.detail}</div>}
      {e.uncertain && e.status === 'auto' && <div className="unc">Uncertain mapping — {e.uncertainReason}</div>}
      {onStatus && (
        <div className="row small">
          {e.status === 'auto' ? (
            <>
              <button className="link" onClick={() => onStatus(e, 'confirmed')}>Confirm mapping</button>
              <button className="link" onClick={() => onStatus(e, 'rejected')}>Not {competence?.name || 'this competence'}</button>
            </>
          ) : (
            <button className="link" onClick={() => onStatus(e, 'auto')}>Undo</button>
          )}
        </div>
      )}
    </div>
  );
}

export function setEvidenceStatus(dispatch, cand, e, status) {
  dispatch({ type: 'candidate/update', id: cand.id, update: (c) => ({ ...c, evidence: c.evidence.map((x) => (x.id === e.id ? { ...x, status } : x)) }) });
}

export const Icon = {
  play: (
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor" /></svg>
  ),
  pause: (
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor" /></svg>
  ),
  prev: (
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3h2v10H3zM13 3v10L6 8z" fill="currentColor" /></svg>
  ),
  next: (
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11 3h2v10h-2zM3 3v10l7-5z" fill="currentColor" /></svg>
  ),
  replay: (
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3a5 5 0 1 1-4.6 3H1.5L4.5 2.5 7.5 6H5.6A3 3 0 1 0 8 5z" fill="currentColor" /></svg>
  ),
  stop: (
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4h8v8H4z" fill="currentColor" /></svg>
  ),
};

/** Small line drawings used as optional visual examples in "Recognise competence". */
export function CompetenceGlyph({ kind, color }) {
  const s = { stroke: color, strokeWidth: 1.6, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' };
  const f = { fill: color, opacity: 0.18 };
  const g = {
    flow: (<><rect x="8" y="30" width="26" height="18" rx="3" {...s} /><rect x="54" y="12" width="26" height="18" rx="3" {...s} /><rect x="54" y="48" width="26" height="18" rx="3" {...s} /><rect x="100" y="30" width="26" height="18" rx="3" {...s} /><path d="M34 39h10l10-18M44 39l10 18M80 21l20 18M80 57l20-18" {...s} /></>),
    tree: (<><rect x="56" y="6" width="28" height="14" rx="3" {...s} /><path d="M70 20v10M24 30h92M24 30v8M70 30v8M116 30v8" {...s} /><rect x="10" y="38" width="28" height="12" rx="3" {...s} /><rect x="56" y="38" width="28" height="12" rx="3" {...s} /><rect x="102" y="38" width="28" height="12" rx="3" {...s} /><path d="M24 50v8h-8M24 58h8M70 50v8M116 50v8" {...s} /></>),
    pattern: (<><rect x="10" y="10" width="120" height="58" rx="4" {...s} /><path d="M10 24h120M10 38h120M10 52h120M44 10v58" {...s} /><rect x="14" y="27" width="8" height="8" rx="1.5" {...f} /></>),
    system: (<><rect x="10" y="12" width="34" height="22" rx="4" {...s} /><rect x="53" y="12" width="34" height="22" rx="11" {...s} /><circle cx="113" cy="23" r="11" {...s} /><rect x="10" y="44" width="34" height="22" rx="4" {...f} /><rect x="53" y="44" width="34" height="22" rx="11" {...f} /><circle cx="113" cy="55" r="11" {...f} /></>),
    a11y: (<><circle cx="70" cy="14" r="6" {...s} /><path d="M48 26h44M70 26v20l-12 22M70 46l12 22" {...s} /></>),
    interview: (<><rect x="10" y="12" width="56" height="30" rx="8" {...s} /><path d="M24 42l-6 12 16-12" {...s} /><rect x="74" y="30" width="56" height="30" rx="8" {...f} /><path d="M20 24h36M20 32h24M84 42h36M84 50h24" {...s} /></>),
    test: (<><rect x="10" y="10" width="80" height="56" rx="4" {...s} /><path d="M20 26h40M20 38h28M20 50h34" {...s} /><path d="M100 30l8 8 16-18" {...s} /><path d="M100 54l8-8M100 46l8 8" {...s} /></>),
    visual: (<><text x="10" y="34" fontSize="26" fill={color} fontFamily="Georgia">Aa</text><rect x="62" y="12" width="18" height="18" rx="3" fill={color} /><rect x="84" y="12" width="18" height="18" rx="3" fill={color} opacity="0.55" /><rect x="106" y="12" width="18" height="18" rx="3" fill={color} opacity="0.25" /><path d="M10 50h114M10 60h70" {...s} /></>),
    service: (<><path d="M10 22h120" {...s} strokeDasharray="3 4" /><circle cx="24" cy="22" r="6" {...s} /><circle cx="70" cy="22" r="6" {...s} /><circle cx="116" cy="22" r="6" {...s} /><path d="M10 44h120" {...s} /><rect x="16" y="50" width="30" height="14" rx="3" {...f} /><rect x="56" y="50" width="30" height="14" rx="3" {...f} /><rect x="96" y="50" width="30" height="14" rx="3" {...f} /><path d="M24 28v22M70 28v22M116 28v22" {...s} /></>),
    proto: (<><rect x="10" y="10" width="44" height="58" rx="5" {...s} /><rect x="86" y="10" width="44" height="58" rx="5" {...s} /><path d="M18 22h28M18 30h18M94 22h28M94 30h18" {...s} /><rect x="18" y="48" width="28" height="10" rx="3" {...f} /><path d="M54 53h30M78 48l6 5-6 5" {...s} /></>),
    code: (<><path d="M30 22l-16 17 16 17M110 22l16 17-16 17M80 14L60 64" {...s} /></>),
  }[kind] || <circle cx="70" cy="39" r="20" {...s} />;
  return (
    <svg viewBox="0 0 140 78" width="140" height="78" aria-hidden="true">
      {g}
    </svg>
  );
}
