/**
 * Build StoveTrack samples.json from three beneficiary lists (pKPT, Y1, Y2).
 * Row shape and cross-sheet flags match scripts/import-samples.mjs.
 */

import { normalizeSampleRowFields } from './normalizeSampleRowFields.mjs';

export const OUTPUT_SHEET_NAMES = {
  pkpt: 'pKPT-Full',
  y1: 'Y1 Full',
  y2: 'Y2 Full',
};

export function cleanRow(row) {
  const normalized = normalizeSampleRowFields(row);
  const out = {};
  for (const [k, v] of Object.entries(normalized)) {
    if (k.startsWith('__EMPTY')) continue;
    if (v === null || v === undefined) continue;
    if (typeof v === 'string' && v.trim() === '') continue;
    out[k] = v;
  }
  return out;
}

/** Stable key to match the same beneficiary across sheets. */
export function identityKey(row) {
  const cert = row.Certificate != null && String(row.Certificate).trim();
  if (cert) return `c:${cert}`;

  const phone = row.Phone != null && String(row.Phone).replace(/\D/g, '');
  const name = row.Name != null && String(row.Name).trim().toLowerCase();
  const vill = row.Village != null && String(row.Village).trim().toLowerCase();
  if (phone && phone.length >= 8 && name) return `p:${phone}|${name}|${vill || ''}`;

  const stove = row['Cookstove Number'] != null && String(row['Cookstove Number']).trim();
  if (stove) return `s:${stove}`;

  const aadhar = row.Aadhar != null && String(row.Aadhar).trim();
  if (aadhar) return `a:${aadhar}`;

  return null;
}

function collectKeys(rows) {
  const set = new Set();
  for (const row of rows) {
    const k = identityKey(row);
    if (k) set.add(k);
  }
  return set;
}

function withFlags(row, keySets) {
  const k = identityKey(row);
  const pkpt = k != null && keySets.pkpt.has(k);
  const y1 = k != null && keySets.y1.has(k);
  const y2 = k != null && keySets.y2.has(k);
  return { ...row, pkpt, y1, y2 };
}

/**
 * @param {{ pkpt: object[], y1: object[], y2: object[] }} rowsByProgram - raw sheet rows (objects keyed by column header)
 * @param {{ sourceLabel?: string }} [opts]
 */
export function buildSamplesJson(rowsByProgram, opts = {}) {
  const sourceLabel = opts.sourceLabel ?? 'three-sheet merge';

  const cleaned = {
    pkpt: rowsByProgram.pkpt.map(cleanRow),
    y1: rowsByProgram.y1.map(cleanRow),
    y2: rowsByProgram.y2.map(cleanRow),
  };

  const keySets = {
    pkpt: collectKeys(cleaned.pkpt),
    y1: collectKeys(cleaned.y1),
    y2: collectKeys(cleaned.y2),
  };

  const sheets = [
    {
      name: OUTPUT_SHEET_NAMES.pkpt,
      rows: cleaned.pkpt.map((row) => withFlags(row, keySets)),
    },
    {
      name: OUTPUT_SHEET_NAMES.y1,
      rows: cleaned.y1.map((row) => withFlags(row, keySets)),
    },
    {
      name: OUTPUT_SHEET_NAMES.y2,
      rows: cleaned.y2.map((row) => withFlags(row, keySets)),
    },
  ];

  return {
    generatedAt: new Date().toISOString(),
    sourceFile: sourceLabel,
    sheets,
  };
}
