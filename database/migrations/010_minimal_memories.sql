CREATE TABLE memory_scopes (
  relationship_id CHAR(36) CHARACTER SET ascii PRIMARY KEY,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  FOREIGN KEY (relationship_id) REFERENCES relationships(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE memories (
  id CHAR(36) CHARACTER SET ascii PRIMARY KEY,
  relationship_id CHAR(36) CHARACTER SET ascii NOT NULL,
  kind ENUM('preference','ongoing','promise') NOT NULL,
  state ENUM('pending','active','resolved','deleted') NOT NULL,
  text VARCHAR(300) NOT NULL,
  source_key VARCHAR(100) CHARACTER SET ascii NULL,
  source_label VARCHAR(40) NOT NULL DEFAULT '手动记录',
  expires_at DATETIME(3) NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY memory_source (relationship_id,source_key),
  KEY memory_active (relationship_id,state,updated_at),
  FOREIGN KEY (relationship_id) REFERENCES relationships(id) ON DELETE CASCADE
) ENGINE=InnoDB;
