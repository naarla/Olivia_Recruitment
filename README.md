# Olivia — Human Capacity in Hiring

A local recruitment intelligence instrument for reading CVs against a position. It helps a recruiter understand the position, see patterns of documented experience across many candidates, and investigate the evidence. It does not score, rank or judge candidates. Every decision is made by the recruiter.

## Requirements

- Node.js 20 or newer (tested with Node 26) and npm
- A current Chromium-based browser, Safari or Firefox. Auditory Zoom needs at least one speech voice installed on the device (macOS and Windows ship with several).

## Installation

```bash
npm install
```

All dependencies are installed from npm and bundled locally. The app loads no fonts, scripts or styles from a CDN.

## Start (development)

```bash
npm run dev
```

Open http://localhost:5317.

## Local deployment (production build)

```bash
npm run build
```

```bash
npm run preview
```

`dist/` is a static site. You can serve it from any static web server on your own machine or network (for example `npx serve dist`). No database, authentication or cloud hosting is required.

## Tests

```bash
npm test
```

Runs 28 tests: ontology integrity, date and CV parsing, the four evidence categories, uncertain mappings, cell aggregation, job-description analysis, the demo pipeline, narration content (documented evidence only, no evaluative words), session JSON/CSV, and real PDF/DOCX extraction from previously unseen sample files.

To regenerate the sample documents in `public/samples/`:

```bash
npm run samples
```

## Using the application

The top navigation has five sections. Your review session is kept while you move between them.

1. **Position setup.** Paste a job description or upload a PDF, DOCX or TXT file. Choose the professional discipline, then select **Extract requirements**. Each proposed requirement shows the sentence and section it came from. A proposed priority is only *proposed*: classify each requirement as Essential, Desirable or Optional yourself, or select **Accept all proposals as shown**. You can add competencies from the library, create custom competencies, modify names and terminology for this position, map unmatched requirement lines, and then **Confirm position fingerprint**.
2. **Position comprehension.** *Understand the position* shows the professional context, responsibilities, the position's capabilities, how they relate, and relevant experience types. *Recognise competence* explains each competence in one sentence, with CV examples for each evidence type, typical deliverables, a visual example and related competencies.
3. **Candidate upload.** Drag and drop, or choose up to 400 PDF, DOCX or TXT CVs. Text is extracted in the browser (PDF.js, Mammoth). Parsing and evidence mapping run in a Web Worker. The page shows progress, imports, errors and scanned PDFs that need OCR. You can remove documents and open each candidate to correct extracted roles.
4. **Visual workspace.** A horizontally scrollable matrix. Requirements are fixed on the left, grouped as Essential, Desirable and Optional. Each column is one candidate, in intake order. The order only changes when you choose another order.
   - *Hue* is the competence category. *Depth of colour* is the type of documented evidence: mentioned → activity → deliverable → outcome. A pale neutral cell means **Not established in this CV**.
   - Hover over a column or row for a temporary highlight. Click a candidate name to keep it in focus and open a compact preview. Click a requirement to highlight its row. Click a cell to read the original statements, their role, evidence type, source reference, mapping rule and any uncertainty. Confirm or reject each mapping.
   - **Auditory Zoom** sits in the side panel. Press **V** (or the play button) to hear:
     - a factual overview when a candidate is selected,
     - evidence across candidates (the selected ones, or all in view) when a requirement is selected,
     - every statement behind a cell when a cell is selected.

     The spoken cell is outlined, the transcript line is highlighted word by word, and the outline moves when the next segment starts. Controls: play/pause, previous/next segment, replay, stop, and speed from 1× to 3×. **Esc** cancels. Arrow keys move between cells. Narration stops when you change focus.
5. **Evidence review (candidate card).** Shows the professional overview, the compact fingerprint and a career timeline (select a role to filter its evidence). The evidence map groups statements as Responsibility, Professional activity, Deliverable and Reported outcome. Activities and outcomes are not linked unless the CV links them. Selecting a competence highlights the roles where it appears. You can correct roles, map any statement to a competence by hand, and view the original extracted text with line numbers. Recruiter decisions are **Not a fit**, **Hold**, **Call** and **Further evidence required**. Each has notes, history and reversal. Opening a card from the matrix keeps the selected competence. Going back to the workspace restores its scroll position and selection.

### Session menu

New review session · Load demo data · Reset demonstration data · Export session (JSON) · Import previous session · Export recruiter decisions (CSV) · Clear all candidate data. To remove a single candidate, use the candidate card or the upload list.

Sessions live in memory only. Nothing is written to `localStorage`, `IndexedDB` or cookies. Export the session to keep it. The exported file contains CV text, so store it securely.

### Demonstration mode

**Load demo data** loads a synthetic Senior Enterprise UX Designer job description and 30 fictional CVs. They cover enterprise and consumer backgrounds, specialists (design systems, research, service design, visual, front-end), career changers, thin CVs without dates, and CVs with ambiguous wording. The demo CVs are plain text run through exactly the same extraction and mapping pipeline as uploads. Demonstration sessions are labelled, and uploads are blocked until you start a new session, so synthetic and real candidates never mix.

## How evidence mapping works (no AI judgements)

The mapping is deterministic and fully traceable (`src/lib/mapper.js`). For every statement in a CV it combines:

- competence terminology and synonyms from the ontology,
- ambiguous terms, which create *uncertain* mappings,
- activity phrase patterns and leading action verbs,
- deliverable names together with production verbs,
- outcome patterns (measured changes, adoption, conformance),
- role context (a design competence stated in a non-design role is marked uncertain).

Each association stores the original quotation, the source file and line, the role, the section and a human-readable rule, for example: *term “card sorting” (Information architecture terminology) + action verb “ran” + role context “Senior UX Designer”*. The four evidence categories describe the **kind of documentation**. They do not describe proficiency. Missing evidence is shown as **Not established in this CV**. Nothing is inferred that the document does not state. A document without a text layer is reported as needing additional processing.

## Professional competence library

`src/data/ontology/` holds the JSON ontology. `senior-ux-enterprise.json` defines 11 competencies, each with:

- a stable ID and a definition,
- related competencies,
- synonyms and ambiguous terms,
- activities, deliverables, example outcomes and CV evidence examples,
- a semantic colour and a visual example.

`shared-rules.json` holds the discipline-independent rules: verbs, outcome patterns, role functions, domains, and enterprise/consumer markers.

To add a discipline, create another JSON file with the same shape and register it in `src/data/ontology/index.js`. No other code changes are needed. `service-designer.json` is included as a second example.

## Privacy and security

- CV and job-description text is processed in the browser. In local mode the app makes no requests outside its own origin. A Content-Security-Policy in `index.html` restricts connections to the app's own origin and localhost.
- No candidate analytics, no automated suitability judgements, and no API keys in frontend code.
- Only the professional information needed for evidence review is extracted. Contact details, age, gender, photos and similar personal characteristics are not parsed. The first line of a CV (usually a name) is not used as evidence.
- Speech uses only voices that the browser reports as **local** (`localService: true`). If none is available, offline narration is disabled. Candidate text is never sent silently to a remote voice.
- This application has not had a legal or operational assessment and is **not** described as GDPR-compliant. Assess it in your own context before using it with real candidate data.

### Optional ElevenLabs adapter (synthetic demo data only)

`server/tts-proxy.mjs` is a small Node server that keeps the API key on the server and provides timestamp-aligned speech:

```bash
ELEVENLABS_API_KEY=your-key npm run tts-proxy
```

Run it next to `npm run dev`; Vite proxies `/api/tts` to it. In a **demonstration** session, tick **Enhanced voice (demo data only)** in the Auditory Zoom panel. The option is not offered for real candidate sessions, and the server refuses requests that are not marked as synthetic demo data. Optional variables: `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL_ID`, `TTS_PORT`.

## Project structure

```
src/
  data/ontology/      competence library (JSON) + registry
  data/demo/          synthetic job description and 30 CV generators
  lib/                text, dates, CV parser, JD parser, mapper, narration, speech, session, extraction
  workers/            Web Worker for bulk processing
  state/              in-memory store and workflows
  sections/           the five application sections
  components/         shared UI, Auditory Zoom
server/tts-proxy.mjs  optional ElevenLabs adapter
scripts/make-samples.mjs  generates sample PDF/DOCX files
tests/                Vitest suites
```

## Known limitations

- CV layout varies widely. Multi-column PDFs can interleave lines, and some role headers may be misread. Use **Correct extracted roles** on the candidate card.
- Scanned PDFs are detected and reported, but not OCR-processed.
- Mapping vocabulary is English.
