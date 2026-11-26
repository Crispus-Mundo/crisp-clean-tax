// v1.2 tests: one read per sheet per request, home screen, practice clients, assign to team, consent, portal live status.
// Run: node agent/server/test_hub.js
const {world} = require('./harness');
const pass = [], fail = [];
const check = (n, c, x) => (c ? pass : fail).push(n + (c ? '' : '  >> ' + JSON.stringify(x).slice(0, 400)));

let w = world();
w.tables.CLIENTS.push({id: 'C3', displayName: 'Cat Linsey'});
w.tables.RETURNS.push({id: 'R4', clientId: 'C3', taxYear: 2025, returnType: '1040', reviewStatus: '', consentStatus: 'GRANTED'});
w.tables.RETURNS.find(r => r.id === 'R2').consentStatus = 'PENDING';
w.tables.FLAGS = []; w.tables.DUE_DILIGENCE = []; w.reads.n = 0; w.reads.RETURNS = 0; w.reads.ENTRIES = 0; w.g.evalWrites = 0;
const h = w.call({action: 'home', token: 'TOK-OWN'});
check('home uses read-only checks (no handoff writes)', w.g.evalWrites === 0, w.g.evalWrites);
check('home loads in one call', h.ok && h.returns.length === 4 && Array.isArray(h.runs), h);
check('each sheet read once per request (memo)', w.reads.RETURNS === 1 && w.reads.ENTRIES === 1, w.reads);
check('a write to one sheet keeps other sheets remembered', (() => { const restore = w.g.mthMemoOn_(); w.reads.RETURNS = 0; w.g.rows_('RETURNS');
  w.g.append_('AUDIT', {}); w.g.rows_('RETURNS'); restore(); return w.reads.RETURNS === 1; })(), w.reads);
check('real evaluateHandoff restored after home', (() => { const n = w.g.evalWrites; w.g.evaluateHandoff('R1'); return w.g.evalWrites === n + 1; })());
check('memo removed after request', (() => { w.reads.RETURNS = 0; w.g.rows_('RETURNS'); w.g.rows_('RETURNS'); return w.reads.RETURNS === 2; })(), w.reads);
check('owner flagged + team listed (not the all-clients login)', h.me.owner && h.team.length === 1 && h.team[0].id === 'st-issa', h.me);
check('TEST/fictional name -> practice automatically', h.returns.find(r => r.client === 'Other Preparer Client').practice === false && h.returns.find(r => r.returnId === 'R1').practice === false, h.returns.map(r => [r.client, r.practice]));
check('plain next step for missing consent', /consent/i.test(h.returns.find(r => r.returnId === 'R2').next), h.returns.find(r => r.returnId === 'R2'));
check('owner sees assigned = owner (all clients)', h.returns.find(r => r.returnId === 'R2').assigned.some(a => a.all));
// practice marking
check('mark Cat Linsey as practice', w.call({action: 'practice', token: 'TOK-OWN', clientId: 'C3', on: true}).practice === true);
check('practice shows on home', w.call({action: 'home', token: 'TOK-OWN'}).returns.find(r => r.returnId === 'R4').practice);
check('non-owner cannot mark practice', /owner/.test(w.call({action: 'practice', token: 'TOK-EMP', clientId: 'C3', on: true}).error));
// assign
const as = w.call({action: 'assign', token: 'TOK-OWN', clientId: 'C2', staffId: 'st-issa', on: true});
check('assign client to Issa (adds portal id to his scope)', as.ok && w.g.staff[0].Scope === 'jones,donley,example-pat', w.g.staff[0]);
check('home shows Issa assigned', w.call({action: 'home', token: 'TOK-OWN'}).returns.find(r => r.returnId === 'R2').assigned.some(a => a.id === 'st-issa'));
w.call({action: 'assign', token: 'TOK-OWN', clientId: 'C2', staffId: 'st-issa', on: false});
check('unassign keeps his other clients', w.g.staff[0].Scope === 'jones,donley', w.g.staff[0]);
check('unlinked client cannot be assigned (plain reason)', /not linked/.test(w.call({action: 'assign', token: 'TOK-OWN', clientId: 'C1', staffId: 'st-issa', on: true}).error));
check('cannot narrow an all-clients login', /every client/.test(w.call({action: 'assign', token: 'TOK-OWN', clientId: 'C2', staffId: 'st-own', on: true}).error));
check('non-owner cannot assign', /owner/.test(w.call({action: 'assign', token: 'TOK-EMP', clientId: 'C2', staffId: 'st-issa', on: true}).error));
// consent
check('consent needs a note', /how the client/.test(w.call({action: 'consent', token: 'TOK-OWN', returnId: 'R2', how: ''}).error));
const cs = w.call({action: 'consent', token: 'TOK-OWN', returnId: 'R2', how: 'Client consented to Cyars; portal terms + e-sign Oct 27'});
check('consent recorded via grantConsent with note + who', cs.ok && w.g.consents[0].consentType === 'AI_PROCESSING' && /Recorded by Ciarne/.test(w.g.consents[0].purpose), w.g.consents);
check('intern cannot record consent', /Interns/.test(w.call({action: 'consent', token: 'TOK-INT', returnId: 'R1', how: 'xxxxxx'}).error));
// portal live status
w.call({action: 'mode', token: 'TOK-OWN', returnId: 'R2', mode: 'DRAFT'});
w.g.agentClaude_ = () => JSON.stringify({action: 'finished', message: 'done'});
const st = w.call({action: 'start', token: 'TOK-OWN', returnId: 'R2'});
check('portal: "in preparation" logged on start', w.g.clientLog.some(l => l.pid === 'example-pat' && /in preparation/.test(l.action)), w.g.clientLog);
w.call({action: 'step', token: 'TOK-OWN', runId: st.runId, observation: {url: 'https://www.mytaxoffice.com/x', text: 'Total Income 1,234.00', elements: []}});
const done = w.g.clientLog.find(l => /ready for preparer review/.test(l.action));
check('portal: "ready for preparer review" logged on finish', !!done, w.g.clientLog);
check('portal messages are client-safe (no figures/flags)', w.g.clientLog.every(l => !/\d,\d{3}|flag|x,x99|8867/i.test(l.detail)), w.g.clientLog);
check('no portal log for unlinked client', (() => { const n = w.g.clientLog.length; w.call({action: 'start', token: 'TOK-OWN', returnId: 'R1'}); return w.g.clientLog.length === n; })());

// v1.3: the actual return copy (SuccessTax PDF) is the file in the folder
{
  const w5 = world(); w5.call({action: 'mode', token: 'TOK-OWN', returnId: 'R2', mode: 'DRAFT'});
  w5.tables.RETURNS.find(r => r.id === 'R2').consentStatus = 'GRANTED';
  w5.g.agentClaude_ = () => JSON.stringify({action: 'finished', message: 'done'});
  const st5 = w5.call({action: 'start', token: 'TOK-OWN', returnId: 'R2'});
  const fin = w5.call({action: 'step', token: 'TOK-OWN', runId: st5.runId, observation: {url: 'https://www.mytaxoffice.com/x', text: '', elements: []}});
  check('finish without PDF -> outputs say the return PDF is missing', fin.outputs.missing.length === 1 && !fin.outputs.returnPdf, fin.outputs);
  const wt = w5.made.sheets.find(x => /^WT Inbox/.test(x.title));
  check('Work Tracker first task = save the actual return PDF', /Save the actual return/.test(wt.rows[1][2]), wt.rows);
  check('draft doc says the summary is not the return', /NOT SAVED YET/.test(w5.made.docs[0].text.join(' ')));
  check('non-PDF refused', /not a PDF/.test(w5.call({action: 'returnPdf', token: 'TOK-OWN', returnId: 'R2', base64: Buffer.from('hello world').toString('base64')}).error));
  const pdf = Buffer.from('%PDF-1.7 fake return').toString('base64');
  const sv = w5.call({action: 'returnPdf', token: 'TOK-OWN', returnId: 'R2', runId: st5.runId, base64: pdf});
  check('PDF saved to FIRM INTERNAL with the standard name', sv.ok && w5.made.pdfs[0].folder === '1m1dO9C0GICa9EInCrBT0L4dD5Wt18OFo' && sv.name === 'UNFINISHED — Pat Example 2025 Return (SuccessTax draft).pdf', [sv, w5.made.pdfs]);
  check('run outputs now link the PDF', w5.call({action: 'run', token: 'TOK-OWN', runId: st5.runId}).run.outputs.returnPdf === sv.url);
  check('load + home show the PDF link', w5.call({action: 'load', token: 'TOK-OWN', returnId: 'R2'}).returnPdf === sv.url && w5.call({action: 'home', token: 'TOK-OWN'}).returns.find(r => r.returnId === 'R2').returnPdf === sv.url);
  w5.call({action: 'draftOutputs', token: 'TOK-OWN', runId: st5.runId});
  check('re-made outputs: no "missing", doc links the PDF', w5.call({action: 'run', token: 'TOK-OWN', runId: st5.runId}).run.outputs.missing.length === 0 && /RETURN COPY \(SuccessTax PDF\): https/.test(w5.made.docs[w5.made.docs.length - 1].text.join(' ')));
  check('intern cannot save return PDF', /Interns/.test(w5.call({action: 'returnPdf', token: 'TOK-INT', returnId: 'R1', base64: pdf}).error));
}

console.log('PASS', pass.length, '\n ' + pass.join('\n '));
console.log('FAIL', fail.length, '\n ' + fail.join('\n '));
process.exit(fail.length ? 1 : 0);
