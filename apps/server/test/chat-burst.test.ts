import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inputBurst } from '../src/chat-burst.js';
import { chatContext } from '../src/chat-context.js';

const row = (ms: number, text = '合成消息', due = 0) => ({
  created_at: new Date(ms),
  due_at: new Date(due),
  text,
});

test('consecutive input waits for silence, including a follow-up just after the old claim time', () => {
  const rows = [row(0), row(3349)];
  assert.equal(inputBurst(rows.slice(0, 1), 3176).length, 0);
  assert.equal(inputBurst(rows, 4409).length, 0);
  assert.equal(inputBurst(rows, 7348).length, 0);
  assert.deepEqual(inputBurst(rows, 7349), rows);
  assert.equal(inputBurst([row(0, 'busy', 480000)], 479999).length, 0);
  assert.equal(inputBurst([row(0, 'busy', 480000)], 480000).length, 1);
});

test('natural groups contain more than two inputs but preserve separate messages after a pause', () => {
  const rows = [row(0), row(1000), row(2000), row(7000)];
  assert.deepEqual(inputBurst(rows, 11000), rows.slice(0, 3));
  const continuous = [0, 3000, 6000, 9000, 11999, 12000].map((ms) => row(ms));
  assert.equal(inputBurst(continuous, 11999).length, 0);
  assert.deepEqual(inputBurst(continuous, 12000), continuous.slice(0, 5));
});

test('claimed input fits the provider context by count and UTF-8 bytes', () => {
  const rows = Array.from({ length: 21 }, () => row(0));
  assert.equal(inputBurst(rows, 4000).length, 20);
  const long = [row(0, '字'.repeat(2000)), row(1, '字'.repeat(2000)), row(2)];
  assert.deepEqual(inputBurst(long, 4001), long.slice(0, 2));
  for (const batch of [inputBurst(rows, 4000), inputBurst(long, 4001)]) {
    const supplied = batch.map((message) => ({ role: 'user' as const, content: message.text }));
    const actual = chatContext([{ role: 'assistant', content: 'older history' }, ...supplied]);
    assert.deepEqual(
      actual.filter((turn) => turn.role === 'user'),
      supplied,
    );
  }
});
