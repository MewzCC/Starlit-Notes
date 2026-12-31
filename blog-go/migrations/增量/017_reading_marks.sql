-- +goose NO TRANSACTION
-- +goose Up
CREATE TABLE IF NOT EXISTS reading_marks (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  article_id VARCHAR(64) NULL,
  kind VARCHAR(16) NOT NULL,
  anchor JSON NULL,
  bookmark_key VARCHAR(64) NULL,
  color VARCHAR(16) NOT NULL DEFAULT '',
  note_text TEXT NOT NULL,
  revision BIGINT UNSIGNED NOT NULL DEFAULT 1,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  UNIQUE KEY uk_reading_bookmark (user_id, article_id, bookmark_key),
  KEY idx_marks_article (user_id, article_id, updated_at, id),
  KEY idx_marks_updated (user_id, updated_at, id),
  KEY idx_marks_kind (user_id, kind, updated_at, id),
  KEY idx_marks_source (article_id),
  CONSTRAINT fk_marks_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_marks_article FOREIGN KEY (article_id) REFERENCES articles(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
