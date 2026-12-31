package blog

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type markAnchor struct {
	paragraphAnchor
	Start   int    `json:"start"`
	End     int    `json:"end"`
	Exact   string `json:"exact"`
	Prefix  string `json:"prefix"`
	Suffix  string `json:"suffix"`
	Excerpt string `json:"excerpt"`
}

func (a *markAnchor) validMark() bool {
	if a == nil {
		return true
	}
	if !a.valid() || a.BlockIndex > 10000000 || a.Start < 0 || a.End > 10000000 || utf8.RuneCountInString(a.Excerpt) > 120 || utf8.RuneCountInString(a.Prefix) > 32 || utf8.RuneCountInString(a.Suffix) > 32 {
		return false
	}
	if a.Exact == "" {
		return a.Start == 0 && a.End == 0 && a.Prefix == "" && a.Suffix == ""
	}
	if strings.TrimSpace(a.Exact) == "" || utf8.RuneCountInString(a.Exact) > 500 {
		return false
	}
	units := 0
	for _, r := range a.Exact {
		units++
		if r > 0xffff {
			units++
		}
	}
	return a.End-a.Start == units
}

type markInput struct {
	ID        string
	ArticleID string
	Kind      string
	Revision  uint64
	Color     string
	NoteText  string
	Anchor    *markAnchor
}

func (m markInput) valid() bool {
	if !m.Anchor.validMark() {
		return false
	}
	switch m.Kind {
	case "bookmark":
		return m.Anchor != nil && m.Anchor.Exact == "" && m.Color == "" && m.NoteText == ""
	case "note":
		return m.Color == "" && strings.TrimSpace(m.NoteText) != "" && utf8.RuneCountInString(m.NoteText) <= 5000
	case "highlight":
		return m.Anchor != nil && m.Anchor.Exact != "" && m.NoteText == "" && (m.Color == "gold" || m.Color == "mint" || m.Color == "rose" || m.Color == "blue")
	}
	return false
}

type markRow struct {
	ID           string          `json:"id"`
	ArticleID    string          `json:"articleId"`
	Title        string          `json:"title"`
	Availability string          `json:"availability"`
	Kind         string          `json:"kind"`
	Anchor       json.RawMessage `json:"anchor"`
	Color        string          `json:"color"`
	NoteText     string          `json:"noteText"`
	Revision     uint64          `json:"revision"`
	UpdatedAt    time.Time       `json:"updatedAt"`
}

func listMarks(r *request) (any, error) {
	kind, article, id := r.Query("kind"), r.Query("articleId"), r.Query("id")
	limit, err := strconv.Atoi(r.DefaultQuery("limit", "20"))
	if err != nil || limit < 1 || limit > 50 || (kind != "" && kind != "bookmark" && kind != "highlight" && kind != "note") || (id != "" && uuid.Validate(id) != nil) || utf8.RuneCountInString(article) > 64 {
		return nil, bad("标注查询无效")
	}
	// Project only visible source data. Notes remain editable even without an article.
	q := r.db.Table("reading_marks m").Joins("LEFT JOIN articles a ON a.id=m.article_id AND a.status='APPROVED'").Where("m.user_id=? AND (a.id IS NOT NULL OR m.kind='note')", r.user.ID)
	if kind != "" {
		q = q.Where("m.kind=?", kind)
	}
	if article != "" {
		q = q.Where("a.id=?", article)
	}
	if id != "" {
		q = q.Where("m.id=?", id)
	}
	if cursor := r.Query("cursor"); cursor != "" {
		raw, err := base64.RawURLEncoding.DecodeString(cursor)
		stamp, key, ok := strings.Cut(string(raw), "/")
		t, parse := time.Parse(time.RFC3339Nano, stamp)
		if !ok || err != nil || parse != nil || uuid.Validate(key) != nil {
			return nil, bad("游标无效")
		}
		q = q.Where("(m.updated_at,m.id)<(?,?)", t.UTC(), key)
	}
	rows := []markRow{}
	err = q.Select(`m.id,m.kind,m.color,m.note_text,m.revision,m.updated_at,COALESCE(a.id,'') article_id,COALESCE(a.title,'') title,
 CASE WHEN m.article_id IS NULL THEN 'deleted' WHEN a.id IS NULL THEN 'hidden' ELSE 'available' END availability,
 IF(a.id IS NULL,NULL,m.anchor) anchor`).Order("m.updated_at DESC,m.id DESC").Limit(limit + 1).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	cursor := ""
	if len(rows) > limit {
		rows = rows[:limit]
		last := rows[limit-1]
		cursor = base64.RawURLEncoding.EncodeToString([]byte(last.UpdatedAt.Format(time.RFC3339Nano) + "/" + last.ID))
	}
	return gin.H{"items": rows, "nextCursor": cursor}, nil
}

func writeMark(r *request) (any, error) {
	var in markInput
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	create, remove := r.Request.Method == "POST", r.Request.Method == "DELETE"
	id, uid := r.Param("id"), r.user.ID
	if create {
		id = in.ID
	}
	if len(id) != 36 || uuid.Validate(id) != nil || create && (in.ArticleID == "" || utf8.RuneCountInString(in.ArticleID) > 64 || in.Revision != 0 || !in.valid()) || !create && in.Revision == 0 {
		return nil, bad("标注参数无效")
	}
	var revision uint64
	err := r.db.Transaction(func(tx *gorm.DB) error {
		// Article deletion locks the source before its marks. Do not hold a mark
		// lock while waiting for readable(). Recheck the revision in the mutation
		// in case a concurrent deletion detached the note after this read.
		var old markRow
		if err := tx.Raw("SELECT id,article_id,kind,anchor,note_text,color,revision FROM reading_marks WHERE user_id=? AND id=?", uid, id).Scan(&old).Error; err != nil {
			return err
		}
		var previous *markAnchor
		if old.Anchor != nil {
			if err := json.Unmarshal(old.Anchor, &previous); err != nil {
				return err
			}
		}
		if !create {
			if old.ID == "" {
				return notFound("标注不存在")
			}
			if old.Revision != in.Revision {
				return fail(409, "标注已变更")
			}
			if remove {
				return checkMarkWrite(tx.Exec("DELETE FROM reading_marks WHERE id=? AND user_id=? AND revision=?", id, uid, in.Revision))
			}
			in.Kind, in.ArticleID = old.Kind, old.ArticleID
			if in.Anchor == nil {
				in.Anchor = previous
			}
			if !in.valid() {
				return bad("标注参数无效")
			}
		}
		unchanged := previous == nil && in.Anchor == nil || previous != nil && in.Anchor != nil && *previous == *in.Anchor
		if in.Kind == "highlight" {
			// Lock the source first, in the same order as article deletion. Do
			// not lock users: detaching notes also checks the owner foreign key.
			var source string
			if err := tx.Raw("SELECT id FROM articles WHERE id=? AND status='APPROVED' FOR UPDATE", in.ArticleID).Scan(&source).Error; err != nil {
				return err
			}
			if source == "" {
				return notFound("文章不存在")
			}
		} else if create || in.Kind != "note" || !unchanged {
			if err := readable(tx, in.ArticleID, true); err != nil {
				return err
			}
		}
		if create && old.ID != "" {
			if old.Kind != in.Kind || old.ArticleID != in.ArticleID || old.NoteText != in.NoteText || old.Color != in.Color || !unchanged {
				return fail(409, "标注已变更")
			}
			revision = old.Revision
			return nil
		}
		var anchor any
		if in.Anchor != nil {
			raw, err := json.Marshal(in.Anchor)
			if err != nil {
				return err
			}
			anchor = string(raw)
		}
		var key any
		if in.Kind == "bookmark" {
			key = fmt.Sprintf("%s/%d", in.Anchor.ContentVersion, in.Anchor.BlockIndex)
		}
		if in.Kind == "highlight" {
			a := in.Anchor
			// A locking read sees changes made while waiting for the source,
			// even under MySQL's default repeatable-read isolation.
			var overlap string
			if err := tx.Raw(`SELECT id FROM reading_marks WHERE user_id=? AND article_id=? AND kind='highlight' AND id<>?
 AND anchor->>'$.contentVersion'=? AND anchor->'$.blockIndex'=?
 AND anchor->'$.start'<? AND anchor->'$.end'>? LIMIT 1 FOR SHARE`, uid, in.ArticleID, id, a.ContentVersion, a.BlockIndex, a.End, a.Start).Scan(&overlap).Error; err != nil {
				return err
			}
			if overlap != "" {
				return fail(409, "高亮选区已重叠")
			}
		}
		at := now()
		revision = old.Revision + 1
		if create {
			return tx.Exec(`INSERT INTO reading_marks(id,user_id,article_id,kind,anchor,bookmark_key,color,note_text,created_at,updated_at)
 VALUES(?,?,?,?,?,?,?,?,?,?)`, id, uid, in.ArticleID, in.Kind, anchor, key, in.Color, in.NoteText, at, at).Error
		}
		return checkMarkWrite(tx.Exec(`UPDATE reading_marks SET anchor=?,bookmark_key=?,color=?,note_text=?,updated_at=?,revision=revision+1 WHERE user_id=? AND id=? AND revision=?`, anchor, key, in.Color, in.NoteText, at, uid, id, in.Revision))
	})
	if errors.Is(err, gorm.ErrDuplicatedKey) {
		return nil, fail(409, "标注已存在")
	}
	if err != nil || remove {
		return nil, err
	}
	return gin.H{"id": id, "revision": revision}, nil
}

func checkMarkWrite(res *gorm.DB) error {
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected != 1 {
		return fail(409, "标注已变更")
	}
	return nil
}
