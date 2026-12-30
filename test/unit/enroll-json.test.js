import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readJsonFile, runEnroll } from '../../src/cli/enroll.js';
import { runUninstall } from '../../src/cli/uninstall.js';

const tempDir = () => mkdtempSync(join(tmpdir(), 'pacegate-json-'));
const cleanup = (dir) => rmSync(dir, { recursive: true, force: true });

test('readJsonFile: missing, empty, and object files keep their existing behavior', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  assert.equal(readJsonFile(join(dir, 'missing.json')), null);
  const empty = join(dir, 'empty.json');
  writeFileSync(empty, '  \n');
  assert.deepEqual(readJsonFile(empty), {});
  const object = join(dir, 'object.json');
  writeFileSync(object, '{"hooks": {}}');
  assert.deepEqual(readJsonFile(object), { hooks: {} });
});

test('readJsonFile: malformed JSON still reports the parse error', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const file = join(dir, 'bad.json');
  writeFileSync(file, '{broken');
  assert.throws(() => readJsonFile(file), /is not valid JSON.*will not overwrite it/);
});

test('readJsonFile: non-object JSON roots are rejected instead of dropped', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  for (const text of ['[]', '["hook"]', '"text"', '123', 'true', 'null']) {
    const file = join(dir, 'settings.json');
    writeFileSync(file, text);
    assert.throws(() => readJsonFile(file), /must contain a JSON object.*will not overwrite it/, text);
    assert.equal(readFileSync(file, 'utf8'), text, 'file is left untouched');
  }
});

test('enroll refuses non-object managed settings before writing or calling the server', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const settings = join(dir, 'managed-settings.json');
  writeFileSync(settings, '[]');

  await assert.rejects(
    runEnroll(['http://127.0.0.1:9', 'PG-XXXX', '--yes', '--managed-dir', dir], { log: () => {} }),
    /must contain a JSON object/,
  );
  assert.equal(readFileSync(settings, 'utf8'), '[]');
  assert.equal(existsSync(join(dir, 'pacegate')), false);
});

test('enroll refuses a non-object install manifest before writing or calling the server', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const runtime = join(dir, 'pacegate');
  mkdirSync(runtime);
  const manifest = join(runtime, 'install.json');
  writeFileSync(manifest, '[]');

  await assert.rejects(
    runEnroll(['http://127.0.0.1:9', 'PG-XXXX', '--yes', '--managed-dir', dir], { log: () => {} }),
    /must contain a JSON object/,
  );
  assert.equal(readFileSync(manifest, 'utf8'), '[]');
  assert.equal(existsSync(join(runtime, 'config.json')), false);
});

test('uninstall refuses non-object managed settings without touching the runtime', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const settings = join(dir, 'managed-settings.json');
  writeFileSync(settings, '[]');
  const runtime = join(dir, 'pacegate');
  mkdirSync(runtime);

  await assert.rejects(
    runUninstall(['--yes', '--managed-dir', dir], { log: () => {} }),
    /must contain a JSON object/,
  );
  assert.equal(readFileSync(settings, 'utf8'), '[]');
  assert.equal(existsSync(runtime), true);
});
