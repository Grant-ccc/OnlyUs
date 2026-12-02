CREATE TABLE journal_reply_reads (
  relationship_id CHAR(36) CHARACTER SET ascii NOT NULL,
  post_id CHAR(36) CHARACTER SET ascii NOT NULL,
  read_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (relationship_id,post_id),
  FOREIGN KEY (relationship_id) REFERENCES relationships(id) ON DELETE CASCADE,
  FOREIGN KEY (post_id) REFERENCES journal_reply_jobs(post_id) ON DELETE CASCADE
) ENGINE=InnoDB;

ALTER TABLE conversations ADD COLUMN notification_sequence BIGINT UNSIGNED NOT NULL DEFAULT 0;

UPDATE conversations c SET notification_sequence=COALESCE((
  SELECT MAX(m.sequence) FROM messages m JOIN chat_deliveries d ON d.message_id=m.id
  WHERE m.conversation_id=c.id AND m.role='assistant' AND d.read_at IS NOT NULL
),0);
