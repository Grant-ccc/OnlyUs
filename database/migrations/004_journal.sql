CREATE TABLE journal_states (
  relationship_id CHAR(36) CHARACTER SET ascii PRIMARY KEY,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  state JSON NOT NULL,
  FOREIGN KEY (relationship_id) REFERENCES relationships(id)
) ENGINE=InnoDB;

CREATE TABLE journal_requests (
  relationship_id CHAR(36) CHARACTER SET ascii NOT NULL,
  request_id CHAR(36) CHARACTER SET ascii NOT NULL,
  body_hash CHAR(64) CHARACTER SET ascii NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (relationship_id, request_id),
  FOREIGN KEY (relationship_id) REFERENCES journal_states(relationship_id)
) ENGINE=InnoDB;
