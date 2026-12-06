// Thirty synthetic CVs for demonstration mode. They are rendered as plain CV text and
// then processed by exactly the same extraction and mapping pipeline as uploaded files.
// All people and organisations are fictional.
import { BANK, EXTRA } from './sentenceBank.js';

// [name, format, summary items, roles[[title, org, start, end|null, items]], skills, headings]
const SPECS = [
  ['Aiko Tanabe', 'A', ['wf.m', 'x:stake'], [
    ['Senior UX Designer', 'Halden Insurance', 'Mar 2021', null, ['wf.a', 'wf.o', 'ix.a', 'ds.a', 'ut.a', 'fe.a']],
    ['UX Designer', 'Corvel Logistics Software', 'Aug 2017', 'Feb 2021', ['ia.a', 'ia.d', 'pr.d', 'rs.a']],
    ['Junior Designer', 'Brightline Agency', 'Sep 2015', 'Jul 2017', ['x:campaigns', 'vd.a']],
  ], 'Figma, Axure, information architecture, WCAG, usability testing'],
  ['Mateus Oliveira', 'B', ['wf.m'], [
    ['Lead Product Designer', 'Ledgerline ERP', '2020', null, ['wf.d', 'ix.d', 'ds.d', 'ds.o', 'a11y.a', 'x:respTeam']],
    ['Product Designer', 'Fintrack B2B Payments', '2016', '2020', ['wf.a', 'ix.a', 'pr.a', 'ut.d']],
  ], 'Design systems, Storybook, React, prototyping'],
  ['Saskia de Vries', 'C', ['ix.m', 'x:mentor'], [
    ['Senior Interaction Designer', 'Municipal Services Agency', '04/2019', 'present', ['wf.a', 'ia.o', 'a11y.d', 'a11y.o', 'ut.o', 'sd.a']],
    ['Interaction Designer', 'Civic Forms Studio', '01/2015', '03/2019', ['ix.d', 'pr.a', 'rs.a']],
  ], 'WCAG 2.1, card sorting, journey mapping'],
  ['Kwame Mensah', 'A', ['wf.m', 'ds.m'], [
    ['Senior UX Designer', 'Atlas Freight Systems', 'Jan 2022', null, ['wf.d', 'wf.o', 'ix.a', 'fe.a', 'fe.o']],
    ['UX Designer', 'Portside Warehouse Tech', 'Jun 2018', 'Dec 2021', ['rs.a', 'rs.d', 'ix.d', 'pr.d']],
    ['UI Developer', 'Portside Warehouse Tech', 'Jun 2016', 'May 2018', ['fe.m', 'x:code']],
  ], 'Figma, HTML, CSS, contextual inquiry'],
  ['Ingrid Halvorsen', 'D', ['wf.m'], [
    ['Principal Designer', 'Nordvik Health Platform', '2019', 'present', ['wf.a', 'ia.a', 'ix.o', 'ds.a', 'rs.d', 'ut.a']],
    ['Senior UX Designer', 'Clinic Systems AS', '2014', '2019', ['ix.a', 'pr.d', 'ut.d', 'a11y.a']],
  ], 'Interaction design, clinical workflows, usability testing'],
  ['Rafael Duarte', 'B', ['x:respDesign'], [
    ['UX Designer', 'Telco Operations Suite', '2021', 'present', ['wf.a', 'ix.d', 'ds.m', 'x:agile']],
    ['UI/UX Designer', 'Bright Retail Group', '2018', '2021', ['x:checkout', 'x:ecomOutcome', 'vd.d']],
  ], 'Figma, Sketch, UI design'],
  ['Mei Lin Chow', 'A', ['ds.m', 'x:stake'], [
    ['Design System Lead', 'Granite Enterprise Cloud', 'Feb 2020', null, ['ds.a', 'ds.d', 'ds.o', 'a11y.d', 'fe.d', 'x:respTeam']],
    ['Senior UI Designer', 'Granite Enterprise Cloud', 'Mar 2017', 'Jan 2020', ['vd.a', 'ds.a', 'ix.a']],
  ], 'Design tokens, Storybook, WCAG, typography'],
  ['Jonas Becker', 'C', ['ds.m'], [
    ['Design Systems Designer', 'Quantis HR Software', '09/2021', 'present', ['ds.d', 'a11y.a', 'a11y.o', 'fe.a']],
    ['Front-end Developer', 'Webcraft Studio', '05/2017', '08/2021', ['fe.a', 'x:code', 'ds.a']],
  ], 'React, CSS, design tokens, accessibility'],
  ['Priya Raman', 'A', ['vd.m'], [
    ['Senior UI Designer', 'Lumen SaaS', 'May 2020', null, ['ds.d', 'vd.a', 'vd.d', 'ix.m']],
    ['Visual Designer', 'Peak Creative Agency', 'Jun 2016', 'Apr 2020', ['vd.d', 'x:campaigns']],
  ], 'Typography, iconography, design systems'],
  ['Elena Rossi', 'B', ['rs.m'], [
    ['Senior UX Researcher', 'Fieldwise Utilities', '2020', 'present', ['rs.a', 'rs.d', 'rs.o', 'ut.a', 'ut.o', 'sd.a']],
    ['UX Researcher', 'Copperleaf Bank', '2016', '2020', ['rs.a', 'ut.d', 'ia.a']],
  ], 'Interviews, diary studies, usability testing, synthesis'],
  ['Tomasz Nowak', 'D', ['rs.m', 'ut.m'], [
    ['User Researcher', 'Public Tax Authority', '2018', 'present', ['rs.a', 'rs.d', 'ut.a', 'ut.d', 'x:ambResearch']],
  ], 'Surveys, interviews, personas'],
  ['Amara Okafor', 'A', ['rs.m'], [
    ['UX Researcher', 'Streamly Media', 'Oct 2019', null, ['ut.a', 'ut.o', 'rs.a', 'x:consumerApp']],
    ['Research Assistant', 'City University', 'Sep 2017', 'Sep 2019', ['x:ambResearch']],
  ], 'A/B testing, surveys, unmoderated testing'],
  ['Lucía Fernández', 'C', ['sd.m', 'x:stake'], [
    ['Senior Service Designer', 'Regional Benefits Office', '02/2020', 'present', ['sd.a', 'sd.d', 'sd.o', 'rs.a', 'wf.a']],
    ['Service Designer', 'Meridian Consulting', '06/2016', '01/2020', ['sd.d', 'rs.d', 'pr.a']],
  ], 'Service blueprints, journey mapping, workshop facilitation'],
  ['Henrik Lund', 'B', ['sd.m'], [
    ['Service Designer', 'Coastal Energy Utility', '2019', 'present', ['sd.a', 'sd.d', 'wf.d', 'ut.a']],
    ['CX Designer', 'Fjordtel Mobile Operator', '2016', '2019', ['x:ambCx', 'x:ambJourney']],
  ], 'Journey maps, service design, process mapping'],
  ['Yasmin Haddad', 'A', ['sd.m', 'rs.m'], [
    ['Service Design Lead', 'Westbank Mortgages', 'Jan 2021', null, ['sd.d', 'sd.o', 'rs.d', 'x:respTeam']],
    ['UX Designer', 'Westbank Mortgages', 'Mar 2018', 'Dec 2020', ['ix.a', 'pr.d', 'ut.a']],
  ], 'Service blueprinting, research synthesis'],
  ['Noah Fischer', 'B', ['x:consumerApp'], [
    ['Product Designer', 'Pulse Fitness App', '2021', 'present', ['x:consumerApp', 'pr.a', 'ut.a', 'vd.a', 'x:ambJourney']],
    ['UI Designer', 'Snapcart E-commerce', '2018', '2021', ['x:checkout', 'x:ecomOutcome', 'vd.d']],
  ], 'Figma, prototyping, mobile app design'],
  ['Chloé Martin', 'A', ['vd.m'], [
    ['Senior Product Designer', 'Wanderly Travel App', 'Apr 2020', null, ['ix.a', 'pr.d', 'vd.o', 'ut.a', 'ds.m']],
    ['Product Designer', 'Bistro Booking', 'Jan 2017', 'Mar 2020', ['vd.a', 'x:ambNav']],
  ], 'Visual design, motion, prototyping'],
  ['Daniel Kim', 'D', ['x:consumerApp'], [
    ['Product Designer', 'Melody Streaming', '2019', 'present', ['ix.a', 'ut.o', 'pr.a', 'x:ambComponents']],
    ['Junior Product Designer', 'Playnest Games', '2017', '2019', ['vd.a']],
  ], 'Figma, user flows, A/B testing'],
  ['Sofia Petrova', 'C', ['ix.m'], [
    ['UX/UI Designer', 'Velvet Fashion Webshop', '03/2020', 'present', ['x:checkout', 'x:ecomOutcome', 'vd.d', 'ix.a']],
    ['Web Designer', 'Pixel Pier Agency', '01/2017', '02/2020', ['vd.a', 'x:ambNav', 'x:campaigns']],
  ], 'UI design, HTML, CSS, typography'],
  ['Oliver Grant', 'A', ['vd.m'], [
    ['Graphic Designer', 'Harbour Marketing Group', 'Jun 2018', null, ['x:campaigns', 'vd.d', 'vd.o']],
    ['Brand Designer', 'Fold Studio', 'Aug 2015', 'May 2018', ['vd.a']],
  ], 'Brand guidelines, illustration, typography, Adobe Creative Suite'],
  ['Hana Novak', 'B', ['vd.m'], [
    ['Digital Designer', 'Brightwave Marketing', '2020', 'present', ['x:campaigns', 'vd.a', 'x:ambNav']],
  ], 'Visual design, campaign design, layout'],
  ['Arjun Mehta', 'C', ['fe.m'], [
    ['UX Engineer', 'Corebridge Banking Platform', '05/2021', 'present', ['fe.a', 'fe.d', 'ds.a', 'a11y.a', 'pr.a']],
    ['Front-end Developer', 'Corebridge Banking Platform', '02/2017', '04/2021', ['x:code', 'fe.a', 'x:ambPrototype']],
  ], 'React, TypeScript, Storybook, WCAG'],
  ['Lena Schmidt', 'A', ['fe.m'], [
    ['Software Engineer', 'Datapath Analytics', 'Jan 2019', null, ['x:code', 'x:ambTest', 'x:ambPrototype', 'ix.a']],
  ], 'JavaScript, Python, CI/CD'],
  ['Ethan Brooks', 'E', ['pr.m', 'ix.m', 'rs.m', 'ds.m'], [], 'Figma, wireframing, user research, design systems, usability testing'],
  ['Zara Ahmed', 'B', ['ix.m'], [
    ['Junior UX Designer', 'Small Studio', '2025', 'present', ['x:respDesign', 'pr.m']],
  ], 'Figma, prototyping, interaction design'],
  ['Marco Bianchi', 'A', ['x:support'], [
    ['UX Designer', 'Helpdesk Pro SaaS', 'Feb 2023', null, ['wf.a', 'ut.a', 'pr.d', 'ix.d']],
    ['Customer Service Agent', 'Helpdesk Pro SaaS', 'Jan 2019', 'Jan 2023', ['x:support', 'x:ambCx', 'wf.a']],
  ], 'Figma, usability testing, process mapping'],
  ['Grace Liu', 'C', ['rs.m'], [
    ['UX Designer', 'Hospital Rostering Ltd', '06/2022', 'present', ['rs.a', 'wf.d', 'ix.a', 'x:ambProcess']],
    ['Registered Nurse', 'St. Anne Hospital', '08/2015', '05/2022', ['!Coordinated shift handovers for a 30-bed ward.', 'x:ambTest']],
  ], 'Clinical workflows, interviews, Figma'],
  ['Felix Wagner', 'D', ['x:ambProcess'], [
    ['Designer', 'Various clients', '2017', 'present', ['x:ambTest', 'x:ambResearch', 'x:ambProcess', 'x:ambComponents', 'x:ambJourney']],
  ], 'Design, research, testing, workflow'],
  ['Isabel Moreno', 'B', ['wf.m', 'sd.m'], [
    ['Senior UX Consultant', 'Meridian Consulting', '2018', 'present', ['wf.a', 'sd.a', 'rs.a', 'ia.d', 'ut.d', 'x:stake']],
    ['UX Consultant', 'Northpoint Digital Agency', '2014', '2018', ['x:checkout', 'pr.a', 'vd.a']],
  ], 'Workshops, enterprise workflows, journey mapping'],
  ['Kenji Watanabe', 'A', ['x:respRoadmap'], [
    ['Head of Design', 'Orbital Procurement Cloud', 'Jan 2020', null, ['x:respTeam', 'x:respRoadmap', 'ds.o', 'x:stake', 'x:mentor']],
    ['Design Manager', 'Orbital Procurement Cloud', 'Mar 2016', 'Dec 2019', ['x:respDesign', 'wf.a', 'rs.a']],
    ['Senior UX Designer', 'Keystone ERP', 'Jun 2011', 'Feb 2016', ['wf.d', 'ix.d', 'ia.a']],
  ], 'Design leadership, enterprise software, design systems'],
];

const HEADINGS = {
  A: ['PROFILE', 'EXPERIENCE', 'SKILLS'],
  B: ['Summary', 'Work Experience', 'Tools'],
  C: ['About me', 'Professional Experience', 'Skills'],
  D: ['Profile', 'Career history', 'Skills'],
  E: ['Summary', 'Experience', 'Skills'],
};

function pick(code, salt) {
  if (code.startsWith('!')) return code.slice(1);
  if (code.startsWith('x:')) return EXTRA[code.slice(2)];
  const list = BANK[code];
  if (!list) throw new Error(`Unknown demo code ${code}`);
  return list[salt % list.length];
}

function renderRole(fmt, [title, org, start, end, items], idx, ri) {
  const stmts = items.map((code, k) => pick(code, idx + ri * 3 + k));
  const endTxt = end || 'Present';
  switch (fmt) {
    case 'A':
      return `${title} — ${org}\n${start} – ${endTxt}\n${stmts.map((s) => `• ${s}`).join('\n')}`;
    case 'B':
      return `${title} | ${org} | ${start} - ${endTxt}\n${stmts.map((s) => `- ${s}`).join('\n')}`;
    case 'C':
      return `${org}\n${title}, ${start} – ${endTxt}\n${stmts.map((s) => `* ${s}`).join('\n')}`;
    default:
      return `${title} at ${org} (${start}–${endTxt})\n${stmts.join(' ')}`;
  }
}

export function demoCvText(spec, idx) {
  const [name, fmt, summary, roles, skills] = spec;
  const [hSum, hExp, hSkills] = HEADINGS[fmt];
  const sum = summary.map((c, k) => pick(c, idx + k)).join(' ');
  const parts = [name, '', hSum, sum, ''];
  if (roles.length) {
    parts.push(hExp);
    roles.forEach((r, ri) => parts.push(renderRole(fmt, r, idx, ri), ''));
  }
  parts.push(hSkills, skills, '', 'Education', idx % 3 === 0 ? 'MA Interaction Design' : idx % 3 === 1 ? 'BA Graphic Design' : 'BSc Cognitive Science');
  return parts.join('\n');
}

export const DEMO_CANDIDATES = SPECS.map((spec, idx) => ({
  id: `D${String(idx + 1).padStart(2, '0')}`,
  label: spec[0],
  fileName: `demo-${String(idx + 1).padStart(2, '0')}-${spec[0].toLowerCase().replace(/[^a-z]+/g, '-')}.txt`,
  fileType: 'txt',
  text: demoCvText(spec, idx),
}));
