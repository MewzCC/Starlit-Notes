-- +goose NO TRANSACTION
-- +goose Up
-- +goose StatementBegin
SET @context_ddl = IF(
  EXISTS(SELECT 1 FROM information_schema.columns
         WHERE table_schema=DATABASE() AND table_name='assistant_settings' AND column_name='context_tokens'),
  'SELECT 1',
  'ALTER TABLE assistant_settings ADD COLUMN context_tokens INT UNSIGNED NOT NULL DEFAULT 0'
);
PREPARE context_stmt FROM @context_ddl;
EXECUTE context_stmt;
DEALLOCATE PREPARE context_stmt;
-- +goose StatementEnd
