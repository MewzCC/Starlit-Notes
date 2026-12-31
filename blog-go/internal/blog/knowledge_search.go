package blog

import (
	"context"
	"math"
	"regexp"
	"slices"
	"sort"
	"strings"
	"time"
	"unicode"
)

type kbHit struct {
	ID      string  `json:"id"`
	Title   string  `json:"title"`
	Kind    string  `json:"kind"`
	Heading string  `json:"heading"`
	Text    string  `json:"text"`
	Line    int     `json:"line"`
	Score   float64 `json:"score"`
}
type candidate struct {
	id    string
	part  int
	score float64
}

// A hybrid or vector ranker only returns IDs and offsets into this immutable snapshot.
// Visibility checks, excerpts and citations stay in retrieve.
type passageRetriever interface {
	rank(context.Context, *knowledgeIndex, string) []candidate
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
func (p *passage) index(s sourceDoc) {
	p.terms = make(map[string][6]uint16)
	for i, field := range []string{s.Title, s.Tags, p.Heading, s.Summary, s.Category, p.Text} {
		tokens(field, func(term string) {
			counts := p.terms[term]
			counts[i]++
			p.terms[term] = counts
			p.length++
		})
	}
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
func (bm25Retriever) rank(ctx context.Context, idx *knowledgeIndex, q string) []candidate {
	terms := queryTerms(q, idx.settings.Synonyms)
	keys := make([]string, 0, len(terms))
	for w := range terms {
		if idx.df[w] > 0 {
			terms[w] *= math.Log1p((float64(idx.count-idx.df[w]) + 0.5) / (float64(idx.df[w]) + 0.5))
			keys = append(keys, w)
		}
	}
	if len(keys) == 0 {
		return nil
	}
	sort.Strings(keys)
	var result []candidate
	for _, d := range idx.docs {
		if ctx.Err() != nil {
			return nil
		}
		for i, p := range d.chunks {
			norm := 1.2 * (0.25 + 0.75*float64(p.length)/idx.avg)
			score := 0.0
			for _, w := range keys {
				counts, ok := p.terms[w]
				if !ok {
					continue
				}
				for j, n := range counts {
					if n > 0 {
						score += terms[w] * idx.settings.Weights[j] * 2.2 * float64(n) / (float64(n) + norm)
					}
				}
			}
			if score > 0 {
				result = append(result, candidate{d.ID, i, score})
			}
		}
	}
	sort.SliceStable(result, func(i, j int) bool { return result[i].score > result[j].score })
	return result
}

var overviewQuestion = regexp.MustCompile(`总结|概括|主要讲|讲了什么|大意|摘要|核心观点`)
var latestQuestion = regexp.MustCompile(`^(最近|最新|推荐|再推荐一篇|换一篇|再来一篇)(的|发布的|几篇|有哪些|有什么|一些)?(文章|随笔|博客)?[？?。]?$`)

func (r *request) retrieve(idx *knowledgeIndex, q string, focus string, skip []string) ([]kbHit, error) {
	ranked := r.kb.retriever.rank(r.ctx, idx, q)
	limit := idx.settings.Limit
	if focus != "" {
		doc := idx.byID[focus]
		if doc == nil || !doc.Public {
			return []kbHit{}, nil
		}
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
	} else if latestQuestion.MatchString(q) {
		ranked = nil
		for _, d := range idx.docs {
			if d.Kind == "article" && d.Count > 0 && !slices.Contains(skip, d.ID) {
				ranked = append(ranked, candidate{d.ID, 0, 0})
			}
		}
	}
	// Keep the best excerpt per document before filling remaining slots.
	seen := map[string]bool{}
	var ids []string
	var top, extra []candidate
	for _, v := range ranked {
		d := idx.byID[v.id]
		if d == nil || !d.Public || v.part < 0 || v.part >= len(d.chunks) {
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
	for _, v := range append(top, extra...) {
		if !allowed[v.id] {
			continue
		}
		d := idx.byID[v.id]
		p := d.chunks[v.part]
		hits = append(hits, kbHit{v.id, d.Title, d.Kind, clip(p.Heading, 160), p.Text, p.Line, math.Round(v.score*1000) / 1000})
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
	if err != nil || len(hits) > 0 || focus != "" || !idx.settings.Rewrite || !cfg.enabled() {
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
