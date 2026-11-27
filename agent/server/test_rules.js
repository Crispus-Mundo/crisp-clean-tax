// Tax Rules Library (v1.4): seed, prompt, weekly IRS check with quote verification, auto-apply + alert, pending/approve/undo.
const {world} = require('./harness');
const pass = [], fail = []; const check = (n, c, x) => (c ? pass : fail).push(n + (c ? '' : ' >> ' + JSON.stringify(x).slice(0, 300)));
const w = world(); const g = w.g;
const sent = []; let page = '<html><body><p>For tax year 2027, the standard deduction for heads of households is $24,800.</p><p>Old text.</p></body></html>';
g.Utilities.computeDigest = (a, s) => Array.from(require('crypto').createHash('sha256').update(s).digest());
g.Utilities.DigestAlgorithm = {SHA_256: 1};
g.UrlFetchApp = {fetch: url => ({getResponseCode: () => 200, getContentText: () => /irs\.gov/.test(url) ? page : '<p>Michigan says the 2027 widget limit is 999.</p>'})};
g.GmailApp.sendEmail = (to, subj, body, o) => sent.push({to, subj, html: o.htmlBody});
g.Session = {getEffectiveUser: () => ({getEmail: () => 'crispcleaninc@gmail.com'})};
g.ScriptApp = {getProjectTriggers: () => [], deleteTrigger() {}, newTrigger: () => ({timeBased: () => ({onWeekDay: () => ({atHour: () => ({create() {}})})})}), WeekDay: {MONDAY: 1}};
g.mthIsOwner_ = ctx => ctx.name === 'Ciarne';

// seed + prompt
const r26 = g.mtrForYear_(2026);
check('seeded 2026 HOH standard deduction 24,150', r26['std_deduction.hoh'] && r26['std_deduction.hoh'].value === '24150', r26);
check('seeded 2023 EIC max for 2 children 6,604', g.mtrForYear_(2023)['eic.max.2'].value === '6604');
check('seed is not duplicated on second call', (g.mtrForYear_(2026), w.sheets.TAX_RULES.length) === 1 + 4 * 11);

// weekly check: AI returns one real figure (quote on page), one invented (quote not on page)
const replies = [];
g.agentClaude_ = (sys, content) => { const j = JSON.parse(content); replies.push(j.PAGE_URL);
  if (/michigan/i.test(j.PAGE) ) return JSON.stringify({changes: [{key: 'mi.widget_limit', taxYear: 2027, value: '999', quote: 'Michigan says the 2027 widget limit is 999.'}]});
  return JSON.stringify({changes: [
    {key: 'std_deduction.hoh', taxYear: 2027, label: 'HOH', value: '$24,800', quote: 'For tax year 2027, the standard deduction for heads of households is $24,800.'},
    {key: 'eic.max.3', taxYear: 2027, value: '9999', quote: 'The 2027 EIC maximum is $9,999.'}]}); };
w.call({action: 'rules', token: 'TOK-OWN'});   // ensure sheets
const res = g.mtrCheckAll_('test');
const r27 = g.mtrForYear_(2027);
check('IRS figure with a real quote applied automatically', r27['std_deduction.hoh'] && r27['std_deduction.hoh'].value === '24800', r27);
check('invented figure (quote not on page) ignored', !r27['eic.max.3'], r27);
check('alert email sent after the fact with link', sent.length === 1 && /24800/.test(sent[0].html) && /crispus-mundo\.github\.io/.test(sent[0].html), sent);
check('each source checked once', replies.length === 4, replies);
const res2 = g.mtrCheckAll_('test');
check('unchanged pages are skipped (no AI call)', replies.length === 4 && res2.changes.length === 0, res2.notes);

// IRS change to an existing value supersedes the old one
page = '<p>For tax year 2026, the standard deduction for heads of households is $24,500 (corrected).</p>';
g.agentClaude_ = () => JSON.stringify({changes: [{key: 'std_deduction.hoh', taxYear: 2026, value: '24500', quote: 'For tax year 2026, the standard deduction for heads of households is $24,500 (corrected).'}]});
g.mtrCheckAll_('test');
check('changed IRS value replaces old, old kept as SUPERSEDED', g.mtrForYear_(2026)['std_deduction.hoh'].value === '24500' && w.sheets.TAX_RULES.some(r => r[1] === 'std_deduction.hoh' && r[2] === 2026 && r[5] === 'SUPERSEDED'));

// non-IRS source -> PENDING
g.mtrAppend_(g.MTR.SRC_SHEET, g.MTR.SRC_HEADERS, {url: 'https://www.michigan.gov/treasury/x', topic: 'MI'});
g.agentClaude_ = () => JSON.stringify({changes: [{key: 'mi.widget_limit', taxYear: 2027, value: '999', quote: 'Michigan says the 2027 widget limit is 999.'}]});
g.mtrCheckAll_('test');
let v = w.call({action: 'rules', token: 'TOK-OWN'});
check('non-IRS change waits as PENDING', v.pending.some(p => p.key === 'mi.widget_limit') && !g.mtrForYear_(2027)['mi.widget_limit'], v.pending);
check('non-owner cannot approve', /owner/.test(w.call({action: 'ruleDecide', token: 'TOK-EMP', id: v.pending[0].id, what: 'approve'}).error));
v = w.call({action: 'ruleDecide', token: 'TOK-OWN', id: v.pending[0].id, what: 'approve'});
check('owner approves -> ACTIVE', g.mtrForYear_(2027)['mi.widget_limit'].value === '999');
const hoh = v.active.find(a => a.key === 'std_deduction.hoh' && a.taxYear === 2026);
v = w.call({action: 'ruleDecide', token: 'TOK-OWN', id: hoh.id, what: 'undo'});
check('undo brings back the previous value', g.mtrForYear_(2026)['std_deduction.hoh'].value === '24150');
check('change log kept', v.changes.length >= 4, v.changes.length);

// draft agent sees the rules for the return year
const w2 = world({replies: [{action: 'wait'}]});
w2.g.mthIsOwner_ = () => true;
w2.tables.RETURNS.forEach(r => { r.consentStatus = 'GRANTED'; });
w2.call({action: 'mode', token: 'TOK-OWN', returnId: 'R2', mode: 'DRAFT', residency: 'clear'});
const run = w2.call({action: 'start', token: 'TOK-OWN', returnId: 'R2', mode: 'DRAFT'}).runId;
w2.call({action: 'step', token: 'TOK-OWN', runId: run, observation: {url: 'https://www.mytaxoffice.com/x', elements: []}});
const sentPrompt = w2.claudeCalls.length ? JSON.parse(w2.claudeCalls[w2.claudeCalls.length - 1]) : {};
check('draft prompt carries TAX_RULES for the return year', sentPrompt.TAX_RULES && Object.keys(sentPrompt.TAX_RULES).length >= 10, Object.keys(sentPrompt));
check('install creates the weekly trigger', /weekly IRS check installed/.test(g.mtrInstall()));

console.log('PASS', pass.length, '\n ' + pass.join('\n ')); console.log('FAIL', fail.length, '\n ' + fail.join('\n '));
process.exit(fail.length ? 1 : 0);
