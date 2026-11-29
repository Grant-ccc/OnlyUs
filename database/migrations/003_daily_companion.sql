CREATE TABLE daily_settings (
  relationship_id CHAR(36) CHARACTER SET ascii PRIMARY KEY,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  next_item VARCHAR(16) CHARACTER SET ascii NOT NULL,
  schedule JSON NOT NULL,
  FOREIGN KEY (relationship_id) REFERENCES relationships(id)
) ENGINE=InnoDB;

CREATE TABLE daily_days (
  relationship_id CHAR(36) CHARACTER SET ascii NOT NULL,
  day_key DATE NOT NULL,
  plan JSON NOT NULL,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (relationship_id, day_key),
  FOREIGN KEY (relationship_id) REFERENCES relationships(id)
) ENGINE=InnoDB;

CREATE TABLE daily_events (
  id CHAR(36) CHARACTER SET ascii PRIMARY KEY,
  relationship_id CHAR(36) CHARACTER SET ascii NOT NULL,
  day_key DATE NOT NULL,
  kind VARCHAR(16) CHARACTER SET ascii NOT NULL,
  title VARCHAR(80) NOT NULL,
  text TEXT NOT NULL,
  occurred_at DATETIME(3) NOT NULL,
  item VARCHAR(16) CHARACTER SET ascii NULL,
  reaction VARCHAR(16) CHARACTER SET ascii NULL,
  UNIQUE KEY uq_daily_slot (relationship_id, day_key, kind),
  FOREIGN KEY (relationship_id, day_key) REFERENCES daily_days(relationship_id, day_key),
  INDEX ix_daily_history (relationship_id, occurred_at)
) ENGINE=InnoDB;
