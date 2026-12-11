CREATE TABLE device_activations (
  token_hash CHAR(64) CHARACTER SET ascii PRIMARY KEY,
  relationship_id CHAR(36) CHARACTER SET ascii NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  used_at DATETIME(3) NULL,
  FOREIGN KEY (relationship_id) REFERENCES relationships(id)
) ENGINE=InnoDB;

CREATE TABLE device_sessions (
  id CHAR(36) CHARACTER SET ascii PRIMARY KEY,
  relationship_id CHAR(36) CHARACTER SET ascii NOT NULL,
  access_hash CHAR(64) CHARACTER SET ascii NOT NULL UNIQUE,
  access_expires_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  revoked_at DATETIME(3) NULL,
  FOREIGN KEY (relationship_id) REFERENCES relationships(id)
) ENGINE=InnoDB;

CREATE TABLE device_refresh_tokens (
  token_hash CHAR(64) CHARACTER SET ascii PRIMARY KEY,
  session_id CHAR(36) CHARACTER SET ascii NOT NULL,
  consumed_at DATETIME(3) NULL,
  FOREIGN KEY (session_id) REFERENCES device_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB;
