SET NAMES utf8mb4;


CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  email VARCHAR(255) NOT NULL,
  name VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  avatar VARCHAR(500) NOT NULL,
  bio LONGTEXT NULL,
  socials_json LONGTEXT NULL,
  roles VARCHAR(255) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'active',
  UNIQUE KEY uk_users_email (email),
  UNIQUE KEY uk_users_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_settings (
  id BIGINT NOT NULL PRIMARY KEY,
  enable_guestbook BIT(1) NOT NULL,
  enable_user_edit BIT(1) NOT NULL,
  enable_socials BIT(1) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS assistant_settings (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  endpoint VARCHAR(2048) NOT NULL,
  model VARCHAR(255) NOT NULL,
  encrypted_key BLOB NOT NULL,
  context_tokens INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS assistant_personas (
  mode VARCHAR(16) NOT NULL PRIMARY KEY,
  role_description VARCHAR(120) NOT NULL,
  system_prompt TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS article_categories (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  UNIQUE KEY uk_article_categories_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS article_tag_names (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  UNIQUE KEY uk_article_tag_names_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS articles (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  title VARCHAR(200) NOT NULL,
  summary VARCHAR(500) NOT NULL,
  content LONGTEXT NOT NULL,
  cover LONGTEXT NULL,
  category VARCHAR(255) NOT NULL,
  publish_date DATETIME(6) NOT NULL,
  views BIGINT NOT NULL DEFAULT 0,
  likes BIGINT NOT NULL DEFAULT 0,
  favorites BIGINT NOT NULL DEFAULT 0,
  author_id VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL,
  KEY idx_articles_author_id (author_id),
  KEY idx_articles_status_publish_date (status, publish_date),
  CONSTRAINT fk_articles_author FOREIGN KEY (author_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS article_tags (
  article_id VARCHAR(64) NOT NULL,
  tag_name VARCHAR(255) NULL,
  KEY idx_article_tags_article_id (article_id),
  KEY idx_article_tags_tag_name (tag_name),
  CONSTRAINT fk_article_tags_article FOREIGN KEY (article_id) REFERENCES articles (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS article_reactions (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  article_id VARCHAR(64) NOT NULL,
  reaction_type VARCHAR(32) NOT NULL,
  user_id VARCHAR(64) NULL,
  visitor_id VARCHAR(128) NULL,
  created_at DATETIME(6) NOT NULL,
  KEY idx_article_reactions_article_id (article_id),
  KEY idx_article_reactions_user (user_id),
  KEY idx_article_reactions_visitor (visitor_id),
  KEY idx_article_reactions_type (reaction_type),
  CONSTRAINT fk_article_reactions_article FOREIGN KEY (article_id) REFERENCES articles (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS comments (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  article_id VARCHAR(64) NOT NULL,
  parent_id VARCHAR(64) NULL,
  user_id VARCHAR(64) NULL,
  visitor_id VARCHAR(128) NULL,
  author_name VARCHAR(255) NOT NULL,
  author_avatar VARCHAR(500) NOT NULL,
  content LONGTEXT NOT NULL,
  KEY idx_comments_article_id (article_id),
  KEY idx_comments_parent_id (parent_id),
  KEY idx_comments_user_id (user_id),
  CONSTRAINT fk_comments_article FOREIGN KEY (article_id) REFERENCES articles (id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_parent FOREIGN KEY (parent_id) REFERENCES comments (id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS comment_reactions (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  comment_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NULL,
  visitor_id VARCHAR(128) NULL,
  created_at DATETIME(6) NOT NULL,
  KEY idx_comment_reactions_comment_id (comment_id),
  KEY idx_comment_reactions_user (user_id),
  KEY idx_comment_reactions_visitor (visitor_id),
  CONSTRAINT fk_comment_reactions_comment FOREIGN KEY (comment_id) REFERENCES comments (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS comment_reports (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  comment_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NULL,
  visitor_id VARCHAR(128) NULL,
  created_at DATETIME(6) NOT NULL,
  KEY idx_comment_reports_comment_id (comment_id),
  KEY idx_comment_reports_user (user_id),
  KEY idx_comment_reports_visitor (visitor_id),
  CONSTRAINT fk_comment_reports_comment FOREIGN KEY (comment_id) REFERENCES comments (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS guestbook_messages (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  user_id VARCHAR(64) NULL,
  visitor_id VARCHAR(128) NULL,
  author_name VARCHAR(255) NOT NULL,
  author_avatar VARCHAR(500) NOT NULL,
  content LONGTEXT NOT NULL,
  KEY idx_guestbook_messages_user_id (user_id),
  CONSTRAINT fk_guestbook_messages_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS video_assets (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  video_key VARCHAR(255) NOT NULL,
  file_path VARCHAR(1000) NOT NULL,
  public_url VARCHAR(1000) NOT NULL,
  mime VARCHAR(255) NOT NULL,
  size BIGINT NOT NULL,
  poster LONGTEXT NULL,
  thumbnails_vtt LONGTEXT NULL,
  UNIQUE KEY uk_video_assets_video_key (video_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS video_danmaku (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  video_key VARCHAR(255) NOT NULL,
  text LONGTEXT NOT NULL,
  time_in_seconds DOUBLE NULL,
  mode_value INT NULL,
  color VARCHAR(64) NULL,
  border_enabled BIT(1) NULL,
  style_json LONGTEXT NULL,
  user_id VARCHAR(64) NULL,
  visitor_id VARCHAR(128) NULL,
  author_name VARCHAR(255) NULL,
  author_avatar LONGTEXT NULL,
  anonymous BIT(1) NOT NULL DEFAULT b'0',
  KEY idx_video_danmaku_video_key (video_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS video_events (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  video_key VARCHAR(255) NOT NULL,
  viewer_id VARCHAR(128) NOT NULL,
  event VARCHAR(64) NOT NULL,
  event_at BIGINT NOT NULL,
  data_json LONGTEXT NULL,
  created_at DATETIME(6) NOT NULL,
  KEY idx_video_events_video_key (video_key),
  KEY idx_video_events_viewer_id (viewer_id),
  KEY idx_video_events_event (event)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS video_analytics (
  video_key VARCHAR(255) NOT NULL PRIMARY KEY,
  plays BIGINT NOT NULL DEFAULT 0,
  unique_viewers BIGINT NOT NULL DEFAULT 0,
  events BIGINT NOT NULL DEFAULT 0,
  last_event_at BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS image_assets (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  url VARCHAR(180) NOT NULL UNIQUE,
  size BIGINT NOT NULL,
  width INT NOT NULL,
  height INT NOT NULL,
  created_at DATETIME(6) NOT NULL,
  KEY idx_images_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS daily_views (
  view_day DATE NOT NULL PRIMARY KEY,
  views BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS operation_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  created_at DATETIME(6) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  actor VARCHAR(128) NOT NULL,
  visitor_id VARCHAR(128) NOT NULL,
  ip VARCHAR(45) NOT NULL,
  location VARCHAR(255) NOT NULL,
  source VARCHAR(512) NOT NULL,
  user_agent VARCHAR(512) NOT NULL,
  action VARCHAR(64) NOT NULL,
  endpoint VARCHAR(512) NOT NULL,
  content TEXT NOT NULL,
  status SMALLINT UNSIGNED NOT NULL,
  INDEX idx_operation_time (created_at, id),
  INDEX idx_operation_user (user_id, created_at),
  INDEX idx_operation_ip (ip, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS seo_settings (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  settings JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS seo_daily (
  day DATE NOT NULL,
  kind VARCHAR(12) NOT NULL,
  engine VARCHAR(32) NOT NULL,
  hits BIGINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, engine)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS island_holidays (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  decoration VARCHAR(24) NOT NULL,
  starts_at DATETIME(6) NOT NULL,
  time_zone VARCHAR(64) NOT NULL,
  duration_minutes INT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  priority INT NOT NULL DEFAULT 0,
  INDEX idx_island_holiday_active (enabled, starts_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS knowledge_documents (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  kind VARCHAR(16) NOT NULL,
  title VARCHAR(200) NOT NULL,
  content MEDIUMTEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS knowledge_exclusions (
  article_id VARCHAR(64) NOT NULL PRIMARY KEY,
  CONSTRAINT fk_knowledge_article FOREIGN KEY (article_id) REFERENCES articles (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS knowledge_settings (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  settings JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS knowledge_daily (
  day DATE NOT NULL PRIMARY KEY,
  queries BIGINT UNSIGNED NOT NULL DEFAULT 0,
  hits BIGINT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  recipient_id VARCHAR(64) NOT NULL,
  kind VARCHAR(24) NOT NULL,
  actor_id VARCHAR(64) NULL,
  visitor_id VARCHAR(128) NULL,
  article_id VARCHAR(64) NULL,
  comment_id VARCHAR(64) NULL,
  reply_to_id VARCHAR(64) NULL,
  guest_id VARCHAR(64) NULL,
  created_at DATETIME(6) NOT NULL,
  read_at DATETIME(6) NULL,
  KEY idx_notifications_feed (recipient_id,id),
  KEY idx_notifications_unread (recipient_id,read_at,id),
  CONSTRAINT fk_notifications_recipient FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_article FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_comment FOREIGN KEY (comment_id) REFERENCES comments(id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_reply FOREIGN KEY (reply_to_id) REFERENCES comments(id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_guest FOREIGN KEY (guest_id) REFERENCES guestbook_messages(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

CREATE TABLE IF NOT EXISTS article_pin (
  slot TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  article_id VARCHAR(64) NOT NULL,
  CONSTRAINT chk_article_pin_slot CHECK (slot = 1),
  CONSTRAINT fk_article_pin FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS goose_db_version (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  version_id BIGINT NOT NULL,
  is_applied BOOLEAN NOT NULL,
  tstamp DATETIME NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO goose_db_version (version_id, is_applied)
SELECT version_id, TRUE FROM (SELECT 0 AS version_id UNION ALL SELECT 9 UNION ALL SELECT 10 UNION ALL SELECT 11 UNION ALL SELECT 12 UNION ALL SELECT 13 UNION ALL SELECT 14 UNION ALL SELECT 15 UNION ALL SELECT 16 UNION ALL SELECT 17 UNION ALL SELECT 18 UNION ALL SELECT 19) AS versions
WHERE NOT EXISTS (SELECT 1 FROM goose_db_version);
