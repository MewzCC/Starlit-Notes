package blog

import (
	"encoding/json"
	"strings"
	"time"

	"errors"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

func review(r *request) (any, error) {
	var rows []struct {
		ID, Title, Author, Content, Status string
		Cover                              *string
		PublishDate                        time.Time
	}
	// Avoid sending large inline image data with every row in the review queue.
	q := r.db.Table("articles a").Joins("JOIN users u ON u.id=a.author_id").Select("a.id,a.title,a.content,a.status,a.publish_date,u.name author, IF(OCTET_LENGTH(a.cover)<=2048,a.cover,NULL) AS cover")
	if k := strings.ToLower(r.Query("keyword")); strings.TrimSpace(k) != "" {
		q = q.Where("LOCATE(?,LOWER(a.title))>0 OR LOCATE(?,LOWER(u.name))>0", k, k)
	}
	if err := q.Order("a.publish_date DESC").Scan(&rows).Error; err != nil {
		return nil, err
	}
	result := make([]gin.H, 0, len(rows))
	for _, a := range rows {
		result = append(result, gin.H{"id": a.ID, "title": a.Title, "cover": a.Cover, "content": a.Content, "status": strings.ToLower(a.Status), "author": a.Author, "date": a.PublishDate.Local().Format("2006-01-02 15:04")})
	}
	return result, nil
}

func pinArticle(r *request) (any, error) {
	return nil, r.db.Transaction(func(tx *gorm.DB) error {
		var a article
		err := tx.Table("articles").Select("id,status").Where("id=?", r.Param("id")).Clauses(clause.Locking{Strength: "UPDATE"}).Take(&a).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return notFound("文章不存在")
		}
		if err != nil {
			return err
		}
		if a.Status != "APPROVED" {
			return bad("只能置顶已发布的文章")
		}
		return tx.Exec("INSERT INTO article_pin(slot,article_id) VALUES(1,?) ON DUPLICATE KEY UPDATE article_id=?", a.ID, a.ID).Error
	})
}

func unpinArticle(r *request) (any, error) {
	return nil, r.db.Exec("DELETE FROM article_pin WHERE article_id=?", r.Param("id")).Error
}

func moderate(status string) endpoint {
	return func(r *request) (any, error) {
		id := r.Param("id")
		err := r.db.Transaction(func(tx *gorm.DB) error {
			var a article
			err := tx.Table("articles").Select("author_id,status").Clauses(clause.Locking{Strength: "UPDATE"}).Where("id=?", id).Take(&a).Error
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return notFound("文章不存在")
			}
			if err != nil || a.Status == status {
				return err
			}
			if status != "APPROVED" {
				if err = tx.Exec("DELETE FROM article_pin WHERE article_id=?", id).Error; err != nil {
					return err
				}
			}
			if err = tx.Exec("UPDATE articles SET status=?,updated_at=? WHERE id=?", status, now(), id).Error; err != nil {
				return err
			}
			return r.notify(tx, notice{Kind: strings.ToLower(status), Recipient: a.AuthorID, ArticleID: id})
		})
		if err != nil {
			return nil, err
		}
		r.invalidateMeta()
		if status == "APPROVED" {
			r.message = "文章审核已通过"
		} else if status == "DRAFT" {
			r.message = "已下架"
		} else {
			r.message = "文章已驳回"
		}
		return nil, nil
	}
}

type metaItem struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Count int64  `json:"count"`
}

func (r *request) invalidateMeta() { r.cache.Del(r.ctx, "blog:meta:categories", "blog:meta:tags") }
func metadata(kind string) endpoint {
	return func(r *request) (any, error) {
		key := "blog:meta:" + kind
		rows := []metaItem{}
		if data, err := r.cache.Get(r.ctx, key).Bytes(); err == nil && json.Unmarshal(data, &rows) == nil && len(rows) > 0 {
			return rows, nil
		}
		query := `SELECT MIN(category) name,COUNT(*) count FROM articles WHERE status='APPROVED'
 GROUP BY BINARY category ORDER BY count DESC,name`
		if kind == "tags" {
			query = `SELECT n.name,COUNT(DISTINCT a.id) count FROM articles a
 JOIN article_tags t ON a.id=t.article_id
 JOIN article_tag_names n ON n.name=TRIM(t.tag_name) COLLATE utf8mb4_unicode_ci
 WHERE a.status='APPROVED' GROUP BY n.id,n.name ORDER BY count DESC,name`
		}
		if err := r.db.Raw(query).Scan(&rows).Error; err != nil {
			return nil, err
		}
		for i := range rows {
			v := &rows[i]
			v.ID = v.Name
			if kind == "tags" {
				v.ID = strings.ToLower(strings.Join(strings.Fields(v.Name), "-"))
				if v.ID == "" {
					v.ID = "untitled"
				}
			} else if strings.TrimSpace(v.Name) == "" {
				v.Name = "未分类"
			}
		}
		r.cache.Set(r.ctx, key, jsonString(rows), 10*time.Minute)
		return rows, nil
	}
}
