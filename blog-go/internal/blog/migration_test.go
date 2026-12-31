package blog

import (
	"os"
	"testing"

	"myblog/migrations"
)

// Compare the standalone installation with upgrading a pre-category schema.
// testApp creates an isolated database and drops it after each test.
func TestFullAndIncrementalSchema(t *testing.T) {
	a := testApp(t)
	for _, step := range []struct{ table, ddl string }{
		{"article_categories", migrations.Categories},
		{"article_tag_names", migrations.Tags},
		// assistant_settings also needs migration 019, tested below.
		{"assistant_personas", migrations.AssistantPersonas},
		{"image_assets", migrations.Images},
		{"daily_views", migrations.DailyViews},
		{"operation_logs", migrations.OperationLogs},
	} {
		t.Run(step.table, func(t *testing.T) {
			definition := func() string {
				var name, ddl string
				if err := a.db.Raw("SHOW CREATE TABLE "+step.table).Row().Scan(&name, &ddl); err != nil {
					t.Fatal(err)
				}
				return ddl
			}
			full := definition()
			if err := a.db.Exec("DROP TABLE " + step.table).Error; err != nil {
				t.Fatal(err)
			}
			for range 2 {
				if err := a.db.Exec(step.ddl).Error; err != nil {
					t.Fatal(err)
				}
			}
			if incremental := definition(); incremental != full {
				t.Errorf("full schema differs from incremental DDL for %s", step.table)
			}
		})
	}
}

func TestAssistantContextUpgrade(t *testing.T) {
	db := migrationDatabase(t)
	db.exec(t, migrations.Assistant)
	db.exec(t, "INSERT INTO assistant_settings(id,enabled,endpoint,model,encrypted_key) VALUES (1,1,'url','existing','data')")
	raw, err := os.ReadFile("../../migrations/增量/019_assistant_context.sql")
	if err != nil {
		t.Fatal(err)
	}
	for range 2 {
		db.exec(t, string(raw))
	}
	var count int
	if err := db.QueryRow("SELECT COUNT(*) FROM assistant_settings WHERE model='existing' AND encrypted_key='data' AND context_tokens=0").Scan(&count); err != nil || count != 1 {
		t.Fatal("settings lost", err)
	}
	fresh := migrationDatabase(t)
	if err := migrations.Run(t.Context(), fresh.dsn, "up"); err != nil {
		t.Fatal(err)
	}
	if db.schema(t)["assistant_settings"] != fresh.schema(t)["assistant_settings"] {
		t.Fatal("assistant schema mismatch")
	}
}
