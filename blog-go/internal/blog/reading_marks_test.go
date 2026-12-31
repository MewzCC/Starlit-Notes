package blog

import (
	"maps"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"
	"myblog/migrations"
)

func TestMarkMigration(t *testing.T) {
	db := migrationDatabase(t)
	up := func() {
		if err := migrations.Run(t.Context(), db.dsn, "up"); err != nil {
			t.Fatal(err)
		}
	}
	up()
	want := db.schema(t)
	db.exec(t, "DROP TABLE reading_marks; DELETE FROM goose_db_version WHERE version_id>=17; INSERT INTO site_settings VALUES (789,1,0,1)")
	up()
	up()
	if !maps.Equal(want, db.schema(t)) {
		t.Fatal("016 upgrade differs from full installation")
	}
	var n int
	if err := db.QueryRow("SELECT COUNT(*) FROM site_settings WHERE id=789").Scan(&n); err != nil || n != 1 {
		t.Fatal("lost data", err)
	}
}

func TestPrivateMarks(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "device"}
	c, other, second := guest, guest, guest
	for _, u := range []*client{&c, &second} {
		u.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	}
	code := guest.post("/auth/register/code", `{"email":"other@example.test"}`).(obj)["debugCode"]
	other.token = guest.post("/auth/register", jsonString(obj{"email": "other@example.test", "code": code, "password": "secret-a"})).(obj)["token"].(string)
	id := c.post("/articles", `{"title":"Story","summary":"test","content":"sample","category":"test","tags":["test"]}`).(obj)["id"].(string)
	const path = "/reading/marks"
	guest.call("GET", path, "", 403)
	list := func(user client, filter string) []any { return user.get(path + filter).(obj)["items"].([]any) }
	anchor := obj{"schemaVersion": 1, "blockHash": "ef", "contentVersion": "abc", "blockIndex": 1, "excerpt": "paragraph"}
	b := obj{"id": uuid.NewString(), "kind": "bookmark", "articleId": id, "anchor": anchor}
	c.post(path, jsonString(b))
	c.post(path, jsonString(b))
	b["id"] = uuid.NewString()
	c.call("POST", path, jsonString(b), 409)
	anchor["exact"] = "文🌱"
	anchor["start"] = 2
	anchor["end"] = 4
	h := obj{"id": uuid.NewString(), "kind": "highlight", "articleId": id, "color": "mint", "anchor": anchor}
	c.call("POST", path, jsonString(h), 400)
	anchor["end"] = 5
	c.post(path, jsonString(h))
	c.call("PUT", path+"/"+h["id"].(string), `{"revision":1,"color":"blue"}`, 200)
	h["id"] = uuid.NewString()
	anchor["start"] = 3
	anchor["end"] = 6
	c.call("POST", path, jsonString(h), 409)
	key := uuid.NewString()
	n := obj{"id": key, "articleId": id, "kind": "note", "noteText": "private text", "anchor": anchor}
	c.post(path, jsonString(n))
	note := path + "/" + key
	c.call("PUT", note, jsonString(obj{"revision": 1, "noteText": strings.Repeat("字", 5001)}), 400)
	if strings.Contains(jsonString(other.get("/articles/"+id)), "private text") {
		t.Fatal("private note in public article")
	}
	var logs int64
	if err := a.db.Table("operation_logs").Where("endpoint LIKE '%/reading/marks%'").Count(&logs).Error; err != nil || logs != 0 {
		t.Fatal("private operations logged", err, logs)
	}
	if len(list(second, "?articleId="+id)) != 3 || len(list(other, "")) != 0 || len(list(c, "?kind=note")) != 1 {
		t.Fatal("visibility")
	}
	page := c.get(path + "?limit=1").(obj)
	if len(list(c, "?cursor="+page["nextCursor"].(string))) != 2 {
		t.Fatal("pagination")
	}
	other.call("PUT", note, `{"revision":1,"noteText":"bad"}`, 404)
	other.call("DELETE", note, `{"revision":1}`, 404)
	c.call("PUT", note, `{"revision":1,"noteText":"updated"}`, 200)
	second.call("PUT", note, `{"revision":1,"noteText":"stale"}`, 409)
	second.call("DELETE", note, `{"revision":1}`, 409)
	c.call("DELETE", "/reading/history", `{"epoch":0,"all":true}`, 200)
	if len(list(c, "")) != 3 {
		t.Fatal("lost marks")
	}
	c.post("/admin/articles/"+id+"/unpublish", "")
	hidden := list(c, "")
	if len(hidden) != 1 || hidden[0].(obj)["anchor"] != nil || hidden[0].(obj)["availability"] != "hidden" || strings.Contains(jsonString(hidden), "Story") {
		t.Fatal("hidden source exposed", hidden)
	}
	c.call("PUT", note, `{"revision":2,"noteText":"personal"}`, 200)
	c.post("/admin/articles/"+id+"/approve", "")
	if len(list(c, "")) != 3 {
		t.Fatal("lost source")
	}
	c.call("DELETE", "/admin/articles/"+id, "", 200)
	rows := list(c, "")
	if len(rows) != 1 || rows[0].(obj)["availability"] != "deleted" || rows[0].(obj)["anchor"] != nil || rows[0].(obj)["noteText"] != "personal" {
		t.Fatal(rows)
	}
	c.call("PUT", note, `{"revision":4,"noteText":"still mine"}`, 200)
	c.call("DELETE", note, `{"revision":5}`, 200)
	if len(list(c, "")) != 0 {
		t.Fatal("not deleted")
	}
}

func TestConcurrentEditAndArticleRemoval(t *testing.T) {
	a := testApp(t)
	c := client{t, a.Router(), "", "device"}
	c.token = c.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	for i := range 6 {
		article := c.post("/articles", `{"title":"Story","summary":"test","content":"sample","category":"test","tags":["test"]}`).(obj)["id"].(string)
		key := uuid.NewString()
		anchor := obj{"schemaVersion": 1, "blockHash": "ef", "contentVersion": "ab", "excerpt": "source"}
		c.post("/reading/marks", jsonString(obj{"id": key, "articleId": article, "kind": "note", "anchor": anchor, "noteText": "before"}))
		if i%2 == 0 {
			anchor["blockHash"] = "cc"
		}
		edit := httptest.NewRequest("PUT", "/api/reading/marks/"+key, strings.NewReader(jsonString(obj{"revision": 1, "noteText": "after", "anchor": anchor})))
		del := httptest.NewRequest("DELETE", "/api/admin/articles/"+article, nil)
		updateStatus, deleteStatus := raceMarkRequests(c, edit, del)
		if deleteStatus != 200 || (updateStatus != 200 && updateStatus != 409 && updateStatus != 404) {
			t.Fatalf("edit %d, delete %d", updateStatus, deleteStatus)
		}
		note := c.get("/reading/marks?id=" + key).(obj)["items"].([]any)[0].(obj)
		want := "before"
		if updateStatus == 200 {
			want = "after"
		}
		if note["noteText"] != want || note["availability"] != "deleted" || note["anchor"] != nil {
			t.Fatal("unexpected detached note", note)
		}
		var count int64
		if err := a.db.Table("reading_marks").Where("id=? AND article_id IS NULL AND anchor IS NULL", key).Count(&count).Error; err != nil || count != 1 {
			t.Fatal("stale source retained", err)
		}
	}
}

func raceMarkRequests(c client, edit, del *http.Request) (int, int) {
	start := make(chan struct{})
	send := func(req *http.Request) <-chan int {
		done := make(chan int, 1)
		go func() {
			req.Header.Set("Authorization", "Bearer "+c.token)
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			<-start
			c.h.ServeHTTP(w, req)
			done <- w.Code
		}()
		return done
	}
	edited, deleted := send(edit), send(del)
	close(start)
	return <-edited, <-deleted
}

func TestConcurrentOverlappingHighlights(t *testing.T) {
	a := testApp(t)
	c := client{t, a.Router(), "", "device"}
	c.token = c.post("/auth/login", jsonString(obj{"username": "admin@example.test", "password": "admin-test-pass"})).(obj)["token"].(string)
	article := c.post("/articles", jsonString(obj{"title": "Story", "summary": "test", "content": "abc", "category": "test", "tags": []string{"test"}})).(obj)["id"]
	request := func(offset int) *http.Request {
		anchor := obj{"schemaVersion": 1, "contentVersion": "ab", "blockHash": "ef", "start": offset, "end": offset + 2, "exact": "abc"[offset : offset+2]}
		data := obj{"id": uuid.NewString(), "articleId": article, "kind": "highlight", "color": "mint", "anchor": anchor}
		return httptest.NewRequest("POST", "/api/reading/marks", strings.NewReader(jsonString(data)))
	}
	one, two := raceMarkRequests(c, request(0), request(1))
	if !(one == 200 && two == 409 || one == 409 && two == 200) {
		t.Fatalf("expected one accepted highlight and one conflict, got %d and %d", one, two)
	}
}
