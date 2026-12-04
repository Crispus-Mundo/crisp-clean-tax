/* Crispus Mundo — one-time return PDF drop (additive, Dec 4 2026).
 * Lets the preparer's own SuccessTax tab hand a finished return PDF straight to a client's Drive folder.
 * Safe by design: it does nothing unless armed from the editor (mtpArm), the key works ONCE, expires in 20 minutes,
 * accepts only a real PDF, and writes only into the folder chosen when armed. Every other request goes to the
 * existing doPost unchanged. Off switch: delete this file (nothing else depends on it).                      */
var MTP = { VERSION: '1.0.0', ARM_FOLDER: '177_WdwXI4GGMfLUAqS1vAkiX94s0Ujj1', MINUTES: 20 };

function mtpArm() { return mtpArmFor_(MTP.ARM_FOLDER); }
function mtpArmFor_(folderId) {
  DriveApp.getFolderById(folderId);                          // throws if the folder is wrong
  var key = Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('MTP_DROP', key + '|' + (Date.now() + MTP.MINUTES * 60000) + '|' + folderId);
  Logger.log('CM DROP KEY ' + key);
  return key;
}

function mtpDrop_(b) {
  var out;
  try {
    var p = PropertiesService.getScriptProperties();
    var parts = String(p.getProperty('MTP_DROP') || '').split('|');
    if (parts.length < 3 || !b.key || String(b.key) !== parts[0]) throw new Error('Not allowed.');
    p.deleteProperty('MTP_DROP');                            // one use only
    if (Date.now() > Number(parts[1])) throw new Error('Expired.');
    var bytes = Utilities.base64Decode(String(b.base64 || ''));
    if (Utilities.newBlob(bytes.slice(0, 5)).getDataAsString() !== '%PDF-') throw new Error('Not a PDF.');
    var name = String(b.name || 'Return.pdf').replace(/[\\\/:*?"<>|]/g, '-').slice(0, 180);
    var f = DriveApp.getFolderById(parts[2]).createFile(Utilities.newBlob(bytes, 'application/pdf', name));
    f.setDescription('SuccessTax return copy saved ' + new Date().toISOString().slice(0, 10) + ' via Crispus Mundo one-time drop. Internal until released by the preparer.');
    out = { ok: true, id: f.getId(), name: name, bytes: bytes.length };
  } catch (err) { out = { ok: false, error: String(err && err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

(function mtpInstall_() {
  if (typeof doPost !== 'function' || doPost.__mtp) return;
  var _mtp_orig = doPost;
  doPost = function (e) {
    var raw = (e && e.postData && e.postData.contents) || '';
    if (raw.indexOf('"cmPdfDrop"') > -1) {
      try { var b = JSON.parse(raw); if (b && b.action === 'cmPdfDrop') return mtpDrop_(b); } catch (x) {}
    }
    return _mtp_orig(e);
  };
  doPost.__mtp = true;
})();
