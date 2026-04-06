/**
 * Excel / SheetJS often turns long numeric IDs into scientific notation when `raw: false`.
 * Read with `raw: true` and run this so Aadhar / Phone stay full digit strings.
 *
 * When the workbook still damaged the cell, Firebase certificate URLs often include the
 * real 12-digit id in the path (`.../beneficiaries%2F<DIGITS>%2F...`) — use that as source of truth.
 */

function aadharFromCertificateUrl(cert) {
  if (typeof cert !== 'string') return null;
  const m =
    cert.match(/beneficiaries%2F(\d{12})%2F/i) ||
    cert.match(/beneficiaries\/(\d{12})\//i) ||
    cert.match(/beneficiaries%252F(\d{12})%252F/i);
  return m ? m[1] : null;
}

function isScientificNotationString(s) {
  return typeof s === 'string' && /^[+-]?[\d.]+[eE][+-]?\d+$/.test(s.trim());
}

/** @param {unknown} v */
function numericToIntegerString(v) {
  if (v === null || v === undefined || v === '') return v;
  if (typeof v === 'number' && Number.isFinite(v)) {
    return String(Math.trunc(v));
  }
  if (typeof v === 'string') {
    const t = v.trim();
    if (t === '') return v;
    if (isScientificNotationString(t)) {
      const n = Number(t);
      return Number.isFinite(n) ? String(Math.trunc(n)) : t;
    }
    return t;
  }
  return v;
}

/**
 * @param {Record<string, unknown>} row
 * @returns {Record<string, unknown>}
 */
export function normalizeSampleRowFields(row) {
  const out = { ...row };
  const fromCert = aadharFromCertificateUrl(String(out.Certificate ?? ''));
  for (const key of Object.keys(out)) {
    const k = key.trim();
    const lower = k.toLowerCase();
    if (lower === 'aadhar' || lower === 'aadharno' || lower === 'aadhaar') {
      if (fromCert) {
        out[key] = fromCert;
      } else {
        out[key] = numericToIntegerString(out[key]);
      }
    } else if (lower === 'phone' || lower === 'mobile' || lower === 'contact') {
      out[key] = numericToIntegerString(out[key]);
    }
  }
  return out;
}
