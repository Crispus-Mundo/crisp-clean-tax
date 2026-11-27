// Stand-in Tax Platform for tests: runs MundoTaxAgent.gs with fake versions of the Tax Platform's own functions.
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'MundoTaxAgent.gs'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'MundoTaxAgentDraft.gs'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'MundoTaxAgentHub.gs'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'MundoTaxAgentRules.gs'), 'utf8');
function world(opts = {}) {
  const tables = {
    RETURNS: [{id: 'R1', clientId: 'C1', taxYear: 2025, returnType: '1040', stage: 'REVIEW', reviewStatus: 'SIGNED_OFF', consentStatus: 'GRANTED'},
              {id: 'R2', clientId: 'C2', taxYear: 2025, returnType: '1040', stage: 'PREP', reviewStatus: '', consentStatus: 'GRANTED'},
              {id: 'R3', clientId: 'C9', taxYear: 2025, returnType: '1040', stage: 'REVIEW', reviewStatus: 'SIGNED_OFF'}],
    CLIENTS: [{id: 'C1', displayName: 'Jordan A Taylor'}, {id: 'C2', displayName: 'Pat Example'}, {id: 'C9', displayName: 'Other Preparer Client'}],
    ENTRIES: [
      {returnId: 'R1', form: '1040', line: '1a', lineLabel: 'Wages', sourceField: 'W-2 box 1', sourceValue: '52341.12', proposedValue: 52341.12, sourceDocumentId: 'DOC111111', preparerStatus: 'APPROVED'},
      {returnId: 'R1', form: '1040', line: '25a', lineLabel: 'Federal withholding', sourceField: 'W-2 box 2', sourceValue: '6100.00', proposedValue: 6100, sourceDocumentId: 'DOC111111', preparerStatus: 'APPROVED'},
      {returnId: 'R1', form: 'W2', line: 'b', lineLabel: 'Employer EIN', sourceField: 'W-2 box b EIN', sourceValue: '**-***4567', proposedValue: '', sourceDocumentId: 'DOC111111', preparerStatus: 'APPROVED'},
      {returnId: 'R1', form: '1040', line: '2b', lineLabel: 'Taxable interest', sourceField: '1099-INT box 1', sourceValue: '41.22', proposedValue: 41.22, sourceDocumentId: 'DOC222222', preparerStatus: 'APPROVED'},
      {returnId: 'R1', form: '1040', line: '3a', lineLabel: 'Not approved line', sourceField: 'W-2 box 3', sourceValue: '777', proposedValue: 777, sourceDocumentId: 'DOC111111', preparerStatus: 'PROPOSED'},
    ],
  };
  const reads = {n: 0}; const sheets = {}, props = {}, events = [], claudeCalls = [];
  const sheetObj = name => {
    const data = sheets[name];
    return {
      getRange: (r, c, nr, nc) => ({ setValues: v => { v.forEach((row, i) => { data[r - 1 + i] = row.slice(); }); return { setFontWeight() {} }; } }),
      setFrozenRows() {}, getLastColumn: () => (data[0] || []).length, appendRow: row => data.push(row.slice()), getDataRange: () => ({ getValues: () => data.map(r => r.slice()) }),
    };
  };
  const replies = (opts.replies || []).slice();
  // Google services used by Draft prep outputs (records what was made; nothing is sent)
  const made = {docs: [], drafts: [], sheets: [], moved: [], list: [['Priority', 'Client', 'Where found', 'Open work', 'Next step', 'Owner'], ['1', 'Jordan A Taylor', 'x', 'x', 'x', 'Cyars']]};
  const docObj = title => { const d = {id: 'DOC' + made.docs.length, title, text: []}; made.docs.push(d);
    const txt = () => ({setFontSize() { return this; }, setForegroundColor() { return this; }, setBold() { return this; }, setItalic() { return this; }});
    const para = t => { d.text.push(t); return {setHeading() { return this; }, editAsText: txt, setGlyphType() { return this; }}; };
    const cellRow = {getNumCells: () => 1, getCell: () => ({setBackgroundColor() { return this; }, editAsText: txt})};
    return {getId: () => d.id, addHeader: () => ({appendParagraph: para}), addFooter: () => ({appendParagraph: para}), saveAndClose() {},
      getBody: () => ({appendParagraph: para, appendListItem: para, appendTable: rows => { d.text.push(JSON.stringify(rows)); return {setBorderColor() {}, getRow: () => cellRow}; }})}; };
  if (!opts.noGoogle) Object.assign(opts, {});
  const google = opts.googleDenied ? {
    DocumentApp: {create: () => { throw new Error('You do not have permission to call DocumentApp.create'); }},
  } : {};
  const ctxFor = t => t === 'TOK-OWN' ? {name: 'Ciarne', email: 'c@x', tier: 'EMPLOYEE', scope: 'all', perms: ['logins'], allowed: []} : t === 'TOK-EMP' ? {name: 'Cyars', email: 'cyars@x', tier: 'OWNER', scope: 'mine', allowed: ['C1', 'C2']}
    : t === 'TOK-INT' ? {name: 'Issa', email: 'issa@x', tier: 'INTERN', scope: 'mine', allowed: ['C1']} : null;
  const g = {
    STAFF_CTX_: null, console,
    staffLogin: (email, pin) => { if (pin !== '2468') throw new Error('Wrong email or PIN.'); return {token: 'TOK-EMP', user: {name: 'Cyars', email, tierLabel: 'Employee', allClients: false}}; },
    staffLogout: () => {},
    staffSession_: t => { const c = ctxFor(t); if (!c) throw new Error('STAFF_SESSION_EXPIRED: Please sign in.'); return c; },
    staffTaxClientInScope_: (ctx, cid) => ctx.scope === 'all' || ctx.allowed.includes(cid),
    rows_: n => { reads.n++; reads[n] = (reads[n] || 0) + 1; return tables[n].map(r => ({...r})); },
    staff: [{Id: 'st-issa', Name: 'Issa Karali (intern)', Scope: 'jones,donley', Active: 'Y'}, {Id: 'st-own', Name: 'Ciarne', Scope: 'all', Active: 'Y'}],
    links: [{taxClientId: 'C2', portalClientId: 'example-pat', status: 'ACTIVE'}],
    clientLog: [], consents: [],
    append_: (n, o) => true,
    evalWrites: 0,
    portalRows_: n => n === 'Staff' ? g.staff.map(x => ({...x})) : [],
    portalUpdate_: (n, id, patch) => { const r = g.staff.find(x => x.Id === id); Object.assign(r, patch); return true; },
    portalLinkFor_: cid => g.links.find(l => l.taxClientId === cid) || null,
    portalClientLog_: (pid, actor, action, detail) => { g.clientLog.push({pid, actor, action, detail}); return {}; },
    grantConsent: d => { g.consents.push(d); tables.RETURNS.find(r => r.id === d.returnId).consentStatus = 'GRANTED'; return {id: 'CON1'}; },
    find_: (n, k, v) => tables[n].find(r => r[k] === v),
    evaluateHandoff: id => { g.evalWrites++; const b = []; const r = tables.RETURNS.find(x => x.id === id);
      if (r.consentStatus !== 'GRANTED') b.push('CONSENT_NOT_GRANTED'); if (opts.redFlag && id === 'R1') b.push('OPEN_RED_FLAGS');
      return {allowed: !b.length, blockers: b}; },
    andrewRows_: () => [],
    cgRedact_: s => ({text: String(s).replace(/\b\d{3}-\d{2}-\d{4}\b/g, '***-**-****'), count: 0}),
    cgAiPaused_: () => !!opts.aiPaused,
    agentClaude_: (system, content) => { claudeCalls.push(content); const r = replies.shift(); return typeof r === 'function' ? r(JSON.parse(content)) : JSON.stringify(r || {action: 'wait'}); },
    securityEvent_: (type, status, sev, d) => events.push({type, status, d: JSON.stringify(d)}),
    db_: () => ({ getSheetByName: n => sheets[n] ? sheetObj(n) : null, insertSheet: n => { sheets[n] = []; return sheetObj(n); } }),
    LockService: {getScriptLock: () => ({waitLock() {}, releaseLock() {}})},
    Utilities: {getUuid: () => 'u' + Math.random().toString(16).slice(2) + '-x', formatDate: d => d.toISOString(),
      base64Decode: b => Array.from(Buffer.from(b, 'base64')), newBlob: (bytes, type, name) => ({bytes, type, name, getDataAsString: () => Buffer.from(bytes).toString('latin1')})},
    PropertiesService: {getScriptProperties: () => ({getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; }})},
    DocumentApp: google.DocumentApp || {create: docObj, ParagraphHeading: {}, GlyphType: {}},
    DriveApp: {getFileById: id => ({moveTo: f => made.moved.push(id)}), getFolderById: id => ({id, getName: () => 'F' + id, getUrl: () => 'https://drive/' + id,
      createFile: blob => { made.pdfs = (made.pdfs || []).concat([{folder: id, name: blob.name, n: blob.bytes.length}]); return {getUrl: () => 'https://drive/pdf/' + made.pdfs.length, setDescription() {}}; },
      getFiles: () => { const a = [{getName: () => '2025 IRS Wage & Income transcript.pdf', getUrl: () => 'u1', getLastUpdated: () => new Date()}]; return {hasNext: () => a.length > 0, next: () => a.shift()}; },
      searchFolders: () => { let n = 1; return {hasNext: () => n-- > 0, next: () => ({getName: () => 'EXAMPLE, PAT', getUrl: () => 'fu', getFiles: () => { const a = [{getName: () => '2025 IRS Wage & Income transcript.pdf', getUrl: () => 'u1', getLastUpdated: () => new Date()}]; return {hasNext: () => a.length > 0, next: () => a.shift()}; }})}; },
      searchFiles: () => ({hasNext: () => false})})},
    GmailApp: {createDraft: (to, subj, body, o) => { made.drafts.push({to, subj, body, html: o.htmlBody}); return {getMessage: () => ({getId: () => 'M' + made.drafts.length})}; },
      search: () => [{getFirstMessageSubject: () => 'IRS letter CP2000', getLastMessageDate: () => new Date(), getPermalink: () => 'gl'}]},
    SpreadsheetApp: {create: title => { const sh = {title, rows: null}; made.sheets.push(sh);
        return {getId: () => 'SS' + made.sheets.length, getUrl: () => 'https://sheet/' + made.sheets.length, getSheets: () => [{getRange: () => ({setValues: v => { sh.rows = v; }})}]}; },
      openById: () => ({getSheets: () => [{getDataRange: () => ({getValues: () => made.list.map(r => r.slice())}),
        getRange: (r, c) => ({setValue: v => { (made.list[r - 1] = made.list[r - 1] || [])[c - 1] = v; return {setFontWeight() {}}; }})}]})},
    ContentService: {MimeType: {JSON: 'json'}, createTextOutput: s => ({setMimeType: () => ({body: s})})},
  };
  vm.createContext(g); vm.runInContext(src, g);
  const call = body => JSON.parse(g.doPost({postData: {contents: JSON.stringify(body)}}).body);
  return {g, call, events, claudeCalls, sheets, made, tables, reads};
}

module.exports = {world};
