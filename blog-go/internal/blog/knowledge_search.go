package blog

import (
	"context"
	"errors"
	"math"
	"regexp"
	"slices"
	"sort"
	"strings"
	"time"
	"unicode"

	"gorm.io/gorm"
)

type kbHit struct {
	PublishDate string  `json:"publishDate,omitempty"`
	Category    string  `json:"category,omitempty"`
	Cover       string  `json:"cover,omitempty"`
	ID          string  `json:"id"`
	Title       string  `json:"title"`
	Kind        string  `json:"kind"`
	Heading     string  `json:"heading"`
	Text        string  `json:"text"`
	Line        int     `json:"line"`
	Score       float64 `json:"score"`
}
type candidate struct {
	id    string
	part  int
	score float64
}

// A hybrid or vector ranker only returns IDs and offsets into this immutable snapshot.
// Visibility checks, excerpts and citations stay in retrieve.
type passageRetriever interface {
	rank(context.Context, *knowledgeIndex, string, chunkLoader) ([]candidate, error)
}
type bm25Retriever struct{}

var wordPattern = regexp.MustCompile(`\p{Han}+|[a-z0-9]+(?:[._/-][a-z0-9]+)*(?:\+\+|#)?`)
var questionPhrases = regexp.MustCompile(`有没有|为什么|怎么样|是什么|有哪些|什么|怎么|如何|可以|介绍|这篇|文章|这个|那个|没有|相关|内容|请问|关于|一下|总结|说说|讲讲|需要|哪些|以及|一个|的是|的吗|时候|你能|帮我|我想|想要|推荐|有写|的博客`)
var ignoredWords = strings.Fields("the in to a and is of for on an")

func tokens(s string, add func(string)) {
	for _, w := range wordPattern.FindAllString(strings.ToLower(s), -1) {
		chars := []rune(w)
		if !unicode.Is(unicode.Han, chars[0]) {
			add(w)
			if parts := strings.FieldsFunc(w, func(r rune) bool { return strings.ContainsRune("./_-", r) }); len(parts) > 1 {
				for _, v := range parts {
					if len(v) > 1 {
						add(v)
					}
				}
			}
			continue
		}
		for i := 1; i < len(chars); i++ {
			add(string(chars[i-1 : i+1]))
		}
	}
}
func (p *passage) index(s sourceDoc) { p.indexMatching(s, nil) }
func (p *passage) indexMatching(s sourceDoc, query map[string]float64) {
	freq := make(map[string][6]uint16)
	for i, field := range []string{s.Title, s.Tags, p.Heading, s.Summary, s.Category, p.Text} {
		tokens(field, func(term string) {
			p.length++
			if query != nil && query[term] == 0 {
				return
			}
			counts := freq[term]
			counts[i]++
			freq[term] = counts
		})
	}
	// Compact sorted arrays have a measurable payload and need no map buckets.
	p.terms = make([]indexedTerm, 0, len(freq))
	for word, counts := range freq {
		p.terms = append(p.terms, indexedTerm{strings.Clone(word), counts})
	}
	slices.SortFunc(p.terms, func(a, b indexedTerm) int { return strings.Compare(a.word, b.word) })
}
func queryTerms(q, synonyms string) map[string]float64 {
	terms := map[string]float64{}
	tokens(questionPhrases.ReplaceAllString(q, " "), func(w string) { terms[w] = 1 })
	lower := strings.ToLower(q)
	for _, line := range strings.Split(strings.ToLower(synonyms), "\n") {
		group := strings.FieldsFunc(line, func(r rune) bool { return r == ',' || r == '，' })
		for _, word := range group {
			word = strings.TrimSpace(word)
			phrase := strings.ContainsFunc(word, func(r rune) bool { return unicode.Is(unicode.Han, r) || unicode.IsSpace(r) })
			if word == "" || !(terms[word] == 1 || phrase && strings.Contains(lower, word)) {
				continue
			}
			tokens(line, func(w string) { terms[w] = max(terms[w], 0.65) })
			break
		}
	}
	for _, w := range ignoredWords {
		delete(terms, w)
	}
	return terms
}

type chunkLoader func(*knowledgeDoc) ([]passage, error)

// Compute document frequency only for the query terms. This keeps the global
// vocabulary out of memory and gives uncached passages exactly the same score.
func (bm25Retriever) rank(ctx context.Context, idx *knowledgeIndex, q string, load chunkLoader) ([]candidate, error) {
	terms := queryTerms(q, idx.settings.Synonyms)
	if len(terms) == 0 {
		return nil, nil
	}
	keys := make([]string, 0, len(terms))
	for word := range terms {
		keys = append(keys, word)
	}
	sort.Strings(keys)
	hashes := make([]uint64, len(keys))
	for i, w := range keys {
		hashes[i] = filterHash(w)
	}
	type match struct {
		pos    int
		weight float64
	}
	matches := make([][]match, len(keys))
	frequencies := make([]int, len(keys))
	var result []candidate
	for _, d := range idx.docs {
		if !d.Public || !d.filter.possible(hashes) {
			continue
		}
		chunks := idx.cache.get(d.ID, false)
		if chunks == nil {
			var err error
			chunks, err = load(d)
			if err != nil {
				return nil, err
			}
		}
		for i, p := range chunks {
			if err := ctx.Err(); err != nil {
				return nil, err
			}
			if p.terms == nil {
				// For cold candidates only retain frequencies needed for this query.
				p.indexMatching(d.sourceDoc, terms)
			}
			norm := 1.2 * (0.25 + 0.75*float64(p.length)/idx.avg)
			pos := len(result)
			for k, w := range keys {
				at, ok := slices.BinarySearchFunc(p.terms, w, func(t indexedTerm, key string) int { return strings.Compare(t.word, key) })
				if !ok {
					continue
				}
				frequencies[k]++
				weight := 0.0
				for j, n := range p.terms[at].counts {
					if n > 0 {
						weight += idx.settings.Weights[j] * 2.2 * float64(n) / (float64(n) + norm)
					}
				}
				if weight > 0 {
					if pos == len(result) {
						result = append(result, candidate{d.ID, i, 0})
					}
					matches[k] = append(matches[k], match{pos, weight})
				}
			}
		}
	}
	for k, items := range matches {
		df := float64(frequencies[k])
		idf := terms[keys[k]] * math.Log1p((float64(idx.count)-df+0.5)/(df+0.5))
		for _, item := range items {
			result[item.pos].score += idf * item.weight
		}
	}
	sort.SliceStable(result, func(i, j int) bool { return result[i].score > result[j].score })
	return result, nil
}

var overviewQuestion = regexp.MustCompile(`总结|概括|主要讲|讲了什么|大意|摘要|核心观点`)

func (r *request) retrieve(idx *knowledgeIndex, q string, focus string, skip []string) ([]kbHit, error) {
	if focus != "" && (idx.byID[focus] == nil || !idx.byID[focus].Public) {
		return []kbHit{}, nil
	}
	// Coalesce concurrent misses. Fully cached queries never wait on a database scan.
	scanning := false
	defer func() {
		if scanning {
			<-r.kb.coldScan
		}
	}()
	var lastID string
	var lastBody []passage
	load := func(d *knowledgeDoc) ([]passage, error) {
		if !scanning {
			select {
			case r.kb.coldScan <- struct{}{}:
				scanning = true
			case <-r.ctx.Done():
				return nil, r.ctx.Err()
			}
			if cached := idx.cache.get(d.ID, false); cached != nil {
				return cached, nil
			}
		}
		if lastID == d.ID {
			return lastBody, nil
		}
		idx.bodyReads.Add(1)
		body, err := sourceBody(r.db, d.sourceDoc)
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		if err != nil {
			return nil, err
		}
		lastID, lastBody = d.ID, splitKnowledge(body, idx.settings.Size)
		return lastBody, nil
	}
	var ranked []candidate
	selection := selectArticles(q)
	query := q
	if selection.list {
		query = selection.topic
		if focus != "" {
			src := idx.byID[focus]
			if query == "" && relatedQuestion.MatchString(q) {
				query = src.Title + " " + src.Tags + " " + src.Category
			}
			if relatedQuestion.MatchString(q) {
				skip = append(skip, focus)
			}
			focus = ""
		}
	}
	if query != "" && !(focus != "" && overviewQuestion.MatchString(q)) {
		var err error
		ranked, err = r.kb.retriever.rank(r.ctx, idx, query, load)
		if err != nil {
			return nil, err
		}
	}
	limit := idx.settings.Limit
	if focus != "" {
		doc := idx.byID[focus]
		selected := []candidate{}
		for _, v := range ranked {
			if v.id == focus {
				selected = append(selected, v)
			}
		}
		if overviewQuestion.MatchString(q) || len(selected) == 0 {
			selected = nil
			n := min(limit, doc.Count)
			for i := 0; i < n; i++ {
				selected = append(selected, candidate{focus, i * (doc.Count - 1) / max(1, n-1), 0})
			}
		}
		ranked = selected
	} else if selection.list && (query == "" || selection.topic == "" && !slices.ContainsFunc(ranked, func(v candidate) bool {
		d := idx.byID[v.id]
		return d != nil && d.Public && d.Kind == "article" && !slices.Contains(skip, v.id)
	})) {
		ranked = nil
		for _, d := range idx.docs {
			if d.Kind == "article" && d.Count > 0 && !slices.Contains(skip, d.ID) {
				ranked = append(ranked, candidate{d.ID, 0, 0})
			}
		}
	}
	if selection.list {
		limit = min(limit, 3)
		if singleArticle.MatchString(q) {
			limit = 1
		} else if strings.Contains(q, "两篇") || strings.Contains(q, "二篇") || strings.Contains(q, "2篇") {
			limit = min(limit, 2)
		}
		if selection.latest && query != "" {
			sort.SliceStable(ranked, func(i, j int) bool { return idx.byID[ranked[i].id].Published.After(idx.byID[ranked[j].id].Published) })
		}
	}
	// Keep the best excerpt per document before filling remaining slots.
	seen := map[string]bool{}
	var ids []string
	var top, extra []candidate
	for _, v := range ranked {
		d := idx.byID[v.id]
		if d == nil || !d.Public || v.part < 0 || v.part >= d.Count {
			continue
		}
		if selection.list && (d.Kind != "article" || slices.Contains(skip, v.id) || seen[v.id]) {
			continue
		}
		if seen[v.id] {
			if len(extra) < limit {
				extra = append(extra, v)
			}
			continue
		}
		seen[v.id] = true
		ids = append(ids, v.id)
		top = append(top, v)
		if len(top) == limit {
			break
		}
	}
	live, err := sourcesFor(r.db, ids)
	if err != nil {
		return nil, err
	}
	allowed := map[string]bool{}
	for _, s := range live {
		allowed[s.ID] = s.Enabled == 1 && idx.byID[s.ID].sourceDoc == s
	}
	hits := []kbHit{}
	hydrated := map[string][]passage{}
	for _, v := range append(top, extra...) {
		if !allowed[v.id] {
			continue
		}
		d := idx.byID[v.id]
		chunks := idx.cache.get(d.ID, true)
		if chunks == nil {
			chunks = hydrated[v.id]
			if chunks == nil {
				chunks, err = load(d)
				if err != nil {
					return nil, err
				}
				if d.cost <= idx.budget() && len(chunks) > 0 && chunks[0].terms == nil {
					for i := range chunks {
						chunks[i].index(d.sourceDoc)
					}
					idx.admit(d, chunks, false)
				}
				hydrated[v.id] = chunks
			}
			if v.part >= len(chunks) {
				continue
			}
		}
		p := chunks[v.part]
		hit := kbHit{ID: v.id, Title: d.Title, Kind: d.Kind, Heading: clip(p.Heading, 160), Text: p.Text, Line: p.Line, Score: math.Round(v.score*1000) / 1000}
		if d.Kind == "article" {
			hit.Category = d.Category
			hit.Cover = d.Cover
			if !d.Published.IsZero() {
				hit.PublishDate = d.Published.In(blogTime).Format(time.RFC3339Nano)
			}
		}
		hits = append(hits, hit)
		if len(hits) == limit {
			break
		}
	}
	return hits, nil
}
func (r *request) searchKB(q, focus string, cfg assistantConfig, skip []string) ([]kbHit, string, error) {
	idx, err := r.kb.snapshot(r.db, false)
	if err != nil {
		return nil, "", err
	}
	hits, err := r.retrieve(idx, q, focus, skip)
	if err != nil || len(hits) > 0 || focus != "" || selectArticles(q).list || !idx.settings.Rewrite || !cfg.enabled() {
		return hits, "", err
	}
	ctx, cancel := context.WithTimeout(r.ctx, 5*time.Second)
	defer cancel()
	terms, err := cfg.complete(ctx, []chatMessage{{"system", "将问题改写为最多五个检索关键词或同义词，以空格分隔，只输出关键词，不回答问题。"}, {"user", q}})
	if err != nil || terms == "" {
		return hits, "", nil
	}
	terms = clip(terms, 100)
	hits, err = r.retrieve(idx, terms, "", nil)
	return hits, terms, err
}
