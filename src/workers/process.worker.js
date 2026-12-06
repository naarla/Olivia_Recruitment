// Bulk CV processing off the main thread: parsing, statement classification and
// deterministic evidence mapping. Receives text only; never performs network requests.
import { processCandidate, remapCandidate } from '../lib/processCandidate.js';
import { compileCompetencies, compileRules } from '../lib/mapper.js';

self.onmessage = (ev) => {
  const { type, jobId, items, competencies, rules, refDate } = ev.data;
  const compiled = compileCompetencies(competencies);
  const compiledRules = compileRules(rules);
  if (type === 'process') {
    for (const item of items) {
      try {
        const cand = processCandidate({ ...item, competencies, rules, refDate, compiled, compiledRules });
        self.postMessage({ type: 'candidate', jobId, candidate: cand });
      } catch (e) {
        self.postMessage({ type: 'candidate', jobId, candidate: { ...item, status: 'error', error: `Processing failed: ${e.message}`, roles: [], statements: [], evidence: [], domains: [] } });
      }
    }
    self.postMessage({ type: 'done', jobId });
  } else if (type === 'remap') {
    const out = items.map((c) => remapCandidate(c, { competencies, rules, compiled, compiledRules }));
    self.postMessage({ type: 'remapped', jobId, candidates: out });
  }
};
