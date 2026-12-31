-- +goose NO TRANSACTION
-- +goose Up
CREATE TABLE IF NOT EXISTS article_pin (
  slot TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  article_id VARCHAR(64) NOT NULL,
  CONSTRAINT chk_article_pin_slot CHECK (slot = 1),
  CONSTRAINT fk_article_pin FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
