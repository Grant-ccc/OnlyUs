ALTER TABLE conversations ADD COLUMN context_since DATETIME(3) NULL;
CREATE TABLE chat_deliveries (
  message_id CHAR(36) CHARACTER SET ascii PRIMARY KEY,
  conversation_id CHAR(36) CHARACTER SET ascii NOT NULL,
  read_at DATETIME(3) NULL,
  due_at DATETIME(3) NULL,
  state VARCHAR(16) CHARACTER SET ascii NOT NULL DEFAULT 'queued',
  FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  INDEX ix_delivery_due(state,due_at)
) ENGINE=InnoDB;
ALTER TABLE daily_settings MODIFY COLUMN next_item VARCHAR(16) CHARACTER SET ascii NULL;
-- The old version reused the carried item indefinitely. Start the new selection cycle empty.
UPDATE daily_settings s SET s.next_item=NULL,s.version=s.version+1
WHERE EXISTS (SELECT 1 FROM daily_events e WHERE e.relationship_id=s.relationship_id
 AND e.kind='outing' AND e.is_detail=FALSE AND e.item=s.next_item
 AND e.occurred_at=(SELECT MAX(last_event.occurred_at) FROM daily_events last_event
 WHERE last_event.relationship_id=s.relationship_id AND last_event.kind='outing' AND last_event.is_detail=FALSE));
