package blog

import (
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
		{"assistant_settings", migrations.Assistant},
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
