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

// v1.3: 8867 carry-forward (owner setting) + preparer confirmation
{
  const w6 = world(); w6.call({action: 'mode', token: 'TOK-OWN', returnId: 'R2', mode: 'DRAFT'});
  w6.tables.RETURNS.find(r => r.id === 'R2').consentStatus = 'GRANTED';
  const els = [{ref: 'a', tag: 'a', label: 'Form 8867 Paid Preparer Due Diligence', href: '#'}, {ref: 'b', tag: 'input', type: 'checkbox', name: 'f8867_q1', label: 'Did you interview the taxpayer?'},
    {ref: 'c', tag: 'button', type: 'button', id: 'SaveSubmitButton', name: 'f8867_save', label: 'Save'}];
  const obs = {url: 'https://www.mytaxoffice.com/x', text: 'Form 8867', elements: els};
  const q = [{action: 'click', ref: 'a'}, {action: 'click', ref: 'a'}, {action: 'check', ref: 'b'}, {action: 'click', ref: 'c'}];
  w6.g.agentClaude_ = () => JSON.stringify(q.shift() || {action: 'wait'});
  const r1 = w6.call({action: 'start', token: 'TOK-OWN', returnId: 'R2'}).runId;
  check('carry off: opening 8867 refused', w6.call({action: 'step', token: 'TOK-OWN', runId: r1, observation: obs}).action === 'refused');
  check('non-owner cannot turn on 8867 carry', /owner/.test(w6.call({action: 'carry8867', token: 'TOK-EMP', returnId: 'R2', on: true}).error));
  check('owner turns on 8867 carry-forward', w6.call({action: 'carry8867', token: 'TOK-OWN', returnId: 'R2', on: true}).carry === true);
  check('carry on: may open the 8867 screen', w6.call({action: 'step', token: 'TOK-OWN', runId: r1, observation: obs}).action === 'click');
  check('carry on: still never changes an 8867 answer', w6.call({action: 'step', token: 'TOK-OWN', runId: r1, observation: obs}).action === 'refused');
  check('carry on: may Save the carried 8867 screen', w6.call({action: 'step', token: 'TOK-OWN', runId: r1, observation: obs}).action === 'click');
  const cf = w6.call({action: 'confirm8867', token: 'TOK-OWN', returnId: 'R2', note: 'Same household as 2024, client confirmed by phone'});
  check('preparer confirms 8867 (name + time recorded)', cf.ok && cf.confirmed.by === 'Ciarne' && w6.call({action: 'load', token: 'TOK-OWN', returnId: 'R2'}).f8867.confirmed.by === 'Ciarne');
  check('intern cannot confirm 8867', /Interns/.test(w6.call({action: 'confirm8867', token: 'TOK-INT', returnId: 'R1'}).error));
}

// v1.3.1: duplicate check by contents
{
  const w7 = world();
  w7.tables.CLIENTS.push({id: 'K1', displayName: 'Omar Akbar Khan', ein: '85-0613534'}, {id: 'K2', displayName: 'Omar Akbar Khan', ein: '85-0613534'});
  w7.tables.RETURNS.push({id: 'RA', clientId: 'K1', taxYear: 2025, returnType: '1120S', consentStatus: 'PENDING', createdAt: '2026-10-22'},
                         {id: 'RB', clientId: 'K2', taxYear: 2025, returnType: '1120S', consentStatus: 'PENDING', createdAt: '2026-10-23'});
  w7.tables.DOCUMENTS = []; w7.tables.FLAGS = []; w7.tables.DUE_DILIGENCE = [];
  w7.g.links.push({taxClientId: 'K1', portalClientId: 'akbarkhan', status: 'ACTIVE'}, {taxClientId: 'K2', portalClientId: 'akbarkhan', status: 'ACTIVE'});
  let h7 = w7.call({action: 'home', token: 'TOK-OWN'}).returns.find(r => r.returnId === 'RA');
  check('both empty, same client -> "Duplicate ... created twice"', h7.duplicate === 'same' && /created twice/.test(h7.dupNote) && h7.dupKeep === 'RA', h7);
  check('duplicate detail lists both returns', h7.dupDetail.length === 2 && /0 lines, 0 documents/.test(h7.dupDetail[0]), h7.dupDetail);
  w7.tables.ENTRIES.push({returnId: 'RB', form: '1120S', line: '1a', sourceValue: '23301', preparerStatus: 'PROPOSED'});
  h7 = w7.call({action: 'home', token: 'TOK-OWN'}).returns.find(r => r.returnId === 'RA');
  check('different contents -> "contents differ", keep the one with work', h7.duplicate === 'different' && /contents differ/.test(h7.dupNote) && h7.dupKeep === 'RB', h7);
  w7.tables.CLIENTS.find(c => c.id === 'K2').ein = '12-3456789';
  h7 = w7.call({action: 'home', token: 'TOK-OWN'}).returns.find(r => r.returnId === 'RA');
  check('different tax ID -> "Not a duplicate"', /Not a duplicate/.test(h7.dupNote), h7);
  check('tax ID never shown in the note', !/0613534|3456789/.test(JSON.stringify(h7)));
  check('review link uses the live address', /AKfycbwfNy.*\/exec\?view=review&ret=R2/.test(w7.call({action: 'load', token: 'TOK-OWN', returnId: 'R2'}).reviewUrl));
}

// v1.3.2: review & sign off inside the app
{
  const w8 = world();
  const g = w8.g, seen = [];
  const role = () => (g.STAFF_CTX_ || {}).role;
  const need = rs => { if (rs.indexOf(role()) === -1) throw new Error('Insufficient role.'); return g.STAFF_CTX_; };
  g.andrewCanReview_ = u => u.role === 'REVIEWER' || !!(u.staff && (u.perms || []).indexOf('review') > -1 && u.tier === 'EMPLOYEE');
  g.andrewGetReturn = id => { need(['ADMIN', 'PREPARER', 'REVIEWER']); return {ret: {taxYear: 2025, reviewStatus: 'PENDING'}, client: {displayName: 'Warren Mitchell'}, lines: [{id: 'E1', form: '1040', line: '1a', value: '100', review: 'NOT_REVIEWED'}], checklist: [{key: 'k1', label: 'Identity', state: ''}], handoffBlockers: [], gate: ['1 line(s) not ticked "reviewed"'], signoff: {state: 'NONE'}, me: {email: g.STAFF_CTX_.email, credOk: true}}; };
  g.andrewSetCheck = (id, k, st) => { need(['ADMIN', 'REVIEWER']); seen.push('chk:' + k + ':' + st); };
  g.andrewMarkLine = (id, e, st) => { need(['ADMIN', 'REVIEWER']); seen.push('mark:' + e + ':' + st); };
  g.seasonSignOff = id => { const u = need(['ADMIN', 'REVIEWER']); seen.push('sign:' + u.email); return {ok: true}; };
  g.audit_ = (a) => seen.push('audit:' + a);
  const sess0 = g.staffSession_; let rev = false;
  g.staffSession_ = t => Object.assign({}, sess0(t), {role: 'PREPARER', staff: true}, rev && t === 'TOK-OWN' ? {perms: ['logins', 'review']} : {});
  const own = w8.call({action: 'reviewGet', token: 'TOK-OWN', returnId: 'R2'});
  check('reviewGet works with the PIN login', own.ok && own.review.client === 'Warren Mitchell' && own.review.lines.length === 1, own);
  check('owner without review permission cannot tick lines', /not set up as a reviewer/.test(w8.call({action: 'reviewMark', token: 'TOK-OWN', returnId: 'R2', entryId: 'E1', status: 'REVIEWED'}).error));
  rev = true;
  check('reviewer login: canReview true', w8.call({action: 'reviewGet', token: 'TOK-OWN', returnId: 'R2'}).review.canReview === true);
  check('reviewer ticks a line', w8.call({action: 'reviewMark', token: 'TOK-OWN', returnId: 'R2', entryId: 'E1', status: 'REVIEWED'}).ok && seen.includes('mark:E1:REVIEWED'));
  check('reviewer ticks a checklist item', w8.call({action: 'reviewCheck', token: 'TOK-OWN', returnId: 'R2', itemKey: 'k1', state: 'DONE'}).ok && seen.includes('chk:k1:DONE'));
  check('sign-off runs through seasonSignOff with her email + audit', w8.call({action: 'reviewSign', token: 'TOK-OWN', returnId: 'R2'}).ok && seen.includes('sign:c@x') && seen.includes('audit:REVIEW_SIGNOFF_VIA_AGENT_APP'), seen);
  check('reviewer role does not leak after the call', g.STAFF_CTX_ === null);
  g.seasonSignOff = () => { need(['ADMIN', 'REVIEWER']); throw new Error('Cannot sign off: Credential: expired'); };
  check('sign-off gate refusal is passed through', /Credential/.test(w8.call({action: 'reviewSign', token: 'TOK-OWN', returnId: 'R2'}).error));
  check('intern cannot sign off', /not set up as a reviewer/.test(w8.call({action: 'reviewSign', token: 'TOK-INT', returnId: 'R1'}).error));
}

console.log('PASS', pass.length, '\n ' + pass.join('\n '));
console.log('FAIL', fail.length, '\n ' + fail.join('\n '));
process.exit(fail.length ? 1 : 0);
