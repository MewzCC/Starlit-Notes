package blog

import (
	"maps"
	"testing"

	"myblog/migrations"
)

func TestFolderMigration(t *testing.T) {
	db := migrationDatabase(t)
	up := func() {
		if err := migrations.Run(t.Context(), db.dsn, "up"); err != nil {
			t.Fatal(err)
		}
	}
	up()
	want := db.schema(t)
	db.exec(t, "DROP TABLE favorite_folder_items,favorite_folders; DELETE FROM goose_db_version WHERE version_id>=16; INSERT INTO site_settings VALUES (456,1,0,1)")
	up()
	up()
	if !maps.Equal(want, db.schema(t)) {
		t.Fatal("015 upgrade differs from full installation")
	}
	var n int
	if err := db.QueryRow("SELECT COUNT(*) FROM site_settings WHERE id=456").Scan(&n); err != nil || n != 1 {
		t.Fatal("lost settings", err)
	}
}

func TestFavoritesCursorWithIdenticalTimes(t *testing.T) {
	a := testApp(t)
	c := client{t, a.Router(), "", "device"}
	login := c.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)
	c.token = login["token"].(string)
	uid := login["user"].(obj)["id"]
	if err := a.db.Exec(`INSERT INTO articles
 (id,created_at,updated_at,title,summary,content,category,publish_date,author_id,status)
 WITH RECURSIVE nums AS (SELECT 1 n UNION ALL SELECT n+1 FROM nums WHERE n<105)
 SELECT CONCAT('page-',n),NOW(),NOW(),'Test','','Body','Travel',NOW(),?,'APPROVED' FROM nums`, uid).Error; err != nil {
		t.Fatal(err)
	}
	if err := a.db.Exec(`INSERT INTO article_reactions (id,article_id,reaction_type,user_id,created_at)
 SELECT UUID(),id,'favorite',?,NOW(6) FROM articles WHERE id LIKE 'page-%'`, uid).Error; err != nil {
		t.Fatal(err)
	}
	seen := map[string]bool{}
	cursor := ""
	for i := range 6 {
		page := c.get("/reading/favorites?folder=ungrouped&cursor=" + cursor).(obj)
		for _, row := range page["items"].([]any) {
			id := row.(obj)["id"].(string)
			if seen[id] {
				t.Fatal("repeated favorite", id)
			}
			seen[id] = true
		}
		cursor = page["nextCursor"].(string)
		if (cursor == "") != (i == 5) {
			t.Fatal("unexpected cursor on page", i+1)
		}
	}
	if len(seen) != 105 {
		t.Fatal("missing favorites", len(seen))
	}
}

func TestFoldersAndCalendar(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "device"}
	c, other := guest, guest
	c.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	code := guest.post("/auth/register/code", `{"email":"other@example.test"}`).(obj)["debugCode"]
	other.token = guest.post("/auth/register", jsonString(obj{"email": "other@example.test", "code": code, "password": "secret-a"})).(obj)["token"].(string)
	create := func(title string) string {
		return c.post("/articles", jsonString(obj{"title": title, "summary": "text", "content": "body", "category": "Travel", "tags": []string{"book"}})).(obj)["id"].(string)
	}
	id, id2 := create("A"), create("B")
	const folders = "/reading/folders"
	const favorites = "/reading/favorites"
	const calendar = "/reading/calendar?month=2024-02"
	const day = "/reading/days/2024-02-29/articles"
	guest.call("GET", folders, "", 403)
	guest.call("GET", calendar, "", 403)
	c.call("POST", folders, `{"name":" 未分组 "}`, 400)
	one := c.post(folders, `{"name":"  旅行  "}`).(obj)["id"].(string)
	c.call("POST", folders, `{"name":"旅行"}`, 409)
	two := c.post(folders, `{"name":"待整理"}`).(obj)["id"].(string)
	c.call("PUT", folders+"/"+two, `{"name":"笔记"}`, 200)
	member := func(group string) string { return folders + "/" + group + "/articles/" + id }
	other.call("PUT", member(one), "", 404)
	other.call("DELETE", folders+"/"+one, "", 404)
	other.call("GET", favorites+"?folder="+one, "", 404)
	c.call("PUT", member(one), "", 409)
	toggle := "/articles/" + id + "/favorite"
	c.post(toggle, "")
	c.post("/articles/"+id2+"/favorite", "")
	list := func(url string) []any { return c.get(url).(obj)["items"].([]any) }
	if len(list(favorites+"?folder=ungrouped")) != 2 {
		t.Fatal("missing legacy favorites")
	}
	for _, group := range []string{one, two, one} {
		c.call("PUT", member(group), "", 200)
	}
	if c.get(folders).(obj)["total"] != float64(2) || len(list(favorites+"?folder=ungrouped")) != 1 || len(list(favorites+"?folder="+one)) != 1 {
		t.Fatal("bad folder counts")
	}
	state := "/reading/articles/" + id + "/state"
	if len(c.get(state).(obj)["folderIds"].([]any)) != 2 {
		t.Fatal("memberships")
	}
	page := c.get(favorites + "?limit=1").(obj)
	if page["items"].([]any)[0].(obj)["id"] != id2 || list(favorites + "?cursor=" + page["nextCursor"].(string))[0].(obj)["id"] != id {
		t.Fatal("favorite pagination")
	}
	c.call("DELETE", folders+"/"+one, "", 200)
	if len(list(favorites)) != 2 || len(list(favorites+"?folder="+two)) != 1 {
		t.Fatal("folder deletion affected favorites")
	}
	c.post(toggle, "")
	c.post(toggle, "")
	if len(list(favorites+"?folder="+two)) != 0 {
		t.Fatal("reactivated stale folder")
	}
	c.call("PUT", member(two), "", 200)
	for range 2 {
		c.call("DELETE", member(two), "", 200)
	}
	c.call("PUT", "/reading/settings", `{"epoch":0,"mode":"enabled"}`, 200)
	c.call("PUT", "/reading/articles/"+id+"/progress", `{"epoch":1,"baseRevision":0,"writeId":"16100000-0000-4000-8000-000000000000","percent":51}`, 200)
	exec := func(q string, args ...any) {
		if err := a.db.Exec(q, args...).Error; err != nil {
			t.Fatal(err)
		}
	}
	exec("INSERT INTO reading_days SELECT user_id,'2024-02-29',article_id,last_read_at FROM reading_progress")
	exec("INSERT INTO reading_days SELECT user_id,'2024-03-01',article_id,last_read_at FROM reading_progress")
	exec("INSERT INTO article_reactions SELECT UUID(),article_id,reaction_type,user_id,visitor_id,created_at FROM article_reactions WHERE article_id=?", id)
	if len(list(favorites)) != 2 || c.get(folders).(obj)["ungrouped"] != float64(2) {
		t.Fatal("duplicate legacy rows")
	}
	if len(c.get(calendar).(obj)["days"].([]any)) != 1 || len(other.get(calendar).(obj)["days"].([]any)) != 0 || list(day)[0].(obj)["progress"] != float64(51) {
		t.Fatal("calendar scope")
	}
	c.call("GET", "/reading/calendar?month=2024-13", "", 400)
	c.call("GET", "/reading/days/2025-02-29/articles", "", 400)
	c.post("/admin/articles/"+id+"/unpublish", "")
	if len(list(day)) != 0 || len(list(favorites)) != 1 || len(c.get(calendar).(obj)["days"].([]any)) != 0 {
		t.Fatal("unpublished article exposed")
	}
	c.call("DELETE", "/reading/history", `{"epoch":1,"all":true}`, 200)
	c.post("/admin/articles/"+id+"/approve", "")
	if len(list(day)) != 0 || len(list(favorites)) != 2 {
		t.Fatal("clear history scope")
	}
	for range 2 {
		c.call("DELETE", favorites+"/"+id, "", 200)
	}
	if len(list(favorites)) != 1 {
		t.Fatal("idempotent removal")
	}
}
