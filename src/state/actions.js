// Side-effecting workflows: worker-backed processing, uploads, demo data, sessions.
import { useCallback } from 'react';
import { useStore, effectiveCompetencies, emptyPosition } from './store.jsx';
import { RULES, DISCIPLINES } from '../data/ontology/index.js';
import { extractFile, fileKind, MAX_FILES } from '../lib/extract.js';
import { analyseJobDescription } from '../lib/jdParser.js';
import { DEMO_JOB_DESCRIPTION } from '../data/demo/jobDescription.js';
import { DEMO_CANDIDATES } from '../data/demo/candidates.js';
import { serializeSession, parseSession, decisionsCsv, download } from '../lib/session.js';

let worker = null;
let jobSeq = 0;
const listeners = new Map();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('../workers/process.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (ev) => listeners.get(ev.data.jobId)?.(ev.data);
  }
  return worker;
}

/** Process extracted texts in the worker; onCandidate fires for each result. */
export function processInWorker(items, competencies, onCandidate) {
  return new Promise((resolve) => {
    const jobId = ++jobSeq;
    listeners.set(jobId, (msg) => {
      if (msg.type === 'candidate') onCandidate(msg.candidate);
      if (msg.type === 'done') {
        listeners.delete(jobId);
        resolve();
      }
    });
    getWorker().postMessage({ type: 'process', jobId, items, competencies, rules: RULES, refDate: new Date().toISOString() });
  });
}

export function remapInWorker(candidates, competencies) {
  return new Promise((resolve) => {
    const jobId = ++jobSeq;
    listeners.set(jobId, (msg) => {
      if (msg.type === 'remapped') {
        listeners.delete(jobId);
        resolve(msg.candidates);
      }
    });
    getWorker().postMessage({ type: 'remap', jobId, items: candidates, competencies, rules: RULES });
  });
}

// Upload keys the recruiter removed while processing was still running.
export const cancelledUploads = new Set();

let candSeq = 0;
const nextId = () => `C${String(++candSeq).padStart(3, '0')}`;

export function useActions() {
  const { dispatch, getState } = useStore();

  const toast = useCallback((text, kind = 'info') => dispatch({ type: 'toast', toast: { text, kind } }), [dispatch]);

  const analyseJD = useCallback(
    (text, fileName) => {
      const st = getState();
      const comps = effectiveCompetencies(st.position);
      const analysis = analyseJobDescription(text, comps);
      dispatch({ type: 'position/set', patch: { jdText: text, jdFileName: fileName || null } });
      dispatch({ type: 'position/analysis', analysis });
      return analysis;
    },
    [dispatch, getState],
  );

  const remapAll = useCallback(async () => {
    const st = getState();
    const comps = effectiveCompetencies(st.position);
    if (!st.candidates.length) return;
    const out = await remapInWorker(st.candidates, comps);
    dispatch({ type: 'candidates/replaceAll', candidates: out });
  }, [dispatch, getState]);

  const uploadFiles = useCallback(
    async (fileList) => {
      const st = getState();
      if (st.mode === 'demo') {
        toast('Demonstration data is loaded. Start a new session before uploading real CVs, so synthetic and real candidates stay separate.', 'warn');
        return;
      }
      const room = MAX_FILES - st.candidates.length - st.uploads.filter((u) => !['done', 'error', 'needs-ocr'].includes(u.status)).length;
      const files = Array.from(fileList);
      const accepted = files.slice(0, Math.max(0, room));
      if (files.length > accepted.length) toast(`Batches are limited to ${MAX_FILES} CVs. ${files.length - accepted.length} files were not added.`, 'warn');
      const entries = accepted.map((f) => ({ key: `${f.name}-${f.size}-${Math.random().toString(36).slice(2, 7)}`, name: f.name, size: f.size, status: fileKind(f.name) ? 'queued' : 'error', error: fileKind(f.name) ? null : 'Unsupported format. Use PDF, DOCX or TXT.', file: f }));
      dispatch({ type: 'uploads/add', files: entries.map(({ file, ...rest }) => rest) });

      const queue = entries.filter((e) => e.status === 'queued');
      const comps = effectiveCompetencies(getState().position);
      const CONCURRENCY = 3;
      let cursor = 0;
      const extracted = [];
      const runOne = async () => {
        while (cursor < queue.length) {
          const e = queue[cursor++];
          if (cancelledUploads.has(e.key)) continue; // removed meanwhile
          dispatch({ type: 'uploads/update', key: e.key, patch: { status: 'extracting' } });
          const res = await extractFile(e.file);
          if (!res.ok) {
            dispatch({ type: 'uploads/update', key: e.key, patch: { status: res.needsOcr ? 'needs-ocr' : 'error', error: res.error } });
            continue;
          }
          const id = nextId();
          dispatch({ type: 'uploads/update', key: e.key, patch: { status: 'processing', candidateId: id } });
          extracted.push({ key: e.key, item: { id, label: e.name.replace(/\.(pdf|docx|txt)$/i, '').replace(/[_-]+/g, ' ').trim().replace(/\b\p{Ll}/gu, (m) => m.toUpperCase()), fileName: e.name, fileType: res.kind, text: res.text } });
          // Send to the worker in small batches to keep progress visible.
          if (extracted.length >= 5) await flush();
        }
      };
      const flush = async () => {
        const batch = extracted.splice(0, extracted.length);
        if (!batch.length) return;
        const byId = Object.fromEntries(batch.map((b) => [b.item.id, b.key]));
        await processInWorker(batch.map((b) => b.item), comps, (cand) => {
          const key = byId[cand.id];
          if (cancelledUploads.has(key)) return;
          dispatch({ type: 'candidates/add', candidates: [cand] });
          dispatch({ type: 'uploads/update', key, patch: { status: cand.status === 'ok' ? 'done' : 'error', error: cand.error || null, warnings: cand.warnings || [] } });
        });
      };
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, runOne));
      await flush();
    },
    [dispatch, getState, toast],
  );

  const loadDemo = useCallback(async () => {
    const position = emptyPosition(DISCIPLINES[0].id);
    dispatch({ type: 'session/new' });
    dispatch({ type: 'position/set', patch: { ...position, jdText: DEMO_JOB_DESCRIPTION, jdFileName: 'demo-job-description.txt' } });
    const comps = effectiveCompetencies(position);
    const analysis = analyseJobDescription(DEMO_JOB_DESCRIPTION, comps);
    dispatch({ type: 'position/analysis', analysis });
    const results = [];
    await processInWorker(DEMO_CANDIDATES.map((c) => ({ ...c, source: 'demo' })), comps, (cand) => results.push(cand));
    const byId = Object.fromEntries(results.map((c) => [c.id, c]));
    dispatch({ type: 'candidates/add', candidates: DEMO_CANDIDATES.map((c) => byId[c.id]).filter(Boolean) });
    dispatch({ type: 'mode/set', mode: 'demo' });
    dispatch({ type: 'navigate', section: 'workspace' });
    toast('Synthetic demonstration data loaded: 1 job description and 30 fictional CVs. Requirement priorities are proposals until you confirm them.');
  }, [dispatch, getState, toast]);

  const exportSession = useCallback(() => {
    const st = getState();
    const name = `olivia-session-${st.mode}-${new Date().toISOString().slice(0, 10)}.json`;
    download(name, serializeSession(st), 'application/json');
    toast(`Session exported as ${name}. It contains candidate text — store it securely.`);
  }, [getState, toast]);

  const importSession = useCallback(
    async (file) => {
      try {
        const session = parseSession(await file.text());
        dispatch({ type: 'session/load', session, section: 'workspace' });
        const maxId = Math.max(0, ...session.candidates.map((c) => +String(c.id).replace(/\D/g, '') || 0));
        candSeq = Math.max(candSeq, maxId);
        toast(`Session imported: ${session.candidates.length} candidates.`);
      } catch (e) {
        toast(e.message, 'error');
      }
    },
    [dispatch, toast],
  );

  const exportCsv = useCallback(() => {
    const st = getState();
    download(`olivia-decisions-${new Date().toISOString().slice(0, 10)}.csv`, decisionsCsv(st), 'text/csv');
    toast('Recruiter decisions exported as CSV.');
  }, [getState, toast]);

  return { toast, analyseJD, remapAll, uploadFiles, loadDemo, exportSession, importSession, exportCsv };
}
