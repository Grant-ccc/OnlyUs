import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadCharacterPrompt } from '../src/character.js';
import { projectRoot } from '../src/config.js';

test('private preset validates UTF-8 and size; missing presets disable AI instead of restoring an old role', () => {
  const directory = mkdtempSync(join(tmpdir(), 'bys-character-'));
  const valid = join(directory, 'synthetic.txt');
  const invalid = join(directory, 'invalid.txt');
  const missing = join(directory, 'missing.txt');
  try {
    const text = `Synthetic long role\n${'测试文本'.repeat(3000)}`;
    writeFileSync(valid, `\uFEFF${text.replaceAll('\n', '\r\n')}`);
    assert.equal(loadCharacterPrompt(valid), text);
    for (const value of [
      Buffer.from('  \n'),
      Buffer.from([0xff, 0xfe]),
      Buffer.alloc(128 * 1024 + 1),
    ]) {
      writeFileSync(invalid, value);
      assert.throws(() => loadCharacterPrompt(invalid), { code: 'INVALID' });
    }
    assert.throws(() => loadCharacterPrompt(missing), { code: 'MISSING' });
    const probe = `
      import { aiConfig, context, inputBound } from './apps/server/src/ai-provider.ts';
      import { CHARACTER_VERSION } from './apps/server/src/character.ts';
      let code, bytes;
      try { bytes = inputBound(context([{role:'user',content:'synthetic'}])); }
      catch (error) { code = error.code; }
      console.log(JSON.stringify({enabled:!!aiConfig().key,version:CHARACTER_VERSION,code,bytes}));
    `;
    function inspect(path: string) {
      return JSON.parse(
        execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', probe], {
          cwd: projectRoot,
          env: {
            ...process.env,
            CHARACTER_PROMPT_PATH: path,
            DEEPSEEK_API_KEY: 'synthetic-not-real',
          },
          encoding: 'utf8',
          windowsHide: true,
          timeout: 15000,
        }),
      );
    }
    const loaded = inspect(valid);
    assert.equal(loaded.enabled, true);
    assert.ok(loaded.bytes > Buffer.byteLength(text, 'utf8'));
    assert.match(loaded.version, /^li-zeyan-private-[a-f0-9]{12}$/);
    const absent = inspect(missing);
    assert.equal(absent.enabled, false);
    assert.equal(absent.version, 'not-configured');
    assert.equal(absent.code, 'AI_CONFIG_ERROR');
  } finally {
    unlinkSync(valid);
    unlinkSync(invalid);
    rmdirSync(directory);
  }
});
