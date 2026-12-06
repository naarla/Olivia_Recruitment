import { useEffect, useRef } from 'react';
import { Icon } from './ui.jsx';

const RATES = [1, 1.25, 1.5, 2, 2.5, 3];

/** Compact transport + transcript. Lives inside the workspace side panel, not on its own page. */
export default function AuditoryZoom({ narr, narrator, level, title, available, unavailableReason, engineName, enhanced, onEnhanced, enhancedAllowed, enhancedMsg }) {
  const listRef = useRef(null);
  const segs = narr.segments || [];
  const cur = segs[narr.index];
  useEffect(() => {
    listRef.current?.querySelector('li.on')?.scrollIntoView({ block: 'nearest' });
  }, [narr.index]);
  const disabled = !available || !segs.length;
  return (
    <section className="az" aria-label="Auditory Zoom">
      <div className="az-bar">
        <button className="az-btn" onClick={() => narrator.prev()} disabled={disabled || narr.index === 0} aria-label="Previous evidence segment" title="Previous segment">{Icon.prev}</button>
        <button className="az-btn play" onClick={() => narrator.toggle()} disabled={disabled} aria-label={narr.playing ? 'Pause narration' : 'Play narration'} aria-pressed={narr.playing} title="Play or pause (V)">{narr.playing ? Icon.pause : Icon.play}</button>
        <button className="az-btn" onClick={() => narrator.next()} disabled={disabled || narr.index >= segs.length - 1} aria-label="Next evidence segment" title="Next segment">{Icon.next}</button>
        <button className="az-btn" onClick={() => narrator.replay()} disabled={disabled} aria-label="Replay current segment" title="Replay segment">{Icon.replay}</button>
        <button className="az-btn" onClick={() => narrator.stop()} disabled={disabled} aria-label="Stop narration" title="Stop (Esc)">{Icon.stop}</button>
        <button className="az-rate" onClick={() => narrator.setRate(RATES[(RATES.indexOf(narr.rate) + 1) % RATES.length])} aria-label={`Playback speed ${narr.rate} times. Activate to change.`} title="Playback speed">{narr.rate}×</button>
        <div className="grow" style={{ paddingLeft: 6 }}>
          <div className="tiny mut">Auditory Zoom · {level}</div>
          <div className="small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
        </div>
      </div>
      {!available ? (
        <div className="az-off">{unavailableReason}</div>
      ) : !segs.length ? (
        <div className="az-off">Select a candidate column, a competence row or a cell, then press <b>V</b> to listen. Narration only reads documented evidence.</div>
      ) : (
        <ol className="az-transcript" ref={listRef} aria-label="Transcript">
          {segs.map((s, i) => {
            const on = i === narr.index;
            const c = on && narr.playing ? narr.charIndex : -1;
            let body = s.text;
            if (c > 0 && c < s.text.length) {
              const end = s.text.indexOf(' ', c + 1);
              const e = end < 0 ? s.text.length : end;
              body = (
                <>
                  {s.text.slice(0, c)}
                  <mark>{s.text.slice(c, e)}</mark>
                  {s.text.slice(e)}
                </>
              );
            }
            return (
              <li key={s.id + i} className={on ? 'on' : ''} aria-current={on ? 'true' : undefined}>
                <button onClick={() => narrator.playFrom(i)}>{body}</button>
              </li>
            );
          })}
        </ol>
      )}
      <div className="az-off tiny" style={{ borderTop: '1px solid var(--line)', display: 'flex', gap: 10, alignItems: 'center' }}>
        <span>Voice: {engineName}</span>
        {enhancedAllowed && (
          <label className="row tiny" title="Optional external voice. Only available for synthetic demonstration data.">
            <input type="checkbox" checked={enhanced} onChange={(e) => onEnhanced(e.target.checked)} /> Enhanced voice (demo data only)
          </label>
        )}
        <span className="spacer" />
        <span>V play · Esc stop · ←→↑↓ move</span>
      </div>
      {enhancedMsg && <div className="az-off tiny" style={{ color: 'var(--warn)' }}>{enhancedMsg}</div>}
    </section>
  );
}

export { RATES };
