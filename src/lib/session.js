// Session import/export. Sessions live in memory; nothing is written to browser storage.
export const SESSION_FORMAT = 'olivia-review-session';
export const SESSION_VERSION = 1;

export const DECISIONS = [
  { id: 'not-a-fit', label: 'Not a fit' },
  { id: 'hold', label: 'Hold' },
  { id: 'call', label: 'Call' },
  { id: 'further-evidence', label: 'Further evidence required' },
];

export function serializeSession(state) {
  return JSON.stringify(
    {
      format: SESSION_FORMAT,
      version: SESSION_VERSION,
      exportedAt: new Date().toISOString(),
      mode: state.mode,
      position: state.position,
      candidates: state.candidates,
      decisions: state.decisions,
      selectedForComparison: state.selectedForComparison,
      order: state.order,
    },
    null,
    2,
  );
}

export function parseSession(json) {
  let data;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('The file is not valid JSON.');
  }
  if (data.format !== SESSION_FORMAT) throw new Error('This file is not an Olivia review session.');
  if (data.version > SESSION_VERSION) throw new Error('This session was created by a newer version of the application.');
  if (!data.position || !Array.isArray(data.candidates)) throw new Error('The session file is incomplete.');
  return {
    mode: data.mode === 'demo' ? 'demo' : 'real',
    position: data.position,
    candidates: data.candidates,
    decisions: data.decisions || {},
    selectedForComparison: data.selectedForComparison || [],
    order: data.order || data.candidates.map((c) => c.id),
  };
}

function csvCell(v) {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Recruiter decisions only — no derived scores, because none exist. */
export function decisionsCsv(state) {
  const label = Object.fromEntries(DECISIONS.map((d) => [d.id, d.label]));
  const rows = [['Application', 'Candidate', 'Source file', 'Decision', 'Notes', 'Decided at', 'Position']];
  const ordered = state.order.map((id) => state.candidates.find((c) => c.id === id)).filter(Boolean);
  ordered.forEach((c, i) => {
    const d = state.decisions[c.id];
    rows.push([i + 1, c.label, c.fileName || '', d?.value ? label[d.value] : 'Undecided', d?.note || '', d?.at || '', state.position?.title || '']);
  });
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}

export function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
