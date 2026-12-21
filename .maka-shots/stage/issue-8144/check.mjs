/*
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const headless = args.includes('--headless');
const positionalArgs = args.filter((arg) => arg !== '--headless');
if (positionalArgs.length > 1 || positionalArgs.some((arg) => arg.startsWith('-'))) {
  throw new Error('Usage: node check.mjs [Maka checkout] [--headless]');
}
const checkout = resolve(positionalArgs[0] ?? '.');
const workbench = 'products/maka/workbench';
const source = resolve(checkout, workbench, 'app');
const git = (...args) => execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' }).trim();
const commit = git('rev-parse', 'HEAD');
const status = git('status', '--short');
console.log(`Maka ${commit} with Node ${process.version}`);
if (status) console.log('Checkout has local changes:\n' + status);

const { buildTableQuote, workbookRange } = await import(
  pathToFileURL(resolve(source, 'stageFileQuote.ts'))
);
const { parseCsvText } = await import(pathToFileURL(resolve(source, 'viewers/csvParser.ts')));
const capture = JSON.parse(readFileSync(new URL('workbook-preview.json', import.meta.url), 'utf8'));
const { initial, pageA, pageB, controlPage, stale, changed } = capture;
const file = '01-销售.xlsx';
const sheet = '核对样例';
const headers = ['A', 'B', 'C', 'D', 'E'];
const cell = (row, column) => ({ row, column });
const displayRows = [
  ['', '', '8800', '7900', '900'],
  ['', '', '10300', '10150', '150'],
  ['', '', '9600', '8900', '-700'],
];
const columnOrders = [
  [2, 3, 4], [2, 4, 3], [3, 2, 4], [3, 4, 2], [4, 2, 3], [4, 3, 2],
];

assert.equal(stale.kind, 'version_mismatch');
assert.equal(stale.currentVersion, changed.version);
assert.equal(initial.activeSheet, sheet);
assert.deepEqual(initial.headers, headers);
assert.deepEqual(initial.rows.slice(5, 8), displayRows);

const quote = (range, active, cached = []) =>
  buildTableQuote(range, { active, cached }, file, 'Preview values', 'Shortened');

let ranges = 0;
for (const order of columnOrders) {
  for (let startColumn = 0; startColumn < order.length; startColumn++) {
    for (let endColumn = startColumn; endColumn < order.length; endColumn++) {
      const columns = order.slice(startColumn, endColumn + 1);
      const names = columns.map((idx) => headers[idx]);
      for (let firstRow = 5; firstRow <= 7; firstRow++) {
        for (let lastRow = firstRow; lastRow <= 7; lastRow++) {
          const first = cell(firstRow, columns[0]);
          const last = cell(lastRow, columns.at(-1));
          const contiguous = columns.every((col, i) => col === columns[0] + i);
          const rowSpan = firstRow === lastRow
            ? String(firstRow + 1)
            : `${firstRow + 1}–${lastRow + 1}`;
          const address = contiguous
            ? columns.length === 1 && firstRow === lastRow
              ? `${names[0]}${firstRow + 1}`
              : `${names[0]}${firstRow + 1}:${names.at(-1)}${lastRow + 1}`
            : `${names.join(',')} · ${rowSpan}`;
          const rows = displayRows.slice(firstRow - 5, lastRow - 4).map((row, i) =>
            `${firstRow + i + 1} ${JSON.stringify(columns.map((col) => row[col]))}`
          );
          const text = [`${file} · ${sheet} · ${address} · Preview values`, ...rows].join('\n');
          for (const [start, end] of [[first, last], [last, first]]) {
            const range = workbookRange({ ...start, range: { start, end } }, headers, [0, 1, ...order]);
            assert.deepEqual(range, { firstRow, lastRow, columns, address });
            const result = quote(range, pageA, [controlPage, pageB]);
            assert.equal(result.kind, 'ready');
            assert.equal(result.quote.text, text);
            assert.equal(result.quote.label, `${address} · ${sheet} · ${file}`);
            if (lastRow >= pageB.rowOffset) {
              assert.equal(quote(range, pageA, [controlPage]).kind, 'missing');
              assert.equal(quote(range, pageA, [changed]).kind, 'missing');
            }
            ranges++;
          }
        }
      }
    }
  }
}
console.log(`Workbook source addresses and values matched in ${ranges} selections.`);

const csvBoundary = (lines) => {
  const note = Array(lines).fill('line').join('\n');
  const data = parseCsvText(`id;note;score\n1;"${note}";98\n2;ok;95\n`);
  return [data.delimiter, data.columnCount, data.rowCount, data.rows[0]?.[2] ?? null];
};
assert.deepEqual(csvBoundary(23), [';', 3, 2, '98']);
const afterBoundary = csvBoundary(24);
if (JSON.stringify(afterBoundary) === JSON.stringify([';', 3, 2, '98'])) {
  console.log('Issue #8315: the 24-line quoted CSV field keeps the score in column C.');
} else if (JSON.stringify(afterBoundary) === JSON.stringify([',', 1, 25, null])) {
  console.log('Issue #8315: the known 24-line delimiter regression is present.');
} else {
  throw new Error(`Unexpected CSV boundary result: ${JSON.stringify(afterBoundary)}`);
}

const run = (command, args) => {
  const result = spawnSync(command, args, { cwd: checkout, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
};
const tests = ['stageFileQuote', 'spreadsheet', 'roomMessage', 'pdfTransport', 'csvParser'];
run(process.execPath, [
  '--test', '--test-concurrency=1', ...tests.map((name) => `${workbench}/tests/${name}.test.mjs`),
]);
if (headless) {
  run('cargo', [
    'test', '--frozen', '-p', 'maka-workbench',
    '--test', 'spreadsheet_viewer',
    '--test', 'csv_table_viewer',
    '--test', 'docx_document_viewer',
    '--test', 'pdf_viewer',
    '--test', 'stage_session_isolation',
    '--', '--test-threads=1',
  ]);
}
