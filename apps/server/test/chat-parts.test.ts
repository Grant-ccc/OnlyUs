import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replyParts, partDelay } from '../src/chat-parts.js';
test('chat keeps short replies intact and splits only deliberate paragraph boundaries', () => {
  assert.deepEqual(replyParts('好。'), ['好。']);
  assert.deepEqual(replyParts('```\ncode\n```'), ['```\ncode\n```']);
  assert.deepEqual(replyParts('行，那先放着。\n\n见到你再说。'), [
    '行，那先放着。',
    '见到你再说。',
  ]);
  assert.deepEqual(replyParts('一句。另一句！https://example.com/a.b'), [
    '一句。另一句！https://example.com/a.b',
  ]);
  assert.deepEqual(replyParts('一\n二\n三\n四'), ['一', '二', '三\n\n四']);
  assert(partDelay('短') >= 1000 && partDelay('长'.repeat(1000)) <= 3000);
});
