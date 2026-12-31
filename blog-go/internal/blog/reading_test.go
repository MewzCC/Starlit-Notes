package blog

import (
	"github.com/google/uuid"
	"maps"
	"myblog/migrations"
	"testing"
)

func TestReadingMigration(t *testing.T) {
	db := migrationDatabase(t)
	up := func() {
		if err := migrations.Run(t.Context(), db.dsn, "up"); err != nil {
			t.Fatal(err)
		}
	}
	up()
	want := db.schema(t)
	db.exec(t, "DROP TABLE reading_settings,reading_progress,reading_days,read_later; DELETE FROM goose_db_version WHERE version_id>=15; INSERT INTO site_settings VALUES (123,1,0,1)")
	up()
	up()
	if !maps.Equal(want, db.schema(t)) {
		t.Fatal("upgrade from 014 differs from full schema")
	}
	var n int
	if err := db.QueryRow("SELECT COUNT(*) FROM site_settings WHERE id=123").Scan(&n); err != nil || n != 1 {
		t.Fatal("lost old settings", err)
	}
}

func TestReadingDevices(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "device"}
	login := func() client {
		c := guest
		c.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
		return c
	}
	first, second := login(), login()
	id := first.post("/articles", `{"title":"Reading","summary":"Read","content":"text","category":"test","tags":["test"]}`).(obj)["id"].(string)
	state := "/reading/articles/" + id + "/state"
	save := "/reading/articles/" + id + "/progress"
	later := "/reading/later/" + id
	const history = "/reading/history"
	const settings = "/reading/settings"
	guest.call("GET", state, "", 403)
	if first.get(state).(obj)["mode"] != "unset" {
		t.Fatal("opt-in")
	}
	body := obj{"epoch": 1, "baseRevision": 0, "writeId": uuid.NewString(), "percent": 67, "anchor": obj{"schemaVersion": 1, "blockHash": "ef", "contentVersion": "12", "offsetRatio": 0.3}}
	first.call("PUT", save, jsonString(body), 409)
	first.call("PUT", settings, `{"epoch":0,"mode":"enabled"}`, 200)
	for range 2 {
		first.call("PUT", later, "", 200)
		if got := first.call("PUT", save, jsonString(body), 200).(obj)["revision"]; got != float64(1) {
			t.Fatal(got)
		}
	}
	p := second.get(state).(obj)["progress"].(obj)
	if p["percent"] != float64(67) || p["anchor"].(obj)["blockHash"] != "ef" {
		t.Fatal(p)
	}
	body["writeId"] = uuid.NewString()
	body["percent"] = 32
	second.call("PUT", save, jsonString(body), 409)
	body["baseRevision"] = 1
	second.call("PUT", save, jsonString(body), 200)
	list := func(c client, url string) []any { return c.get(url).(obj)["items"].([]any) }
	if got := list(first, history+"?unfinished=true&limit=1")[0].(obj); got["progress"] != float64(32) || got["isFavorited"] != false {
		t.Fatal(got)
	}
	if len(list(first, "/reading/later")) != 1 {
		t.Fatal("duplicate")
	}
	count := func(q string, want int64) {
		t.Helper()
		var n int64
		if err := a.db.Raw(q).Scan(&n).Error; err != nil || n != want {
			t.Fatal(q, n, err)
		}
	}
	count("SELECT COUNT(*) FROM reading_days", 1)
	count("SELECT SUM(views) FROM articles", 0)
	count("SELECT COUNT(*) FROM operation_logs WHERE endpoint LIKE '%/reading/%'", 0)
	user := guest
	code := guest.post("/auth/register/code", `{"email":"reader@example.test"}`).(obj)["debugCode"]
	user.token = guest.post("/auth/register", jsonString(obj{"email": "reader@example.test", "code": code, "password": "secret-a"})).(obj)["token"].(string)
	if len(list(user, history)) != 0 || user.get(state).(obj)["later"] != false {
		t.Fatal("leaked reading data")
	}
	first.call("PUT", settings, `{"epoch":1,"mode":"paused"}`, 200)
	body["baseRevision"] = 2
	body["writeId"] = uuid.NewString()
	second.call("PUT", save, jsonString(body), 409)
	if len(list(first, history)) != 1 {
		t.Fatal("paused lost history")
	}
	first.call("DELETE", history, `{"epoch":2}`, 400)
	first.call("DELETE", history+"/"+id, `{"epoch":2}`, 200)
	first.call("PUT", settings, `{"epoch":3,"mode":"enabled"}`, 200)
	body["baseRevision"] = 0
	second.call("PUT", save, jsonString(body), 409)
	count("SELECT COUNT(*) FROM reading_days", 0)
	body["epoch"] = 4
	body["anchor"] = nil
	first.call("PUT", save, jsonString(body), 200)
	first.call("DELETE", history, `{"epoch":4,"all":true}`, 200)
	if len(list(first, history)) != 0 || len(list(first, "/reading/later")) != 1 {
		t.Fatal("wrong deletion scope")
	}
	count("SELECT COUNT(*) FROM reading_days", 0)
	first.call("DELETE", later, "", 200)
	first.post("/admin/articles/"+id+"/unpublish", "")
	first.call("PUT", later, "", 404)
	first.call("GET", state, "", 404)
}
