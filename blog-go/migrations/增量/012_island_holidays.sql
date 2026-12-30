-- +goose NO TRANSACTION
-- +goose Up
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

