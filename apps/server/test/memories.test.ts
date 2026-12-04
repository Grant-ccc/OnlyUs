import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memorySuggestion, withMemories, relevantMemories } from '../src/memories.js';
import { MemoryInputSchema, MemoryEditSchema, type Memory } from '@bys/shared';
test('memory candidates need an explicit request and remain bounded; confirmation input is strict', () => {
  assert.equal(memorySuggestion('今天吃了蛋糕。'), null);
  assert.equal(memorySuggestion('他让我记住：某件事'), null);
  assert.equal(memorySuggestion('记住：' + '字'.repeat(301)), null);
  assert.deepEqual(memorySuggestion('记住：我不吃香菜'), {
    kind: 'preference',
    text: '我不吃香菜',
  });
  assert.equal(memorySuggestion('记住：下周准备验收')?.kind, 'ongoing');
  assert.equal(memorySuggestion('记住：我们说好一起看电影')?.kind, 'promise');
  assert(!MemoryInputSchema.safeParse({ kind: 'preference', text: '', expiresAt: null }).success);
  assert(
    !MemoryEditSchema.safeParse({
      version: 1,
      kind: 'preference',
      text: 'x',
      expiresAt: null,
      state: 'pending',
    }).success,
  );
});
test('bounded memory selection can retrieve an older relevant preference', () => {
  const records = Array.from(
    { length: 25 },
    (_, i) => ({ id: String(i), text: i === 24 ? '不吃香菜' : `合成记录${i}` }) as Memory,
  );
  const selected = relevantMemories(records, '这顿饭放了香菜吗');
  assert.equal(selected.length, 12);
  assert.equal(selected[0]!.id, '24');
});
test('confirmed memory is delimited as data and does not modify the owner preset or historical turns', () => {
  const memory = { kind: 'promise', text: '合成约定', expiresAt: null } as Memory;
  const turns = withMemories(
    [
      { role: 'system', content: 'original' },
      { role: 'user', content: '合成输入' },
    ],
    [memory],
  );
  assert(turns[0]!.content.startsWith('original'));
  assert(turns[0]!.content.includes('不把约定当成已经完成'));
  assert.equal(turns[1]!.content, '合成输入');
  assert(
    !withMemories([{ role: 'system', content: 'original' }], [])[0]!.content.includes('合成约定'),
  );
});
