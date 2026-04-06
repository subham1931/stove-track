#!/usr/bin/env node
/**
 * Repair Aadhar/Phone values already saved as scientific-notation strings in assets/samples.json.
 *
 * Note: Scientific strings like 7.86279E+11 may have already lost the last digits inside Excel.
 * Re-run `npm run import:samples` from the original .xlsx (after the import fix) for exact IDs.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { normalizeSampleRowFields } from '../jsontool/lib/normalizeSampleRowFields.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const jsonPath = path.join(ROOT, 'assets', 'samples.json');

const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));

for (const sheet of data.sheets ?? []) {
  for (let i = 0; i < (sheet.rows ?? []).length; i++) {
    sheet.rows[i] = normalizeSampleRowFields(sheet.rows[i]);
  }
}

fs.writeFileSync(jsonPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
console.log('Updated', jsonPath);
