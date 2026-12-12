// Parsed data files. CSVs are imported raw at build time; nothing here runs in the browser.
import buildLogCsv from '../data/build-log.csv?raw';
import dropErrorCsv from '../data/drop-error.csv?raw';
import evidenceJson from '../data/evidence.json';

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

export interface Session { date: string; task: string; aarav: number; abhinav: number }
export interface DropPoint { height: number; error: number }

export const buildLogRows = parseCsv(buildLogCsv);
export const sessions: Session[] = buildLogRows.slice(1).flatMap(([date, task, a, b]) => {
  const aarav = Number(a), abhinav = Number(b);
  if (!date || !Number.isFinite(aarav) || !Number.isFinite(abhinav)) {
    console.warn(`build-log.csv: skipped a row that failed to parse (${date ?? '?'})`);
    return [];
  }
  return [{ date, task: task.trim(), aarav, abhinav }];
});
export const totalHours = sessions.reduce((s, r) => s + r.aarav + r.abhinav, 0);

export const dropRows = parseCsv(dropErrorCsv);
export const dropPoints: DropPoint[] = dropRows.slice(1).map(([h, e]) => ({ height: Number(h), error: Number(e) }));

export interface EvidenceItem { id: string; type: string; title: string; date: string; file: string; alt: string }
export const evidence = evidenceJson as EvidenceItem[];
export const evidenceById = (id: string) => evidence.find((e) => e.id === id);

export const buildLogCsvText = buildLogCsv;
export const dropErrorCsvText = dropErrorCsv;
