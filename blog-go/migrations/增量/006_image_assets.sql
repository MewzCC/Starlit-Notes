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
