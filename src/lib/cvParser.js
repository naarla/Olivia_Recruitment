// Deterministic CV structure parser: sections, professional roles, dates, organisations,
// and the statements under each role. It reports only what the document states.
import { toLines, isBullet, stripBullet, splitSentences, containsAny, round1 } from './text.js';
import { findRange, unionYears } from './dates.js';

const SECTION_HEADINGS = [
  ['experience', /^(work |professional |employment |relevant |career )?(experience|history|employment|background)( history)?$|^career$|^employment$|^work$|^positions held$/i],
  ['summary', /^(summary|profile|about( me)?|professional summary|personal statement|objective|introduction|overview)$/i],
  ['skills', /^(skills|key skills|core skills|competenc(e|ies)|tools|toolkit|software|technical skills|skills (and|&) tools|expertise|capabilities)$/i],
  ['education', /^(education|academic background|qualifications|education (and|&) training|training|courses)$/i],
  ['projects', /^(selected )?(projects|portfolio|case studies|selected work)$/i],
  ['other', /^(certifications?|languages|interests|hobbies|publications|awards|volunteering|references|talks|speaking|memberships|personal|contact( details)?|links)$/i],
];

const TITLE_WORDS = /\b(designer|researcher|developer|engineer|manager|lead|director|analyst|consultant|intern|specialist|architect|owner|head|officer|assistant|writer|strategist|coordinator|technologist|artist|illustrator|producer|founder|freelancer?|contractor|associate|principal|agent|administrator|clerk|editor|scientist|apprentice|trainee|teacher|lecturer|nurse|accountant|cashier|receptionist|representative|advisor|adviser|partner|volunteer)\b/i;

function headingType(line) {
  const t = stripBullet(line).replace(/[:•|_=\-–—#*]+$/g, '').replace(/^[#*=\-\s]+/, '').trim();
  if (!t || t.length > 40 || t.split(/\s+/).length > 5) return null;
  for (const [type, re] of SECTION_HEADINGS) if (re.test(t)) return type;
  return null;
}

function splitHeader(text) {
  const cleaned = text
    .replace(/[()[\]]/g, ' ')
    .replace(/\s{2,}/g, ' | ')
    .replace(/\s*[|·•]\s*/g, ' | ')
    .replace(/\s+[—–-]\s+/g, ' | ')
    .replace(/\s+@\s+/g, ' | ')
    .replace(/\s+at\s+(?=[A-Z])/g, ' | ')
    .replace(/,\s+/g, ' | ')
    .trim()
    .replace(/^\|\s*|\s*\|$/g, '');
  return cleaned.split(/\s*\|\s*/).map((s) => s.trim()).filter((s) => s && !/^[-–—,|]+$/.test(s));
}

export function roleFunction(title, rules) {
  const t = (title || '').toLowerCase();
  const order = ['research', 'product', 'engineering', 'design', 'marketing', 'service'];
  for (const id of order) {
    const f = rules.roleFunctions.find((x) => x.id === id);
    if (f && containsAny(t, f.terms).length) return f.id;
  }
  return 'other';
}

export function detectDomains(text, rules) {
  return rules.domains.filter((d) => containsAny(text, d.terms).length).map((d) => d.id);
}

/** Parse a CV into roles and statements. `fileName` is kept as the source reference. */
export function parseCV(text, { rules, refDate = new Date(), fileName = '' } = {}) {
  const lines = toLines(text);
  const roles = [];
  const statements = [];
  let section = null; // null until a heading appears
  let sawHeading = false;
  let currentRole = null;
  let pending = null; // statement being assembled across wrapped lines
  const usedAsHeader = new Set();

  const flush = () => {
    if (!pending) return;
    const raw = pending.text.replace(/\s+/g, ' ').trim();
    if (raw.length >= 3) {
      const parts = pending.isSkills ? [raw] : splitSentences(raw);
      parts.forEach((sentence) => {
        statements.push({
          id: `s${statements.length + 1}`,
          text: sentence,
          line: pending.line,
          section: pending.section || 'unlabelled',
          roleId: pending.roleId,
          isSkills: pending.isSkills,
          source: fileName ? `${fileName}, line ${pending.line}` : `line ${pending.line}`,
        });
      });
    }
    pending = null;
  };

  const nonEmpty = lines.map((l, i) => ({ l: l.trim(), i })).filter((x) => x.l);

  for (let k = 0; k < nonEmpty.length; k++) {
    const { l: line, i } = nonEmpty[k];
    const lineNo = i + 1;
    const h = headingType(line);
    if (h) {
      flush();
      section = h;
      sawHeading = true;
      if (h !== 'experience' && h !== 'projects') currentRole = null;
      continue;
    }

    const inExperience = section === 'experience' || section === 'projects' || (!sawHeading && k > 0);
    const range = section === 'education' ? null : findRange(line, refDate);
    const shortish = stripBullet(line).length < 140;

    if (range && inExperience && shortish && !(isBullet(line) && stripBullet(line).length > 90)) {
      flush();
      // Header text: the line without its dates; fall back to the previous non-bullet line(s).
      let headerText = (line.slice(0, range.index) + ' ' + line.slice(range.index + range.text.length)).trim();
      headerText = stripBullet(headerText).replace(/^[|,–—\-\s]+|[|,–—\-\s]+$/g, '');
      let parts = splitHeader(headerText);
      const prev = nonEmpty[k - 1];
      const prevUsable = prev && !isBullet(prev.l) && !headingType(prev.l) && !findRange(prev.l, refDate) && prev.l.length < 110;
      let headerLine = lineNo;
      if (parts.length === 0 && prevUsable) {
        parts = splitHeader(prev.l);
        headerLine = prev.i + 1;
        usedAsHeader.add(prev.i);
        removeStatementFromLine(statements, prev.i + 1);
      }
      let title = parts.find((p) => TITLE_WORDS.test(p)) || null;
      let org = parts.find((p) => p !== title && !/^(remote|hybrid|on-?site|full[- ]time|part[- ]time|contract|freelance)$/i.test(p)) || null;
      if (title && !org && prevUsable && !usedAsHeader.has(prev.i) && !TITLE_WORDS.test(prev.l)) {
        org = splitHeader(prev.l)[0] || null;
        usedAsHeader.add(prev.i);
        removeStatementFromLine(statements, prev.i + 1);
      }
      if (!title && org && prevUsable && !usedAsHeader.has(prev.i) && TITLE_WORDS.test(prev.l)) {
        title = splitHeader(prev.l).find((p) => TITLE_WORDS.test(p)) || prev.l;
        usedAsHeader.add(prev.i);
        removeStatementFromLine(statements, prev.i + 1);
      }
      if (!title && !org && parts.length) title = parts[0];
      // A following line can carry the organisation when the header line only names the title.
      const next = nonEmpty[k + 1];
      if (title && !org && next && !isBullet(next.l) && !headingType(next.l) && !findRange(next.l, refDate) && next.l.length < 70 && !TITLE_WORDS.test(next.l) && !/[.!?]$/.test(next.l)) {
        org = splitHeader(next.l)[0] || null;
        usedAsHeader.add(next.i);
        k++;
      }
      currentRole = {
        id: `r${roles.length + 1}`,
        title: title || 'Title not stated',
        org: org || null,
        start: range.start,
        end: range.end,
        current: range.current,
        approx: range.approx,
        line: headerLine,
        function: roleFunction(title, rules),
      };
      roles.push(currentRole);
      continue;
    }

    if (usedAsHeader.has(i)) continue;

    const isSkills = section === 'skills';
    const bullet = isBullet(line);
    const content = stripBullet(line);
    if (section === 'other' || section === 'education') {
      flush();
      statements.push({ id: `s${statements.length + 1}`, text: content, line: lineNo, section, roleId: null, isSkills: false, source: fileName ? `${fileName}, line ${lineNo}` : `line ${lineNo}`, passive: true });
      continue;
    }
    const continues = pending && !bullet && !isSkills && /^[a-z(&,]/.test(content) && !/[.!?]$/.test(pending.text.trim());
    if (continues) {
      pending.text += ' ' + content;
      continue;
    }
    flush();
    pending = { text: content, line: lineNo, section: section || (currentRole ? 'experience' : 'summary'), roleId: currentRole ? currentRole.id : null, isSkills };
  }
  flush();

  // The first line of a CV is usually a name; it is not used as a statement.
  const filtered = statements.filter((s, idx) => !(idx === 0 && s.line === nonEmpty[0]?.i + 1 && s.text.split(/\s+/).length <= 5 && !/[.,:;]/.test(s.text)));

  const years = unionYears(roles.map((r) => [r.start, r.end]));
  const dated = roles.filter((r) => r.start != null).sort((a, b) => b.end - a.end || b.start - a.start);
  return {
    lineCount: lines.length,
    roles,
    statements: filtered,
    yearsExperience: roles.length ? round1(years) : null,
    mostRecentRoleId: dated[0]?.id || roles[0]?.id || null,
  };
}

function removeStatementFromLine(statements, lineNo) {
  for (let j = statements.length - 1; j >= 0; j--) if (statements[j].line === lineNo) statements.splice(j, 1);
}
