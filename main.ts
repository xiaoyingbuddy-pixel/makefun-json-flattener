// Fastest nested JSON flattener to dotted CSV — make.fun bounty entry.
// Reads the one test file in $MAKEFUN_INPUT_DIR (fallback /input) and writes
// <id>.out into $MAKEFUN_OUTPUT_DIR (fallback /output).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const IN = process.env.MAKEFUN_INPUT_DIR || '/input';
const OUT = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const inName = readdirSync(IN).find((f) => f.endsWith('.in'))!;
const id = inName.slice(0, -3);
const text = readFileSync(IN + '/' + inName, 'utf8');

const data: any[] = JSON.parse(text);

// A CSV field needs quoting exactly when it holds a comma, a quote, LF or CR.
const NEEDS = /[",\n\r]/;

function squote(s: string): string {
  return '"' + s.replace(/"/g, '""') + '"';
}

function csvField(v: any): string {
  if (v === null) return '';
  const t = typeof v;
  if (t === 'string') {
    return NEEDS.test(v) ? squote(v) : v;
  }
  if (t === 'number' || t === 'boolean') return String(v);
  // Arrays stay JSON text, compact, inside one quoted CSV field.
  const s = JSON.stringify(v);
  return NEEDS.test(s) ? squote(s) : s;
}

// Flatten one row into [columnName, rawValue, columnName, rawValue, ...].
// Nested plain objects recurse with dotted names; arrays and scalars are cells.
function flatten(o: any, prefix: string, out: any[]): void {
  for (const k in o) {
    const v = o[k];
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      flatten(v, prefix + k + '.', out);
    } else {
      out.push(prefix + k, v);
    }
  }
}

const cols = new Set<string>();
const rows: any[][] = [];
for (let i = 0; i < data.length; i++) {
  const flat: any[] = [];
  flatten(data[i], '', flat);
  for (let j = 0; j < flat.length; j += 2) cols.add(flat[j]);
  rows.push(flat);
}

// Default string order: UTF-16 code units, whole names.
const names = [...cols].sort();
const at = new Map<string, number>();
for (let i = 0; i < names.length; i++) at.set(names[i], i);
const n = names.length;

let out = names.map((s) => (NEEDS.test(s) ? squote(s) : s)).join(',') + '\n';

const cells: string[] = new Array(n).fill('');
for (let r = 0; r < rows.length; r++) {
  cells.fill('');
  const flat = rows[r];
  for (let j = 0; j < flat.length; j += 2) {
    cells[at.get(flat[j])!] = csvField(flat[j + 1]);
  }
  out += cells.join(',') + '\n';
}

writeFileSync(OUT + '/' + id + '.out', out);
