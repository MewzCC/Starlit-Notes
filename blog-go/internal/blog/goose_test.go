package blog

import (
	"database/sql"
	"maps"
	"os"
	"regexp"
	"strings"
	"testing"

	"myblog/migrations"
)

type migrationDB struct {
	*sql.DB
	dsn string
}

func migrationDatabase(t *testing.T) migrationDB {
	t.Helper()
	cfg := testDatabase(t)
	cfg.MultiStatements = true
	db, err := sql.Open("mysql", cfg.FormatDSN())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return migrationDB{db, cfg.FormatDSN()}
}

func (db migrationDB) exec(t *testing.T, q string) {
	t.Helper()
	if _, err := db.Exec(q); err != nil {
		t.Fatal(err)
	}
}

func (db migrationDB) schema(t *testing.T) map[string]string {
	t.Helper()
	rows, err := db.Query("SHOW TABLES")
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	result := map[string]string{}
	counter := regexp.MustCompile(" AUTO_INCREMENT=[0-9]+")
	for rows.Next() {
		var name, ddl string
		if err := rows.Scan(&name); err != nil {
			t.Fatal(err)
		}
		if err := db.QueryRow("SHOW CREATE TABLE `"+name+"`").Scan(&name, &ddl); err != nil {
			t.Fatal(err)
		}
		result[name] = counter.ReplaceAllString(ddl, "")
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	return result
}

func (db migrationDB) legacy(t *testing.T) {
	t.Helper()
	raw, err := os.ReadFile("../../migrations/baseline_008.sql")
	if err != nil {
		t.Fatal(err)
	}
	// Inherit column collations as in the original scripts. Explicit COLLATE
	// makes MySQL emit an additional CHARACTER SET clause on round trips.
	ddl := strings.ReplaceAll(string(raw), " COLLATE utf8mb4_unicode_ci", "")
	db.exec(t, "SET FOREIGN_KEY_CHECKS=0;"+ddl+"SET FOREIGN_KEY_CHECKS=1;")
}

func TestGooseMigration(t *testing.T) {
	fresh := migrationDatabase(t)
	if err := migrations.Run(t.Context(), fresh.dsn, "status"); err != nil {
		t.Fatal(err)
	}
	if len(fresh.schema(t)) != 0 {
		t.Fatal("status changed the database")
	}
	errors := make(chan error, 2)
	for range 2 {
		go func() { errors <- migrations.Run(t.Context(), fresh.dsn, "up") }()
	}
	for range 2 {
		if err := <-errors; err != nil {
			t.Fatal(err)
		}
	}
	want := fresh.schema(t)
	for _, mode := range []string{"complete", "version 009", "missing historical tables"} {
		t.Run(mode, func(t *testing.T) {
			old := migrationDatabase(t)
			old.legacy(t)
			old.exec(t, "INSERT INTO site_settings VALUES (123,1,0,1)")
			if mode == "version 009" {
				raw, err := os.ReadFile("../../migrations/增量/009_goose_version.sql")
				if err != nil {
					t.Fatal(err)
				}
				old.exec(t, string(raw))
				old.exec(t, "INSERT INTO goose_db_version(version_id,is_applied) VALUES (0,1),(9,1)")
			}
			if mode == "missing historical tables" {
				old.exec(t, "DROP TABLE article_categories,article_tag_names,assistant_settings,assistant_personas,image_assets,daily_views,operation_logs")
			}
			for range 2 {
				if err := migrations.Run(t.Context(), old.dsn, "up"); err != nil {
					t.Fatal(err)
				}
			}
			if got := old.schema(t); !maps.Equal(got, want) {
				for name, def := range want {
					if got[name] != def {
						t.Errorf("schema mismatch: %s", name)
					}
				}
				t.Fatalf("upgrade tables=%d fresh tables=%d", len(got), len(want))
			}
			var id int
			if err := old.QueryRow("SELECT id FROM site_settings").Scan(&id); err != nil || id != 123 {
				t.Fatal("lost existing row", err)
			}
			var versions string
			for _, db := range []migrationDB{fresh, old} {
				var got string
				if err := db.QueryRow("SELECT GROUP_CONCAT(version_id ORDER BY id) FROM goose_db_version").Scan(&got); err != nil {
					t.Fatal(err)
				}
				if !strings.HasPrefix(got+",", "0,9,10,") || versions != "" && got != versions {
					t.Fatalf("inconsistent versions %q vs %q", got, versions)
				}
				versions = got
			}
		})
	}
}

// Verify the standalone SQL as well as the provider path. Goose itself
// creates the metadata table before applying the first migration.
func TestStandaloneGooseDDL(t *testing.T) {
	full, upgrade := migrationDatabase(t), migrationDatabase(t)
	for db, path := range map[migrationDB]string{
		full:    "全量/001_schema.sql",
		upgrade: "增量/009_goose_version.sql",
	} {
		raw, err := os.ReadFile("../../migrations/" + path)
		if err != nil {
			t.Fatal(err)
		}
		db.exec(t, string(raw))
	}
	want := full.schema(t)["goose_db_version"]
	if want == "" || upgrade.schema(t)["goose_db_version"] != want {
		t.Fatal("version table DDL differs")
	}
	full.exec(t, "INSERT INTO goose_db_version(version_id,is_applied) VALUES (999999,1)")
	if err := migrations.Run(t.Context(), full.dsn, "up"); err == nil || !strings.Contains(err.Error(), "unsupported database version") {
		t.Fatalf("expected downgrade rejection: %v", err)
	}
}

func TestGooseRejectsDrift(t *testing.T) {
	db := migrationDatabase(t)
	db.legacy(t)
	db.exec(t, "DROP TABLE daily_views; ALTER TABLE articles DROP INDEX idx_articles_author_id, ADD INDEX replacement(author_id)")
	if err := migrations.Run(t.Context(), db.dsn, "up"); err == nil || !strings.Contains(err.Error(), "articles") {
		t.Fatalf("expected articles drift: %v", err)
	}
	tables := db.schema(t)
	if tables["goose_db_version"] != "" || tables["daily_views"] != "" {
		t.Fatal("modified inconsistent database")
	}
}
