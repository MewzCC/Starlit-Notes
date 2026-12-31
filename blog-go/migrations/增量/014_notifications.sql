-- +goose NO TRANSACTION
-- +goose Up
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
