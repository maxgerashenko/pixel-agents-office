import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { planAssignment, run } from './assign-area.mjs';

const layout = () => ({
  areas: [
    { label: 'LOCAL', color: '#f00' },
    { label: 'CLOUD', color: '#ff0' },
  ],
  areaTiles: ['LOCAL', null, 'CLOUD', 'LOCAL'],
});
const config = () => ({
  standalone: { areaMappings: { Mac_a: ['LOCAL'], Mac_b: [], other: ['CLOUD'] } },
  vscode: { areaMappings: { Mac_a: ['LOCAL'] } },
  directories: [{ name: 'Mac_picker', path: '/x' }],
});

test('renames the Area and maps every Mac_* Directory', () => {
  const p = planAssignment(layout(), config());
  assert.deepEqual(
    p.layout.areas.map((a) => a.label),
    ['Local to Mac', 'CLOUD'],
  );
  assert.deepEqual(p.layout.areaTiles, ['Local to Mac', null, 'CLOUD', 'Local to Mac']);
  const m = p.config.standalone.areaMappings;
  assert.deepEqual(m.Mac_a, ['Local to Mac']);
  assert.deepEqual(m.Mac_b, ['Local to Mac']);
  assert.deepEqual(m.Mac_picker, ['Local to Mac']);
  assert.deepEqual(m.other, ['CLOUD']);
  assert.deepEqual(p.config.vscode.areaMappings.Mac_a, ['Local to Mac']);
});

test('is idempotent', () => {
  const first = planAssignment(layout(), config());
  const second = planAssignment(first.layout, first.config);
  assert.deepEqual(second.changes, []);
});

test('picks up a new Mac_* Directory on a later run', () => {
  const first = planAssignment(layout(), config());
  const second = planAssignment(first.layout, first.config, { extras: ['Mac_new'] });
  assert.deepEqual(second.changes, ['map Mac_new to "Local to Mac"']);
});

test('errors when no Area can be renamed', () => {
  assert.match(planAssignment({ areas: [] }, {}).error, /No Area/);
});

test('dry run writes nothing, --write backs up first', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'assign-area-'));
  fs.writeFileSync(path.join(dir, 'layout.json'), JSON.stringify(layout()));
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config()));
  const before = fs.readFileSync(path.join(dir, 'config.json'), 'utf-8');
  run(['--state', dir], () => {});
  assert.equal(fs.readFileSync(path.join(dir, 'config.json'), 'utf-8'), before);
  run(['--state', dir, '--write'], () => {});
  const files = fs.readdirSync(dir);
  assert.equal(files.filter((f) => f.includes('.bak-')).length, 2);
  assert.equal(
    fs.readFileSync(
      path.join(
        dir,
        files.find((f) => f.startsWith('config.json.bak-')),
      ),
      'utf-8',
    ),
    before,
  );
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf-8')).standalone.areaMappings
      .Mac_b,
    ['Local to Mac'],
  );
});
