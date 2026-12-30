package blog

import (
	"maps"
	"os"
	"testing"

	"myblog/migrations"
)

func TestUserManagementMigration(t *testing.T) {
	full, old := migrationDatabase(t), migrationDatabase(t)
	raw, err := os.ReadFile("../../migrations/全量/001_schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	full.exec(t, string(raw))
	old.legacy(t)
	raw, err = os.ReadFile("../../migrations/增量/010_seo_center.sql")
	if err != nil {
		t.Fatal(err)
	}
	old.exec(t, string(raw))
	raw, err = os.ReadFile("../../migrations/增量/009_goose_version.sql")
	if err != nil {
		t.Fatal(err)
	}
	old.exec(t, string(raw))
	old.exec(t, "INSERT INTO goose_db_version(version_id,is_applied) VALUES (0,1),(9,1),(10,1)")
	old.exec(t, `INSERT INTO users(id,name,email,password_hash,avatar,roles,created_at,updated_at) VALUES('retained','Retained','retained@example.test','hash','','user',NOW(),NOW())`)
	// Simulate a DDL success followed by failure to record version 011.
	raw, err = os.ReadFile("../../migrations/增量/011_user_management.sql")
	if err != nil {
		t.Fatal(err)
	}
	old.exec(t, string(raw))
	for range 2 {
		if err := migrations.Run(t.Context(), old.dsn, "up"); err != nil {
			t.Fatal(err)
		}
	}
	if !maps.Equal(full.schema(t), old.schema(t)) {
		t.Fatal("full and upgraded schemas differ")
	}
	var name, status string
	if err := old.QueryRow("SELECT name,status FROM users WHERE id='retained'").Scan(&name, &status); err != nil || name != "Retained" || status != "active" {
		t.Fatal("lost user or incorrect default", err)
	}
}
