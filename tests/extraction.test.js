// Extraction of actual document content from previously unseen PDF and DOCX files,
// using the same libraries and line-reconstruction code as the browser.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import mammoth from 'mammoth';
import ontology from '../src/data/ontology/senior-ux-enterprise.json';
import rules from '../src/data/ontology/shared-rules.json';
import { pdfDocumentToText, looksScanned } from '../src/lib/pdfText.js';
import { processCandidate } from '../src/lib/processCandidate.js';
import { analyseJobDescription } from '../src/lib/jdParser.js';

const dir = new URL('../public/samples/', import.meta.url);
const read = (n) => readFileSync(new URL(n, dir));

async function pdfText(buf) {
  const task = pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, useSystemFonts: false, disableFontFace: true });
  const pdf = await task.promise;
  const out = await pdfDocumentToText(pdf);
  await task.destroy();
  return out;
}

beforeAll(() => {
  if (!existsSync(new URL('noor-al-sayed.pdf', dir))) execSync('node scripts/make-samples.mjs');
});

describe('PDF extraction', () => {
  it('extracts real text and builds a dynamic fingerprint', async () => {
    const out = await pdfText(read('noor-al-sayed.pdf'));
    expect(looksScanned(out)).toBe(false);
    expect(out.text).toContain('Harbourline Freight Platform');
    const c = processCandidate({ id: 'P1', fileName: 'noor-al-sayed.pdf', text: out.text, competencies: ontology.competencies, rules, refDate: new Date('2026-12-05') });
    expect(c.roles.map((r) => r.org)).toEqual(['Harbourline Freight Platform', 'Copperline Insurance']);
    expect(c.evidence.find((e) => e.competenceId === 'ux.enterprise-workflows' && e.type === 'outcome')).toBeTruthy();
    expect(c.evidence.find((e) => e.competenceId === 'ux.design-systems')).toBeTruthy();
  });
  it('detects scanned PDFs without a text layer', async () => {
    const out = await pdfText(read('scanned-cv.pdf'));
    expect(looksScanned(out)).toBe(true);
  });
  it('fails clearly on broken files', async () => {
    await expect(pdfText(read('broken.pdf'))).rejects.toThrow();
  });
});

describe('DOCX extraction', () => {
  it('extracts CV text, roles and evidence', async () => {
    const { value } = await mammoth.extractRawText({ buffer: read('haruka-sato.docx') });
    const c = processCandidate({ id: 'D1', fileName: 'haruka-sato.docx', text: value, competencies: ontology.competencies, rules, refDate: new Date('2026-12-05') });
    expect(c.roles[0]).toMatchObject({ title: 'Lead UX Designer', org: 'Kestrel ERP Systems', current: true });
    const ia = c.evidence.filter((e) => e.competenceId === 'ux.information-architecture').map((e) => e.type);
    expect(ia).toContain('outcome');
    expect(ia).toContain('deliverable');
  });
  it('extracts a previously unseen job description', async () => {
    const { value } = await mammoth.extractRawText({ buffer: read('job-description-case-management.docx') });
    const a = analyseJobDescription(value, ontology.competencies);
    expect(a.title).toMatch(/Case Management Platform/);
    expect(a.proposals.find((p) => p.competenceId === 'ux.accessibility').proposedPriority).toBe('essential');
    expect(a.proposals.find((p) => p.competenceId === 'ux.service-design').proposedPriority).toBe('desirable');
  });
});
