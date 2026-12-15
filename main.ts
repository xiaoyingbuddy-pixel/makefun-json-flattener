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

// A row fills only a handful of the columns (most cells are empty), so write
// the filled cells and the runs of commas between them rather than joining n
// cells for every row: O(fields) per row instead of O(columns).
const pos: number[] = [];
const val: string[] = [];
for (let r = 0; r < rows.length; r++) {
  const flat = rows[r];
  const k = flat.length >> 1;
  pos.length = 0;
  val.length = 0;
  for (let j = 0; j < k; j++) {
    pos.push(at.get(flat[j << 1])!);
    val.push(csvField(flat[(j << 1) + 1]));
  }
  // Insertion sort by column index; k is small (about a dozen).
  for (let a = 1; a < k; a++) {
    const p = pos[a];
    const v = val[a];
    let b = a - 1;
    while (b >= 0 && pos[b] > p) {
      pos[b + 1] = pos[b];
      val[b + 1] = val[b];
      b--;
    }
    pos[b + 1] = p;
    val[b + 1] = v;
  }
  if (k === 0) {
    out += (n > 1 ? ','.repeat(n - 1) : '') + '\n';
    continue;
  }
  out += ','.repeat(pos[0]) + val[0];
  for (let a = 1; a < k; a++) out += ','.repeat(pos[a] - pos[a - 1]) + val[a];
  out += ','.repeat(n - 1 - pos[k - 1]) + '\n';
}

writeFileSync(OUT + '/' + id + '.out', out);
