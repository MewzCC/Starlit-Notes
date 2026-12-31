package blog

import (
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type notice struct {
	Kind, Recipient, ArticleID, CommentID, ReplyToID, GuestID string
}

// Keep only references. Cascading deletes remove messages with their source.
func (r *request) notify(tx *gorm.DB, n notice) error {
	uid, vid := r.actorIDs()
	insert := `INSERT INTO notifications(kind,actor_id,visitor_id,article_id,comment_id,reply_to_id,guest_id,created_at,recipient_id)
 SELECT ?,?,?,NULLIF(?,''),NULLIF(?,''),NULLIF(?,''),NULLIF(?,''),?,`
	args := []any{n.Kind, uid, vid, n.ArticleID, n.CommentID, n.ReplyToID, n.GuestID, now()}
	if n.Kind == "guest" || n.Kind == "report" {
		return tx.Exec(insert+`id FROM users WHERE FIND_IN_SET('admin',REPLACE(roles,' ','')) AND status='active' AND id<>COALESCE(?,'')`, append(args, uid)...).Error
	}
	if n.Recipient == "" || n.Recipient == uid {
		return nil
	}
	return tx.Exec(insert+"?", append(args, n.Recipient)...).Error
}

func (r *request) likeNotice(tx *gorm.DB, recipient, articleID, commentID string, active bool) error {
	kind := "article_like"
	if commentID != "" {
		kind = "comment_like"
	}
	if active {
		return r.notify(tx, notice{Kind: kind, Recipient: recipient, ArticleID: articleID, CommentID: commentID})
	}
	uid, vid := r.actorIDs()
	return tx.Exec(`DELETE FROM notifications WHERE recipient_id=? AND kind=? AND article_id=? AND comment_id <=> NULLIF(?,'') AND (actor_id=? OR visitor_id=?)`, recipient, kind, articleID, commentID, uid, vid).Error
}

func (r *request) inbox() *gorm.DB {
	q := r.db.Table("notifications").Where("recipient_id=?", r.user.ID)
	if !r.user.admin() {
		q = q.Where("kind NOT IN ?", []string{"guest", "report"})
	}
	return q
}

func unreadNotifications(r *request) (any, error) {
	var count int64
	err := r.inbox().Where("read_at IS NULL").Count(&count).Error
	return count, err
}

func readNotifications(r *request) (any, error) {
	var in struct {
		ID  string
		All bool
	}
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	q := r.inbox().Where("read_at IS NULL")
	if !in.All {
		id, err := strconv.ParseUint(in.ID, 10, 64)
		if err != nil || id == 0 {
			return nil, bad("消息编号无效")
		}
		q = q.Where("id=?", id)
	}
	if err := q.Update("read_at", now()).Error; err != nil {
		return nil, err
	}
	return unreadNotifications(r)
}

type inboxItem struct {
	ID        string    `json:"id"`
	Kind      string    `json:"kind"`
	Actor     string    `json:"actor"`
	Avatar    string    `json:"avatar"`
	ArticleID string    `json:"articleId"`
	Title     string    `json:"title"`
	Cover     string    `json:"cover"`
	CommentID string    `json:"commentId"`
	ParentID  string    `json:"parentId"`
	Content   string    `json:"content"`
	Quote     string    `json:"quote"`
	CreatedAt time.Time `json:"createdAt"`
	Unread    bool      `json:"unread"`
}

func notifications(r *request) (any, error) {
	q := r.inbox()
	switch r.Query("filter") {
	case "", "all":
	case "unread":
		q = q.Where("read_at IS NULL")
	case "comments":
		q = q.Where("kind IN ?", []string{"comment", "reply"})
	case "likes":
		q = q.Where("kind IN ?", []string{"article_like", "comment_like"})
	case "review":
		q = q.Where("kind IN ?", []string{"approved", "rejected", "draft"})
	case "admin":
		q = q.Where("kind IN ?", []string{"report", "guest"})
	default:
		return nil, bad("未知消息分类")
	}
	if before := r.Query("before"); before != "" {
		id, err := strconv.ParseUint(before, 10, 64)
		if err != nil {
			return nil, bad("消息游标无效")
		}
		q = q.Where("id < ?", id)
	}
	limit := 20
	if r.Query("preview") == "1" {
		limit = 4
	}
	page := q.Order("id DESC").Limit(limit + 1)
	items := []inboxItem{}
	err := r.db.Table("(?) AS n", page).Select(`n.id,n.kind,n.created_at,n.read_at IS NULL AS unread,
 COALESCE(u.name,'访客') AS actor,u.avatar,
 IF(a.status='APPROVED' OR ? OR a.author_id=n.recipient_id,a.title,NULL) AS title,
 IF((a.status='APPROVED' OR ?) AND OCTET_LENGTH(a.cover)<=2048,a.cover,NULL) AS cover,
 IF(a.status='APPROVED' OR ?,a.id,NULL) AS article_id,
 c.id AS comment_id,c.parent_id,LEFT(COALESCE(c.content,g.content),4000) AS content,LEFT(p.content,1000) AS quote`, r.user.admin(), r.user.admin(), r.user.admin()).
		Joins("LEFT JOIN users u ON u.id=n.actor_id").
		Joins("LEFT JOIN articles a ON a.id=n.article_id").
		Joins("LEFT JOIN comments c ON c.id=n.comment_id").
		Joins("LEFT JOIN comments p ON p.id=n.reply_to_id").
		Joins("LEFT JOIN guestbook_messages g ON g.id=n.guest_id").
		Order("n.id DESC").Scan(&items).Error
	if err != nil {
		return nil, err
	}
	more := len(items) > limit
	if more {
		items = items[:limit]
	}
	return gin.H{"items": items, "more": more}, nil
}
