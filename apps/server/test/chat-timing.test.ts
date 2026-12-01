import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replyDelay, sessionEnded } from '../src/chat-timing.js';
test('reply cooling follows current activity; session closes only after both read and ten idle minutes', () => {
  assert.equal(
    replyDelay('work', () => 0),
    60000,
  );
  assert.equal(
    replyDelay('sleep', () => 1),
    300000,
  );
  assert.equal(
    replyDelay('rest', () => 0),
    12000,
  );
  const sent = new Date('2026-12-01T10:00:00Z'),
    read = new Date('2026-12-01T10:02:00Z');
  assert.equal(sessionEnded(sent, null, new Date('2026-12-01T11:00:00Z')), false);
  assert.equal(sessionEnded(sent, read, new Date('2026-12-01T10:11:59Z')), false);
  assert.equal(sessionEnded(sent, read, new Date('2026-12-01T10:12:00Z')), true);
});
