import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  replyDelay,
  replyAvailability,
  readBatchGap,
  sessionEnded,
  liveExchange,
  replyPace,
} from '../src/chat-timing.js';
test('reply cooling follows current activity; session closes only after both read and ten idle minutes', () => {
  assert.equal(
    replyDelay('work', () => 0),
    480000,
  );
  assert.equal(
    replyDelay('work', () => 1),
    1800000,
  );
  assert.equal(
    replyDelay('work', () => 0.5),
    1140000,
  );
  assert.equal(
    replyDelay('sleep', () => 1),
    300000,
  );
  assert.equal(
    replyDelay('rest', () => 0),
    2000,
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
    2000,
  );
  assert.equal(
    replyDelay('rest', () => 1),
    60000,
  );
  assert.equal(
    replyDelay('rest', () => 0.425),
    6000,
  );
  assert.equal(
    replyDelay('rest', () => 0.85),
    10000,
  );
  assert.equal(
    replyDelay('rest', () => 0.925),
    35000,
  );
  assert(readBatchGap('work', () => 0) > readBatchGap('rest', () => 1));
  assert(readBatchGap('rest', () => 0) >= 1200);
});
test('a recent actual reply enables a two-minute live exchange, never overriding sleep or session archiving', () => {
  const last = new Date('2026-12-02T10:00:00Z');
  assert.equal(liveExchange(undefined, last), false);
  assert.equal(liveExchange(last, new Date('2026-12-02T09:59:59Z')), false);
  assert.equal(liveExchange(last, new Date('2026-12-02T10:02:00Z')), true);
  assert.equal(liveExchange(last, new Date('2026-12-02T10:02:00.001Z')), false);
  assert.equal(replyPace('work', '开会', true), 'chatting');
  assert.equal(
    replyDelay('work', () => 0, '开会', true),
    2000,
  );
  assert.equal(
    replyDelay('work', () => 1, '开会', true),
    10000,
  );
  assert.equal(
    readBatchGap('work', () => 1, '开会', true),
    10000,
  );
  assert.equal(replyPace('sleep', '睡觉', true), 'sleep');
  assert.equal(
    replyDelay('sleep', () => 0, '睡觉', true),
    180000,
  );
  assert.equal(
    replyDelay('work', () => 0, '开会', false),
    480000,
  );
  assert.equal(sessionEnded(last, last, new Date('2026-12-02T10:02:01Z')), false);
});
