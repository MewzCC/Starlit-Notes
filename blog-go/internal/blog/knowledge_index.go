package blog

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"strings"
	"sync"
	"sync/atomic"
	"time"
	"unsafe"

	"gorm.io/gorm"
)

type knowledgeSettings struct {
	CacheMiB int        `json:"cacheMiB"`
	Size     int        `json:"size"`
	Limit    int        `json:"limit"`
	Rewrite  bool       `json:"rewrite"`
	Synonyms string     `json:"synonyms"`
	Weights  [6]float64 `json:"weights"`
}

var defaultKnowledge = knowledgeSettings{CacheMiB: 64, Size: 650, Limit: 6, Weights: [6]float64{5, 4, 3.5, 3, 2.5, 1}, Synonyms: "Go,Golang,Go语言\nAI,人工智能,大模型,LLM\nDocker,容器化\nTailscale,异地组网\nNginx,反向代理\nGitHub Actions,CI/CD"}

type sourceDoc struct {
	ID                      string    `json:"id"`
	Title                   string    `json:"title"`
	Kind                    string    `json:"kind"`
	Enabled                 int       `json:"-"`
	Revision                string    `json:"-"`
	Cover                   string    `json:"-"`
	Category, Tags, Summary string    `json:"-"`
	Published               time.Time `json:"-"`
}
type knowledgeDoc struct {
	sourceDoc
	Public bool `json:"enabled"`
	Count  int  `json:"count"`
	filter termFilter
	cost   int64
	length int
}
type passage struct {
	Heading string `json:"heading"`
	Text    string `json:"text"`
	Line    int    `json:"line"`
	terms   []indexedTerm
	length  int
}
type knowledgeIndex struct {
	settings                  knowledgeSettings
	docs                      []*knowledgeDoc
	byID                      map[string]*knowledgeDoc
	synced                    time.Time
	generation                uint64
	count                     int
	fullBytes, directoryBytes int64
	cache                     passageCache
	publicDocs                int
	bodyReads                 atomic.Uint64
	avg                       float64
}
type knowledgeBase struct {
	mu         sync.Mutex
	current    atomic.Pointer[knowledgeIndex]
	generation atomic.Uint64
	wake       chan struct{}
	cancel     context.CancelFunc
	done       chan struct{}
	failed     atomic.Bool
	// A future hybrid retriever can replace the scorer without owning visibility or source text.
	retriever passageRetriever
	coldScan  chan struct{}
}

func (k *knowledgeBase) start(db *gorm.DB) {
	ctx, cancel := context.WithCancel(context.Background())
	k.cancel = cancel
	k.wake = make(chan struct{}, 1)
	k.done = make(chan struct{})
	k.retriever = bm25Retriever{}
	k.coldScan = make(chan struct{}, 1)
	k.wake <- struct{}{}
	go func() {
		defer close(k.done)
		tick := time.NewTicker(10 * time.Minute)
		retry := time.NewTicker(time.Minute)
		defer tick.Stop()
		defer retry.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-tick.C:
				k.generation.Add(1)
			case <-retry.C:
				if !k.failed.Load() {
					continue
				}
			case <-k.wake:
			}
			if _, err := k.snapshot(db.WithContext(ctx), false); err != nil && ctx.Err() == nil {
				slog.Warn("knowledge sync failed", "error", err)
			}
		}
	}()
}
func (k *knowledgeBase) stop() {
	if k.cancel != nil {
		k.cancel()
		<-k.done
	}
}
func (k *knowledgeBase) invalidate() {
	k.generation.Add(1)
	select {
	case k.wake <- struct{}{}:
	default:
	}
}

// updated_at also changes on views. Compare content and indexed metadata instead.
const kbArticles = `SELECT a.id, 'article' kind,a.title,a.category,a.summary,a.publish_date published,
 IF(CHAR_LENGTH(a.cover)<=2048 AND a.cover NOT LIKE 'data:%',a.cover,'') cover,
 COALESCE((SELECT GROUP_CONCAT(tag_name ORDER BY tag_name SEPARATOR ' ') FROM article_tags WHERE article_id=a.id),'') tags,
 SHA2(a.content,256) revision, IF(e.article_id IS NULL,1,0) enabled
 FROM articles a LEFT JOIN knowledge_exclusions e ON e.article_id=a.id WHERE a.status='APPROVED'`
const kbCustom = `SELECT id,kind,title,updated_at published,SHA2(content,256) revision, enabled FROM knowledge_documents WHERE 1=1`

func sourcesFor(db *gorm.DB, ids []string) ([]sourceDoc, error) {
	var articles, custom []sourceDoc
	for i, q := range []string{kbArticles, kbCustom} {
		var args []any
		if ids != nil {
			if len(ids) == 0 {
				return nil, nil
			}
			if i == 0 {
				q += " AND a.id IN ?"
			} else {
				q += " AND id IN ?"
			}
			args = append(args, ids)
		}
		target := &articles
		if i == 1 {
			target = &custom
			q += " ORDER BY updated_at DESC,id"
		} else {
			q += " ORDER BY a.publish_date DESC,a.id"
		}
		if err := db.Raw(q, args...).Scan(target).Error; err != nil {
			return nil, err
		}
	}
	return append(articles, custom...), nil
}

func sourceBody(db *gorm.DB, s sourceDoc) (string, error) {
	table := "knowledge_documents"
	if s.Kind == "article" {
		table = "articles"
	}
	var row struct{ Content string }
	err := db.Table(table).Select("content").Where("id=? AND SHA2(content,256)=?", s.ID, s.Revision).Take(&row).Error
	return row.Content, err
}

func (k *knowledgeBase) snapshot(db *gorm.DB, force bool) (*knowledgeIndex, error) {
	if cur := k.current.Load(); !force && cur != nil && cur.generation == k.generation.Load() {
		return cur, nil
	}
	k.mu.Lock()
	defer k.mu.Unlock()
	old := k.current.Load()
	gen := k.generation.Load()
	if !force && old != nil && old.generation == gen {
		return old, nil
	}
	idx := &knowledgeIndex{generation: gen, settings: defaultKnowledge, byID: map[string]*knowledgeDoc{}, docs: []*knowledgeDoc{}}
	err := db.Transaction(func(tx *gorm.DB) error {
		var row struct{ Settings string }
		if err := tx.Table("knowledge_settings").Where("id=1").Find(&row).Error; err != nil {
			return err
		}
		if row.Settings != "" {
			if err := json.Unmarshal([]byte(row.Settings), &idx.settings); err != nil {
				return err
			}
		}
		if !idx.settings.valid() {
			return errors.New("invalid knowledge configuration")
		}
		sources, err := sourcesFor(tx, nil)
		if err != nil {
			return err
		}
		if force {
			old = nil
		}
		idx.directoryBytes = int64(len(idx.settings.Synonyms)) + int64(unsafe.Sizeof(knowledgeIndex{}))
		for _, s := range sources {
			doc := &knowledgeDoc{sourceDoc: s, Public: s.Enabled == 1}
			if old != nil && old.settings.Size == idx.settings.Size {
				if prior := old.byID[s.ID]; prior != nil && prior.sourceDoc == s {
					doc = prior
				}
			}
			idx.byID[s.ID] = doc
			idx.docs = append(idx.docs, doc)
		}
		idx.inherit(old)
		for _, doc := range idx.docs {
			if err := idx.prepare(tx, doc); err != nil {
				return err
			}
		}
		return nil
	})
	k.failed.Store(err != nil)
	if err != nil {
		return nil, err
	}
	idx.avg = max(1, idx.avg/float64(max(1, idx.count)))
	idx.synced = now()
	k.current.Store(idx)
	return idx, nil
}

// Split at Markdown headings and blank lines. Keep code blocks together unless oversized.
func splitKnowledge(body string, size int) []passage {
	var chunks []passage
	var block []string
	var headings [6]string
	start := 1
	fence := ""
	flush := func() {
		text := strings.TrimSpace(strings.Join(block, "\n"))
		block = nil
		if text == "" {
			return
		}
		path := []string{}
		for _, h := range headings {
			if h != "" {
				path = append(path, h)
			}
		}
		title := clip(strings.Join(path, " / "), 240)
		runes := []rune(text)
		for len(runes) > 0 {
			n := min(size, len(runes))
			if n < len(runes) {
				for j := n - 1; j > size*2/3; j-- {
					if strings.ContainsRune("\n。！？ ", runes[j]) {
						n = j + 1
						break
					}
				}
			}
			chunks = append(chunks, passage{Heading: title, Text: string(runes[:n]), Line: start})
			if n == len(runes) {
				break
			}
			advance := n - min(80, size/6)
			start += strings.Count(string(runes[:advance]), "\n")
			runes = runes[advance:]
		}
	}
	length := 0
	for i, line := range strings.Split(strings.ReplaceAll(body, "\r\n", "\n"), "\n") {
		trim := strings.TrimSpace(line)
		if fence == "" {
			hashes := len(trim) - len(strings.TrimLeft(trim, "#"))
			if hashes >= 1 && hashes <= 6 && strings.HasPrefix(trim[hashes:], " ") {
				flush()
				length = 0
				clear(headings[hashes-1:])
				headings[hashes-1] = strings.Clone(clip(strings.TrimSpace(trim[hashes:]), 160))
				continue
			}
			if trim == "" && length > size/2 {
				flush()
				length = 0
				continue
			}
			if len(block) == 0 && trim == "" {
				continue
			}
			if strings.HasPrefix(trim, "```") || strings.HasPrefix(trim, "~~~") {
				flush()
				length = 0
				fence = trim[:len(trim)-len(strings.TrimLeft(trim, trim[:1]))]
			}
		} else if strings.HasPrefix(trim, fence) && strings.Trim(trim, fence[:1]) == "" {
			block = append(block, line)
			flush()
			length = 0
			fence = ""
			continue
		}
		if len(block) == 0 {
			start = i + 1
		}
		block = append(block, line)
		length += len([]rune(line)) + 1
		if fence == "" && length >= size {
			flush()
			length = 0
		}
	}
	flush()
	if len(chunks) == 0 && strings.TrimSpace(body) != "" {
		chunks = append(chunks, passage{Text: clip(body, size), Line: 1})
	}
	return chunks
}
func clip(s string, n int) string {
	for i := range s {
		if n == 0 {
			return s[:i]
		}
		n--
	}
	return s
}
