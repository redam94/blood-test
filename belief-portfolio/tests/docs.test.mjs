// The package's documents are written from its source. This fails when one has changed without the other.
import test from 'node:test';
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';

test('the pages of the site match the documents', () => {
  const r = spawnSync(process.execPath, [new URL('../docs-site.mjs', import.meta.url).pathname, '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('the documents of ppl match its source, and nothing in its API lacks a description', () => {
  const r = spawnSync(process.execPath, [new URL('../ppl/docs/build.mjs', import.meta.url).pathname, '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});
