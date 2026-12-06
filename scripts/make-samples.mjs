// Generates previously unseen sample documents (fictional) for testing uploads:
// two PDF CVs, two DOCX CVs, one scanned-style PDF with no text layer, and a DOCX job description.
// Usage: npm run samples   → writes to public/samples/
import { mkdirSync, writeFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';

const OUT = new URL('../public/samples/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const CV_PDF_1 = `Noor Al-Sayed
Senior Product Designer · Rotterdam

Summary
Product designer with nine years in B2B software and internal tools for operations teams.

Experience
Senior Product Designer — Harbourline Freight Platform
Apr 2021 – Present
• Shadowed dispatchers and planners to map the end-to-end booking workflow, then redesigned the exception handling flow.
• Designed bulk editing, saved filters and inline validation for data tables used by 900 planners.
• Built a Figma component library and design tokens shared by four product teams.
• The redesigned booking flow reduced average booking time from 6 to 3.5 minutes.
• Ran moderated usability testing with 10 planners per release.

Product Designer — Copperline Insurance
Sep 2017 – Mar 2021
• Interviewed 16 claims handlers to understand how claims are escalated.
• Produced a service blueprint for the claims journey across phone, email and portal.
• Worked closely with front-end engineers on design specifications and design QA.

Skills
Figma, prototyping, WCAG 2.1, information architecture, usability testing`;

const CV_PDF_2 = `Tobias Lindqvist

Profile
Visual designer focused on brand and campaign work for consumer brands.

Work Experience
Visual Designer | Sunwave Beverages | 2019 - Present
- Designed campaign landing pages and social media assets.
- Created brand guidelines and an icon set for the product launch.
- Campaign redesign increased newsletter sign-ups by 22%.

Junior Graphic Designer | Studio Forma | 2016 - 2019
- Produced print layouts and packaging.

Skills
Typography, illustration, Adobe Creative Suite`;

const CV_DOCX_1 = [
  ['Haruka Sato', 'title'],
  ['Profile', 'h'],
  ['UX designer working on enterprise resource planning software for manufacturing.', 'p'],
  ['Professional Experience', 'h'],
  ['Lead UX Designer, Kestrel ERP Systems', 'p'],
  ['January 2020 – present', 'p'],
  ['Restructured the navigation of a 12-module ERP suite after card sorting with 30 users.', 'b'],
  ['Delivered a navigation model and taxonomy covering 400 configuration screens.', 'b'],
  ['Audited the purchasing module against WCAG 2.1 AA and designed keyboard navigation for data grids.', 'b'],
  ['Findability in tree tests improved from 51% to 84% after the restructure.', 'b'],
  ['Responsible for a team of three designers.', 'b'],
  ['UX Designer, Brightfield Logistics', 'p'],
  ['03/2016 – 12/2019', 'p'],
  ['Conducted contextual interviews with warehouse supervisors.', 'b'],
  ['Prototyped the picking workflow in Axure and tested it on the warehouse floor.', 'b'],
  ['Skills', 'h'],
  ['Information architecture, accessibility, Axure, Figma, user research', 'p'],
];

const CV_DOCX_2 = [
  ['Diego Alvarez', 'title'],
  ['Summary', 'h'],
  ['Front-end developer moving into UX.', 'p'],
  ['Experience', 'h'],
  ['Front-end Developer at Pixelgrove Web Agency (2018–2025)', 'p'],
  ['Built responsive marketing websites in React and maintained the CI pipeline. Worked with designers on component states.', 'p'],
  ['UX Designer (contract) at Municipal Parking Service (2025–present)', 'p'],
  ['Mapped the permit application process with citizens and back-office staff.', 'b'],
  ['Skills', 'h'],
  ['React, CSS, HTML, JavaScript, prototyping', 'p'],
];

const JD_DOCX = [
  ['Senior UX Designer — Case Management Platform', 'title'],
  ['About the role', 'h'],
  ['Join a public-sector technology team building case management tools for social workers.', 'p'],
  ['Responsibilities', 'h'],
  ['Redesign complex case handling workflows with social workers and supervisors.', 'b'],
  ['Run user research and usability testing with professional users.', 'b'],
  ['Collaborate with front-end engineers through design specifications and design QA.', 'b'],
  ['Must have', 'h'],
  ['Proven interaction design for data-heavy enterprise software.', 'b'],
  ['Experience contributing to a design system.', 'b'],
  ['Strong knowledge of accessibility (WCAG 2.1 AA).', 'b'],
  ['Nice to have', 'h'],
  ['Service design experience, such as service blueprints.', 'b'],
  ['Experience in the public sector.', 'b'],
];

async function makePdf(text, file) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([595, 842]);
  let y = 800;
  const clean = (s) => s.replace(/[–—]/g, '-').replace(/[•]/g, '-').replace(/[·]/g, '|').replace(/[‘’]/g, "'");
  for (const raw of text.split('\n')) {
    const line = clean(raw);
    const isHead = /^(Summary|Profile|Experience|Work Experience|Skills)$/.test(line);
    const f = isHead ? bold : font;
    const size = isHead ? 12 : 10;
    // wrap long lines
    const words = line.split(' ');
    let cur = '';
    const lines = [];
    for (const w of words) {
      if (f.widthOfTextAtSize(`${cur} ${w}`, size) > 480 && cur) {
        lines.push(cur);
        cur = w.startsWith('-') ? w : `  ${w}`;
      } else cur = cur ? `${cur} ${w}` : w;
    }
    lines.push(cur);
    for (const l of lines) {
      if (y < 60) {
        page = pdf.addPage([595, 842]);
        y = 800;
      }
      if (l.trim()) page.drawText(l, { x: 56, y, size, font: f, color: rgb(0.1, 0.1, 0.1) });
      y -= size + 6;
    }
  }
  writeFileSync(new URL(file, OUT), await pdf.save());
}

async function makeScannedPdf(file) {
  // A page with only vector shapes and no text layer — like a scanned image.
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  for (let i = 0; i < 40; i++) page.drawRectangle({ x: 56, y: 780 - i * 18, width: 300 + ((i * 37) % 180), height: 7, color: rgb(0.75, 0.75, 0.75) });
  writeFileSync(new URL(file, OUT), await pdf.save());
}

async function makeDocx(spec, file) {
  const doc = new Document({
    sections: [{
      children: spec.map(([t, kind]) =>
        kind === 'title' ? new Paragraph({ children: [new TextRun({ text: t, bold: true, size: 32 })] })
          : kind === 'h' ? new Paragraph({ text: t, heading: HeadingLevel.HEADING_2 })
            : kind === 'b' ? new Paragraph({ text: t, bullet: { level: 0 } })
              : new Paragraph({ text: t })),
    }],
  });
  writeFileSync(new URL(file, OUT), await Packer.toBuffer(doc));
}

await makePdf(CV_PDF_1, 'noor-al-sayed.pdf');
await makePdf(CV_PDF_2, 'tobias-lindqvist.pdf');
await makeDocx(CV_DOCX_1, 'haruka-sato.docx');
await makeDocx(CV_DOCX_2, 'diego-alvarez.docx');
await makeScannedPdf('scanned-cv.pdf');
await makeDocx(JD_DOCX, 'job-description-case-management.docx');
writeFileSync(new URL('broken.pdf', OUT), 'This is not really a PDF file.');
console.log('Sample documents written to public/samples/');
