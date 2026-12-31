package blog

import (
	"errors"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type message struct {
	ID, ArticleID, ParentID, UserID, VisitorID, AuthorName, AuthorAvatar, Content string
	CreatedAt                                                                     time.Time
	Likes                                                                         int64
	IsLiked, IsReported                                                           bool
}

func (r *request) actorIDs() (any, any) {
	if r.user != nil {
		return r.user.ID, nil
	}
	return nil, r.visitor
}

func (r *request) newMessage(content string) message {
	m := message{ID: uuid.NewString(), Content: strings.TrimSpace(content), CreatedAt: now()}
	if r.user != nil {
		m.UserID = r.user.ID
		m.AuthorName = r.user.Name
		m.AuthorAvatar = r.user.Avatar
	} else {
		m.VisitorID = r.visitor
		m.AuthorName = "访客"
		m.AuthorAvatar = avatarPrefix + "Visitor"
	}
	return m
}

func (m message) dto(comment bool) gin.H {
	id := m.UserID
	if id == "" {
		id = m.VisitorID
	}
	user := gin.H{"id": id, "name": m.AuthorName, "avatar": m.AuthorAvatar, "roles": nil, "bio": nil, "socials": nil, "stats": nil}
	v := gin.H{"id": m.ID, "content": m.Content, "createdAt": m.CreatedAt, "user": user}
	if comment {
		v["likes"] = m.Likes
		v["isLiked"], v["isReported"] = m.IsLiked, m.IsReported
		v["replies"] = []gin.H{}
	}
	return v
}

func guestbook(r *request) (any, error) {
	var rows []message
	if err := r.db.Table("guestbook_messages").Order("created_at DESC").Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]gin.H, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.dto(false))
	}
	return out, nil
}

func addGuest(r *request) (any, error) {
	var in struct{ Content string }
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	m := r.newMessage(in.Content)
	r.logContent = m.Content
	if m.Content == "" {
		return nil, bad("留言内容不能为空")
	}
	s, err := readSettings(r.db)
	if err != nil {
		return nil, err
	}
	if !s.Guestbook {
		return nil, fail(403, "留言板当前已关闭")
	}
	uid, vid := r.actorIDs()
	err = r.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec(`INSERT INTO guestbook_messages(id,created_at,updated_at,user_id,visitor_id,author_name,author_avatar,content)
 VALUES(?,?,?,?,?,?,?,?)`, m.ID, m.CreatedAt, m.CreatedAt, uid, vid, m.AuthorName, m.AuthorAvatar, m.Content).Error; err != nil {
			return err
		}
		return r.notify(tx, notice{Kind: "guest", GuestID: m.ID})
	})
	return m.dto(false), err
}

func comments(r *request) (any, error) {
	var rows []message
	uid, vid := r.actorIDs()
	err := r.db.Raw(`SELECT c.*,(SELECT COUNT(*) FROM comment_reactions l WHERE l.comment_id=c.id) likes
 ,EXISTS(SELECT 1 FROM comment_reactions l WHERE l.comment_id=c.id AND (l.user_id=? OR l.visitor_id=?)) is_liked
 ,EXISTS(SELECT 1 FROM comment_reports p WHERE p.comment_id=c.id AND (p.user_id=? OR p.visitor_id=?)) is_reported
 FROM comments c WHERE c.article_id=? ORDER BY c.created_at ASC`, uid, vid, uid, vid, r.Param("id")).Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	nodes := map[string]gin.H{}
	roots := []gin.H{}
	for _, m := range rows {
		nodes[m.ID] = m.dto(true)
	}
	for _, m := range rows {
		if m.ParentID == "" {
			roots = append(roots, nodes[m.ID])
		} else if parent := nodes[m.ParentID]; parent != nil {
			parent["replies"] = append(parent["replies"].([]gin.H), nodes[m.ID])
		}
	}
	return roots, nil
}

func addComment(r *request) (any, error) {
	var in struct{ Content, ParentID, ReplyToID string }
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	m := r.newMessage(in.Content)
	r.logContent = m.Content
	if m.Content == "" {
		return nil, bad("评论内容不能为空")
	}
	id := r.Param("id")
	uid, vid := r.actorIDs()
	err := r.db.Transaction(func(tx *gorm.DB) error {
		var a article
		if err := tx.Table("articles").Select("author_id,status").Where("id=?", id).Clauses(clause.Locking{Strength: "SHARE"}).Take(&a).Error; errors.Is(err, gorm.ErrRecordNotFound) || err == nil && a.Status != "APPROVED" && !r.user.admin() {
			return notFound("文章不存在")
		} else if err != nil {
			return err
		}
		n := notice{Kind: "comment", Recipient: a.AuthorID, ArticleID: id, CommentID: m.ID}
		var parentID *string
		if strings.TrimSpace(in.ParentID) != "" {
			parent, err := lockComment(tx, in.ParentID, "父评论不存在")
			if err != nil {
				return err
			}
			if parent.ArticleID != id {
				return bad("父评论不属于当前文章")
			}
			parentID = &parent.ID
			target := parent
			if in.ReplyToID != "" && in.ReplyToID != parent.ID {
				target, err = lockComment(tx, in.ReplyToID, "回复对象不存在")
				if err != nil {
					return err
				}
				if target.ParentID != parent.ID || target.ArticleID != id {
					return bad("回复对象不属于当前评论")
				}
			}
			n.Kind, n.Recipient, n.ReplyToID = "reply", target.UserID, target.ID
			r.logContent = "回复 " + parent.ID + " · " + m.Content
		}
		if err := tx.Exec(`INSERT INTO comments(id,created_at,updated_at,article_id,parent_id,user_id,visitor_id,author_name,author_avatar,content)
 VALUES(?,?,?,?,?,?,?,?,?,?)`, m.ID, m.CreatedAt, m.CreatedAt, id, parentID, uid, vid, m.AuthorName, m.AuthorAvatar, m.Content).Error; err != nil {
			return err
		}
		return r.notify(tx, n)
	})
	return m.dto(true), err
}

func lockComment(tx *gorm.DB, id, msg string) (message, error) {
	var m message
	err := tx.Table("comments").Clauses(clause.Locking{Strength: "UPDATE"}).Where("id=?", id).Take(&m).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return m, notFound(msg)
	}
	return m, err
}

func commentAction(action string) endpoint {
	return func(r *request) (any, error) {
		id := r.Param("id")
		uid, vid := r.actorIDs()
		var result gin.H
		err := r.db.Transaction(func(tx *gorm.DB) error {
			msg := "评论不存在"
			if action == "delete" {
				msg = "Comment not found"
			}
			m, err := lockComment(tx, id, msg)
			if err != nil {
				return err
			}
			switch action {
			case "delete":
				if !r.user.admin() && !(uid != nil && m.UserID == uid || vid != nil && m.VisitorID == vid) {
					return fail(403, "你无权删除这条评论")
				}
				r.message = "Comment deleted"
				return deleteThread(tx, id)
			case "report":
				r.message = "Comment reported"
				var count int64
				if err := tx.Table("comment_reports").Where("comment_id=? AND (user_id=? OR visitor_id=?)", id, uid, vid).Count(&count).Error; err != nil || count > 0 {
					return err
				}
				if err := tx.Exec("INSERT INTO comment_reports(id,comment_id,user_id,visitor_id,created_at) VALUES(?,?,?,?,?)", uuid.NewString(), id, uid, vid, now()).Error; err != nil {
					return err
				}
				return r.notify(tx, notice{Kind: "report", ArticleID: m.ArticleID, CommentID: id})
			default:
				res := tx.Exec("DELETE FROM comment_reactions WHERE comment_id=? AND (user_id=? OR visitor_id=?)", id, uid, vid)
				if res.Error != nil {
					return res.Error
				}
				active := res.RowsAffected == 0
				if active {
					if err := tx.Exec("INSERT INTO comment_reactions(id,comment_id,user_id,visitor_id,created_at) VALUES(?,?,?,?,?)", uuid.NewString(), id, uid, vid, now()).Error; err != nil {
						return err
					}
				}
				var count int64
				if err := tx.Table("comment_reactions").Where("comment_id=?", id).Count(&count).Error; err != nil {
					return err
				}
				if err := r.likeNotice(tx, m.UserID, m.ArticleID, id, active); err != nil {
					return err
				}
				r.cancelledReaction = !active
				result = gin.H{"likes": count, "isLiked": active}
				return nil
			}
		})
		return result, err
	}
}

// Hibernate-created schemas may not have ON DELETE CASCADE. Remove children first.
func deleteThread(tx *gorm.DB, id string) error {
	var children []string
	if err := tx.Table("comments").Clauses(clause.Locking{Strength: "UPDATE"}).Where("parent_id=?", id).Pluck("id", &children).Error; err != nil {
		return err
	}
	for _, child := range children {
		if err := deleteThread(tx, child); err != nil {
			return err
		}
	}
	if err := tx.Exec("DELETE FROM comment_reactions WHERE comment_id=?", id).Error; err != nil {
		return err
	}
	if err := tx.Exec("DELETE FROM comment_reports WHERE comment_id=?", id).Error; err != nil {
		return err
	}
	return tx.Exec("DELETE FROM comments WHERE id=?", id).Error
}
