import raw from '@/assets/samples.json';

export type CellValue = string | number | boolean | null;

/** Row from pKPT-Full / Y1 Full / Y2 Full after import cleanup + cross-sheet flags (pkpt, y1, y2). */
export type FullBeneficiaryRow = Record<string, CellValue>;

export type SampleSheetBundle = {
  name: string;
  rows: FullBeneficiaryRow[];
};

export type SampleDataset = {
  generatedAt: string;
  sourceFile: string;
  sheets: SampleSheetBundle[];
};

export const sampleDataset = raw as SampleDataset;

export type SampleProgramSlug = 'pkpt' | 'y1' | 'y2';
export type SampleProgramKind = SampleProgramSlug | 'all';

const SHEET_NAME_BY_SLUG: Record<SampleProgramSlug, string> = {
  pkpt: 'pKPT-Full',
  y1: 'Y1 Full',
  y2: 'Y2 Full',
};

const PROGRAM_SLUGS: SampleProgramSlug[] = ['pkpt', 'y1', 'y2'];

/** Match the same beneficiary across sheets (aligned with import script). */
export function beneficiaryIdentityKey(row: FullBeneficiaryRow): string | null {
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

function mergeBeneficiaryRows(a: FullBeneficiaryRow, b: FullBeneficiaryRow): FullBeneficiaryRow {
  const out: FullBeneficiaryRow = { ...a, ...b };
  out.pkpt = Boolean(a.pkpt) || Boolean(b.pkpt);
  out.y1 = Boolean(a.y1) || Boolean(b.y1);
  out.y2 = Boolean(a.y2) || Boolean(b.y2);
  return out;
}

/** Unique beneficiaries across pKPT-Full, Y1 Full, and Y2 Full (deduped by identity). */
export function sampleRowsAllMerged(): FullBeneficiaryRow[] {
  const map = new Map<string, FullBeneficiaryRow>();
  let anon = 0;
  for (const slug of PROGRAM_SLUGS) {
    const sheetName = SHEET_NAME_BY_SLUG[slug];
    const sheet = sampleDataset.sheets.find((s) => s.name === sheetName);
    for (const row of sheet?.rows ?? []) {
      const id = beneficiaryIdentityKey(row) ?? `anon:${anon++}`;
      const existing = map.get(id);
      if (!existing) {
        map.set(id, { ...row });
      } else {
        map.set(id, mergeBeneficiaryRows(existing, row));
      }
    }
  }
  return Array.from(map.values());
}

export function sampleRowsForProgram(kind: SampleProgramKind): FullBeneficiaryRow[] {
  if (kind === 'all') {
    return sampleRowsAllMerged();
  }
  const name = SHEET_NAME_BY_SLUG[kind];
  const sheet = sampleDataset.sheets.find((s) => s.name === name);
  return sheet?.rows ?? [];
}

export const SAMPLE_PROGRAM_LABELS: Record<SampleProgramKind, string> = {
  all: 'All',
  pkpt: 'PKPT',
  y1: 'Y1',
  y2: 'Y2',
};

/** Preferred column order in list/detail UI (others follow alphabetically). */
export const FULL_SHEET_COLUMN_ORDER = [
  'S.No',
  'Aadhar',
  'Name',
  'Phone',
  'Gender',
  'Village',
  'Block',
  'Panchayat',
  'Post Office',
  'Dist',
  'Latitude',
  'Longitude',
  'Cookstove Number',
  'Benefited Date',
  'Certificate',
  'pkpt',
  'y1',
  'y2',
] as const;

export function orderedRowEntries(row: FullBeneficiaryRow): [string, CellValue][] {
  const keys = Object.keys(row);
  const seen = new Set<string>();
  const ordered: [string, CellValue][] = [];
  for (const k of FULL_SHEET_COLUMN_ORDER) {
    if (keys.includes(k) && row[k] !== undefined && row[k] !== null && row[k] !== '') {
      ordered.push([k, row[k]]);
      seen.add(k);
    }
  }
  const rest = keys.filter((k) => !seen.has(k)).sort((a, b) => a.localeCompare(b));
  for (const k of rest) {
    const v = row[k];
    if (v === undefined || v === null || v === '') continue;
    ordered.push([k, v]);
  }
  return ordered;
}

/** 12-digit Aadhaar from row, or null if missing/invalid. */
export function aadharDigits12FromRow(row: FullBeneficiaryRow): string | null {
  const raw = row.Aadhar != null ? String(row.Aadhar) : '';
  const d = raw.replace(/\D/g, '');
  return d.length === 12 ? d : null;
}

export function cookstoveNumberFromRow(row: FullBeneficiaryRow): string {
  const v = row['Cookstove Number'];
  if (v == null || v === '') return '';
  return String(v).trim();
}

export function rowTitle(row: FullBeneficiaryRow): string {
  const name = row.Name;
  if (typeof name === 'string' && name.trim()) return name.trim();
  const no = row['S.No'];
  if (no !== null && no !== undefined && String(no).trim()) return String(no);
  return 'Record';
}

export function rowSubtitle(row: FullBeneficiaryRow): string {
  const parts: string[] = [];
  const v = row.Village;
  if (typeof v === 'string' && v.trim()) parts.push(v.trim());
  const p = row.Phone;
  if (p !== null && p !== undefined && String(p).trim()) parts.push(String(p));
  return parts.join(' · ');
}

export type GeoFieldKey = 'Dist' | 'Block' | 'Village';

export function geoCellString(row: FullBeneficiaryRow, key: GeoFieldKey): string {
  const v = row[key];
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

export function uniqueDistrictsFromRows(rows: FullBeneficiaryRow[]): string[] {
  const set = new Set<string>();
  for (const row of rows) {
    const d = geoCellString(row, 'Dist');
    if (d) set.add(d);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function uniqueBlocksForDistrict(rows: FullBeneficiaryRow[], district: string): string[] {
  if (!district) return [];
  const set = new Set<string>();
  for (const row of rows) {
    if (geoCellString(row, 'Dist') !== district) continue;
    const b = geoCellString(row, 'Block');
    if (b) set.add(b);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function uniqueVillagesForDistrictBlock(
  rows: FullBeneficiaryRow[],
  district: string,
  block: string
): string[] {
  if (!district || !block) return [];
  const set = new Set<string>();
  for (const row of rows) {
    if (geoCellString(row, 'Dist') !== district || geoCellString(row, 'Block') !== block) continue;
    const v = geoCellString(row, 'Village');
    if (v) set.add(v);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function filterRowsByDistrictBlockVillage(
  rows: FullBeneficiaryRow[],
  district: string,
  block: string,
  village: string
): FullBeneficiaryRow[] {
  return rows.filter(
    (row) =>
      geoCellString(row, 'Dist') === district &&
      geoCellString(row, 'Block') === block &&
      geoCellString(row, 'Village') === village
  );
}
