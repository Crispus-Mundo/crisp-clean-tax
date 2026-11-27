// Crispus Mundo Tax Agent — phone & computer app (v1.4.0). Talks only to your Tax Platform (Apps Script, your Google account).
// If this script and the page don't match (an old saved copy), reload once to get the matching pair.
if (!document.getElementById('sheet') && !sessionStorage.getItem('mtaReloaded')) { sessionStorage.setItem('mtaReloaded', '1'); location.reload(); }
// Never fail silently: any script error shows on screen.
addEventListener('error', e => { const m = document.getElementById('msg'); if (m) { m.textContent = 'Something went wrong: ' + (e.message || 'error') + '. Tap Refresh, or close and reopen the app.'; m.className = 'toast bad on'; } });
addEventListener('unhandledrejection', e => { const m = document.getElementById('msg'); if (m) { m.textContent = 'Something went wrong: ' + ((e.reason && e.reason.message) || 'error') + '. Tap Refresh.'; m.className = 'toast bad on'; } });
const SERVER = 'https://script.google.com/macros/s/AKfycbwfNyYoPU947Zj2n_BJyEvXefdj6QkJjp_tIuVojSxoItl3wy5vI02M6Y7CBdvKgSJf/exec';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
let token = sessionStorage.getItem('mta') || '', poll = null, home = null, openId = '', busy = 0, showPractice = false;
const msg = (s, bad) => { const m = $('msg'); m.textContent = s; m.className = 'toast' + (bad ? ' bad' : '') + (s ? ' on' : ''); clearTimeout(msg.t); if (s) msg.t = setTimeout(() => m.classList.remove('on'), 6000); };

/* ---------- loading state: always visible, never looks frozen ---------- */
function loading(on, text) { busy = Math.max(0, busy + (on ? 1 : -1)); paint(text); }
function paint(text) {
  $('bar').classList.toggle('on', busy > 0);
  $('status').textContent = busy > 0 ? (text || 'Loading from your Tax Platform…') : (home ? '✓ Up to date · ' + new Date(home.at).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}) : '');
}
async function api(action, body = {}, text) {
  loading(true, text);
  const slow = setTimeout(() => $('status').textContent = 'Still working — Google can take up to 20 seconds the first time…', 6000);
  try {
    const r = await fetch(SERVER, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify({action, token, ...body})});
    const j = await r.json();
    if (!j.ok) { if (/STAFF_SESSION_EXPIRED/.test(j.error || '')) out(); throw Error(String(j.error).replace('STAFF_SESSION_EXPIRED: ', '')); }
    return j;
  } catch (e) { if (e instanceof TypeError) throw Error('Could not reach the Tax Platform. Check your internet and press Refresh.'); throw e; }
  finally { clearTimeout(slow); loading(false); }
}
function out() { token = ''; sessionStorage.removeItem('mta'); sessionStorage.removeItem('mtaHome'); clearInterval(poll); $('work').classList.add('hidden'); $('signin').classList.remove('hidden'); }
function show(who) { $('signin').classList.add('hidden'); $('work').classList.remove('hidden'); $('who').textContent = who || ''; }

$('go').onclick = async () => {
  $('go').disabled = true; $('go').textContent = 'Signing in…';
  try { const j = await api('signin', {email: $('email').value.trim(), pin: $('pin').value}, 'Signing you in…'); $('pin').value = '';
    token = j.token; sessionStorage.setItem('mta', token); sessionStorage.setItem('mtaWho', j.user.name);   // gone when the app closes
    show(j.user.name); await load(); } catch (e) { msg(e.message, true); }
  finally { $('go').disabled = false; $('go').textContent = 'Sign in'; }
};
$('pin').onkeydown = e => { if (e.key === 'Enter') $('go').click(); };
$('out').onclick = async () => { try { await api('signout'); } catch (_) {} out(); };
$('refresh').onclick = () => load().catch(e => msg(e.message, true));
$('q').oninput = () => draw();
$('practiceBtn').onclick = () => { showPractice = !showPractice; draw(); };

/* ---------- home: one call, cached so the list shows instantly next time ---------- */
async function load() {
  try { home = await api('home', {}, 'Loading your returns…'); sessionStorage.setItem('mtaHome', JSON.stringify(home)); draw(); if (openId) await ret(openId); }
  catch (e) { if (/Unknown request/.test(e.message)) { await loadOld(); } else throw e; }
  paint();
}
async function loadOld() {   // fallback if the Tax Platform is still on v1.1
  const [r, rs] = await Promise.all([api('returns'), api('runs')]);
  home = {at: new Date().toISOString(), me: {}, team: [], returns: r.returns.map(x => ({...x, practice: /test|fictional|sample/i.test(x.client), assigned: [], next: ''})), runs: rs.runs}; draw();
}
const statusOf = r => r.ready ? ['ok', 'Ready'] : (r.consent && r.consent !== 'GRANTED' ? ['warn', 'Needs consent'] : ['warn', 'Needs something']);
function card(r) {
  const [cls, label] = statusOf(r);
  const who = (r.assigned || []).filter(a => !a.all).map(a => `<span class="who" title="Assigned">${esc(a.name.replace(/\s*\(.*\)/, ''))}</span>`).join('');
  return `<button class="card ret${openId === r.returnId ? ' open' : ''}" data-r="${esc(r.returnId)}">
    <span class="dot ${cls}"></span><span class="grow"><b>${esc(r.client)}</b> <small>${esc(r.taxYear)} · ${esc(r.returnType || '')}</small>
    ${r.duplicate === 'same' ? `<span class="pill warn">duplicate${r.dupKeep === r.returnId ? ' · keep this one' : ' · remove'}</span>` : r.duplicate ? '<span class="pill">same name · different</span>' : ''}<br>
    <small class="${cls}">${label}</small> <small class="muted">· ${r.mode === 'DRAFT' ? 'Draft prep' : 'Enter signed-off'}</small> ${who}
    ${r.next ? `<br><small class="muted">${esc(r.next)}</small>` : ''}</span><span class="chev">›</span></button>`;
}
function draw() {
  if (!home) return;
  const q = $('q').value.trim().toLowerCase();
  const list = home.returns.filter(r => !q || (r.client + ' ' + r.taxYear + ' ' + r.returnType).toLowerCase().includes(q));
  const real = list.filter(r => !r.practice), prac = list.filter(r => r.practice);
  const sec = (title, arr, empty) => `<h3>${title} <small>(${arr.length})</small></h3>` + (arr.map(card).join('') || `<p class="muted">${empty}</p>`);
  $('rets').innerHTML = sec('Ready to run', real.filter(r => r.ready), 'None ready yet.') + sec('Needs something', real.filter(r => !r.ready), 'Nothing waiting.');
  $('practiceBtn').textContent = (showPractice ? 'Hide' : 'Show') + ` practice / test clients (${prac.length})`;
  $('prac').innerHTML = showPractice ? prac.map(card).join('') || '<p class="muted">No practice clients.</p>' : '';
  $('runs').innerHTML = (home.runs || []).slice(0, 8).map(x => `<button class="card run" data-run="${esc(x.runId)}"><span class="dot ${/RUNNING/.test(x.status) ? 'live' : /READY/.test(x.status) ? 'ok' : 'warn'}"></span><span class="grow"><b>${esc(x.client)}</b> ${x.mode === 'DRAFT' ? '<span class="pill">draft</span>' : ''}<br><small>${esc(String(x.status).replace(/_/g, ' ').toLowerCase())} · step ${x.steps} · ${esc(String(x.updatedAt).slice(0, 16).replace('T', ' '))}</small></span><span class="chev">›</span></button>`).join('') || '<p class="muted">No agent runs yet.</p>';
  document.querySelectorAll('[data-r]').forEach(d => d.onclick = () => ret(d.dataset.r).catch(e => msg(e.message, true)));
  document.querySelectorAll('[data-run]').forEach(d => d.onclick = () => runView(d.dataset.run).catch(e => msg(e.message, true)));
  paint();
}

/* ---------- tax rules library (v1.4) ---------- */
async function rulesView(j) {
  $('sheet').classList.add('on');
  if (!j) { $('sheetBody').innerHTML = '<div class="skel"></div><div class="skel short"></div>'; j = await api('rules', {}, 'Loading tax rules…'); }
  const when = x => esc(String(x || '').slice(0, 16).replace('T', ' '));
  const money = (k, v) => /mileage/.test(k) ? esc(v) + '¢/mile' : /^-?\d/.test(v) ? '$' + Number(v).toLocaleString() : esc(v);
  const years = [...new Set(j.active.map(r => r.taxYear))].sort((a, b) => b - a);
  const lc = j.lastCheck;
  $('sheetBody').innerHTML = `<h2>Tax rules library</h2>
    <p class="muted"><small>Official figures the agent uses to <b>check</b> a draft (it never types them in). IRS changes apply automatically and you get an email afterwards; other sources wait for your approval.</small></p>
    <p>${j.weekly ? '✓ Weekly IRS check is on (Mondays)' : '<span class="warn">Weekly IRS check is not switched on yet.</span>'}${lc ? `<br><small class="muted">Last check ${when(lc.at)} · ${lc.changes} change(s)</small>` : ''}</p>
    ${j.owner ? '<button id="rcNow" class="ghost">Check IRS pages now</button>' : ''}
    ${j.ran ? `<div class="box"><small>${(j.ran.notes || [j.ran.error]).map(esc).join('<br>')}</small></div>` : ''}
    ${j.pending.length ? '<h4>Waiting for your approval</h4><ul class="rlist">' + j.pending.map(r => `<li class="rline"><span class="grow"><b>${esc(r.taxYear)}</b> ${esc(r.label)}: <b>${money(r.key, r.value)}</b><br><small class="muted">“${esc(r.quote)}” · <a href="${esc(r.source)}" target="_blank" rel="noopener">source</a></small></span>${j.owner ? `<button class="ghost sm" data-ok="${esc(r.id)}">Approve</button> <button class="ghost sm" data-no="${esc(r.id)}">Reject</button>` : ''}</li>`).join('') + '</ul>' : ''}
    <h4>Recent changes</h4>${j.changes.length ? '<ul class="rlist">' + j.changes.map(c => `<li class="rline"><span class="grow"><b>${esc(c.taxYear)}</b> ${esc(c.label)}: ${c.oldValue ? money(c.key, c.oldValue) + ' → ' : ''}<b>${money(c.key, c.newValue)}</b><br><small class="muted">${when(c.at)} · ${esc(String(c.status).toLowerCase())} · ${esc(c.by)}${c.source ? ` · <a href="${esc(c.source)}" target="_blank" rel="noopener">source</a>` : ''}</small></span></li>`).join('') + '</ul>' : '<p class="muted"><small>No changes yet.</small></p>'}
    <h4>Rules in use</h4>${years.map((y, i) => `<details${i === 0 ? ' open' : ''}><summary>Tax year ${esc(y)}</summary><ul class="rlist">${j.active.filter(r => r.taxYear === y).map(r => `<li class="rline"><span class="grow">${esc(r.label)}: <b>${money(r.key, r.value)}</b><br><small class="muted"><a href="${esc(r.source)}" target="_blank" rel="noopener">source</a> · ${esc(r.by)}</small></span>${j.owner && /weekly|check now/i.test(r.by) ? `<button class="ghost sm" data-undo="${esc(r.id)}">Undo</button>` : ''}</li>`).join('')}</ul></details>`).join('')}`;
  const act = async (id, what, t) => { try { await rulesView(await api('ruleDecide', {id, what}, t)); msg('Saved.'); } catch (e) { msg(e.message, true); } };
  document.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => act(b.dataset.ok, 'approve', 'Approving…'));
  document.querySelectorAll('[data-no]').forEach(b => b.onclick = () => act(b.dataset.no, 'reject', 'Rejecting…'));
  document.querySelectorAll('[data-undo]').forEach(b => b.onclick = () => { if (confirm('Undo this change and go back to the previous value?')) act(b.dataset.undo, 'undo', 'Undoing…'); });
  if ($('rcNow')) $('rcNow').onclick = async () => { try { await rulesView(await api('rulesCheck', {}, 'Reading the IRS pages — this can take a minute…')); } catch (e) { msg(e.message, true); } };
}
$('rulesBtn').onclick = () => rulesView().catch(e => msg(e.message, true));

/* ---------- review & sign off (v1.3.2) — same Crispus Mundo review rules, inside this app ---------- */
async function reviewView(id) {
  $('sheetBody').innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel short"></div>';
  const v = (await api('reviewGet', {returnId: id}, 'Opening the review…')).review;
  const so = v.signoff || {}, done = so.state === 'CURRENT';
  const lineRow = l => `<li class="rline"><span class="grow"><b>${esc([l.form, l.schedule, l.line].filter(Boolean).join(' '))}</b> ${esc(l.label || '')}: <b>${esc(l.value)}</b>
      <br><small class="muted">${l.docName ? (l.docUrl ? `<a href="${esc(l.docUrl)}" target="_blank" rel="noopener">${esc(l.docName)}</a>` : esc(l.docName)) + (l.box ? ' · box ' + esc(l.box) : '') : 'No source document linked'}</small></span>
      ${l.review === 'REVIEWED' ? '<span class="pill okp">✓ reviewed</span>' : v.canReview ? `<button class="ghost sm" data-mark="${esc(l.id)}">Tick reviewed</button>` : `<span class="pill">${esc(String(l.review || 'not reviewed').toLowerCase().replace(/_/g, ' '))}</span>`}</li>`;
  const chkRow = c => `<li class="rline"><span class="grow">${esc(c.label)}${c.note ? `<br><small class="muted">${esc(c.note)}</small>` : ''}</span>
      ${c.state === 'DONE' ? '<span class="pill okp">✓ done</span>' : c.state === 'NA' ? '<span class="pill">n/a</span>' : v.canReview ? `<button class="ghost sm" data-chk="${esc(c.key)}">Done</button> <button class="ghost sm" data-na="${esc(c.key)}">N/A</button>` : ''}</li>`;
  const toDo = (v.gate || []).concat(v.blockers || []).filter((x, i, a) => a.indexOf(x) === i);
  $('sheetBody').innerHTML = `<button id="revBack" class="ghost sm">‹ Back</button>
    <h2>Review &amp; sign off <small>${esc(v.client)} ${esc(v.taxYear)}</small></h2>
    <p class="${done ? 'ok' : 'warn'}"><b>${done ? '✓ Signed off' + (so.by ? ' by ' + esc(so.by) : '') + (so.at ? ' · ' + esc(String(so.at).slice(0, 16).replace('T', ' ')) : '') : so.state === 'STALE' ? 'Signed off, but ' + so.changedLines + ' line(s) changed since — sign off again' : 'Not signed off yet'}</b></p>
    ${v.me && v.me.credOk === false ? `<p class="bad"><small>Your reviewer credential: ${esc(v.me.credReason || 'not on file')}</small></p>` : ''}
    ${v.canReview ? '' : '<p class="bad"><small>Your login can look but not sign off. A reviewer has to do it.</small></p>'}
    <h4>Lines (${(v.lines || []).length})</h4><ul class="rlist">${(v.lines || []).map(lineRow).join('') || '<li class="muted">No lines on this return yet. The figures have to be in the Tax Platform before it can be signed off.</li>'}</ul>
    <h4>Reviewer checklist</h4><ul class="rlist">${(v.checklist || []).map(chkRow).join('')}</ul>
    ${toDo.length ? '<h4>Still needed before sign-off</h4><ul class="todo">' + toDo.map(x => `<li>${esc(x)}</li>`).join('') + '</ul>' : ''}
    ${v.canReview && !done ? `<button id="signGo"${toDo.length ? ' disabled' : ''}>${toDo.length ? 'Finish the items above to sign off' : 'Sign off this return'}</button>` : ''}`;
  $('revBack').onclick = () => ret(id).catch(e => msg(e.message, true));
  document.querySelectorAll('[data-mark]').forEach(b => b.onclick = async () => { try { await api('reviewMark', {returnId: id, entryId: b.dataset.mark, status: 'REVIEWED'}, 'Saving…'); await reviewView(id); } catch (e) { msg(e.message, true); } });
  document.querySelectorAll('[data-chk]').forEach(b => b.onclick = async () => { try { await api('reviewCheck', {returnId: id, itemKey: b.dataset.chk, state: 'DONE'}, 'Saving…'); await reviewView(id); } catch (e) { msg(e.message, true); } });
  document.querySelectorAll('[data-na]').forEach(b => b.onclick = async () => { const note = prompt('Why does this item not apply?'); if (!note) return; try { await api('reviewCheck', {returnId: id, itemKey: b.dataset.na, state: 'NA', note}, 'Saving…'); await reviewView(id); } catch (e) { msg(e.message, true); } });
  if ($('signGo')) $('signGo').onclick = async () => { if (!confirm('Sign off ' + v.client + ' ' + v.taxYear + ' as the reviewer? This is recorded under your name and credential.')) return;
    try { await api('reviewSign', {returnId: id}, 'Signing off…'); msg('Signed off.'); await load(); await reviewView(id); } catch (e) { msg(e.message, true); } };
}

/* ---------- one return ---------- */
async function ret(id) {
  openId = id; draw();
  const sheet = $('sheet'); sheet.classList.add('on'); $('sheetBody').innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel short"></div>';
  const j = await api('load', {returnId: id}, 'Opening ' + ((home && home.returns.find(r => r.returnId === id) || {}).client || 'return') + '…');
  const r = (home && home.returns.find(x => x.returnId === id)) || {};
  const draft = j.mode === 'DRAFT', owner = home && home.me && home.me.owner;
  const lines = j.documents.map(d => `<b>${esc(d.doc)}</b><ul>${d.lines.map(l => `<li>${esc(l.label)}: ${esc(l.value)}${draft && l.status && l.status !== 'APPROVED' ? ` <span class="pill">${esc(l.status.toLowerCase())}</span>` : ''}</li>`).join('')}</ul>`).join('');
  const needConsent = j.blockers.some(b => /7216|consent/i.test(b));
  $('sheetBody').innerHTML = `<h2>${esc(j.client)} <small>${esc(j.taxYear)}</small></h2>
    <p class="${j.ready ? 'ok' : 'warn'}"><b>${j.ready ? (draft ? '✓ Ready for Draft prep' : '✓ Ready — signed off in Crispus Mundo review') : 'Not ready yet'}</b></p>
    ${j.ready ? '' : '<ul class="todo">' + j.blockers.map(b => `<li>${esc(b)}</li>`).join('') + '</ul>'}
    ${r.duplicate ? `<div class="box ${r.duplicate === 'same' ? '' : 'okbox'}"><b>Duplicate check</b><p>${esc(r.dupNote)}</p><small>${(r.dupDetail || []).map(esc).join('<br>')}</small>
      ${r.dupKeep ? `<p><small>${r.dupKeep === id ? '✓ This is the one to keep (it has the most work, or is the older one).' : 'Keep the other one; this one can be removed in the Tax Platform.'}</small></p>` : ''}</div>` : ''}
    <button id="revGo" class="btnlink">Review &amp; sign off here ›</button>
    <small class="muted">Works on your phone with your PIN login. On a computer you can also <a href="${esc(SERVER + '?view=review&ret=' + encodeURIComponent(id))}" target="_blank" rel="noopener">open the full Crispus Mundo review</a>.</small>
    <div class="box"><b>Form 8867 (due diligence)</b>
      ${j.f8867 && j.f8867.confirmed ? `<p class="ok">✓ You reviewed it · ${esc(j.f8867.confirmed.by)} · ${esc(String(j.f8867.confirmed.at).slice(0, 16).replace('T', ' '))}${j.f8867.confirmed.note ? ' · ' + esc(j.f8867.confirmed.note) : ''}</p>` : '<small>Not reviewed yet for this year.</small>'}
      ${home && home.me && home.me.owner ? `<label class="chk"><input id="carry" type="checkbox"${j.f8867 && j.f8867.carry ? ' checked' : ''}> Keep last year's 8867 answers (agent saves them unchanged and flags them)</label>` : ''}
      <input id="n8867" placeholder="Note, e.g. same household as last year, confirmed with client">
      <button id="ok8867" class="ghost">I reviewed the 8867</button></div>
    <div class="box ${j.returnPdf ? 'okbox' : ''}"><b>Return copy (SuccessTax PDF)</b>
      ${j.returnPdf ? `<p class="ok">✓ Saved. <a href="${esc(j.returnPdf)}" target="_blank" rel="noopener">Open the return PDF</a></p>`
        : '<small class="bad">Not saved yet. The summary doc is not the return. In SuccessTax use View/Print, save it as a PDF, then upload it here (or use "Save return PDF" in the CM panel).</small>'}
      <label class="ghostfile">${j.returnPdf ? 'Replace' : 'Upload'} the return PDF<input id="pdfIn" type="file" accept="application/pdf,.pdf"></label>
      <label class="chk"><input id="pdfFinal" type="checkbox"> This is the final (filed) return</label></div>
    ${needConsent && !(home.me && home.me.intern) ? `<div class="box"><b>Record the client's AI-use consent</b><small>How did they consent? This goes in the consent record and audit log.</small>
      <input id="how" placeholder="e.g. Told me by phone 11/26; portal terms + e-sign 10/27"><button id="consentGo">Record consent</button></div>` : ''}
    <h4>What should the agent do?</h4>
    <div class="choice"><label class="opt${draft ? '' : ' sel'}"><input type="radio" name="mode" value="ENTER"${draft ? '' : ' checked'}><b>Enter a signed-off return</b><small>Types only lines you approved in review.</small></label>
      <label class="opt${draft ? ' sel' : ''}"><input type="radio" name="mode" value="DRAFT"${draft ? ' checked' : ''}><b>Draft prep</b><small>Prepares a DRAFT for your review. Never marks Complete, never answers 8867.</small></label></div>
    <div id="resBox" class="${draft ? '' : 'hidden'}"><small>Residency</small><select id="res"><option value="clear"${j.residency === 'unclear' ? '' : ' selected'}>Clear — fill state pop-ups (school district)</option><option value="unclear"${j.residency === 'unclear' ? ' selected' : ''}>Unclear / lives abroad — leave state pop-up blank and flag</option></select></div>
    <button id="modeSave">Save choice</button>
    <h4>Michigan school district</h4><div class="row"><input id="sd" value="${esc(j.schoolDistrict)}" placeholder="e.g. 63290 Walled Lake"><button id="sdSave" class="ghost">Save</button></div>
    ${owner ? `<h4>Assigned to</h4><div class="chips">${(home.team || []).map(t => { const on = (r.assigned || []).some(a => a.id === t.id); return `<button class="chip${on ? ' on' : ''}" data-as="${esc(t.id)}" data-on="${on ? 0 : 1}">${on ? '✓ ' : '+ '}${esc(t.name)}</button>`; }).join('') || '<small class="muted">No other team logins yet.</small>'}</div>
      <label class="chk"><input id="prac" type="checkbox"${r.practice ? ' checked' : ''}> Practice / test client (keeps it out of your real list)</label>` : ''}
    ${j.ready ? `<h4>${draft ? 'Current-year lines on file' : 'Approved lines'}</h4>` + (lines || '<p class="muted">No current-year lines on file — the agent will only do the roll-forward check and flags.</p>') : ''}
    <details><summary>Client context (Drive folder, notes, Gmail)</summary><button id="ctxBtn" class="ghost">Load context</button><div id="ctx"></div></details>
    <details><summary>Balance / past-fees notice (Gmail draft, unsent)</summary>
      <input id="balAmt" placeholder="Amount, e.g. 1780" inputmode="decimal">
      <select id="balWhy"><option value="">Unpaid preparation fees</option><option value="TOP">Refund intercepted (Treasury Offset) — refund-transfer fee unpaid</option></select>
      <label class="chk"><input id="balBk" type="checkbox"> Client is in bankruptcy (pre-petition fees: notice only, no demand)</label>
      <button id="balGo" class="ghost">Draft the notice</button><div id="balOut"></div></details>
    <p class="muted"><small>To run: open SuccessTax in Chrome on your computer, sign in yourself, click the gold <b>CM</b> button, pick this return, press <b>Start</b>.</small></p>`;
  document.querySelectorAll('input[name=mode]').forEach(x => x.onchange = () => { document.querySelectorAll('.opt').forEach(o => o.classList.toggle('sel', o.querySelector('input').checked)); $('resBox').classList.toggle('hidden', x.value !== 'DRAFT' || !x.checked); });
  if ($('carry')) $('carry').onchange = async () => { try { await api('carry8867', {returnId: id, on: $('carry').checked}, 'Saving…'); msg($('carry').checked ? 'The agent will keep last year\'s 8867 answers and flag them for you.' : '8867 left to you.'); } catch (e) { msg(e.message, true); } };
  $('revGo').onclick = () => reviewView(id).catch(e => msg(e.message, true));
  $('ok8867').onclick = async () => { try { await api('confirm8867', {returnId: id, note: $('n8867').value}, 'Recording…'); msg('8867 review recorded.'); await ret(id); } catch (e) { msg(e.message, true); } };
  $('pdfIn').onchange = async () => { const f = $('pdfIn').files[0]; if (!f) return;
    if (f.size > 25e6) return msg('That PDF is over 25 MB.', true);
    try { const b64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(f); });
      const x = await api('returnPdf', {returnId: id, base64: b64, final: $('pdfFinal').checked}, 'Saving the return PDF to FIRM INTERNAL…');
      msg('Saved: ' + x.name); await ret(id); } catch (e) { msg(e.message, true); } };
  $('modeSave').onclick = async () => { try { await api('mode', {returnId: id, mode: document.querySelector('input[name=mode]:checked').value, residency: $('res').value}, 'Saving…'); msg('Saved. The Chrome extension uses this when you press Start.'); await load(); } catch (e) { msg(e.message, true); } };
  $('sdSave').onclick = async () => { try { await api('school', {returnId: id, district: $('sd').value}, 'Saving…'); msg('School district saved.'); } catch (e) { msg(e.message, true); } };
  if ($('consentGo')) $('consentGo').onclick = async () => { try { await api('consent', {returnId: id, how: $('how').value}, 'Recording consent…'); msg('Consent recorded.'); await load(); } catch (e) { msg(e.message, true); } };
  document.querySelectorAll('[data-as]').forEach(b => b.onclick = async () => { try { const x = await api('assign', {clientId: r.clientId, staffId: b.dataset.as, on: b.dataset.on === '1'}, 'Updating assignment…'); msg((x.assigned ? 'Assigned to ' : 'Removed from ') + x.staff + '.'); await load(); } catch (e) { msg(e.message, true); } });
  if ($('prac')) $('prac').onchange = async () => { try { await api('practice', {clientId: r.clientId, on: $('prac').checked}, 'Saving…'); msg($('prac').checked ? 'Moved to practice clients.' : 'Moved back to real clients.'); await load(); } catch (e) { msg(e.message, true); } };
  $('ctxBtn').onclick = async () => { try { const c = await api('context', {returnId: id}, 'Looking in Drive and Gmail…'); const li = a => a.map(f => `<li><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.name || f.subject)}</a> <small>${esc(f.updated || f.date || '')}</small></li>`).join('');
    $('ctx').innerHTML = (c.spouse ? `<p><small>Spouse: ${esc(c.spouse)} — a joint return may be filed under the spouse's name.</small></p>` : '') +
      `<b>Client folder</b> ${c.folder ? `<a href="${esc(c.folder.url)}" target="_blank" rel="noopener">${esc(c.folder.name)}</a>` : '<small>not found</small>'}<ul>${li(c.drive)}</ul>` +
      `<b>FIRM INTERNAL notes</b><ul>${li(c.internal) || '<li><small>none yet</small></li>'}</ul><b>Gmail (IRS letters, transcripts, documents)</b><ul>${li(c.gmail) || '<li><small>none found</small></li>'}</ul>` +
      (c.errors.length ? `<p class="bad"><small>${c.errors.map(esc).join('<br>')}</small></p>` : ''); } catch (e) { msg(e.message, true); } };
  $('balGo').onclick = async () => { try { const x = await api('balanceNotice', {returnId: id, amount: $('balAmt').value, reason: $('balWhy').value, bankruptcy: $('balBk').checked}, 'Drafting the notice…');
    msg('Notice saved as a Gmail draft (not sent).'); $('balOut').innerHTML = `<p><a href="${esc(x.draft)}" target="_blank" rel="noopener">Open the notice draft in Gmail</a></p>`; } catch (e) { msg(e.message, true); } };
}
$('sheetClose').onclick = () => { $('sheet').classList.remove('on'); openId = ''; clearInterval(poll); draw(); };

/* ---------- one agent run, live ---------- */
async function runView(id) {
  clearInterval(poll); openId = '';
  $('sheet').classList.add('on'); $('sheetBody').innerHTML = '<div class="skel"></div><div class="skel short"></div>';
  const drawRun = async () => {
    const r = (await api('run', {runId: id}, 'Checking the agent…')).run;
    $('sheetBody').innerHTML = `<h2>${esc(r.client)}</h2><p><span class="dot ${r.status === 'RUNNING' ? 'live' : /READY/.test(r.status) ? 'ok' : 'warn'}"></span> <b>${esc(String(r.status).replace(/_/g, ' ').toLowerCase())}</b> <small>· step ${r.steps} of ${r.maxSteps} max · started by ${esc(r.startedBy)}</small></p>` +
      (r.status === 'RUNNING' ? '<div class="row"><button id="p" class="ghost">⏸ Pause</button><button id="s" class="stop">■ Stop</button></div>' : '') +
      (r.note ? `<p class="box">${esc(r.note)}</p>` : '') + (r.mode === 'DRAFT' ? draftView(r) : '') +
      `<h4>What the agent did</h4><pre>${r.transcript.slice().reverse().map(t => `${t.refused ? '⛔' : '✓'} ${t.n}. ${esc(t.did)}${t.refused ? ' — ' + esc(t.refused) : ''}`).join('\n') || 'Nothing yet.'}</pre>`;
    if ($('redo')) $('redo').onclick = () => api('draftOutputs', {runId: id}, 'Making the outputs…').then(drawRun).catch(e => msg(e.message, true));
    if ($('p')) { $('p').onclick = () => api('pause', {runId: id}).then(drawRun); $('s').onclick = () => api('stop', {runId: id}).then(drawRun); }
    if (r.status !== 'RUNNING') clearInterval(poll);
  };
  await drawRun(); poll = setInterval(() => drawRun().catch(() => {}), 5000);
}
function draftView(r) {
  const o = r.outputs || {}, link = (u, t) => u ? `<li><a href="${esc(u)}" target="_blank" rel="noopener">${t}</a></li>` : '';
  const tot = Object.keys(r.totals || {}).map(k => `${esc(k)}: ${esc(r.totals[k])}`).join(' · ');
  return (tot ? `<p><small>Refund meter: ${tot}</small></p>` : '') +
    ((r.flags || []).length ? `<h4>Flags written by the agent</h4><ol>${r.flags.map(f => `<li><span class="pill">${esc(f.category)}</span> ${esc(f.text)}</li>`).join('')}</ol>` : '') +
    ((r.rollForward || []).length ? `<h4>Carried over from prior year</h4><ul>${r.rollForward.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '') +
    (r.status === 'DRAFT_READY' ? `<h4>Outputs</h4> <small>(${esc(o.flagCount || 0)} numbered flags in the draft doc)</small>` +
      (o.returnPdf ? '' : '<p class="box bad"><b>Return PDF not saved yet.</b> The summary is not the return. Open the return in the list and upload the SuccessTax PDF.</p>') +
      `<ul>${link(o.returnPdf, 'Return copy — SuccessTax PDF')}${link(o.draftDoc, 'UNFINISHED return draft — FIRM INTERNAL (never shared)')}${link(o.checklistEmail, 'Client checklist email — Gmail draft, unsent')}${link(o.workTracker, 'Work Tracker inbox rows')}${o.clientList ? `<li>Clients With Incomplete Work: ${esc(o.clientList)}</li>` : ''}</ul>` +
      ((o.errors || []).length ? `<p class="bad"><small>Not made: ${o.errors.map(esc).join('<br>')}</small></p>` : '') + '<button id="redo" class="ghost">Make the outputs again</button>' : '');
}

/* ---------- install + start ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// v1.3.2: stay current. When the app is opened or brought back to the front, check whether a newer version is published; if so, reload into it.
const APP_V = '1.4.0';
async function checkUpdate() {
  try { const t = await (await fetch('index.html?u=' + Date.now(), {cache: 'no-store'})).text(); const m = t.match(/app\.js\?v=([\d.]+)/);
    if (m && m[1] !== APP_V && sessionStorage.getItem('mtaUpd') !== m[1]) { sessionStorage.setItem('mtaUpd', m[1]); msg('Updating the app to ' + m[1] + '…');
      try { const r = await navigator.serviceWorker.getRegistration(); if (r) await r.update(); } catch (_) {} location.reload(); } } catch (_) {}
}
checkUpdate(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
let promptEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptEvt = e;
  $('install').innerHTML = '<button id="inst">Install this app on this device</button>'; $('inst').onclick = () => promptEvt.prompt(); });
if (/iphone|ipad/i.test(navigator.userAgent)) $('install').textContent = 'iPhone/iPad: tap Share → Add to Home Screen to install this app.';
if (token) {
  show(sessionStorage.getItem('mtaWho'));
  try { home = JSON.parse(sessionStorage.getItem('mtaHome') || 'null'); draw(); } catch (_) {}   // last list shows instantly
  load().catch(e => msg(e.message, true));
}
