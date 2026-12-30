package migrations

import (
	"context"
	"database/sql"
	"embed"
	"fmt"
	"io/fs"
	"log"
	"regexp"
	"strings"

	"github.com/go-sql-driver/mysql"
	"github.com/pressly/goose/v3"
)

//go:embed 全量/001_schema.sql
var full string

//go:embed 增量/*.sql
var files embed.FS

// Frozen MySQL 8 SHOW CREATE TABLE output, independent of future full installs.
//
//go:embed baseline_008.sql
var baseline string

// Run uses a dedicated pool. Only the embedded installation script needs
// multiple statements. The HTTP server never enables this driver option.
func Run(ctx context.Context, dsn, command string) error {
	cfg, err := mysql.ParseDSN(dsn)
	if err != nil {
		return err
	}
	if cfg.DBName == "" {
		return fmt.Errorf("missing database name")
	}
	cfg.MultiStatements = true
	cfg.ParseTime = true
	connector, err := mysql.NewConnector(cfg)
	if err != nil {
		return err
	}
	db := sql.OpenDB(connector)
	defer db.Close()
	dir, err := fs.Sub(files, "增量")
	if err != nil {
		return err
	}
	p, err := goose.NewProvider(goose.DialectMySQL, db, dir, goose.WithExcludeVersions([]int64{2, 3, 4, 5, 6, 7, 8}))
	if err != nil {
		return err
	}
	sources := p.ListSources()
	for i, source := range sources {
		if source.Version != int64(9+i) {
			return fmt.Errorf("expected migration %03d, found %s", 9+i, source.Path)
		}
	}
	target := sources[len(sources)-1].Version

	// Keep the session alive throughout bootstrap and Goose execution.
	conn, err := db.Conn(ctx)
	if err != nil {
		return err
	}
	defer conn.Close()
	var locked int
	if err = conn.QueryRowContext(ctx, "SELECT GET_LOCK(SHA2(CONCAT('blog:',DATABASE()),256),30)").Scan(&locked); err != nil {
		return err
	}
	if locked != 1 {
		return fmt.Errorf("migration lock timeout")
	}
	defer conn.ExecContext(context.Background(), "SELECT RELEASE_LOCK(SHA2(CONCAT('blog:',DATABASE()),256))")

	tables, err := tableNames(ctx, db)
	if err != nil {
		return err
	}
	var current int64
	if tables["goose_db_version"] {
		if err = db.QueryRowContext(ctx, "SELECT COALESCE(MAX(version_id),0) FROM goose_db_version WHERE is_applied=1").Scan(&current); err != nil {
			return err
		}
	}
	log.Printf("database version=%d target=%d tracked=%t", current, target, tables["goose_db_version"])
	if command == "status" {
		return nil
	}
	if command != "up" {
		return fmt.Errorf("unknown migration command %q", command)
	}
	if current > target || current != 0 && current < 9 {
		return fmt.Errorf("unsupported database version %d", current)
	}
	if len(tables) == 0 {
		log.Print("installing 全量/001_schema.sql")
		if _, err = db.ExecContext(ctx, full); err != nil {
			return err
		}
		// Never replay incremental DDL on top of a full installation.
		var version int64
		if err = db.QueryRowContext(ctx, "SELECT MAX(version_id) FROM goose_db_version WHERE is_applied=1").Scan(&version); err != nil {
			return err
		}
		if version != target {
			return fmt.Errorf("full schema records version %d, expected %d", version, target)
		}
	} else if current == 0 || current == 9 {
		if err = checkLegacy(ctx, db, tables, current == 0); err != nil {
			return err
		}
	}
	results, err := p.Up(ctx)
	for _, r := range results {
		log.Print(r.String())
	}
	if err != nil {
		return err
	}
	version, err := p.GetDBVersion(ctx)
	if err != nil {
		return err
	}
	if version != target {
		return fmt.Errorf("expected version %d, got %d", target, version)
	}
	log.Printf("database ready at version %d", version)
	return nil
}

func tableNames(ctx context.Context, db *sql.DB) (map[string]bool, error) {
	rows, err := db.QueryContext(ctx, "SHOW TABLES")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	tables := map[string]bool{}
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, err
		}
		tables[name] = true
	}
	return tables, rows.Err()
}

var counter = regexp.MustCompile(" AUTO_INCREMENT=[0-9]+")

func normalize(ddl string) string {
	ddl = strings.ReplaceAll(ddl, " CHARACTER SET utf8mb4 COLLATE utf8mb4_", " COLLATE utf8mb4_")
	return strings.Join(strings.Fields(counter.ReplaceAllString(ddl, "")), " ")
}

// Validate all existing definitions before executing any historical DDL.
// Only 002–008 were optional in old installations.
func checkLegacy(ctx context.Context, db *sql.DB, tables map[string]bool, repair bool) error {
	legacy := map[string]string{
		"article_categories": Categories, "article_tag_names": Tags,
		"assistant_settings": Assistant, "assistant_personas": AssistantPersonas,
		"image_assets": Images, "daily_views": DailyViews, "operation_logs": OperationLogs,
	}
	var missing []string
	for _, ddl := range strings.Split(baseline, ";") {
		if strings.TrimSpace(ddl) == "" {
			continue
		}
		table := strings.Split(ddl, "`")[1]
		if !tables[table] {
			if !repair || legacy[table] == "" {
				return fmt.Errorf("missing required table %s", table)
			}
			missing = append(missing, table)
			continue
		}
		var name, actual string
		if err := db.QueryRowContext(ctx, "SHOW CREATE TABLE `"+table+"`").Scan(&name, &actual); err != nil {
			return err
		}
		if normalize(actual) != normalize(ddl) {
			return fmt.Errorf("table %s differs from baseline 008; inspect SHOW CREATE TABLE before upgrading", table)
		}
	}
	for _, table := range missing {
		log.Printf("restoring legacy table %s", table)
		if _, err := db.ExecContext(ctx, legacy[table]); err != nil {
			return err
		}
		tables[table] = true
	}
	if len(missing) > 0 {
		return checkLegacy(ctx, db, tables, false)
	}
	return nil
}
