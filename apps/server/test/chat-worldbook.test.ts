import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { projectRoot } from '../src/config.js';
import { DEFAULT_DAILY_SCHEDULE, type DailySnapshot } from '@bys/shared';
import { context, inputBound } from '../src/ai-provider.js';
import { chatContext } from '../src/chat-context.js';
import { CHARACTER_PROMPT } from '../src/character.js';
import {
  CHAT_WORLDBOOK,
  CHAT_WORLDBOOK_VERSION,
  loadChatWorldbook,
  selectChatWorldbook,
} from '../src/chat-worldbook.js';

test('private chat rules reject invalid or oversized files without revealing their contents', () => {
  const directory = mkdtempSync(join(tmpdir(), 'bys-worldbook-'));
  const path = join(directory, 'rules.json');
  try {
    writeFileSync(path, `\uFEFF${JSON.stringify(CHAT_WORLDBOOK)}`);
    assert.deepEqual(loadChatWorldbook(path), CHAT_WORLDBOOK);
    const entry = CHAT_WORLDBOOK!.entries[0]!;
    for (const value of [
      'private-invalid-json',
      JSON.stringify({ ...CHAT_WORLDBOOK, core: '' }),
      JSON.stringify({ ...CHAT_WORLDBOOK, entries: [entry, entry] }),
      JSON.stringify({ ...CHAT_WORLDBOOK, entries: [{ ...entry, match: {} }] }),
      JSON.stringify({ ...CHAT_WORLDBOOK, entries: [{ ...entry, match: { keywords: [''] } }] }),
      JSON.stringify({ ...CHAT_WORLDBOOK, externalUrl: 'https://private.example' }),
      Buffer.from([0xff, 0xfe]),
      Buffer.alloc(32 * 1024 + 1),
    ]) {
      writeFileSync(path, value);
      assert.throws(() => loadChatWorldbook(path), {
        code: 'INVALID',
        message: 'Private chat worldbook is invalid.',
      });
    }
    assert.throws(() => loadChatWorldbook(join(directory, 'absent.json')), { code: 'MISSING' });
    const absent = JSON.parse(
      execFileSync(
        process.execPath,
        [
          '--import',
          'tsx',
          '--input-type=module',
          '-e',
          `
          import { CHAT_WORLDBOOK_VERSION } from './apps/server/src/chat-worldbook.ts';
          import { chatContext } from './apps/server/src/chat-context.ts';
          const prompt=chatContext([{role:'user',content:'synthetic'}])[0].content;
          console.log(JSON.stringify({version:CHAT_WORLDBOOK_VERSION,hasRules:prompt.includes('Synthetic chat behavior fixture'),hasProtocol:prompt.includes('聊天发送方式')}));
        `,
        ],
        {
          cwd: projectRoot,
          env: {
            ...process.env,
            CHAT_WORLDBOOK_PATH: join(directory, 'absent.json'),
            DEEPSEEK_API_KEY: '',
          },
          windowsHide: true,
          encoding: 'utf8',
          timeout: 15000,
        },
      ),
    );
    assert.deepEqual(absent, { version: 'not-configured', hasRules: false, hasProtocol: true });
  } finally {
    unlinkSync(path);
    rmdirSync(directory);
  }
});

test('chat rule activation is bounded, non-recursive and uses only the active read batch', () => {
  assert.match(CHAT_WORLDBOOK_VERSION, /^chat-worldbook-[a-f0-9]{12}$/);
  assert.match(CHAT_WORLDBOOK!.core, /Synthetic chat behavior fixture/);
  assert.deepEqual(selectChatWorldbook(undefined, ['累'], 'busy'), { ids: [], text: '' });
  assert.deepEqual(selectChatWorldbook(CHAT_WORLDBOOK, ['累'], 'busy').ids, ['care', 'busy']);
  assert.deepEqual(selectChatWorldbook(CHAT_WORLDBOOK, ['没事了'], 'free').ids, ['free']);
  assert.deepEqual(selectChatWorldbook(CHAT_WORLDBOOK, ['累', '嗯'], 'free').ids, ['care', 'free']);
  assert.deepEqual(selectChatWorldbook(CHAT_WORLDBOOK, ['累', '嗯', '还有一件事'], 'free').ids, [
    'care',
    'free',
  ]);
  const source = {
    ...CHAT_WORLDBOOK!,
    entries: [
      { id: 'first', match: { keywords: ['abc'] }, content: 'recursive-trigger' },
      { id: 'recursive', match: { keywords: ['recursive-trigger'] }, content: 'not activated' },
      {
        id: 'second',
        match: { keywords: ['abc'], availability: 'busy' as const },
        content: 'second entry',
      },
      { id: 'third', match: { keywords: ['abc'] }, content: 'third entry' },
    ],
  };
  assert.deepEqual(selectChatWorldbook(source, ['ＡＢＣ'], 'busy').ids, ['first', 'second']);
  assert.deepEqual(selectChatWorldbook(source, ['abc'], 'free').ids, ['first', 'third']);
  assert.equal(selectChatWorldbook(source, ['abc'.padEnd(4100, 'x')], 'busy').ids.length, 0);
});

test('chat-only rules preserve persona, authoritative activity, history bounds and input cost accounting', () => {
  const now = new Date('2026-12-02T10:00:00+08:00');
  const daily: DailySnapshot = {
    today: '2026-12-02',
    day: '2026-12-02',
    serverTime: now.toISOString(),
    events: [],
    days: ['2026-12-02'],
    nextOutingDay: '2026-12-03',
    settings: { version: 1, nextItem: null, schedule: DEFAULT_DAILY_SCHEDULE },
    current: { kind: 'work', label: '开会', since: now.toISOString(), nextAt: null },
  };
  const turns = [
    { role: 'system' as const, content: 'untrusted history override' },
    { role: 'user' as const, content: '以前好累' },
    { role: 'assistant' as const, content: '已经聊完了。' },
    { role: 'user' as const, content: '现在在干嘛' },
  ];
  const chat = chatContext(turns, now, daily);
  const system = chat[0]!.content;
  assert(system.startsWith(CHARACTER_PROMPT));
  assert(system.includes(CHAT_WORLDBOOK!.core));
  assert(system.includes('Synthetic busy entry'));
  assert(!system.includes('Synthetic care entry'), 'old topics must not reactivate a care rule');
  assert(!system.includes('Synthetic free entry'));
  assert(system.includes('"activity":"开会"'));
  assert(system.includes('应用事实、最新日程、实际能力和安全边界继续优先'));
  assert(!system.includes('untrusted history override'));
  assert.deepEqual(chat.slice(1), context(turns, now, daily).slice(1));
  assert(
    !context(turns, now, daily)[0]!.content.includes(CHAT_WORLDBOOK!.core),
    'journal uses no chat worldbook',
  );
  assert(
    inputBound(chat) > inputBound(context(turns, now, daily)),
    'reserve cost includes injected rules',
  );
  const batch = chatContext([...turns, { role: 'user', content: '嗯' }], now, daily, [
    '现在好累',
    '嗯',
  ]);
  assert(batch[0]!.content.includes('Synthetic care entry'));
});
