CREATE TABLE journal_reads (
  relationship_id CHAR(36) CHARACTER SET ascii NOT NULL,
  event_id CHAR(36) CHARACTER SET ascii NOT NULL,
  read_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (relationship_id,event_id),
  FOREIGN KEY (relationship_id) REFERENCES relationships(id) ON DELETE CASCADE,
  FOREIGN KEY (event_id) REFERENCES daily_events(id) ON DELETE CASCADE
) ENGINE=InnoDB;

INSERT IGNORE INTO journal_reads(relationship_id,event_id)
SELECT s.relationship_id,e.id FROM journal_states s JOIN daily_events e
ON e.relationship_id=s.relationship_id
WHERE JSON_CONTAINS_PATH(s.state,'one',CONCAT('$.replies."',e.id,'"'));

ALTER TABLE messages ADD COLUMN reply_group_id CHAR(36) CHARACTER SET ascii NULL;

INSERT INTO chat_deliveries(message_id,conversation_id,read_at,state)
SELECT u.id,u.conversation_id,a.created_at,'completed' FROM messages u
JOIN messages a ON a.reply_to_message_id=u.id AND a.role='assistant'
WHERE u.role='user'
ON DUPLICATE KEY UPDATE read_at=COALESCE(chat_deliveries.read_at,VALUES(read_at));

CREATE TABLE chat_reply_parts (
  id CHAR(36) CHARACTER SET ascii PRIMARY KEY,
  conversation_id CHAR(36) CHARACTER SET ascii NOT NULL,
  source_message_id CHAR(36) CHARACTER SET ascii NOT NULL,
  part_index SMALLINT UNSIGNED NOT NULL,
  text TEXT NOT NULL,
  due_at DATETIME(3) NOT NULL,
  state ENUM('queued','sent','cancelled') NOT NULL DEFAULT 'queued',
  UNIQUE KEY uq_reply_part(source_message_id,part_index),
  KEY ix_reply_due(state,due_at),
  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  FOREIGN KEY (source_message_id) REFERENCES messages(id) ON DELETE CASCADE
) ENGINE=InnoDB;
