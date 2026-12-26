CREATE TABLE feed_posts (
  relationship_id CHAR(36) CHARACTER SET ascii NOT NULL,
  id CHAR(36) CHARACTER SET ascii NOT NULL,
  author_type ENUM('user','character') NOT NULL,
  text TEXT NOT NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  deleted_at DATETIME(3) NULL,
  PRIMARY KEY (relationship_id, id),
  INDEX feed_timeline (relationship_id, deleted_at, created_at DESC, id DESC),
  FOREIGN KEY (relationship_id) REFERENCES relationships(id)
) ENGINE=InnoDB;

CREATE TABLE feed_response_jobs (
  relationship_id CHAR(36) CHARACTER SET ascii NOT NULL,
  id CHAR(36) CHARACTER SET ascii NOT NULL,
  post_id CHAR(36) CHARACTER SET ascii NOT NULL,
  post_version INT UNSIGNED NOT NULL DEFAULT 1,
  kind ENUM('feed.respond') NOT NULL DEFAULT 'feed.respond',
  state ENUM('queued','claimed','waiting','running','succeeded','failed','unknown','invalidated')
    NOT NULL DEFAULT 'queued',
  available_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  lease_owner VARCHAR(64) CHARACTER SET ascii NULL,
  lease_expires_at DATETIME(3) NULL,
  attempt_id CHAR(36) CHARACTER SET ascii NULL,
  attempt_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
  result_id CHAR(36) CHARACTER SET ascii NULL,
  last_error_code VARCHAR(64) CHARACTER SET ascii NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  finished_at DATETIME(3) NULL,
  PRIMARY KEY (relationship_id, id),
  UNIQUE KEY uq_feed_response_post (relationship_id, post_id),
  INDEX feed_response_ready (state, available_at, lease_expires_at),
  CONSTRAINT fk_feed_response_post FOREIGN KEY (relationship_id, post_id)
    REFERENCES feed_posts(relationship_id, id)
) ENGINE=InnoDB;
