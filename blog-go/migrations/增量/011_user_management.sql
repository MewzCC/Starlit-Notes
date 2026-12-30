-- +goose NO TRANSACTION
-- +goose Up
-- Retrying after a successful DDL but failed version write is safe.
-- +goose StatementBegin
SET @user_status_ddl = IF(
  EXISTS(SELECT 1 FROM information_schema.columns
         WHERE table_schema=DATABASE() AND table_name='users' AND column_name='status'),
  'SELECT 1',
  'ALTER TABLE users ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT ''active'' AFTER roles'
);
PREPARE user_status_stmt FROM @user_status_ddl;
EXECUTE user_status_stmt;
DEALLOCATE PREPARE user_status_stmt;
-- +goose StatementEnd
