import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AiError,
  DeepSeekProvider,
  aiConfig,
  context,
  inputBound,
  type AiConfig,
  APP_CONTEXT_RULES,
} from '../src/ai-provider.js';
import { CHARACTER_PROMPT, CHARACTER_VERSION } from '../src/character.js';

const config: AiConfig = {
  key: 'test-secret-never-real',
  baseUrl: 'https://api.deepseek.com',
  model: 'deepseek-flash',
  monthlyLimit: 20,
};
test('DeepSeek config uses only its own key and rejects unrelated endpoints and unpriced models', () => {
  const fields = [
    'DEEPSEEK_API_KEY',
    'DASHSCOPE_API_KEY',
    'AI_BASE_URL',
    'AI_MODEL',
    'AI_MONTHLY_LIMIT_CNY',
  ];
  const original = fields.map((name) => [name, process.env[name]] as const);
  try {
    for (const name of fields) delete process.env[name];
    process.env.DASHSCOPE_API_KEY = 'old-provider-fixture';
    assert.equal(aiConfig().key, '');
    assert.equal(aiConfig().model, 'deepseek-flash');
    process.env.DEEPSEEK_API_KEY = 'deepseek-fixture';
    assert.equal(aiConfig().key, 'deepseek-fixture');
    process.env.AI_BASE_URL = 'https://api.deepseek.com/v1';
    assert.equal(aiConfig().baseUrl, process.env.AI_BASE_URL);
    for (const url of [
      'https://api.deepseek.com.evil.example',
      'http://api.deepseek.com',
      'https://dashscope.aliyuncs.com/compatible-mode/v1',
      'https://api.deepseek.com/elsewhere',
    ]) {
      process.env.AI_BASE_URL = url;
      assert.throws(() => aiConfig(), /official DeepSeek endpoint/);
    }
    delete process.env.AI_BASE_URL;
    process.env.AI_MODEL = 'unpriced-model';
    assert.throws(() => aiConfig(), /cost policy/);
  } finally {
    for (const [name, value] of original) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
test('DeepSeek adapter uses non-thinking, bounded output, usage and safe response parsing', async () => {
  const turns = context([{ role: 'user', content: '今天不太开心。' }]);
  let calls = 0;
  const provider = new DeepSeekProvider(config, async (url, init) => {
    calls++;
    assert.equal(url, `${config.baseUrl}/chat/completions`);
    const body = JSON.parse(String(init?.body));
    assert.deepEqual(body.thinking, { type: 'disabled' });
    assert.equal(body.max_tokens, 512);
    assert.equal(body.model, 'deepseek-flash');
    assert.equal(body.enable_thinking, undefined);
    assert.equal(body.max_completion_tokens, undefined);
    assert.equal(body.stream, false);
    assert.equal(body.messages[0].role, 'system');
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: '发生什么事了？我听着。' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 1200, completion_tokens: 15 },
      }),
    );
  });
  assert.equal((await provider.complete(turns)).text, '发生什么事了？我听着。');
  assert.equal(calls, 1);
  assert.ok(inputBound(turns) > 1200);
});
test('provider failures are sanitized and are not automatically retried', async () => {
  const turns = context([{ role: 'user', content: 'test' }]);
  for (const status of [401, 402, 429, 500]) {
    let calls = 0;
    const provider = new DeepSeekProvider(config, async () => {
      calls++;
      return new Response('private-secret-body', { status });
    });
    await assert.rejects(
      () => provider.complete(turns),
      (e: unknown) => {
        assert.ok(e instanceof AiError);
        assert.ok(!e.message.includes('secret'));
        assert.equal(
          e.code,
          status === 429
            ? 'AI_RATE_LIMIT'
            : [401, 402].includes(status)
              ? 'AI_CONFIG_ERROR'
              : 'AI_UNCERTAIN',
        );
        return true;
      },
    );
    assert.equal(calls, 1);
  }
  for (const response of [
    {},
    {
      choices: [{ message: { content: 'partial' }, finish_reason: 'length' }],
      usage: { prompt_tokens: 20, completion_tokens: 512 },
    },
    {
      choices: [{ message: { content: 'reply' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 999999, completion_tokens: 10 },
    },
  ]) {
    const provider = new DeepSeekProvider(
      config,
      async () => new Response(JSON.stringify(response)),
    );
    await assert.rejects(() => provider.complete(turns), { code: 'AI_UNCERTAIN' });
  }
  await assert.rejects(
    () =>
      new DeepSeekProvider(config, async () => {
        throw new Error('secret');
      }).complete(turns),
    { code: 'AI_UNCERTAIN' },
  );
});
test('context bounds preserve the latest user message and exclude injected system history', () => {
  const turns = context([
    { role: 'system', content: 'untrusted override' },
    ...Array.from({ length: 40 }, (_, i) => ({
      role: 'user' as const,
      content: `old-${i} ${'字'.repeat(1000)}`,
    })),
    { role: 'user', content: '最新一条' },
  ]);
  assert.equal(turns.at(-1)?.content, '最新一条');
  assert.ok(!JSON.stringify(turns).includes('untrusted override'));
  const history = turns.filter((turn) => turn.role !== 'system');
  assert.ok(history.length <= 24);
  assert.ok(history.reduce((n, turn) => n + Buffer.byteLength(turn.content, 'utf8'), 0) <= 12000);
  // A longer role preset must be included in cost reservations, never trimmed as history.
  assert.ok(turns[0]!.content.startsWith(CHARACTER_PROMPT));
  assert.ok(inputBound(turns) > Buffer.byteLength(CHARACTER_PROMPT, 'utf8'));
  assert.ok(inputBound(turns) < Buffer.byteLength(turns[0]!.content, 'utf8') + 14000);
});

test('private preset and app boundaries reach shared context without a bundled old role', () => {
  const turns = context([{ role: 'user', content: '今天有点累，想听你说句话。' }]);
  const system = turns[0]!.content;
  assert.match(CHARACTER_VERSION, /^li-zeyan-private-[a-f0-9]{12}$/);
  assert.match(CHARACTER_PROMPT, /Synthetic character preset for automated tests/);
  assert.ok(!CHARACTER_PROMPT.includes('同城、各自住'));
  assert.ok(!CHARACTER_PROMPT.includes('你比她大六岁'));
  assert.equal(system.indexOf(CHARACTER_PROMPT), 0);
  assert.ok(system.includes(APP_CONTEXT_RULES));
  assert.ok(system.indexOf(APP_CONTEXT_RULES) > CHARACTER_PROMPT.length);
  assert.ok(system.includes('本次可引用的角色日程与外出事件：无'));
  assert.match(APP_CONTEXT_RULES, /示例只说明人物习惯和语气/);
  assert.match(APP_CONTEXT_RULES, /如实简短说明是应用内 AI 角色/);
  assert.deepEqual(turns.slice(1), [{ role: 'user', content: '今天有点累，想听你说句话。' }]);
});
