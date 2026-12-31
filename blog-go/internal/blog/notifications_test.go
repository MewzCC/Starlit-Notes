package blog

import (
	"maps"
	"myblog/migrations"
	"testing"
)

func TestNotificationMigration(t *testing.T) {
	db := migrationDatabase(t)
	up := func() {
		if err := migrations.Run(t.Context(), db.dsn, "up"); err != nil {
			t.Fatal(err)
		}
	}
	up()
	want := db.schema(t)
	db.exec(t, "DROP TABLE notifications; DELETE FROM goose_db_version WHERE version_id>=14; INSERT INTO site_settings VALUES (123,1,0,1)")
	up()
	up()
	if !maps.Equal(want, db.schema(t)) {
		t.Fatal("upgrade from 013 differs from full schema")
	}
	var n int
	if err := db.QueryRow("SELECT COUNT(*) FROM site_settings WHERE id=123").Scan(&n); err != nil || n != 1 {
		t.Fatal("lost settings", err)
	}
}

func TestInbox(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "test"}
	admin, user := guest, guest
	admin.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	code := guest.post("/auth/register/code", `{"email":"reader@example.test"}`).(obj)["debugCode"]
	user.token = guest.post("/auth/register", jsonString(obj{"email": "reader@example.test", "code": code, "password": "secret-a"})).(obj)["token"].(string)
	const path = "/notifications"
	guest.call("GET", path, "", 403)
	guest.call("POST", path+"/read", `{"all":true}`, 403)
	count := func(c client, n int) {
		t.Helper()
		if got := c.get(path + "/unread"); got != float64(n) {
			t.Fatalf("unread %v, expected %d", got, n)
		}
	}
	list := func(c client, f string) []any { return c.get(path + "?filter=" + f).(obj)["items"].([]any) }
	id := admin.post("/articles", `{"title":"A","content":"test","summary":"a","category":"go","tags":["one"]}`).(obj)["id"].(string)
	article := "/articles/" + id
	admin.post(article+"/like", "")
	count(admin, 0)
	user.post(article+"/like", "")
	count(admin, 1)
	user.post(article+"/like", "")
	count(admin, 0)
	root := user.post(article+"/comments", `{"content":"first"}`).(obj)["id"].(string)
	item := list(admin, "comments")[0].(obj)
	if item["content"] != "first" || item["title"] != "A" || item["unread"] != true {
		t.Fatal(item)
	}
	user.post(path+"/read", jsonString(obj{"id": item["id"]}))
	count(admin, 1)
	for range 2 {
		admin.post(path+"/read", jsonString(obj{"id": item["id"]}))
	}
	count(admin, 0)
	reply := admin.post(article+"/comments", jsonString(obj{"content": "second", "parentId": root})).(obj)["id"].(string)
	count(user, 1)
	user.post(article+"/comments", jsonString(obj{"content": "third", "parentId": root, "replyToId": reply}))
	if n := list(admin, "unread")[0].(obj); n["quote"] != "second" || n["content"] != "third" {
		t.Fatal(n)
	}
	guest.post("/comments/"+root+"/like", "")
	count(user, 2)
	for range 2 {
		user.post("/comments/"+reply+"/report", "")
	}
	admin.call("PUT", "/admin/settings", `{"enableGuestbook":true,"enableSocials":true}`, 200)
	user.post("/guestbook/messages", `{"content":"hello"}`)
	if len(list(admin, "admin")) != 2 || len(list(user, "admin")) != 0 {
		t.Fatal("admin inbox mismatch")
	}
	user.post(path+"/read", `{"all":true}`)
	count(user, 0)
	count(admin, 3)
	admin.call("DELETE", "/comments/"+root, "", 200)
	count(admin, 1)
	if len(list(user, "all")) != 0 {
		t.Fatal("deleted thread retained")
	}
	if err := a.db.Exec("UPDATE articles SET author_id=(SELECT id FROM users WHERE email='reader@example.test') WHERE id=?", id).Error; err != nil {
		t.Fatal(err)
	}
	for range 2 {
		admin.post("/admin/articles/"+id+"/reject", "")
	}
	if rows := list(user, "review"); len(rows) != 1 || rows[0].(obj)["kind"] != "rejected" || rows[0].(obj)["articleId"] != "" {
		t.Fatal(rows)
	}
	admin.post("/admin/articles/"+id+"/approve", "")
	count(user, 2)
	for range 4 {
		guest.post(article+"/comments", `{"content":"new"}`)
	}
	first := user.get(path + "?preview=1").(obj)
	rows := first["items"].([]any)
	if len(rows) != 4 || first["more"] != true {
		t.Fatal(first)
	}
	next := user.get(path + "?before=" + rows[3].(obj)["id"].(string)).(obj)
	if len(next["items"].([]any)) != 2 || next["more"] != false {
		t.Fatal(next)
	}
	admin.call("DELETE", "/admin/articles/"+id, "", 200)
	count(user, 0)
}
