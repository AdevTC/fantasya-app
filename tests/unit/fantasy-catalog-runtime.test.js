import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ADDITIVE_GROUPS } from '../../scripts/production-functions-inventory.mjs';

function productionManifest() {
  const outputDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'fantasya-fantasy-manifest-'));
  const outputPath = path.join(outputDirectory, 'functions.json');
  try {
    const result = spawnSync(
      process.execPath,
      [path.resolve('functions/node_modules/firebase-functions/lib/bin/firebase-functions.js')],
      {
        cwd: path.resolve('functions'),
        encoding: 'utf8',
        env: {
          ...process.env,
          FUNCTIONS_EMULATOR: 'false',
          GCLOUD_PROJECT: 'fantasya-production',
          FUNCTIONS_MANIFEST_OUTPUT_PATH: outputPath,
        },
      },
    );
    assert.equal(result.status, 0, `manifest generation failed:\n${result.stderr || result.stdout}`);
    return JSON.parse(fs.readFileSync(outputPath, 'utf8'));
  } finally {
    fs.rmSync(outputDirectory, { recursive: true, force: true });
  }
}

test('production manifest exports the Fantasy catalog group with a daily schedule and no secrets', () => {
  const manifest = productionManifest();
  for (const name of ADDITIVE_GROUPS['functions-fantasy-catalog']) {
    assert.ok(manifest.endpoints[name], `${name} must be deployable`);
    assert.deepEqual(manifest.endpoints[name].region, ['us-central1']);
    assert.equal(manifest.endpoints[name].secretEnvironmentVariables, undefined);
  }
  const daily = manifest.endpoints.syncFantasyCatalogDaily;
  assert.equal(daily.scheduleTrigger.schedule, '0 6 * * *');
  assert.equal(daily.scheduleTrigger.timeZone, 'Europe/Madrid');
  assert.ok(manifest.endpoints.syncFantasyCatalogV2.callableTrigger);
  assert.equal(manifest.endpoints.syncLaLigaPlayersV2, undefined, 'the old sync stays local only');
});

test('the catalog panel is on locally and only behind an explicit flag in production', async () => {
  const { resolveFantasyCatalogEnabled, assertFantasyCatalogEnabled } = await import(
    new URL('../../src/config/capability-policy.js', import.meta.url)
  );
  assert.equal(resolveFantasyCatalogEnabled({ isDev: true, isUsingEmulators: true }), true);
  assert.equal(resolveFantasyCatalogEnabled({ isDev: false, isUsingEmulators: false }), false);
  assert.equal(resolveFantasyCatalogEnabled({ isDev: false, isUsingEmulators: false, flag: 'true' }), true);
  assert.equal(resolveFantasyCatalogEnabled({ isDev: false, isUsingEmulators: false, flag: '1' }), false);
  assert.throws(() => assertFantasyCatalogEnabled(false), (error) => error.code === 'failed-precondition');
});

test('the catalog client only calls the shared callables through its own gate', () => {
  const api = fs.readFileSync('src/services/admin-api.js', 'utf8');
  for (const name of ['syncFantasyCatalogV2', 'getFantasyCatalogStatusV2', 'rebuildPlayersCatalogV2']) {
    assert.match(api, new RegExp(`assertFantasyCatalogEnabled\\(fantasyCatalogEnabled\\);\\s*return call\\('${name}'`));
  }
  const panel = fs.readFileSync('src/components/FantasyCatalogSync.jsx', 'utf8');
  assert.doesNotMatch(panel, /\bfetch\(|llt-services/);
});
