import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';

import { normalizeSampleRowFields } from '../jsontool/lib/normalizeSampleRowFields.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

const WHITELIST = ['pKPT-Full', 'Y1 Full', 'Y2 Full'];

const defaultInput = path.join(ROOT, 'data', 'Samples_updated_v2.xlsx');
const outputPath = path.join(ROOT, 'assets', 'samples.json');

const inputPath = process.argv[2] ? path.resolve(process.argv[2]) : defaultInput;

function cleanRow(row) {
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
function identityKey(row) {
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

if (!fs.existsSync(inputPath)) {
  console.error('Input file not found: ' + inputPath);
  console.error('Usage: node scripts/import-samples.mjs [path-to.xlsx]');
  console.error('Default: ' + defaultInput);
  process.exit(1);
}

const workbook = XLSX.readFile(inputPath, { cellDates: false, raw: true });

function resolveSheetName(wanted) {
  const t = wanted.trim();
  const hit = workbook.SheetNames.find((n) => n.trim() === t);
  return hit ?? null;
}

const rawBySlug = {};
const missing = [];

for (const name of WHITELIST) {
  const sheetName = resolveSheetName(name);
  if (!sheetName) {
    missing.push(name);
    continue;
  }
  const worksheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json(worksheet, {
    defval: null,
    raw: true,
  });
  const rows = rawRows.map(cleanRow);
  rawBySlug[name] = { name: sheetName.trim(), rows };
}

if (missing.length) {
  console.error('Missing sheet(s) in workbook:', missing.join(', '));
  console.error('Available:', workbook.SheetNames);
  process.exit(1);
}

const keySets = {
  pkpt: collectKeys(rawBySlug['pKPT-Full'].rows),
  y1: collectKeys(rawBySlug['Y1 Full'].rows),
  y2: collectKeys(rawBySlug['Y2 Full'].rows),
};

const sheets = WHITELIST.map((slug) => ({
  name: rawBySlug[slug].name,
  rows: rawBySlug[slug].rows.map((row) => withFlags(row, keySets)),
}));

const out = {
  generatedAt: new Date().toISOString(),
  sourceFile: path.basename(inputPath),
  sheets,
};

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify(out, null, 2) + '\n', 'utf8');

console.log(
  'Wrote ' +
    sheets.length +
    ' sheets (' +
    sheets.reduce((n, s) => n + s.rows.length, 0) +
    ' rows) -> ' +
    outputPath
);
