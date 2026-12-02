ALTER TABLE chat_deliveries
  ADD COLUMN batch_source_id CHAR(36) CHARACTER SET ascii NULL,
  ADD COLUMN batch_fence BIGINT UNSIGNED NULL,
  ADD COLUMN claimed_at DATETIME(3) NULL,
  ADD COLUMN availability VARCHAR(12) CHARACTER SET ascii NOT NULL DEFAULT 'busy',
  ADD COLUMN error_code VARCHAR(64) CHARACTER SET ascii NULL,
  ADD INDEX ix_delivery_batch (batch_source_id,state),
  ADD INDEX ix_delivery_conversation (conversation_id,state);

UPDATE chat_deliveries SET claimed_at=COALESCE(read_at,UTC_TIMESTAMP(3)) WHERE state='dispatched';
