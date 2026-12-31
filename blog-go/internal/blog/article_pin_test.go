package blog

import (
	"maps"
	"testing"

	"myblog/migrations"
)

func TestPinMigration(t *testing.T) {
	db := migrationDatabase(t)
	up := func() {
		if err := migrations.Run(t.Context(), db.dsn, "up"); err != nil {
			t.Fatal(err)
		}
	}
	up()
	want := db.schema(t)
	db.exec(t, "DROP TABLE article_pin; DELETE FROM goose_db_version WHERE version_id>=18; INSERT INTO site_settings VALUES (789,1,0,1)")
	up()
	up()
	if !maps.Equal(want, db.schema(t)) {
		t.Fatal("017 upgrade differs from full installation")
	}
	var n int
	if err := db.QueryRow("SELECT COUNT(*) FROM site_settings WHERE id=789").Scan(&n); err != nil || n != 1 {
		t.Fatal("lost data", err)
	}
}

func TestArticlePin(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "visitor"}
	admin := guest
	admin.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	create := func(title string) string {
		return admin.post("/articles", jsonString(obj{"title": title, "summary": "sample", "content": "post", "category": "notes", "tags": []string{"example"}})).(obj)["id"].(string)
	}
	first, second := create("First"), create("Second")
	url := func(id string) string { return "/admin/articles/" + id }
	list := func(path string) obj { return guest.get("/articles?pageSize=1&" + path).(obj)["list"].([]any)[0].(obj) }
	pin := list("page=2")["id"].(string)
	other := first
	if pin == first {
		other = second
	}
	guest.call("POST", url(pin)+"/pin", "", 403)
	admin.post(url(pin)+"/pin", "")
	admin.post(url(pin)+"/pin", "")
	if row := list("feed=true"); row["id"] != pin || row["pinned"] != true {
		t.Fatal(row)
	}
	if list("feed=true&page=2")["id"] != other || list("")["id"] != other || list("feed=true&category=notes")["id"] != other {
		t.Fatal("pagination or chronological order changed")
	}
	if admin.get("/admin/posts").(obj)["list"].([]any)[0].(obj)["pinned"] != true {
		t.Fatal("admin pin missing")
	}
	admin.post(url(other)+"/pin", "")
	admin.post(url(pin)+"/unpin", "")
	if list("feed=true")["pinned"] != true {
		t.Fatal("stale removal cleared replacement")
	}
	admin.post(url(other)+"/unpin", "")
	if list("feed=true")["pinned"] != nil {
		t.Fatal("unpin failed")
	}
	admin.post(url(other)+"/pin", "")
	admin.post(url(other)+"/unpublish", "")
	admin.call("POST", url(other)+"/pin", "", 400)
	admin.post(url(other)+"/approve", "")
	if list("feed=true")["pinned"] != nil {
		t.Fatal("republishing restored pin")
	}
	admin.post(url(other)+"/pin", "")
	admin.call("DELETE", url(other), "", 200)
	if list("feed=true")["id"] != pin {
		t.Fatal("delete failed")
	}
}
