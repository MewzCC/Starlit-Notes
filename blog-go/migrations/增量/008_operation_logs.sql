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
