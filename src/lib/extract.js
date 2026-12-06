// Local document text extraction in the browser. PDF.js and Mammoth are bundled with the
// app; their workers are served from the same origin. No document leaves the machine.
import * as pdfjs from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth/mammoth.browser.js';
import { pdfDocumentToText, looksScanned } from './pdfText.js';

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const ACCEPTED = '.pdf,.docx,.txt';
export const MAX_FILES = 400;

export function fileKind(name) {
  const ext = name.toLowerCase().split('.').pop();
  return ext === 'pdf' || ext === 'docx' || ext === 'txt' ? ext : null;
}

/**
 * @returns {Promise<{ ok: boolean, text?: string, kind: string, needsOcr?: boolean, error?: string, pages?: number }>}
 */
export async function extractFile(file) {
  const kind = fileKind(file.name);
  if (!kind) return { ok: false, kind: 'unknown', error: 'Unsupported format. Use PDF, DOCX or TXT.' };
  try {
    if (kind === 'txt') {
      const text = await file.text();
      return { ok: true, kind, text };
    }
    const buf = await file.arrayBuffer();
    if (kind === 'docx') {
      const res = await mammoth.extractRawText({ arrayBuffer: buf });
      return { ok: true, kind, text: res.value };
    }
    const task = pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true, useSystemFonts: false });
    const pdf = await task.promise;
    const out = await pdfDocumentToText(pdf);
    await task.destroy?.();
    if (looksScanned(out)) {
      return { ok: false, kind, needsOcr: true, pages: out.pageCount, text: out.text, error: 'No text layer found — this looks like a scanned PDF. It needs additional processing (OCR) before it can be read. Nothing was inferred.' };
    }
    return { ok: true, kind, text: out.text, pages: out.pageCount };
  } catch (e) {
    const msg = /password/i.test(String(e?.message)) ? 'The PDF is password-protected.' : `The document could not be read (${e?.message || 'unknown error'}).`;
    return { ok: false, kind, error: msg };
  }
}
