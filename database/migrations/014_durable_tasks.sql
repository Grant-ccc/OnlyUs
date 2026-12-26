CREATE TABLE durable_tasks (
  relationship_id CHAR(36) CHARACTER SET ascii NOT NULL,
  id CHAR(36) CHARACTER SET ascii NOT NULL,
  kind VARCHAR(64) CHARACTER SET ascii NOT NULL,
  source_type VARCHAR(64) CHARACTER SET ascii NOT NULL,
  source_id CHAR(36) CHARACTER SET ascii NOT NULL,
  source_version INT UNSIGNED NOT NULL,
  state ENUM('queued','claimed','waiting','running','succeeded','failed','unknown','invalidated')
    NOT NULL DEFAULT 'queued',
  available_at DATETIME(3) NOT NULL,
  max_attempts TINYINT UNSIGNED NOT NULL DEFAULT 2,
  attempt_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
  lease_owner VARCHAR(64) CHARACTER SET ascii NULL,
  lease_expires_at DATETIME(3) NULL,
  attempt_id CHAR(36) CHARACTER SET ascii NULL,
  result_id CHAR(36) CHARACTER SET ascii NULL,
  last_error_code VARCHAR(64) CHARACTER SET ascii NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  finished_at DATETIME(3) NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (relationship_id, id),
  UNIQUE KEY uq_task_source (relationship_id, kind, source_type, source_id, source_version),
  INDEX ix_task_claim (relationship_id, state, available_at, created_at, id),
  INDEX ix_task_lease (relationship_id, state, lease_expires_at),
  FOREIGN KEY (relationship_id) REFERENCES relationships(id)
) ENGINE=InnoDB;

CREATE TABLE durable_task_events (
  sequence BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_id CHAR(36) CHARACTER SET ascii NOT NULL,
  relationship_id CHAR(36) CHARACTER SET ascii NOT NULL,
  task_id CHAR(36) CHARACTER SET ascii NOT NULL,
  attempt_id CHAR(36) CHARACTER SET ascii NULL,
  type VARCHAR(64) CHARACTER SET ascii NOT NULL,
  payload JSON NOT NULL,
  created_at DATETIME(3) NOT NULL,
  UNIQUE KEY uq_task_event_id (event_id),
  INDEX ix_task_event_cursor (relationship_id, sequence),
  INDEX ix_task_event_task (relationship_id, task_id, sequence),
  FOREIGN KEY (relationship_id, task_id)
    REFERENCES durable_tasks(relationship_id, id) ON DELETE CASCADE
) ENGINE=InnoDB;
