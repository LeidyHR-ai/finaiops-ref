import XLSX from 'xlsx';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const srcDir = path.join(root, 'spec');
const outDir = path.join(root, 'master');
fs.mkdirSync(outDir, { recursive: true });

const sources = [
  { file: 'KPI.xlsx', prefix: 'kpi' },
  { file: 'Usecases.xlsx', prefix: 'usecases' },
];

const DIACRITICS = /[̀-ͯ]/g;

const written = [];
for (const { file, prefix } of sources) {
  const fullPath = path.join(srcDir, file);
  if (!fs.existsSync(fullPath)) {
    console.warn(`[skip] ${file} no existe en ${srcDir}`);
    continue;
  }
  const wb = XLSX.readFile(fullPath, { cellDates: true });
  const usedSlugs = new Map();
  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const csv = XLSX.utils.sheet_to_csv(ws, { blankrows: false });
    let safeSheet = sheetName
      .normalize('NFD')
      .replace(DIACRITICS, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    if (!safeSheet) safeSheet = 'sheet';
    const count = usedSlugs.get(safeSheet) ?? 0;
    if (count > 0) safeSheet = `${safeSheet}-${count + 1}`;
    usedSlugs.set(safeSheet.replace(/-\d+$/, ''), count + 1);
    const outPath = path.join(outDir, `${prefix}__${safeSheet}.csv`);
    fs.writeFileSync(outPath, csv, 'utf8');
    written.push(`${path.relative(root, outPath)}  (hoja original: "${sheetName}")`);
  }
}

console.log(`Convertí ${written.length} hojas:`);
for (const p of written) console.log(`  - ${p}`);
