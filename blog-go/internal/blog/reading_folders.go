package blog

import (
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type favoriteFolder struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Count int    `json:"count"`
}

// Legacy reaction rows can repeat. Group first so a favorite is counted once.
const ownFavorites = `SELECT article_id, MAX(created_at) saved_at FROM article_reactions
 WHERE user_id=? AND reaction_type='favorite' GROUP BY article_id`

func listFolders(r *request) (any, error) {
	uid := r.user.ID
	groups := []favoriteFolder{}
	var totals struct{ Total, Ungrouped int }
	err := r.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Raw(`SELECT COUNT(*) total, COUNT(CASE WHEN NOT EXISTS
 (SELECT 1 FROM favorite_folder_items i WHERE i.user_id=? AND i.article_id=a.id) THEN 1 END) ungrouped
 FROM (`+ownFavorites+`) fav JOIN articles a ON a.id=fav.article_id AND a.status='APPROVED'`, uid, uid).Scan(&totals).Error; err != nil {
			return err
		}
		return tx.Raw(`SELECT g.id,g.name,COUNT(a.id) AS count FROM favorite_folders g
 LEFT JOIN favorite_folder_items i ON i.user_id=g.user_id AND i.folder_id=g.id
 LEFT JOIN articles a ON a.id=i.article_id AND a.status='APPROVED' AND EXISTS
 (SELECT 1 FROM article_reactions f WHERE f.user_id=g.user_id AND f.article_id=i.article_id AND f.reaction_type='favorite')
 WHERE g.user_id=? GROUP BY g.id,g.name,g.created_at ORDER BY g.created_at,g.id`, uid).Scan(&groups).Error
	})
	return gin.H{"items": groups, "total": totals.Total, "ungrouped": totals.Ungrouped}, err
}

func editFolder(r *request) (any, error) {
	id, uid := r.Param("id"), r.user.ID
	if r.Request.Method == "DELETE" {
		res := r.db.Exec("DELETE FROM favorite_folders WHERE id=? AND user_id=?", id, uid)
		if res.Error != nil {
			return nil, res.Error
		}
		if res.RowsAffected == 0 {
			return nil, notFound("分组不存在")
		}
		return nil, nil
	}
	var in struct{ Name string }
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	name := strings.TrimSpace(in.Name)
	if name == "" || utf8.RuneCountInString(name) > 30 || name == "全部" || name == "未分组" || strings.ContainsAny(name, "\r\n\t") {
		return nil, bad("分组名需为 1 至 30 个字，不能使用全部或未分组")
	}
	at := now()
	var res *gorm.DB
	if id == "" {
		id = uuid.NewString()
		res = r.db.Exec("INSERT INTO favorite_folders(id,user_id,name,created_at,updated_at) VALUES(?,?,?,?,?)", id, uid, name, at, at)
	} else {
		res = r.db.Exec("UPDATE favorite_folders SET name=?,updated_at=? WHERE user_id=? AND id=?", name, at, uid, id)
	}
	if errors.Is(res.Error, gorm.ErrDuplicatedKey) {
		return nil, fail(409, "已有同名分组")
	}
	if res.Error != nil {
		return nil, res.Error
	}
	if res.RowsAffected == 0 {
		return nil, notFound("分组不存在")
	}
	return gin.H{"id": id, "name": name}, nil
}

func checkFolder(db *gorm.DB, uid, id string, lock bool) error {
	var found string
	q := "SELECT id FROM favorite_folders WHERE user_id=? AND id=?"
	if lock {
		q += " FOR SHARE"
	}
	if err := db.Raw(q, uid, id).Scan(&found).Error; err != nil {
		return err
	}
	if found == "" {
		return notFound("分组不存在")
	}
	return nil
}

func folderMembership(r *request) (any, error) {
	uid, folder, id := r.user.ID, r.Param("id"), r.Param("articleId")
	err := r.db.Transaction(func(tx *gorm.DB) error {
		// Shared article lock excludes concurrent cancellation in reaction().
		if err := readable(tx, id, true); err != nil {
			return err
		}
		if err := checkFolder(tx, uid, folder, true); err != nil {
			return err
		}
		var saved bool
		if err := tx.Raw("SELECT EXISTS(SELECT 1 FROM article_reactions WHERE user_id=? AND article_id=? AND reaction_type='favorite')", uid, id).Scan(&saved).Error; err != nil {
			return err
		}
		if !saved {
			return fail(409, "请先收藏这篇文章")
		}
		if r.Request.Method == "DELETE" {
			return tx.Exec("DELETE FROM favorite_folder_items WHERE user_id=? AND folder_id=? AND article_id=?", uid, folder, id).Error
		}
		return tx.Exec("INSERT INTO favorite_folder_items(user_id,folder_id,article_id,created_at) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE user_id=user_id", uid, folder, id, now()).Error
	})
	return nil, err
}

func articleFolders(db *gorm.DB, uid string, ids []string) (map[string][]string, error) {
	groups := make(map[string][]string, len(ids))
	for _, id := range ids {
		groups[id] = []string{}
	}
	if len(ids) == 0 {
		return groups, nil
	}
	var links []struct{ ArticleID, FolderID string }
	err := db.Raw(`SELECT i.article_id,i.folder_id FROM favorite_folder_items i
 WHERE i.user_id=? AND i.article_id IN ? AND EXISTS
 (SELECT 1 FROM article_reactions f WHERE f.user_id=i.user_id AND f.article_id=i.article_id AND f.reaction_type='favorite')
 ORDER BY i.folder_id`, uid, ids).Scan(&links).Error
	for _, link := range links {
		groups[link.ArticleID] = append(groups[link.ArticleID], link.FolderID)
	}
	return groups, err
}

func readingCalendar(r *request) (any, error) {
	month, err := time.Parse("2006-01", r.Query("month"))
	if err != nil || month.Year() < 1000 {
		return nil, bad("月份无效")
	}
	type day struct {
		Date  string `json:"date"`
		Count int    `json:"count"`
	}
	days := []day{}
	err = r.db.Raw(`SELECT DATE_FORMAT(d.read_day,'%Y-%m-%d') AS date,COUNT(*) AS count
 FROM reading_days d JOIN articles a ON a.id=d.article_id AND a.status='APPROVED'
 WHERE d.user_id=? AND d.read_day BETWEEN ? AND ? GROUP BY d.read_day ORDER BY d.read_day`,
		r.user.ID, month.Format(time.DateOnly), month.AddDate(0, 1, -1).Format(time.DateOnly)).Scan(&days).Error
	return gin.H{"days": days, "today": now().In(blogTime).Format(time.DateOnly)}, err
}
