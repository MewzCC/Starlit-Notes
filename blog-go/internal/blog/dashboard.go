package blog

import (
	"time"

	"github.com/gin-gonic/gin"
)

func viewDay() string { return now().In(time.FixedZone("UTC+8", 8*3600)).Format(time.DateOnly) }

func dashboard(r *request) (any, error) {
	var totals struct{ Posts, Views, Likes, Favorites, Comments int64 }
	if err := r.db.Raw(`SELECT COUNT(*) posts,COALESCE(SUM(views),0) views,COALESCE(SUM(likes),0) likes,COALESCE(SUM(favorites),0) favorites,
 (SELECT COUNT(*) FROM comments c JOIN articles a ON c.article_id=a.id WHERE a.status='APPROVED') comments
 FROM articles WHERE status='APPROVED'`).Scan(&totals).Error; err != nil {
		return nil, err
	}
	groups := []struct {
		Name  string `json:"name"`
		Count int    `json:"count"`
	}{}
	if err := r.db.Raw("SELECT category name,COUNT(*) count FROM articles WHERE status='APPROVED' GROUP BY category ORDER BY count DESC,category").Scan(&groups).Error; err != nil {
		return nil, err
	}
	var rows []article
	if err := r.db.Table("articles AS a").Select(summaryColumns).Where("a.status='APPROVED'").Order("views DESC,publish_date DESC").Limit(5).Find(&rows).Error; err != nil {
		return nil, err
	}
	top, err := summaries(r.db, rows)
	if err != nil {
		return nil, err
	}
	recent := []struct {
		Author string `json:"author"`
		Text   string `json:"text"`
		Title  string `json:"title"`
		ID     string `json:"id"`
	}{}
	if err := r.db.Raw(`SELECT c.author_name author, LEFT(c.content,100) AS text,a.title,a.id FROM comments c JOIN articles a ON c.article_id=a.id WHERE a.status='APPROVED' ORDER BY c.created_at DESC LIMIT 3`).Scan(&recent).Error; err != nil {
		return nil, err
	}
	today, _ := time.Parse(time.DateOnly, viewDay())
	var start string
	if err := r.db.Raw("SELECT DATE_FORMAT(MIN(view_day),'%Y-%m-%d') FROM daily_views").Row().Scan(&start); err != nil {
		return nil, err
	}
	var daily []struct {
		Day   string
		Views int64
	}
	if err := r.db.Raw("SELECT DATE_FORMAT(view_day,'%Y-%m-%d') day,views FROM daily_views WHERE view_day>=?", today.AddDate(0, 0, -29).Format(time.DateOnly)).Scan(&daily).Error; err != nil {
		return nil, err
	}
	byDay := map[string]int64{}
	for _, v := range daily {
		byDay[v.Day] = v.Views
	}
	trend := []gin.H{}
	for i := -29; i <= 0; i++ {
		day := today.AddDate(0, 0, i).Format(time.DateOnly)
		if day >= start {
			trend = append(trend, gin.H{"day": day, "views": byDay[day]})
		}
	}
	return gin.H{"posts": totals.Posts, "views": totals.Views, "likes": totals.Likes, "favorites": totals.Favorites, "comments": totals.Comments, "categories": groups, "top": top, "recent": recent, "trend": trend}, nil
}
