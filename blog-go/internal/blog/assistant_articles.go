package blog

import (
	"fmt"
	"regexp"
	"strings"
	"time"
)

var blogTime = time.FixedZone("UTC+8", 8*3600)
var articleRequest = regexp.MustCompile(`^(请|请问|能不能|能否|可以|麻烦|帮我|给我|再|来|想看|我想看|看看|本站|博客|站内|有没有|有哪些|有什么|有什么好看的|有)*(推荐|最近|最新|新发|换一篇|换一批|来一篇|找.*文章|(相关|类似|相似|同类).*文章)|推荐.*(文章|随笔|博客|博文)|有哪些.*文章|文章推荐`)
var articleWords = regexp.MustCompile(`(最新|最近|发布时间|发表时间|发文时间|发布日期|什么时候|新写|几点|哪天|发布|发表|更新|发文|新发|文章|博文|博客|随笔|推荐|上面|这篇|类似|相关|相似|同类|关于|有没有|有哪些|有什么|哪一篇|哪篇|哪几篇|[一二两三四五六七八九十几0-9]+篇|一批|一些|一下|看看|好看|可以|能否|能不能|麻烦|给我|帮我|请问|本站|站内|我想看|想看|是什么|哪一|是啥|[，。？！、,?!\s])`)
var timeQuestion = regexp.MustCompile(`发布时间|发表时间|发文时间|发布日期|什么时候(发|写|更新)|哪天发|几[点号]发`)
var relatedQuestion = regexp.MustCompile(`相关|类似|相似|同类|再推荐|换一篇|再来一篇`)
var singleArticle = regexp.MustCompile(`一篇|哪篇|第一篇|1篇`)

type articleSelection struct {
	list   bool
	latest bool
	topic  string
}

func selectArticles(q string) articleSelection {
	if !articleRequest.MatchString(q) {
		return articleSelection{}
	}
	topic := strings.Trim(articleWords.ReplaceAllString(q, " "), " 的了呢吗吧呀请再来换有是去我看找与和")
	if len(queryTerms(topic, "")) == 0 {
		topic = ""
	}
	// Requests for an explanation or summary still go through the answer model.
	if strings.Contains(q, "推荐系统") || strings.Contains(q, "推荐算法") || overviewQuestion.MatchString(q) && !strings.Contains(q, "推荐") {
		return articleSelection{}
	}
	return articleSelection{list: true, latest: strings.Contains(q, "最新") || strings.Contains(q, "最近"), topic: topic}
}

// A date or chronological list is a database fact. The model need not infer
// recency from a Markdown excerpt or a previous answer.
func articleReply(q string, hits []kbHit) string {
	selection := selectArticles(q)
	if len(hits) == 0 {
		if selection.list {
			return "没有找到符合条件的公开文章，可以换个话题试试。"
		}
		return ""
	}
	first := hits[0]
	if first.Kind != "article" {
		return ""
	}
	if selection.list && selection.topic != "" && !selection.latest && !timeQuestion.MatchString(q) {
		return ""
	}
	if !selection.list && !timeQuestion.MatchString(q) {
		return ""
	}
	published, err := time.Parse(time.RFC3339Nano, first.PublishDate)
	if err != nil {
		return ""
	}
	stamp := published.In(blogTime).Format("2006-01-02 15:04")
	if !selection.list || timeQuestion.MatchString(q) {
		return fmt.Sprintf("《%s》[1] 发布于 %s（北京时间）。", first.Title, stamp)
	}
	if selection.latest {
		return fmt.Sprintf("最新发布的是《%s》[1]，发布时间为 %s（北京时间）。", first.Title, stamp)
	}
	if len(hits) == 1 {
		return "推荐你读《" + first.Title + "》[1]。"
	}
	return fmt.Sprintf("为你推荐了 %d 篇文章，点击卡片就能阅读。", len(hits))
}
