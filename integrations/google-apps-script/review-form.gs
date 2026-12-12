const REVIEW_FORM_ID = 'stragta-review-2026';
const MAX_ACCEPTED_PER_HOUR = 30;

function doPost(event) {
  const params = event && event.parameter ? event.parameter : {};
  if (params.form_id !== REVIEW_FORM_ID) return reviewResponse_(false);

  return saveReview_(params);
}

function saveReview_(params) {
  const startedAt = Number(params.form_started_at);
  const elapsed = Date.now() - startedAt;
  const rating = Number(params.rating);
  const name = clean_(params.name, 120);
  const company = clean_(params.company, 160);
  const role = clean_(params.role, 120);
  const comment = clean_(params.comment, 1000);

  if (params.website || params.fax_number || params.privacy_acknowledged !== 'yes' ||
      !Number.isFinite(elapsed) || elapsed < 2500 || elapsed > 86400000 ||
      rating < 1 || rating > 5 || !Number.isInteger(rating * 2) ||
      !name || !company || !role) return reviewResponse_(false);

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return reviewResponse_(false);

  try {
    const cache = CacheService.getScriptCache();
    const duplicateKey = 'review:' + digest_(JSON.stringify([startedAt, rating, name, company, role, comment]));
    if (cache.get(duplicateKey)) return reviewResponse_(true);

    const hourKey = 'review-accepted:' + Utilities.formatDate(new Date(), 'UTC', 'yyyyMMddHH');
    const acceptedThisHour = Number(cache.get(hourKey) || 0);
    if (acceptedThisHour >= MAX_ACCEPTED_PER_HOUR) return reviewResponse_(false);

    const sheetId = PropertiesService.getScriptProperties().getProperty('STRAGTA_REVIEW_SHEET_ID');
    if (!sheetId) throw new Error('Missing STRAGTA_REVIEW_SHEET_ID script property.');

    const spreadsheet = SpreadsheetApp.openById(sheetId);
    const sheet = spreadsheet.getSheetByName('Reseñas web') || spreadsheet.insertSheet('Reseñas web');
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(['Fecha', 'Estrellas', 'Nombre', 'Empresa', 'Cargo', 'Comentario']);
      sheet.setFrozenRows(1);
    }

    sheet.appendRow([new Date(), rating, ...[name, company, role, comment].map(reviewCellText_)]);
    SpreadsheetApp.flush();
    cache.put(duplicateKey, '1', 21600);
    cache.put(hourKey, String(acceptedThisHour + 1), 3600);
    return reviewResponse_(true);
  } finally {
    lock.releaseLock();
  }
}

function reviewCellText_(value) {
  return /^[=+@'-]/.test(value) ? "'" + value : value;
}

function reviewResponse_(reviewSaved) {
  return ContentService
    .createTextOutput(JSON.stringify({ reviewSaved }))
    .setMimeType(ContentService.MimeType.JSON);
}

function clean_(value, maxLength) {
  return String(value || '').trim().slice(0, maxLength);
}

function digest_(value) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8);
  return bytes.map(function (byte) {
    const normalized = byte < 0 ? byte + 256 : byte;
    return normalized.toString(16).padStart(2, '0');
  }).join('');
}
