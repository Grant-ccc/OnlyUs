ALTER TABLE daily_events DROP INDEX uq_daily_slot, ADD COLUMN is_detail BOOLEAN NOT NULL DEFAULT FALSE, ADD UNIQUE KEY uq_daily_instant (relationship_id,day_key,kind,occurred_at);

CREATE TABLE journal_reply_jobs (
  post_id CHAR(36) CHARACTER SET ascii PRIMARY KEY,
  relationship_id CHAR(36) CHARACTER SET ascii NOT NULL,
  due_at DATETIME(3) NOT NULL,
  state VARCHAR(16) CHARACTER SET ascii NOT NULL DEFAULT 'queued',
  reply_text TEXT NULL,
  finished_at DATETIME(3) NULL,
  budget_period_id CHAR(36) CHARACTER SET ascii NULL,
  reserved_cost DECIMAL(12,6) NOT NULL DEFAULT 0,
  actual_cost DECIMAL(12,6) NULL,
  prompt_tokens INT UNSIGNED NULL,
  completion_tokens INT UNSIGNED NULL,
  error_code VARCHAR(64) CHARACTER SET ascii NULL,
  FOREIGN KEY (relationship_id) REFERENCES relationships(id),
  FOREIGN KEY (budget_period_id) REFERENCES budget_periods(id),
  INDEX ix_journal_reply_due (relationship_id,state,due_at)
) ENGINE=InnoDB;
