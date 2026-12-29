package blog

import (
	"errors"
	"slices"
	"strings"
	"unicode/utf8"

	"myblog/migrations"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Only these two server-side definitions supply table names.
type taxonomy struct {
	table, label, counts string
	changeLinks          func(*gorm.DB, string, string) error
}

var categories = taxonomy{"article_categories", "分类",
	`SELECT c.id,c.name,COUNT(a.id) AS count FROM article_categories c
 LEFT JOIN articles a ON a.category COLLATE utf8mb4_unicode_ci=c.name
 GROUP BY c.id,c.name ORDER BY count DESC,c.name`, changeArticleCategory}

var tags = taxonomy{"article_tag_names", "标签",
	`SELECT n.id,n.name,COUNT(DISTINCT t.article_id) AS count FROM article_tag_names n
 LEFT JOIN article_tags t ON TRIM(t.tag_name) COLLATE utf8mb4_unicode_ci=n.name
 GROUP BY n.id,n.name ORDER BY count DESC,n.name`, changeArticleTags}

// Preserve existing article rows when registering names from older installations.
func initCategories(db *gorm.DB) error {
	if !db.Migrator().HasTable(categories.table) {
		if err := db.Exec(migrations.Categories).Error; err != nil {
			return err
		}
	}
	return db.Exec(`INSERT INTO article_categories(id,name)
 SELECT UUID(), legacy.category FROM (SELECT DISTINCT category FROM articles) legacy
 LEFT JOIN article_categories c ON c.name=legacy.category COLLATE utf8mb4_unicode_ci
 WHERE c.id IS NULL ON DUPLICATE KEY UPDATE id=article_categories.id`).Error
}

func initTags(db *gorm.DB) error {
	if !db.Migrator().HasTable(tags.table) {
		if err := db.Exec(migrations.Tags).Error; err != nil {
			return err
		}
	}
	return db.Exec(`INSERT INTO article_tag_names(id,name)
 SELECT UUID(), legacy.tag FROM (SELECT DISTINCT TRIM(tag_name) tag FROM article_tags
 WHERE TRIM(tag_name)<>'') legacy
 LEFT JOIN article_tag_names n ON n.name=legacy.tag COLLATE utf8mb4_unicode_ci
 WHERE n.id IS NULL ON DUPLICATE KEY UPDATE id=article_tag_names.id`).Error
}

func (m taxonomy) list(r *request) (any, error) {
	rows := []metaItem{}
	err := r.db.Raw(m.counts).Scan(&rows).Error
	return rows, err
}

func (m taxonomy) validate(name string) error {
	if name == "" {
		return bad("请输入" + m.label + "名称")
	}
	if utf8.RuneCountInString(name) > 255 {
		return bad(m.label + "名称最多 255 个字符")
	}
	if m.table == "article_tag_names" && strings.ContainsAny(name, ",，\r\n") {
		return bad("标签名称不能包含逗号或换行")
	}
	return nil
}

func (m taxonomy) readName(r *request) (string, error) {
	var input struct{ Name string }
	if err := r.bind(&input); err != nil {
		return "", err
	}
	name := strings.TrimSpace(input.Name)
	r.logContent = name
	return name, m.validate(name)
}

func (m taxonomy) translate(err error) error {
	if errors.Is(err, gorm.ErrDuplicatedKey) {
		return fail(409, "该"+m.label+"已存在")
	}
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return notFound(m.label + "不存在，请刷新列表")
	}
	return err
}

func (m taxonomy) add(r *request) (any, error) {
	name, err := m.readName(r)
	if err != nil {
		return nil, err
	}
	item := metaItem{ID: uuid.NewString(), Name: name}
	err = r.db.Table(m.table).Select("id", "name").Create(&item).Error
	return item, m.translate(err)
}

func (m taxonomy) rename(r *request) (any, error) {
	name, err := m.readName(r)
	if err != nil {
		return nil, err
	}
	return m.change(r, name, "")
}

func (m taxonomy) remove(r *request) (any, error) { return m.change(r, "", r.Query("moveTo")) }

// Lock both names in a stable order. Migrate all associated articles (including
// unpublished ones) before removing an occupied name.
func (m taxonomy) change(r *request, name, moveTo string) (any, error) {
	id := r.Param("id")
	if id == moveTo {
		return nil, bad("请选择其他" + m.label)
	}
	err := r.db.Transaction(func(tx *gorm.DB) error {
		ids := []string{id}
		if moveTo != "" {
			ids = append(ids, moveTo)
		}
		var locked []metaItem
		if err := tx.Table(m.table).Select("id,name").Where("id IN ?", ids).
			Order("id").Clauses(clause.Locking{Strength: "UPDATE"}).Find(&locked).Error; err != nil {
			return err
		}
		names := make(map[string]string)
		for _, item := range locked {
			names[item.ID] = item.Name
		}
		old, exists := names[id]
		if !exists || (moveTo != "" && names[moveTo] == "") {
			return gorm.ErrRecordNotFound
		}
		if name != "" {
			if err := tx.Table(m.table).Where("id=?", id).Update("name", name).Error; err != nil {
				return err
			}
		}
		target := name
		if moveTo != "" {
			target = names[moveTo]
		}
		if err := m.changeLinks(tx, old, target); err != nil {
			return err
		}
		if name == "" {
			return tx.Table(m.table).Where("id=?", id).Delete(&metaItem{}).Error
		}
		return nil
	})
	if err == nil {
		r.invalidateMeta()
	}
	return nil, m.translate(err)
}

func changeArticleCategory(tx *gorm.DB, old, target string) error {
	rows := tx.Table("articles").Where("category COLLATE utf8mb4_unicode_ci=?", old)
	if target == "" {
		var count int64
		if err := rows.Count(&count).Error; err != nil {
			return err
		}
		if count > 0 {
			return fail(409, "该分类下仍有文章，请选择接收分类")
		}
		return nil
	}
	return rows.Updates(map[string]any{"category": target, "updated_at": now()}).Error
}

func changeArticleTags(tx *gorm.DB, old, target string) error {
	const match = "TRIM(tag_name) COLLATE utf8mb4_unicode_ci=?"
	var ids []string
	if err := tx.Table("article_tags").Distinct("article_id").Where(match, old).Pluck("article_id", &ids).Error; err != nil {
		return err
	}
	if len(ids) == 0 {
		return nil
	}
	if target == "" {
		return fail(409, "该标签下仍有文章，请选择接收标签")
	}
	if err := tx.Exec("DELETE FROM article_tags WHERE "+match, old).Error; err != nil {
		return err
	}
	// A note can have both tags already. Reinsert only the missing links, once
	// per article, even when legacy data had duplicate rows or mixed casing.
	for batch := range slices.Chunk(ids, 500) {
		if err := tx.Exec(`INSERT INTO article_tags(article_id,tag_name)
 SELECT a.id,? FROM articles a LEFT JOIN article_tags t
 ON t.article_id=a.id AND TRIM(t.tag_name) COLLATE utf8mb4_unicode_ci=?
 WHERE a.id IN ? AND t.article_id IS NULL`, target, target, batch).Error; err != nil {
			return err
		}
	}
	return nil
}
