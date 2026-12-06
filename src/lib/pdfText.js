// Reconstruct readable lines from a PDF.js document. Shared by the browser and the tests,
// so the same logic is verified in both. No network access: the document is already loaded.

/** Extract text page by page, rebuilding line breaks from glyph positions. */
export async function pdfDocumentToText(pdf) {
  const pages = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const rows = [];
    let lastY = null;
    let row = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const y = Math.round(item.transform[5]);
      if (lastY !== null && Math.abs(y - lastY) > 2) {
        rows.push(row);
        row = [];
      }
      row.push(item);
      lastY = y;
      if (item.hasEOL) {
        rows.push(row);
        row = [];
        lastY = null;
      }
    }
    if (row.length) rows.push(row);
    const text = rows
      .map((r) => {
        let line = '';
        let prevEnd = null;
        for (const it of r) {
          const x = it.transform[4];
          if (prevEnd !== null && x - prevEnd > 1.5 && !line.endsWith(' ') && !it.str.startsWith(' ')) line += x - prevEnd > 18 ? '  ' : ' ';
          line += it.str;
          prevEnd = x + (it.width || 0);
        }
        return line.trimEnd();
      })
      .filter((l, i, arr) => l || (i > 0 && arr[i - 1]))
      .join('\n');
    pages.push(text);
    page.cleanup?.();
  }
  return { text: pages.join('\n\n'), pageCount: pdf.numPages, charsPerPage: pages.map((t) => t.replace(/\s/g, '').length) };
}

/** A PDF whose pages carry almost no text layer is most likely scanned. */
export function looksScanned({ pageCount, charsPerPage }) {
  const total = charsPerPage.reduce((a, b) => a + b, 0);
  return pageCount > 0 && total / pageCount < 40;
}
