package blog

import (
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

func (a *App) readingRoutes(g *gin.RouterGroup) {
	g.GET("/marks", a.handle(signedIn, listMarks))
	g.POST("/marks", a.handle(signedIn, writeMark))
	g.PUT("/marks/:id", a.handle(signedIn, writeMark))
	g.DELETE("/marks/:id", a.handle(signedIn, writeMark))
	g.GET("/folders", a.handle(signedIn, listFolders))
	g.POST("/folders", a.handle(signedIn, editFolder))
	g.PUT("/folders/:id", a.handle(signedIn, editFolder))
	g.DELETE("/folders/:id", a.handle(signedIn, editFolder))
	g.PUT("/folders/:id/articles/:articleId", a.handle(signedIn, folderMembership))
	g.DELETE("/folders/:id/articles/:articleId", a.handle(signedIn, folderMembership))
	g.GET("/favorites", a.handle(signedIn, readingList("favorites")))
	g.DELETE("/favorites/:id", a.handle(signedIn, reaction("favorite")))
	g.GET("/calendar", a.handle(signedIn, readingCalendar))
	g.GET("/days/:date/articles", a.handle(signedIn, readingList("day")))
	g.GET("/settings", a.handle(signedIn, func(r *request) (any, error) { return loadReadingSettings(r.db, r.user.ID, false) }))
	g.PUT("/settings", a.handle(signedIn, changeReading))
	g.GET("/articles/:id/state", a.handle(signedIn, readingState))
	g.PUT("/articles/:id/progress", a.handle(signedIn, saveProgress))
	g.GET("/history", a.handle(signedIn, readingList("history")))
	g.DELETE("/history/:id", a.handle(signedIn, changeReading))
	g.DELETE("/history", a.handle(signedIn, changeReading))
	g.GET("/later", a.handle(signedIn, readingList("later")))
	g.PUT("/later/:id", a.handle(signedIn, setLater))
	g.DELETE("/later/:id", a.handle(signedIn, setLater))
}

type readingSettings struct {
	Mode  string `json:"mode"`
	Epoch uint64 `json:"epoch"`
}

func loadReadingSettings(db *gorm.DB, uid string, lock bool) (readingSettings, error) {
	var s readingSettings
	q := "SELECT mode, epoch FROM reading_settings WHERE user_id=?"
	if lock {
		q += " FOR UPDATE"
	}
	res := db.Raw(q, uid).Scan(&s)
	if res.RowsAffected == 0 {
		s.Mode = "unset"
	}
	return s, res.Error
}

// Serialize destructive actions and progress writes on the same account row.
// Keep the epoch even when the last history entry is deleted.
func changeReading(r *request) (any, error) {
	var in struct {
		Epoch *uint64
		Mode  string
		Clear bool
		All   bool
	}
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	id, uid := r.Param("id"), r.user.ID
	deleting := r.Request.Method == "DELETE"
	if in.Epoch == nil || deleting && ((id == "") != in.All) || !deleting && (in.Mode != "paused" && in.Mode != "enabled" || in.Clear && in.Mode != "paused") {
		return nil, bad("请确认阅读设置或删除范围")
	}
	var s readingSettings
	err := r.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("INSERT INTO reading_settings(user_id,updated_at) VALUES(?,?) ON DUPLICATE KEY UPDATE user_id=user_id", uid, now()).Error; err != nil {
			return err
		}
		var err error
		s, err = loadReadingSettings(tx, uid, true)
		if err != nil {
			return err
		}
		if *in.Epoch != s.Epoch {
			return fail(409, "阅读设置已变更，请刷新")
		}
		if !deleting {
			s.Mode = in.Mode
		}
		if deleting || in.Clear {
			for _, table := range []string{"reading_progress", "reading_days"} {
				q := "DELETE FROM " + table + " WHERE user_id=?"
				args := []any{uid}
				if id != "" {
					q += " AND article_id=?"
					args = append(args, id)
				}
				if err := tx.Exec(q, args...).Error; err != nil {
					return err
				}
			}
		}
		s.Epoch++
		return tx.Exec("UPDATE reading_settings SET mode=?,epoch=?,updated_at=? WHERE user_id=?", s.Mode, s.Epoch, now(), uid).Error
	})
	return s, err
}

func readable(tx *gorm.DB, id string, lock bool) error {
	var found string
	q := "SELECT id FROM articles WHERE id=? AND status='APPROVED'"
	if lock {
		q += " FOR SHARE"
	}
	res := tx.Raw(q, id).Scan(&found)
	if res.Error != nil {
		return res.Error
	}
	if found == "" {
		return notFound("文章不存在")
	}
	return nil
}

func setLater(r *request) (any, error) {
	id, uid := r.Param("id"), r.user.ID
	add := r.Request.Method == "PUT"
	err := r.db.Transaction(func(tx *gorm.DB) error {
		if err := readable(tx, id, true); err != nil {
			return err
		}
		if !add {
			return tx.Exec("DELETE FROM read_later WHERE user_id=? AND article_id=?", uid, id).Error
		}
		return tx.Exec("INSERT INTO read_later(user_id,article_id,created_at) VALUES(?,?,?) ON DUPLICATE KEY UPDATE user_id=user_id", uid, id, now()).Error
	})
	return gin.H{"later": add}, err
}

type readingPosition struct {
	Percent     int             `json:"percent"`
	Anchor      json.RawMessage `json:"anchor"`
	LastReadAt  time.Time       `json:"lastReadAt"`
	Revision    uint64          `json:"revision"`
	LastWriteID string          `json:"lastWriteId"`
}

func getPosition(tx *gorm.DB, uid, id string) (*readingPosition, error) {
	var p readingPosition
	var anchor []byte
	err := tx.Raw("SELECT percent,anchor,last_read_at,revision,last_write_id FROM reading_progress WHERE user_id=? AND article_id=?", uid, id).Row().Scan(&p.Percent, &anchor, &p.LastReadAt, &p.Revision, &p.LastWriteID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	p.Anchor = anchor
	return &p, err
}

func readingState(r *request) (any, error) {
	id, uid := r.Param("id"), r.user.ID
	var result gin.H
	err := r.db.Transaction(func(tx *gorm.DB) error {
		if err := readable(tx, id, false); err != nil {
			return err
		}
		s, err := loadReadingSettings(tx, uid, false)
		if err != nil {
			return err
		}
		p, err := getPosition(tx, uid, id)
		if err != nil {
			return err
		}
		var later bool
		if err := tx.Raw("SELECT EXISTS(SELECT 1 FROM read_later WHERE user_id=? AND article_id=?)", uid, id).Scan(&later).Error; err != nil {
			return err
		}
		groups, err := articleFolders(tx, uid, []string{id})
		if err != nil {
			return err
		}
		result = gin.H{"folderIds": groups[id], "mode": s.Mode, "epoch": s.Epoch, "progress": p, "later": later}
		return nil
	})
	return result, err
}

type paragraphAnchor struct {
	SchemaVersion  int     `json:"schemaVersion"`
	ContentVersion string  `json:"contentVersion"`
	BlockIndex     int     `json:"blockIndex"`
	SourceLine     int     `json:"sourceLine"`
	BlockHash      string  `json:"blockHash"`
	PrevHash       string  `json:"prevHash"`
	NextHash       string  `json:"nextHash"`
	OffsetRatio    float64 `json:"offsetRatio"`
}

func (a *paragraphAnchor) valid() bool {
	if a == nil {
		return true
	}
	if a.SchemaVersion != 1 || a.BlockIndex < 0 || a.SourceLine < 0 || a.OffsetRatio < 0 || a.OffsetRatio > 1 || a.ContentVersion == "" || a.BlockHash == "" {
		return false
	}
	for _, v := range []string{a.ContentVersion, a.BlockHash, a.PrevHash, a.NextHash} {
		if v != "" {
			if _, err := strconv.ParseUint(v, 16, 64); err != nil || len(v) > 16 {
				return false
			}
		}
	}
	return true
}

func saveProgress(r *request) (any, error) {
	var in struct {
		Epoch, BaseRevision *uint64
		WriteID             string
		VisitOnly           bool
		Percent             *int
		Anchor              *paragraphAnchor
	}
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	if in.Epoch == nil || in.BaseRevision == nil || uuid.Validate(in.WriteID) != nil || len(in.WriteID) != 36 || !in.Anchor.valid() || !in.VisitOnly && (in.Percent == nil || *in.Percent < 0 || *in.Percent > 100) {
		return nil, bad("阅读进度无效")
	}
	uid, id := r.user.ID, r.Param("id")
	var p *readingPosition
	err := r.db.Transaction(func(tx *gorm.DB) error {
		s, err := loadReadingSettings(tx, uid, true)
		if err != nil {
			return err
		}
		if s.Mode != "enabled" || s.Epoch != *in.Epoch {
			return fail(409, "阅读设置已变更")
		}
		if err := readable(tx, id, true); err != nil {
			return err
		}
		p, err = getPosition(tx, uid, id)
		if err != nil {
			return err
		}
		if p == nil {
			p = &readingPosition{}
		}
		if p.LastWriteID == in.WriteID {
			return nil
		}
		if p.Revision != *in.BaseRevision {
			return fail(409, "另一台设备已更新阅读位置")
		}
		if !in.VisitOnly {
			p.Percent = *in.Percent
			p.Anchor = nil
			if in.Anchor != nil {
				p.Anchor, err = json.Marshal(in.Anchor)
				if err != nil {
					return err
				}
			}
		}
		p.Revision++
		p.LastReadAt = now()
		p.LastWriteID = in.WriteID
		if err := tx.Exec(`INSERT INTO reading_progress(user_id,article_id,percent,anchor,last_read_at,revision,last_write_id)
 VALUES(?,?,?,?,?,?,?) AS newrow ON DUPLICATE KEY UPDATE percent=newrow.percent,anchor=newrow.anchor,last_read_at=newrow.last_read_at,revision=newrow.revision,last_write_id=newrow.last_write_id`,
			uid, id, p.Percent, p.Anchor, p.LastReadAt, p.Revision, p.LastWriteID).Error; err != nil {
			return err
		}
		day := p.LastReadAt.In(blogTime).Format(time.DateOnly)
		return tx.Exec("INSERT INTO reading_days(user_id,read_day,article_id,last_read_at) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE last_read_at=?", uid, day, id, p.LastReadAt, p.LastReadAt).Error
	})
	return p, err
}

type shelfEntry struct {
	FolderIDs []string `json:"folderIds,omitempty" gorm:"-"`

	ID          string    `json:"id"`
	Title       string    `json:"title"`
	Cover       string    `json:"cover"`
	Category    string    `json:"category"`
	Progress    *int      `json:"progress,omitempty"`
	IsFavorited bool      `json:"isFavorited"`
	SavedAt     time.Time `json:"savedAt"`
}

func readingList(kind string) endpoint {
	return func(r *request) (any, error) {
		limit, err := strconv.Atoi(r.DefaultQuery("limit", "20"))
		if err != nil || limit < 1 || limit > 50 {
			return nil, bad("分页参数无效")
		}
		uid := r.user.ID
		stamp := "p.last_read_at"
		q := r.db.Table("articles a").Where("a.status='APPROVED'")
		if kind == "history" {
			q = q.Joins("JOIN reading_progress p ON p.article_id=a.id AND p.user_id=?", uid)
			if r.Query("unfinished") == "true" {
				q = q.Where("p.percent<100")
			}
		} else {
			q = q.Joins("LEFT JOIN reading_progress p ON p.article_id=a.id AND p.user_id=?", uid)
			switch kind {
			case "later":
				stamp = "l.created_at"
				q = q.Joins("JOIN read_later l ON l.article_id=a.id AND l.user_id=?", uid)
			case "day":
				day, err := time.Parse(time.DateOnly, r.Param("date"))
				if err != nil || day.Year() < 1000 {
					return nil, bad("日期无效")
				}
				stamp = "d.last_read_at"
				q = q.Joins("JOIN reading_days d ON d.article_id=a.id AND d.user_id=? AND d.read_day=?", uid, r.Param("date"))
			case "favorites":
				stamp = "fav.saved_at"
				q = q.Joins("JOIN ("+ownFavorites+") fav ON fav.article_id=a.id", uid)
				folder := r.Query("folder")
				switch folder {
				case "", "all":
				case "ungrouped":
					q = q.Where("NOT EXISTS(SELECT 1 FROM favorite_folder_items i WHERE i.user_id=? AND i.article_id=a.id)", uid)
				default:
					if err := checkFolder(r.db, uid, folder, false); err != nil {
						return nil, err
					}
					q = q.Joins("JOIN favorite_folder_items i ON i.article_id=a.id AND i.user_id=? AND i.folder_id=?", uid, folder)
				}
			}
		}
		if cursor := r.Query("cursor"); cursor != "" {
			raw, err := base64.RawURLEncoding.DecodeString(cursor)
			ts, id, ok := strings.Cut(string(raw), "/")
			at, parseErr := time.Parse(time.RFC3339Nano, ts)
			if err != nil || !ok || parseErr != nil || id == "" || utf8.RuneCountInString(id) > 64 {
				return nil, bad("游标无效")
			}
			q = q.Where("("+stamp+",a.id)<(?,?)", at.UTC(), id)
		}
		rows := []shelfEntry{}
		err = q.Select("a.id,a.title,COALESCE(a.cover,'') AS cover,a.category,p.percent AS progress,"+stamp+" AS saved_at, EXISTS(SELECT 1 FROM article_reactions f WHERE f.user_id=? AND f.article_id=a.id AND f.reaction_type='favorite') AS is_favorited", uid).Order(stamp + " DESC,a.id DESC").Limit(limit + 1).Scan(&rows).Error
		if err != nil {
			return nil, err
		}
		cursor := ""
		if len(rows) > limit {
			rows = rows[:limit]
			last := rows[limit-1]
			cursor = base64.RawURLEncoding.EncodeToString([]byte(last.SavedAt.Format(time.RFC3339Nano) + "/" + last.ID))
		}
		if kind == "favorites" {
			ids := make([]string, 0, len(rows))
			for _, v := range rows {
				ids = append(ids, v.ID)
			}
			groups, err := articleFolders(r.db, uid, ids)
			if err != nil {
				return nil, err
			}
			for i, v := range rows {
				rows[i].FolderIDs = groups[v.ID]
			}
		}
		return gin.H{"items": rows, "nextCursor": cursor}, nil
	}
}
