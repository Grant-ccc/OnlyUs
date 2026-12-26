CREATE TABLE shared_plans (
  relationship_id CHAR(36) CHARACTER SET ascii NOT NULL,
  id CHAR(36) CHARACTER SET ascii NOT NULL,
  title VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  due_date DATE NULL,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at DATETIME(3) NULL,
  reflection TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  deleted_at DATETIME(3) NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (relationship_id, id),
  FOREIGN KEY (relationship_id) REFERENCES relationships(id),
  INDEX plan_list (relationship_id, deleted_at, created_at, id)
) ENGINE=InnoDB;
