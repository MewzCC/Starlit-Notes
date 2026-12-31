-- +goose NO TRANSACTION
-- +goose Up
CREATE TABLE IF NOT EXISTS reading_settings (
  user_id VARCHAR(64) NOT NULL PRIMARY KEY,
  mode VARCHAR(12) NOT NULL DEFAULT 'unset',
  epoch BIGINT UNSIGNED NOT NULL DEFAULT 0,
  updated_at DATETIME(6) NOT NULL,
  CONSTRAINT fk_reading_settings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reading_progress (
  user_id VARCHAR(64) NOT NULL,
  article_id VARCHAR(64) NOT NULL,
  percent TINYINT UNSIGNED NOT NULL,
  anchor JSON NULL,
  last_read_at DATETIME(6) NOT NULL,
  revision BIGINT UNSIGNED NOT NULL,
  last_write_id CHAR(36) NOT NULL,
  PRIMARY KEY (user_id, article_id),
  KEY idx_reading_recent (user_id, last_read_at, article_id),
  CONSTRAINT fk_reading_progress_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_reading_progress_article FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reading_days (
  user_id VARCHAR(64) NOT NULL,
  read_day DATE NOT NULL,
  article_id VARCHAR(64) NOT NULL,
  last_read_at DATETIME(6) NOT NULL,
  PRIMARY KEY (user_id, read_day, article_id),
  KEY idx_reading_days_article (user_id, article_id),
  CONSTRAINT fk_reading_days_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_reading_days_article FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS read_later (
  user_id VARCHAR(64) NOT NULL,
  article_id VARCHAR(64) NOT NULL,
  created_at DATETIME(6) NOT NULL,
  PRIMARY KEY (user_id, article_id),
  KEY idx_read_later_recent (user_id, created_at, article_id),
  CONSTRAINT fk_read_later_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_read_later_article FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
