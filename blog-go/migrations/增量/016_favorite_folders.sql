-- +goose NO TRANSACTION
-- +goose Up
CREATE TABLE IF NOT EXISTS favorite_folders (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  name VARCHAR(30) NOT NULL,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  UNIQUE KEY uk_favorite_folder_name (user_id, name),
  UNIQUE KEY uk_favorite_folder_owner (user_id, id),
  CONSTRAINT fk_favorite_folder_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS favorite_folder_items (
  user_id VARCHAR(64) NOT NULL,
  folder_id CHAR(36) NOT NULL,
  article_id VARCHAR(64) NOT NULL,
  created_at DATETIME(6) NOT NULL,
  PRIMARY KEY (user_id, folder_id, article_id),
  KEY idx_favorite_folder_article (user_id, article_id),
  CONSTRAINT fk_favorite_item_folder FOREIGN KEY (user_id, folder_id) REFERENCES favorite_folders(user_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_favorite_item_article FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
