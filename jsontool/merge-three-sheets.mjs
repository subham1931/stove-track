#!/usr/bin/env node
/**
 * Merge three separate files (CSV or Excel) into assets-ready samples.json.
 *
 * Usage:
 *   node jsontool/merge-three-sheets.mjs --pkpt ./pKPT.csv --y1 ./Y1.csv --y2 ./Y2.csv [-o ./assets/samples.json]
 *   node jsontool/merge-three-sheets.mjs ./pkpt.xlsx ./y1.xlsx ./y2.xlsx
 *
 * Run from the StoveTrack repo root so node can resolve the `xlsx` package.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildSamplesJson } from './lib/buildSamplesJson.mjs';
import { readRowsFromFile } from './lib/readSheetFile.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.join(__dirname, '..');
const DEFAULT_OUT = path.join(REPO_ROOT, 'assets', 'samples.json');

function printHelp() {
  console.log(`merge-three-sheets — build samples.json from three sheet files

Options:
  --pkpt <file>   pKPT-Full data (.csv, .xlsx, .xls)
  --y1 <file>     Y1 Full data
  --y2 <file>     Y2 Full data
  -o, --out <file>  Output JSON (default: assets/samples.json)
  --source <text>   Value for "sourceFile" in JSON (default: merged file names)
  --sheet <name>    Excel only: sheet tab name (default: first sheet)

Positional (alternative to --pkpt/--y1/--y2):
  <pkptFile> <y1File> <y2File>

Example:
  node jsontool/merge-three-sheets.mjs --pkpt data/pkpt.csv --y1 data/y1.csv --y2 data/y2.csv
`);
}

function parseArgs(argv) {
  const out = { pkpt: null, y1: null, y2: null, output: DEFAULT_OUT, source: null, sheet: null };
  const positional = [];

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') return { help: true };
    if (a === '--pkpt') {
      out.pkpt = argv[++i];
      continue;
    }
    if (a === '--y1') {
      out.y1 = argv[++i];
      continue;
    }
    if (a === '--y2') {
      out.y2 = argv[++i];
      continue;
    }
    if (a === '-o' || a === '--out') {
      out.output = path.resolve(argv[++i]);
      continue;
    }
    if (a === '--source') {
      out.source = argv[++i];
      continue;
    }
    if (a === '--sheet') {
      out.sheet = argv[++i];
      continue;
    }
    if (a.startsWith('-')) {
      console.error('Unknown option:', a);
      process.exit(1);
    }
    positional.push(a);
  }

  if (!out.pkpt && positional[0]) out.pkpt = positional[0];
  if (!out.y1 && positional[1]) out.y1 = positional[1];
  if (!out.y2 && positional[2]) out.y2 = positional[2];

  return { ...out, help: false };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    process.exit(0);
  }

  const { pkpt, y1, y2, output, source, sheet } = args;
  if (!pkpt || !y1 || !y2) {
    console.error('Missing files: need --pkpt, --y1, and --y2 (or three positional paths).\n');
    printHelp();
    process.exit(1);
  }

  const resolve = (p) => path.resolve(p);
  const pkptPath = resolve(pkpt);
  const y1Path = resolve(y1);
  const y2Path = resolve(y2);

  const sheetOpts = sheet ? { sheetName: sheet } : {};

  const rowsByProgram = {
    pkpt: readRowsFromFile(pkptPath, sheetOpts),
    y1: readRowsFromFile(y1Path, sheetOpts),
    y2: readRowsFromFile(y2Path, sheetOpts),
  };

  const sourceLabel =
    source ??
    `${path.basename(pkptPath)} + ${path.basename(y1Path)} + ${path.basename(y2Path)}`;

  const dataset = buildSamplesJson(rowsByProgram, { sourceLabel });

  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify(dataset, null, 2) + '\n', 'utf8');

  const total = dataset.sheets.reduce((n, s) => n + s.rows.length, 0);
  console.log(
    `Wrote ${dataset.sheets.length} sheets (${total} rows) -> ${output}\n` +
      `  pKPT: ${rowsByProgram.pkpt.length}  Y1: ${rowsByProgram.y1.length}  Y2: ${rowsByProgram.y2.length}`
  );
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
