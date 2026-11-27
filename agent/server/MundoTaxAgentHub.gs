/**
 * MundoTaxAgentHub.gs — Crispus Mundo Tax Agent v1.2 (Nov 26, 2026). Add-on file; install with
 * MundoTaxAgent.gs and MundoTaxAgentDraft.gs.
 *
 *  - SPEED: while one agent request runs, each Google Sheet is read once (rows_, staffRows_, portalRows_,
 *    andrewRows_ are remembered for that request only; any write clears the memory). One "home" call loads
 *    everything the app's first screen needs.
 *  - ORGANIZED LIST: returns grouped Ready / Needs something / Practice clients (TEST/fictional/sample names, or
 *    marked practice by the owner), with who each client is assigned to.
 *  - ASSIGN: the owner assigns a client to a team member (e.g. Issa). Uses the same per-login client list
 *    (Staff "Scope" in the Client Portal) that the Tax Platform and portal already use, so it applies everywhere.
 *  - CONSENT: the owner/preparer can record a client's AI-use consent through the Tax Platform's own grantConsent
 *    (CONSENTS row + RETURNS.consentStatus + audit), with a note saying how it was obtained.
 *  - PORTAL LIVE STATUS: agent milestones are written to the client's portal activity log (ClientLog) in plain,
 *    client-safe words — never figures, flags or internal review notes.
 */

var MTH = {
  READERS: ['rows_', 'staffRows_', 'portalRows_', 'andrewRows_'],
  WRITERS: ['append_', 'upsert_', 'staffAppend_', 'staffUpdate_', 'portalInsert_', 'portalUpdate_'],
  PRACTICE_NAME: /\b(test|fictional|sample|practice|demo)\b/i
};

/* ------------------------------------------------------------- speed: one read per sheet per request */

/** Turns on per-request read memory. Returns a function that puts the original readers back. */
function mthMemoOn_() {
  var G = (function () { return this; })() || globalThis;
  var saved = {}, cache = {};
  // a write clears only what was remembered for that same sheet (audit/log writes don't throw away everything)
  var clear = function (sheet) { for (var k in cache) { if (sheet === undefined || k.slice(k.indexOf(':') + 1) === String(sheet)) delete cache[k]; } };
  MTH.READERS.forEach(function (n) {
    if (typeof G[n] !== 'function') return;
    var orig = G[n]; saved[n] = orig;
    G[n] = function (name) {
      var k = n + ':' + name;
      if (!(k in cache)) cache[k] = orig.apply(this, arguments);
      var v = cache[k];
      return Array.isArray(v) ? v.map(function (o) { if (!o || typeof o !== 'object') return o; var c = {}; for (var p in o) c[p] = o[p]; return c; }) : v;
    };
  });
  MTH.WRITERS.forEach(function (n) {
    if (typeof G[n] !== 'function') return;
    var orig = G[n]; saved[n] = orig;
    G[n] = function (name) { clear(typeof name === 'string' ? name : undefined); var r = orig.apply(this, arguments); clear(typeof name === 'string' ? name : undefined); return r; };
  });
  return function () { for (var n in saved) G[n] = saved[n]; };
}

/* ------------------------------------------------------------- who is signed in */

function mthIsOwner_(ctx) {
  var perms = ctx.perms || [];
  return ctx.scope === 'all' && (perms.indexOf('logins') >= 0 || String(ctx.tier).toUpperCase() === 'OWNER');
}
function mthRequireOwner_(ctx) { if (!mthIsOwner_(ctx)) throw new Error('Only the firm owner can do that.'); }

/* ------------------------------------------------------------- organized list */

function mthLink_(clientId) { try { return portalLinkFor_(clientId); } catch (e) { return null; } }

function mthPractice_(clientId, name) {
  var p = String(PropertiesService.getScriptProperties().getProperty('MTA_PRACTICE_' + clientId) || '');
  if (p === 'Y') return true;
  if (p === 'N') return false;
  return MTH.PRACTICE_NAME.test(String(name || ''));
}

function mthTeam_() {
  var staff = []; try { staff = portalRows_('Staff'); } catch (e) { return []; }
  return staff.filter(function (s) { return s.Active !== 'N'; }).map(function (s) {
    var sc = String(s.Scope || 'all').trim();
    return { id: String(s.Id), name: String(s.Name || ''), all: !sc || sc === 'all', scope: (!sc || sc === 'all') ? [] : sc.split(',').map(function (x) { return x.trim(); }).filter(String) };
  });
}

/** Plain-words next step for a return card. */
function mthNext_(mode, ready, blockers) {
  if (ready) return mode === 'DRAFT' ? 'Ready: open SuccessTax, press Start in the CM panel. The agent drafts and you review.' : 'Ready: open SuccessTax, press Start in the CM panel.';
  var b = (blockers || []).join(' ');
  if (/7216|consent/i.test(b)) return 'Needs the client\'s AI-use consent on file.';
  if (/signed off/i.test(b) && mode !== 'DRAFT') return 'Not signed off yet: use Draft prep instead, or finish the review.';
  return 'Finish the items listed, then refresh.';
}

/** Read-only copy of evaluateHandoff's checks, for the list screen only (the real one also writes RETURNS.handoffStatus,
 *  which costs ~1-2 s per return). Start and every step still call the Tax Platform's real evaluateHandoff. */
function mthHandoffPreview_(returnId) {
  var ret = find_('RETURNS', 'id', returnId);
  if (!ret) throw new Error('Return not found.');
  var b = [];
  if (String(ret.consentStatus).toUpperCase() !== 'GRANTED') b.push('CONSENT_NOT_GRANTED');
  rows_('ENTRIES').filter(function (e) { return e.returnId === returnId; }).forEach(function (e) {
    if (String(e.taxTreatmentVerification).toUpperCase() !== 'VERIFIED') b.push('UNVERIFIED_ENTRY:' + e.id);
    if (String(e.preparerStatus).toUpperCase() !== 'APPROVED') b.push('PREPARER_APPROVAL_MISSING:' + e.id);
  });
  if (rows_('FLAGS').some(function (f) { return f.returnId === returnId && String(f.type).toUpperCase() === 'RED' && String(f.status).toUpperCase() === 'OPEN'; })) b.push('OPEN_RED_FLAGS');
  if (rows_('DUE_DILIGENCE').some(function (d) { return d.returnId === returnId && String(d.inconsistencyFound).toUpperCase() === 'TRUE' && String(d.inconsistencyResolved).toUpperCase() !== 'TRUE'; })) b.push('UNRESOLVED_DUE_DILIGENCE');
  return { allowed: b.length === 0, status: b.length ? 'BLOCKED' : 'READY', blockers: b };
}

function mthHome_(ctx) {
  var team = mthTeam_();
  var G = (function () { return this; })() || globalThis, realEval = G.evaluateHandoff;
  G.evaluateHandoff = mthHandoffPreview_;                 // list screen only — restored right below
  var list; try { list = mtaReturns_(ctx); } finally { G.evaluateHandoff = realEval; }
  var returns = list.map(function (r) {
    var ret = find_('RETURNS', 'id', r.returnId) || {};
    var link = mthLink_(ret.clientId);
    var pid = link ? String(link.portalClientId) : '';
    r.clientId = ret.clientId;
    r.portalClientId = pid;
    r.practice = mthPractice_(ret.clientId, r.client);
    r.consent = String(ret.consentStatus || '').toUpperCase() || 'NONE';
    r.assigned = team.filter(function (t) { return t.all || (pid && t.scope.indexOf(pid) >= 0); }).map(function (t) { return { id: t.id, name: t.name, all: t.all }; });
    r.next = mthNext_(r.mode, r.ready, r.blockers);
    r.returnPdf = mthReturnPdfUrl_(r.returnId);
    return r;
  });
  var groups = {};
  returns.forEach(function (r) { var k = String(r.client).toLowerCase() + '|' + r.taxYear + '|' + r.returnType; (groups[k] = groups[k] || []).push(r); });
  Object.keys(groups).forEach(function (k) {
    var g = groups[k]; if (g.length < 2) return;
    var info = mthDupCheck_(g.map(function (r) { return r.returnId; }));
    g.forEach(function (r) { r.duplicate = info.same ? 'same' : 'different'; r.dupNote = info.note; r.dupDetail = info.detail; r.dupKeep = info.keep; });
  });
  var owner = mthIsOwner_(ctx);
  return { ok: true, version: MTA.VERSION, at: new Date().toISOString(),
    me: { name: ctx.name, owner: owner, intern: String(ctx.tier).toUpperCase() === 'INTERN' },
    returns: returns, runs: mtaRuns_(ctx),
    team: owner ? team.filter(function (t) { return !t.all; }).map(function (t) { return { id: t.id, name: t.name }; }) : [] };
}

/* ------------------------------------------------------------- owner actions */

function mthSetPractice_(ctx, clientId, on) {
  mthRequireOwner_(ctx);
  if (!find_('CLIENTS', 'id', clientId)) throw new Error('Client not found.');
  PropertiesService.getScriptProperties().setProperty('MTA_PRACTICE_' + clientId, on ? 'Y' : 'N');
  securityEvent_('MUNDO_AGENT_PRACTICE', 'SUCCESS', 'LOW', { details: { clientId: clientId, practice: !!on } });
  return { ok: true, practice: !!on };
}

/** Assign / unassign a client to a team member (adds/removes the client's portal ID in that login's Scope). */
function mthAssign_(ctx, clientId, staffId, on) {
  mthRequireOwner_(ctx);
  var link = mthLink_(clientId);
  if (!link) throw new Error('This client is not linked to a client portal file yet, so it cannot be assigned. Link it in the portal first.');
  var pid = String(link.portalClientId);
  var st = portalRows_('Staff').filter(function (s) { return String(s.Id) === String(staffId); })[0];
  if (!st) throw new Error('Team member not found.');
  var sc = String(st.Scope || 'all').trim();
  if (!sc || sc === 'all') throw new Error(st.Name + ' already sees every client.');
  var list = sc.split(',').map(function (x) { return x.trim(); }).filter(String);
  var has = list.indexOf(pid) >= 0;
  if (on && !has) list.push(pid);
  if (!on && has) list = list.filter(function (x) { return x !== pid; });
  portalUpdate_('Staff', st.Id, { Scope: list.join(',') });
  securityEvent_('MUNDO_AGENT_ASSIGN', 'SUCCESS', 'MEDIUM', { details: { clientId: clientId, staffId: staffId, assigned: !!on } });
  return { ok: true, assigned: !!on, staff: st.Name };
}

/** Record the client's AI-use consent through the Tax Platform's own grantConsent (keeps CONSENTS + audit trail). */
function mthConsent_(ctx, returnId, how) {
  mtaCanRun_(ctx);
  var ret = find_('RETURNS', 'id', returnId);
  if (!ret || !staffTaxClientInScope_(ctx, ret.clientId)) throw new Error('That client is not assigned to you.');
  var note = String(how || '').replace(/[<>]/g, '').trim().slice(0, 300);
  if (note.length < 5) throw new Error('Say how the client gave consent (for the record).');
  var c = grantConsent({ clientId: ret.clientId, returnId: returnId, consentType: 'AI_PROCESSING', recipient: 'Crispus Mundo Tax Agent',
    purpose: 'IRC 7216 AI-assisted preparation. Recorded by ' + ctx.name + ' via Tax Agent: ' + note });
  securityEvent_('MUNDO_AGENT_CONSENT_RECORDED', 'SUCCESS', 'MEDIUM', { returnId: returnId, details: { consentId: c && c.id } });
  return { ok: true, consentId: c && c.id };
}

/* ------------------------------------------------------------- live status to the client portal */

/** Client-safe milestone in the client's portal activity log. Never figures, flags or review notes. */
function mthPortalStatus_(clientId, action, detail) {
  try {
    var link = mthLink_(clientId);
    if (!link || typeof portalClientLog_ !== 'function') return false;
    return !!portalClientLog_(link.portalClientId, 'Crispus Mundo Tax', action, detail, '');
  } catch (e) { return false; }
}

function mthAfterAction_(a, b, out) {
  if (!out || !out.ok) return;
  try {
    if (a === 'start') {
      var ret = find_('RETURNS', 'id', String(b.returnId || ''));
      if (ret) mthPortalStatus_(ret.clientId, 'Return in preparation', 'Your ' + ret.taxYear + ' return is being prepared. Your preparer will review it before anything is filed.');
    }
    if (a === 'step' && (out.status === 'DRAFT_READY' || out.status === 'READY_FOR_REVIEW')) {
      var run = mtaRun_(String(b.runId || ''));
      var r2 = find_('RETURNS', 'id', run.returnId);
      mthPortalStatus_(run.clientId, 'Return ready for preparer review', 'Your ' + (r2 ? r2.taxYear : '') + ' return has been prepared and is now with your preparer for review. ' +
        'Nothing has been filed. If we need anything from you, you will get a message.');
    }
  } catch (e) {}
}


/* ------------------------------------------------------------- v1.3: the actual return copy (SuccessTax PDF) */
/* Rule (Nov 26, 2026): for every return worked, the file in the folder is the ACTUAL SuccessTax return PDF
 * ("UNFINISHED — <Client> <Year> Return (SuccessTax draft).pdf", FIRM INTERNAL). The summary doc is extra, never a stand-in.
 * A draft is not finished until this PDF is saved. */

function mthPdfName_(client, year, final) {
  return (final ? '' : 'UNFINISHED — ') + client + ' ' + year + ' Return (SuccessTax ' + (final ? 'final' : 'draft') + ').pdf';
}

/** Save the SuccessTax View/Print PDF (sent by the CM extension or uploaded in the app) to FIRM INTERNAL. */
function mthReturnPdf_(ctx, b) {
  mtaCanRun_(ctx);
  var ret = find_('RETURNS', 'id', String(b.returnId || ''));
  if (!ret || !staffTaxClientInScope_(ctx, ret.clientId)) throw new Error('That client is not assigned to you.');
  var data = String(b.base64 || '').replace(/^data:[^,]*,/, '');
  if (!data) throw new Error('No PDF was received.');
  if (data.length > 34000000) throw new Error('That PDF is too large (over 25 MB).');
  var bytes = Utilities.base64Decode(data);
  var head = Utilities.newBlob(bytes.slice(0, 5)).getDataAsString();
  if (head !== '%PDF-') throw new Error('That file is not a PDF. In SuccessTax use View/Print, then save the return as a PDF.');
  var client = mtaClientName_(ret.clientId);
  var name = mthPdfName_(client, ret.taxYear, !!b.final);
  var blob = Utilities.newBlob(bytes, 'application/pdf', name);
  var f = mtdFolder_().createFile(blob);
  f.setDescription('SuccessTax ' + (b.final ? 'final' : 'draft') + ' return copy, saved ' + mtdToday_() + ' by ' + ctx.name + ' via Crispus Mundo Tax Agent. Internal — not released to the client.');
  var url = f.getUrl();
  PropertiesService.getScriptProperties().setProperty('MTA_PDF_' + ret.id, url);
  if (b.runId) { try { var r = mtaRun_(String(b.runId)); r.outputs = r.outputs || {}; r.outputs.returnPdf = url; r.outputs.missing = []; mtaSave_(r); } catch (e) {} }
  try { mtdClientList_(client, mtdToday_() + ': return PDF saved — ' + url); } catch (e) {}
  securityEvent_('MUNDO_AGENT_RETURN_PDF', 'SUCCESS', 'LOW', { returnId: ret.id, details: { bytes: bytes.length } });
  return { ok: true, url: url, name: name };
}

function mthReturnPdfUrl_(returnId) { return String(PropertiesService.getScriptProperties().getProperty('MTA_PDF_' + returnId) || ''); }


/* ------------------------------------------------------------- v1.3: one-tap links + Form 8867 carry-forward */
/* Review link: opens Crispus Mundo review for this return so sign-off is one tap away.
 * 8867 carry-forward (owner setting per return): the agent may KEEP last year's 8867 answers that SuccessTax carried
 * forward and save that screen, but it never changes an answer, and every 8867 is flagged until the preparer taps
 * "I reviewed the 8867" (recorded with her name and time). Due diligence stays the preparer's certification. */

var MTH_LIVE_URL = 'https://script.google.com/macros/s/AKfycbwfNyYoPU947Zj2n_BJyEvXefdj6QkJjp_tIuVojSxoItl3wy5vI02M6Y7CBdvKgSJf/exec';
function mthReviewUrl_(returnId) {
  // Always the live web-app address. ScriptApp.getService().getUrl() can hand back an older deployment's address,
  // which opens "Page Not Found / unable to open the file" on a phone.
  var base = String(PropertiesService.getScriptProperties().getProperty('MTA_LIVE_URL') || MTH_LIVE_URL);
  return base + '?view=review&ret=' + encodeURIComponent(returnId);
}
function mth8867_(returnId) {
  var p = PropertiesService.getScriptProperties();
  var c = p.getProperty('MTA_8867OK_' + returnId);
  return { carry: p.getProperty('MTA_8867CF_' + returnId) === 'Y', confirmed: c ? JSON.parse(c) : null };
}
function mthSet8867_(ctx, returnId, carry) {
  mthRequireOwner_(ctx);
  if (!find_('RETURNS', 'id', returnId)) throw new Error('Return not found.');
  PropertiesService.getScriptProperties().setProperty('MTA_8867CF_' + returnId, carry ? 'Y' : 'N');
  securityEvent_('MUNDO_AGENT_8867_CARRY', 'SUCCESS', 'MEDIUM', { returnId: returnId, details: { carry: !!carry } });
  return { ok: true, carry: !!carry };
}
/** The preparer's own confirmation that she reviewed the 8867 answers for this year. */
function mthConfirm8867_(ctx, returnId, note) {
  mtaCanRun_(ctx);
  var ret = find_('RETURNS', 'id', returnId);
  if (!ret || !staffTaxClientInScope_(ctx, ret.clientId)) throw new Error('That client is not assigned to you.');
  var rec = { by: ctx.name, email: ctx.email, at: new Date().toISOString(), note: String(note || '').slice(0, 300) };
  PropertiesService.getScriptProperties().setProperty('MTA_8867OK_' + returnId, JSON.stringify(rec));
  securityEvent_('MUNDO_AGENT_8867_CONFIRMED', 'SUCCESS', 'MEDIUM', { returnId: returnId, details: rec });
  return { ok: true, confirmed: rec };
}


/* ------------------------------------------------------------- v1.3.1: duplicate check by contents */
/** Compares returns that share a client name, year and type: client record (name, tax ID, portal file), lines on the
 *  return (form/line/value), documents, stage and review. Says plainly whether they hold the same thing. */
function mthDupCheck_(ids) {
  var rets = ids.map(function (id) { return find_('RETURNS', 'id', id) || { id: id }; });
  var docs = []; try { docs = rows_('DOCUMENTS'); } catch (e) {}
  var entries = rows_('ENTRIES');
  var facts = rets.map(function (r) {
    var c = find_('CLIENTS', 'id', r.clientId) || {};
    var tin = String(c.ein || c.taxId || c.tin || c.ssnLast4 || c.ssn || '').replace(/\D/g, '');
    var link = mthLink_(r.clientId);
    var lines = entries.filter(function (e) { return e.returnId === r.id; })
      .map(function (e) { return [e.form, e.line, mtaNorm_(mtaPlain_(e.sourceValue !== '' && e.sourceValue != null ? e.sourceValue : e.proposedValue))].join('|'); }).sort();
    return { id: r.id, clientId: r.clientId, name: String(c.displayName || '').trim().toLowerCase(), tin: tin.slice(-4), portal: link ? String(link.portalClientId) : '',
      lines: lines, sig: lines.join(';'), docs: docs.filter(function (d) { return d.returnId === r.id; }).length,
      stage: String(r.stage || ''), review: String(r.reviewStatus || ''), created: String(r.createdAt || r.updatedAt || '') };
  });
  var a = facts[0];
  var sameClient = facts.every(function (f) { return f.name === a.name && (!f.tin || !a.tin || f.tin === a.tin) && (!f.portal || !a.portal || f.portal === a.portal); });
  var diffTin = facts.some(function (f) { return f.tin && a.tin && f.tin !== a.tin; });
  var sameContent = facts.every(function (f) { return f.sig === a.sig && f.docs === a.docs; });
  var detail = facts.map(function (f, i) {
    return 'Return ' + (i + 1) + ' (' + f.id.slice(-6) + '): ' + f.lines.length + ' lines, ' + f.docs + ' documents, stage ' + (f.stage || '—').toLowerCase().replace(/_/g, ' ') +
      ', review ' + (f.review || 'not started').toLowerCase().replace(/_/g, ' ') + (f.portal ? ', portal ' + f.portal : '') + (f.created ? ', created ' + f.created.slice(0, 10) : '');
  });
  // keep the one with the most work in it; ties -> the older one
  var keep = facts.slice().sort(function (x, y) { return (y.lines.length + y.docs) - (x.lines.length + x.docs) || String(x.created).localeCompare(String(y.created)); })[0];
  var note;
  if (diffTin) note = 'Not a duplicate: same name, but the tax ID on the client records is different. These look like two different taxpayers or businesses.';
  else if (sameClient && sameContent && !a.lines.length && !a.docs) note = 'Duplicate: same client, year and type, and both are empty (no lines, no documents). It was most likely created twice. Keep one.';
  else if (sameClient && sameContent) note = 'Duplicate: same client, year and type with identical lines and documents. Keep one.';
  else if (sameClient) note = 'Same client, year and type, but the contents differ. Check before removing either one.';
  else note = 'Same name, year and type, but the client records don\'t match (different portal file). Check which client is correct.';
  return { same: !diffTin && sameClient && sameContent, note: note, detail: detail, keep: keep ? keep.id : '' };
}

/** Run from the editor (Run ▸ mthDupReport) to log every same-name/year/type group and the verdict. Changes nothing. */
function mthDupReport() {
  var groups = {};
  rows_('RETURNS').forEach(function (r) { var c = find_('CLIENTS', 'id', r.clientId) || {}; var k = String(c.displayName || '').toLowerCase() + '|' + r.taxYear + '|' + r.returnType; (groups[k] = groups[k] || []).push(r.id); });
  var out = Object.keys(groups).filter(function (k) { return groups[k].length > 1; }).map(function (k) { var i = mthDupCheck_(groups[k]); return { group: k, verdict: i.note, keep: i.keep, detail: i.detail }; });
  Logger.log(JSON.stringify(out));
  return out;
}

/* ===================================================================== v1.3.2
 * Review & sign off INSIDE the agent app (fixes the blank page on phones that
 * open script.google.com under a different Google account).
 * Uses the Crispus Mundo review functions unchanged. Only a staff login the
 * platform already treats as a reviewer (andrewCanReview_: 'review' permission,
 * EMPLOYEE tier) may use the write actions; for that one call it is presented to
 * requireRole_ as REVIEWER. andrewSignGate_ still runs with the login's email,
 * so the credential check, separation of duties, every-line-reviewed rule, the
 * checklist and the ANDREW_SIGNOFFS audit row all still apply. Nothing is skipped.
 * ===================================================================== */
function mthReview_(ctx, a, b) {
  var returnId = String(b.returnId || '');
  if (!returnId) throw new Error('Pick a return first.');
  if (a === 'reviewGet') {
    var j = andrewGetReturn(returnId);
    return { ok: true, review: {
      client: (j.client && (j.client.displayName || j.client.name)) || '', taxYear: j.ret && j.ret.taxYear, reviewStatus: j.ret && j.ret.reviewStatus,
      lines: (j.lines || []).map(function (l) { return { id: l.id, form: l.form, schedule: l.schedule, line: l.line, label: l.label, value: l.value, docName: l.docName, docUrl: l.docUrl, box: l.box, link: l.link, preparerStatus: l.preparerStatus, review: l.review, reviewedBy: l.reviewedBy }; }),
      checklist: j.checklist || [], blockers: j.handoffBlockers || [], gate: j.gate || [], signoff: j.signoff || { state: 'NONE' },
      me: j.me || {}, canReview: andrewCanReview_(ctx) } };
  }
  if (!andrewCanReview_(ctx)) throw new Error('Your login is not set up as a reviewer. Only a reviewer can tick lines or sign off.');
  var prev = STAFF_CTX_;
  STAFF_CTX_ = Object.assign({}, ctx, { role: 'REVIEWER' });   // this call only; restored below
  try {
    if (a === 'reviewCheck') { andrewSetCheck(returnId, String(b.itemKey || ''), String(b.state || ''), String(b.note || '')); return { ok: true }; }
    if (a === 'reviewMark') { andrewMarkLine(returnId, String(b.entryId || ''), String(b.status || ''), String(b.note || '')); return { ok: true }; }
    if (a === 'reviewSign') {
      var res = seasonSignOff(returnId);
      try { audit_('REVIEW_SIGNOFF_VIA_AGENT_APP', 'RETURNS', returnId, { by: ctx.email, staff: ctx.name }); } catch (e) {}
      return { ok: true, result: res || null };
    }
    throw new Error('Unknown review request.');
  } finally { STAFF_CTX_ = prev; }
}
