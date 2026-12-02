import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replyDelay, replyAvailability, readBatchGap, sessionEnded } from '../src/chat-timing.js';
test('reply cooling follows current activity; session closes only after both read and ten idle minutes', () => {
  assert.equal(
    replyDelay('work', () => 0),
    480000,
  );
  assert.equal(replyDelay('work', () => 1), 1800000);
  assert.equal(replyDelay('work', () => 0.5), 1140000);
  assert.equal(
    replyDelay('sleep', () => 1),
    300000,
  );
  assert.equal(
    replyDelay('rest', () => 0),
    0,
  );
  const sent = new Date('2026-12-01T10:00:00Z'),
    read = new Date('2026-12-01T10:02:00Z');
  assert.equal(sessionEnded(sent, null, new Date('2026-12-01T11:00:00Z')), false);
  assert.equal(sessionEnded(sent, read, new Date('2026-12-01T10:11:59Z')), false);
  assert.equal(sessionEnded(sent, read, new Date('2026-12-01T10:12:00Z')), true);
});
test('free moments accelerate reading even inside work slots; gaps separate unread batches', () => {
  assert.equal(replyAvailability('work', '开会'), 'busy');
  assert.equal(replyAvailability('rest', '忙碌'), 'busy');
  assert.equal(replyAvailability('work', '空闲'), 'free');
  assert.equal(replyAvailability('work', '工作间隙'), 'free');
  assert.equal(replyAvailability('outing', '在木窗咖啡馆'), 'free');
  assert.equal(replyAvailability('outing', '在家'), 'free');
  assert.equal(replyAvailability('sleep', '睡觉了'), 'sleep');
  assert.equal(
    replyDelay('work', () => 0, '工作间隙'),
    0,
  );
  assert.equal(
    replyDelay('rest', () => 1),
    60000,
  );
  assert.equal(replyDelay('rest', () => 0.5), 30000);
  assert(readBatchGap('work', () => 0) > readBatchGap('rest', () => 1));
  assert(readBatchGap('rest', () => 0) >= 1200);
});
