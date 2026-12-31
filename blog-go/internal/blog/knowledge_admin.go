package blog

import (
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func (s knowledgeSettings) valid() bool {
	if s.CacheMiB < 0 || s.CacheMiB > 4096 || s.Size < 200 || s.Size > 1500 || s.Limit < 1 || s.Limit > 10 || utf8.RuneCountInString(s.Synonyms) > 4000 {
		return false
	}
	total := 0.0
	for _, v := range s.Weights {
		if v < 0 || v > 10 {
			return false
		}
		total += v
	}
	return total > 0
}

func kbOverview(r *request) (any, error) {
	var failed bool
	idx, err := r.kb.snapshot(r.db, false)
	if err != nil {
		idx = r.kb.current.Load()
		if idx == nil {
			return nil, err
		}
		failed = true
	} else {
		failed = r.kb.failed.Load()
	}
	var stats struct{ Queries, Hits int64 }
	err = r.db.Table("knowledge_daily").Select("COALESCE(SUM(queries),0) queries, COALESCE(SUM(hits),0) hits").Where("day>=?", now().AddDate(0, 0, -6).Format("2006-01-02")).Scan(&stats).Error
	if err != nil {
		return nil, err
	}
	return gin.H{"memory": idx.memory(), "documents": idx.docs, "chunks": idx.count, "synced": idx.synced, "settings": idx.settings, "failed": failed, "queries": stats.Queries, "hits": stats.Hits}, nil
}
func kbPreview(r *request) (any, error) {
	idx, err := r.kb.snapshot(r.db, false)
	if err != nil {
		return nil, err
	}
	d := idx.byID[r.Param("id")]
	if d == nil {
		return nil, notFound("资料不存在")
	}
	body, err := sourceBody(r.db, d.sourceDoc)
	if err != nil {
		return nil, err
	}
	chunks := idx.cache.get(d.ID, false)
	if chunks == nil {
		chunks = splitKnowledge(body, idx.settings.Size)
	}
	if chunks == nil {
		chunks = []passage{}
	}
	return gin.H{"content": body, "chunks": chunks}, nil
}
func kbSave(r *request) (any, error) {
	var in struct {
		ID, Title, Kind, Content string
		Enabled                  *bool
	}
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	if in.Enabled == nil {
		return nil, bad("请指定公开状态")
	}
	in.Title = strings.TrimSpace(in.Title)
	if in.Kind == "article" {
		var count int64
		if err := r.db.Table("articles").Where("id=? AND status='APPROVED'", in.ID).Count(&count).Error; err != nil {
			return nil, err
		}
		if count != 1 {
			return nil, notFound("未找到已发布文章")
		}
		sql := "INSERT INTO knowledge_exclusions(article_id) VALUES(?) ON DUPLICATE KEY UPDATE article_id=article_id"
		if *in.Enabled {
			sql = "DELETE FROM knowledge_exclusions WHERE article_id=?"
		}
		if err := r.db.Exec(sql, in.ID).Error; err != nil {
			return nil, err
		}
	} else {
		if in.Kind != "markdown" && in.Kind != "faq" {
			return nil, bad("资料类型无效")
		}
		if in.Title == "" || utf8.RuneCountInString(in.Title) > 200 || strings.TrimSpace(in.Content) == "" || len(in.Content) > 1<<20 {
			return nil, bad("请填写标题和正文，标题最多 200 字，正文不超过 1 MB")
		}
		if in.ID == "" {
			in.ID = "kb-" + uuid.NewString()
			if err := r.db.Exec("INSERT INTO knowledge_documents(id,kind,title,content,enabled,updated_at) VALUES(?,?,?,?,?,?)", in.ID, in.Kind, in.Title, in.Content, *in.Enabled, now()).Error; err != nil {
				return nil, err
			}
		} else {
			res := r.db.Exec("UPDATE knowledge_documents SET kind=?,title=?,content=?,enabled=?,updated_at=? WHERE id=?", in.Kind, in.Title, in.Content, *in.Enabled, now(), in.ID)
			if res.Error != nil {
				return nil, res.Error
			}
			if res.RowsAffected == 0 {
				return nil, notFound("资料不存在")
			}
		}
	}
	r.kb.invalidate()
	return gin.H{"id": in.ID}, nil
}
func kbDelete(r *request) (any, error) {
	res := r.db.Exec("DELETE FROM knowledge_documents WHERE id=?", r.Param("id"))
	if res.Error != nil {
		return nil, res.Error
	}
	if res.RowsAffected == 0 {
		return nil, notFound("未找到自定义资料")
	}
	r.kb.invalidate()
	return true, nil
}
func kbSettings(r *request) (any, error) {
	in := knowledgeSettings{CacheMiB: defaultKnowledge.CacheMiB}
	if current := r.kb.current.Load(); current != nil {
		in.CacheMiB = current.settings.CacheMiB
	}
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	if !in.valid() {
		return nil, bad("缓存上限须为 0 至 4096 MiB，请同时检查分段、召回、同义词和权重设置")
	}
	data := jsonString(in)
	if err := r.db.Exec("INSERT INTO knowledge_settings(id,settings) VALUES(1,?) ON DUPLICATE KEY UPDATE settings=?", data, data).Error; err != nil {
		return nil, err
	}
	r.kb.invalidate()
	return in, nil
}
func kbSync(r *request) (any, error) {
	var in struct{ Force bool }
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	r.kb.generation.Add(1)
	_, err := r.kb.snapshot(r.db, in.Force)
	return err == nil, err
}
func kbTest(r *request) (any, error) {
	var in struct{ Question string }
	if err := r.bind(&in); err != nil {
		return nil, err
	}
	in.Question = strings.TrimSpace(in.Question)
	if in.Question == "" || utf8.RuneCountInString(in.Question) > 500 {
		return nil, bad("请输入 1 至 500 字的问题")
	}
	start := time.Now()
	cfg, enabled, err := r.activeAI()
	if err != nil || !enabled {
		cfg = assistantConfig{}
	}
	hits, rewrite, err := r.searchKB(in.Question, "", cfg, nil)
	if err != nil {
		return nil, err
	}
	return gin.H{"references": hits, "rewrite": rewrite, "ms": time.Since(start).Milliseconds()}, nil
}
