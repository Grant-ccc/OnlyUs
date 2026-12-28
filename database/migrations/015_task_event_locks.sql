CREATE TABLE task_event_locks (
  relationship_id CHAR(36) CHARACTER SET ascii PRIMARY KEY,
  FOREIGN KEY (relationship_id) REFERENCES relationships(id) ON DELETE CASCADE
) ENGINE=InnoDB;
