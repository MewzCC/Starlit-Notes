package blog

import (
	"errors"
	"maps"
	"math"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type article struct {
	ID, Title, Summary, Category, Status, AuthorID, Content string
	Pinned                                                  bool
	Cover                                                   *string
	PublishDate                                             time.Time
	Views, Likes, Favorites, Comments                       int64
}

const pinJoin = "LEFT JOIN article_pin p ON p.article_id=a.id AND p.slot=1"
const pinOrder = "p.slot DESC,a.publish_date DESC,a.id ASC"
const pinColumn = ",p.slot IS NOT NULL AS pinned"

const summaryColumns = `a.id,a.title,a.summary,a.cover,a.category,a.status,a.author_id,a.publish_date,a.views,a.likes,
 (SELECT COUNT(*) FROM comments c WHERE c.article_id=a.id) AS comments`

func summaries(db *gorm.DB, rows []article) ([]gin.H, error) {
	list := make([]gin.H, 0, len(rows))
	if len(rows) == 0 {
		return list, nil
	}
	ids := make([]string, 0, len(rows))
	authorIDs := make([]string, 0, len(rows))
	for _, a := range rows {
		ids = append(ids, a.ID)
		authorIDs = append(authorIDs, a.AuthorID)
	}
	var items []struct{ ArticleID, TagName string }
	if err := db.Raw(`SELECT DISTINCT t.article_id,n.name AS tag_name FROM article_tags t
 JOIN article_tag_names n ON n.name=TRIM(t.tag_name) COLLATE utf8mb4_unicode_ci
 WHERE t.article_id IN ?`, ids).Scan(&items).Error; err != nil {
		return nil, err
	}
	tags := make(map[string][]string)
	for _, v := range items {
		tags[v.ArticleID] = append(tags[v.ArticleID], v.TagName)
	}
	authors, err := profiles(db, authorIDs)
	if err != nil {
		return nil, err
	}
	for _, a := range rows {
		if tags[a.ID] == nil {
			tags[a.ID] = []string{}
		}
		list = append(list, gin.H{"id": a.ID, "title": a.Title, "summary": a.Summary, "category": a.Category, "cover": a.Cover,
			"status": strings.ToLower(a.Status), "publishDate": a.PublishDate, "views": a.Views, "likes": a.Likes, "comments": a.Comments,
			"tags": tags[a.ID], "author": authors[a.AuthorID]})
	}
	return list, nil
}

func articles(r *request) (any, error)        { return listArticles(r, false) }
func managedArticles(r *request) (any, error) { return listArticles(r, true) }
func listArticles(r *request, managed bool) (any, error) {
	page, _ := strconv.Atoi(r.Query("page"))
	size, _ := strconv.Atoi(r.Query("pageSize"))
	if page < 1 {
		page = 1
	}
	if size < 1 {
		size = 10
	}
	size = min(100, size)
	q := r.db.Table("articles AS a")
	if !managed {
		q = q.Where("a.status='APPROVED'")
	} else if status := r.Query("status"); status != "" {
		q = q.Where("a.status=?", strings.ToUpper(status))
	}
	uid, vid := r.actorIDs()
	if r.Query("favorited") == "true" {
		q = q.Where("EXISTS(SELECT 1 FROM article_reactions f WHERE f.article_id=a.id AND f.reaction_type='favorite' AND (f.user_id=? OR f.visitor_id=?))", uid, vid)
	}
	if k := strings.ToLower(strings.TrimSpace(r.Query("keyword"))); k != "" {
		q = q.Where("(LOCATE(?,LOWER(a.title))>0 OR LOCATE(?,LOWER(a.summary))>0 OR LOCATE(?,LOWER(a.content))>0)", k, k, k)
	}
	if c := strings.ToLower(strings.TrimSpace(r.Query("category"))); c != "" {
		// Accept legacy unhyphenated links only when there is no exact category.
		q = q.Where(`(LOWER(a.category)=? OR (LOWER(REPLACE(a.category,'-',''))=?
 AND NOT EXISTS (SELECT 1 FROM articles WHERE status='APPROVED' AND LOWER(category)=?)))`, c, c, c)
	}
	if t := strings.ToLower(strings.TrimSpace(r.Query("tag"))); t != "" {
		q = q.Where("EXISTS(SELECT 1 FROM article_tags t WHERE t.article_id=a.id AND TRIM(t.tag_name) COLLATE utf8mb4_unicode_ci=?)", t)
	}
	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, err
	}
	var rows []article
	if page-1 <= math.MaxInt32/size && int64((page-1)*size) < total {
		columns, order := summaryColumns, "a.publish_date DESC,a.id ASC"
		if managed || (r.Query("feed") == "true" && r.Query("keyword") == "" && r.Query("category") == "" && r.Query("tag") == "" && r.Query("favorited") != "true") {
			q = q.Joins(pinJoin)
			columns += pinColumn
			order = pinOrder
		}
		if err := q.Select(columns).Order(order).Limit(size).Offset((page - 1) * size).Find(&rows).Error; err != nil {
			return nil, err
		}
	}
	list, err := summaries(r.db, rows)
	if err == nil && len(list) > 0 {
		ids := make([]string, 0, len(rows))
		for _, a := range rows {
			ids = append(ids, a.ID)
		}
		var states []struct {
			ArticleID            string
			IsLiked, IsFavorited bool
		}
		err = r.db.Raw(`SELECT article_id, MAX(reaction_type='like') is_liked, MAX(reaction_type='favorite') is_favorited
 FROM article_reactions WHERE article_id IN ? AND (user_id=? OR visitor_id=?) GROUP BY article_id`, ids, uid, vid).Scan(&states).Error
		byID := map[string]struct{ liked, favorited bool }{}
		for _, s := range states {
			byID[s.ArticleID] = struct{ liked, favorited bool }{s.IsLiked, s.IsFavorited}
		}
		for i, item := range list {
			if rows[i].Pinned {
				item["pinned"] = true
			}
			s := byID[item["id"].(string)]
			item["isLiked"] = s.liked
			item["isFavorited"] = s.favorited
		}
	}
	return gin.H{"list": list, "total": total}, err
}

func detail(r *request) (any, error) { return r.readArticle(r.Param("id"), true) }
func (r *request) readArticle(id string, increase bool) (any, error) {
	var result gin.H
	err := r.db.Transaction(func(tx *gorm.DB) error {
		var a article
		err := tx.Table("articles AS a").Select(summaryColumns+",a.content,a.favorites").Clauses(clause.Locking{Strength: "UPDATE"}).Where("a.id=?", id).Take(&a).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return notFound("文章不存在")
		}
		if err != nil {
			return err
		}
		if a.Status != "APPROVED" && !r.user.admin() {
			return notFound("文章不存在")
		}
		var reactions []struct {
			ReactionType string
			Total        int64
			Active       bool
		}
		uid, vid := r.actorIDs()
		err = tx.Raw(`SELECT reaction_type, COUNT(*) total, MAX(IF(user_id=? OR visitor_id=?,1,0)) active
 FROM article_reactions WHERE article_id=? GROUP BY reaction_type`, uid, vid, id).Scan(&reactions).Error
		if err != nil {
			return err
		}
		liked, favorited := false, false
		a.Likes, a.Favorites = 0, 0
		for _, v := range reactions {
			switch v.ReactionType {
			case "like":
				a.Likes, liked = v.Total, v.Active
			case "favorite":
				a.Favorites, favorited = v.Total, v.Active
			}
		}
		if increase && a.Status == "APPROVED" {
			r.logContent = a.Title
			if err := tx.Exec("INSERT INTO daily_views(view_day,views) VALUES (?,1) ON DUPLICATE KEY UPDATE views=views+1", viewDay()).Error; err != nil {
				return err
			}
			if err := tx.Exec("UPDATE articles SET views=views+1,likes=?,favorites=?,updated_at=? WHERE id=?", a.Likes, a.Favorites, now(), id).Error; err != nil {
				return err
			}
			a.Views++
		}
		list, err := summaries(tx, []article{a})
		if err != nil {
			return err
		}
		result = list[0]
		result["content"] = a.Content
		result["favorites"] = a.Favorites
		// The API returns both spellings of these booleans.
		result["liked"], result["isLiked"] = liked, liked
		result["favorited"], result["isFavorited"] = favorited, favorited
		return nil
	})
	return result, err
}

func saveArticle(r *request) (any, error) {
	var in struct {
		Title, Summary, Category, Content string
		Cover                             *string
		Tags                              []string
	}
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	in.Title = strings.TrimSpace(in.Title)
	r.logContent = in.Title
	in.Summary = strings.TrimSpace(in.Summary)
	in.Category = strings.TrimSpace(in.Category)
	switch {
	case in.Title == "":
		return nil, bad("请输入文章标题")
	case strings.TrimSpace(in.Content) == "":
		return nil, bad("请输入文章内容")
	case in.Summary == "":
		return nil, bad("请输入文章摘要")
	}
	if err := categories.validate(in.Category); err != nil {
		return nil, err
	}
	uniqueTags := map[string]bool{}
	for _, tag := range in.Tags {
		if t := strings.TrimSpace(tag); t != "" {
			if err := tags.validate(t); err != nil {
				return nil, err
			}
			uniqueTags[t] = true
		}
	}
	if len(uniqueTags) == 0 {
		return nil, bad("请至少填写一个标签")
	}
	id, t := r.Param("id"), now()
	editing := id != ""
	if !editing {
		id = uuid.NewString()
	}
	err := r.db.Transaction(func(tx *gorm.DB) error {
		// New names typed in the editor and managed categories share one spelling.
		if err := tx.Exec(`INSERT INTO article_categories(id,name) VALUES (?,?)
 ON DUPLICATE KEY UPDATE name=name`, uuid.NewString(), in.Category).Error; err != nil {
			return err
		}
		if err := tx.Raw("SELECT name FROM article_categories WHERE name=? FOR UPDATE", in.Category).Row().Scan(&in.Category); err != nil {
			return err
		}
		if editing {
			var existing article
			err := tx.Table("articles").Select("id").Where("id=?", id).Clauses(clause.Locking{Strength: "UPDATE"}).Take(&existing).Error
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return notFound("文章不存在")
			}
			if err != nil {
				return err
			}
			if err = tx.Exec("UPDATE articles SET title=?,summary=?,content=?,cover=?,category=?,updated_at=? WHERE id=?", in.Title, in.Summary, in.Content, in.Cover, in.Category, t, id).Error; err != nil {
				return err
			}
			if err = tx.Exec("DELETE FROM article_tags WHERE article_id=?", id).Error; err != nil {
				return err
			}
		} else {
			err := tx.Exec(`INSERT INTO articles(id,created_at,updated_at,title,summary,content,cover,category,publish_date,views,likes,favorites,author_id,status)
 VALUES (?,?,?,?,?,?,?,?,?,0,0,0,?,'APPROVED')`, id, t, t, in.Title, in.Summary, in.Content, in.Cover, in.Category, t, r.user.ID).Error
			if err != nil {
				return err
			}
		}
		// Insert from the registry so casing variants only create one association.
		names := slices.Sorted(maps.Keys(uniqueTags))
		rows := make([]metaItem, 0, len(names))
		for _, tag := range names {
			rows = append(rows, metaItem{ID: uuid.NewString(), Name: tag})
		}
		if err := tx.Table(tags.table).Select("id", "name").Clauses(clause.OnConflict{DoNothing: true}).Create(&rows).Error; err != nil {
			return err
		}
		return tx.Exec(`INSERT INTO article_tags(article_id,tag_name)
 SELECT ?,name FROM article_tag_names WHERE name IN ?`, id, names).Error
	})
	if err != nil {
		return nil, err
	}
	r.invalidateMeta()
	return r.readArticle(id, false)
}

func reaction(kind string) endpoint {
	return func(r *request) (any, error) {
		id := r.Param("id")
		uid, vid := r.actorIDs()
		field, flag := "likes", "isLiked"
		if kind == "favorite" {
			field, flag = "favorites", "isFavorited"
		}
		var count int64
		var active bool
		err := r.db.Transaction(func(tx *gorm.DB) error {
			// Serialize toggles per article even on legacy schemas lacking a unique reaction index.
			var a article
			err := tx.Table("articles").Select("id,author_id,status").Clauses(clause.Locking{Strength: "UPDATE"}).Where("id=?", id).Take(&a).Error
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return notFound("文章不存在")
			}
			if err != nil {
				return err
			}
			if kind == "favorite" && a.Status != "APPROVED" {
				return notFound("文章不存在")
			}
			res := tx.Exec("DELETE FROM article_reactions WHERE article_id=? AND reaction_type=? AND (user_id=? OR visitor_id=?)", id, kind, uid, vid)
			if res.Error != nil {
				return res.Error
			}
			active = res.RowsAffected == 0 && r.Request.Method != "DELETE"
			if kind == "favorite" && uid != nil && !active {
				if err := tx.Exec("DELETE FROM favorite_folder_items WHERE user_id=? AND article_id=?", uid, id).Error; err != nil {
					return err
				}
			}
			if active {
				if err := tx.Exec("INSERT INTO article_reactions(id,article_id,reaction_type,user_id,visitor_id,created_at) VALUES(?,?,?,?,?,?)", uuid.NewString(), id, kind, uid, vid, now()).Error; err != nil {
					return err
				}
			}
			if kind == "like" {
				if err := r.likeNotice(tx, a.AuthorID, id, "", active); err != nil {
					return err
				}
			}
			if err := tx.Table("article_reactions").Where("article_id=? AND reaction_type=?", id, kind).Count(&count).Error; err != nil {
				return err
			}
			return tx.Table("articles").Where("id=?", id).Updates(map[string]any{field: count, "updated_at": now()}).Error
		})
		r.cancelledReaction = !active
		return gin.H{field: count, flag: active}, err
	}
}

func deleteArticle(r *request) (any, error) {
	id := r.Param("id")
	err := r.db.Transaction(func(tx *gorm.DB) error {
		var found string
		if err := tx.Raw("SELECT id FROM articles WHERE id=? FOR UPDATE", id).Scan(&found).Error; err != nil {
			return err
		}
		if found == "" {
			return notFound("文章不存在")
		}
		if err := tx.Exec("DELETE FROM reading_marks WHERE article_id=? AND kind<>'note'", id).Error; err != nil {
			return err
		}
		if err := tx.Exec("UPDATE reading_marks SET article_id=NULL,anchor=NULL,revision=revision+1,updated_at=? WHERE article_id=?", now(), id).Error; err != nil {
			return err
		}
		return tx.Exec("DELETE FROM articles WHERE id=?", id).Error
	})
	if err != nil {
		return nil, err
	}
	r.invalidateMeta()
	return nil, nil
}
