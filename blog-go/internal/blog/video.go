package blog

import (
	"encoding/json"
	"errors"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type bullet struct {
	Text                              string         `json:"text"`
	Time                              *float64       `json:"time" gorm:"column:time_in_seconds"`
	Mode                              *int           `json:"mode" gorm:"column:mode_value"`
	Color                             *string        `json:"color"`
	Border                            bool           `json:"border"`
	Style                             map[string]any `json:"style" gorm:"-"`
	User                              gin.H          `json:"user" gorm:"-"`
	StyleJSON                         string         `json:"-"`
	ActorID, AuthorName, AuthorAvatar string         `json:"-"`
	Anonymous                         bool           `json:"-"`
}

func (b *bullet) setUser() {
	b.User = gin.H{"id": b.ActorID, "name": b.AuthorName, "avatar": b.AuthorAvatar, "anonymous": b.Anonymous}
}

func danmaku(r *request) (any, error) {
	rows := []bullet{}
	err := r.db.Raw(`SELECT text,time_in_seconds,mode_value,color,CAST(border_enabled AS UNSIGNED) border,style_json,
 COALESCE(user_id,visitor_id) actor_id,author_name,author_avatar,CAST(anonymous AS UNSIGNED) anonymous
 FROM video_danmaku WHERE video_key=? ORDER BY created_at`, r.Param("videoKey")).Scan(&rows).Error
	for i := range rows {
		b := &rows[i]
		b.setUser()
		if json.Unmarshal([]byte(b.StyleJSON), &b.Style) != nil || b.Style == nil {
			b.Style = map[string]any{}
		}
	}
	return rows, err
}

func checkVideo(db *gorm.DB, key string) error {
	var asset struct{ ID string }
	err := db.Table("video_assets").Select("id").Where("video_key=?", key).Take(&asset).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return notFound("视频不存在")
	}
	return err
}

func addDanmaku(r *request) (any, error) {
	var b bullet
	if err := r.bind(&b); err != nil {
		return nil, err
	}
	key := r.Param("videoKey")
	if err := checkVideo(r.db, key); err != nil {
		return nil, err
	}
	r.logContent = b.Text
	if b.Style == nil {
		b.Style = map[string]any{}
	}
	uid, vid := r.actorIDs()
	b.Anonymous = r.user == nil
	if b.Anonymous {
		b.AuthorName = "匿名访客"
		b.AuthorAvatar = avatarPrefix + "Visitor"
		b.ActorID = r.visitor
	} else {
		b.AuthorName = r.user.Name
		b.AuthorAvatar = r.user.Avatar
		b.ActorID = r.user.ID
	}
	b.setUser()
	t := now()
	err := r.db.Exec(`INSERT INTO video_danmaku(id,created_at,updated_at,video_key,text,time_in_seconds,mode_value,color,
 border_enabled,style_json,user_id,visitor_id,author_name,author_avatar,anonymous) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		uuid.NewString(), t, t, key, b.Text, b.Time, b.Mode, b.Color, b.Border, jsonString(b.Style), uid, vid, b.AuthorName, b.AuthorAvatar, b.Anonymous).Error
	return b, err
}

type videoStats struct {
	VideoKey      string `json:"videoKey"`
	Plays         int64  `json:"plays"`
	UniqueViewers int64  `json:"uniqueViewers"`
	Events        int64  `json:"events"`
	LastEventAt   int64  `json:"lastEventAt"`
}

func analytics(r *request) (any, error) {
	rows := []videoStats{}
	err := r.db.Raw(`SELECT k.video_key,COALESCE(a.plays,0) plays,COALESCE(a.unique_viewers,0) unique_viewers,
 COALESCE(a.events,0) events,COALESCE(a.last_event_at,0) last_event_at
 FROM (SELECT video_key FROM video_assets UNION SELECT video_key FROM video_analytics) k
 LEFT JOIN video_analytics a ON a.video_key=k.video_key ORDER BY k.video_key`).Scan(&rows).Error
	return rows, err
}

// Commit events and counters together. Redis is a compatibility mirror, never the only copy.
func videoEvent(r *request) (any, error) {
	var in struct {
		ViewerID, Event string
		At              int64
		Data            map[string]any
	}
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	if strings.TrimSpace(in.ViewerID) == "" {
		return nil, bad("viewerId 不能为空")
	}
	if strings.TrimSpace(in.Event) == "" {
		return nil, bad("事件类型不能为空")
	}
	if in.Data == nil {
		in.Data = map[string]any{}
	}
	key := r.Param("videoKey")
	r.logContent = in.Event
	play := strings.EqualFold(in.Event, "play")
	var stats videoStats
	err := r.db.Transaction(func(tx *gorm.DB) error {
		if err := checkVideo(tx.Clauses(clause.Locking{Strength: "UPDATE"}), key); err != nil {
			return err
		}
		unique := false
		if play {
			var seen int
			if err := tx.Raw("SELECT EXISTS(SELECT 1 FROM video_events WHERE video_key=? AND viewer_id=? AND event='play')", key, in.ViewerID).Scan(&seen).Error; err != nil {
				return err
			}
			unique = seen == 0
		}
		if err := tx.Exec(`INSERT INTO video_events(id,video_key,viewer_id,event,event_at,data_json,created_at)
 VALUES(?,?,?,?,?,?,?)`, uuid.NewString(), key, in.ViewerID, in.Event, in.At, jsonString(in.Data), now()).Error; err != nil {
			return err
		}
		if err := tx.Exec(`INSERT INTO video_analytics(video_key,plays,unique_viewers,events,last_event_at) VALUES(?,?,?,1,?)
 ON DUPLICATE KEY UPDATE plays=plays+?,unique_viewers=unique_viewers+?,events=events+1,last_event_at=?`, key, play, unique, in.At, play, unique, in.At).Error; err != nil {
			return err
		}
		return tx.Table("video_analytics").Where("video_key=?", key).Take(&stats).Error
	})
	if err != nil {
		return nil, err
	}
	redisKey := "video:analytics:" + key
	p := r.cache.Pipeline()
	p.SAdd(r.ctx, "video:analytics:keys", key)
	p.HSet(r.ctx, redisKey, "plays", stats.Plays, "events", stats.Events, "lastEventAt", stats.LastEventAt)
	if play {
		p.SAdd(r.ctx, redisKey+":viewers", in.ViewerID)
	}
	_, _ = p.Exec(r.ctx)
	r.message = "Success"
	return nil, nil
}
