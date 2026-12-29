package blog

import (
	"bytes"
	"image"
	"image/png"
	"mime/multipart"
	"net/http/httptest"
	"testing"
)

func TestAdminWorkspace(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "visitor"}
	admin := guest
	admin.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	for _, path := range []string{"/admin/dashboard", "/admin/posts", "/admin/images", "/admin/articles/id"} {
		guest.call("GET", path, "", 403)
	}
	for _, path := range []string{"/admin/articles/id", "/admin/images/id"} {
		guest.call("DELETE", path, "", 403)
	}
	guest.call("PUT", "/admin/articles/id", "{}", 403)
	guest.call("POST", "/admin/images", "", 403)
	empty := admin.get("/admin/dashboard").(obj)
	if empty["posts"] != float64(0) || empty["categories"] == nil || empty["recent"] == nil || empty["top"] == nil {
		t.Fatal("nonempty")
	}
	upload := func(b []byte, status int) any {
		var body bytes.Buffer
		writer := multipart.NewWriter(&body)
		part, err := writer.CreateFormFile("file", "岛屿.png")
		if err != nil {
			t.Fatal(err)
		}
		part.Write(b)
		writer.Close()
		return admin.do("POST", "/admin/images", &body, writer.FormDataContentType(), status)
	}
	upload([]byte("not a photo"), 400)
	var buf bytes.Buffer
	png.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 8, 8)))
	pic := upload(buf.Bytes(), 200).(obj)
	url := pic["url"].(string)
	imgPath := "/admin/images/" + pic["id"].(string)
	w := httptest.NewRecorder()
	guest.h.ServeHTTP(w, httptest.NewRequest("GET", url, nil))
	if w.Code != 200 || !bytes.Equal(w.Body.Bytes(), buf.Bytes()) {
		t.Fatal(w.Code)
	}
	data := obj{"title": "初稿", "content": "正文", "summary": "简介", "tags": []string{"a"}, "category": "旅行", "cover": url}
	id := admin.post("/articles", jsonString(data)).(obj)["id"].(string)
	path := "/admin/articles/" + id
	admin.get(path)
	if row := admin.get("/admin/articles").([]any)[0].(obj); row["id"] != id || row["cover"] != url {
		t.Fatal(row)
	}
	guest.get("/articles/" + id)
	guest.post("/articles/"+id+"/like", "")
	data["title"] = "新标题"
	data["tags"] = []string{"b"}
	data["cover"] = ""
	data["content"] = "![](" + url + ")"
	admin.call("PUT", path, jsonString(data), 200)
	if admin.get("/admin/images").([]any)[0].(obj)["uses"] != float64(1) {
		t.Fatal("body reference")
	}
	admin.call("DELETE", imgPath, "", 409)
	stats := admin.get("/admin/dashboard").(obj)
	if stats["views"] != float64(1) || stats["likes"] != float64(1) || stats["trend"].([]any)[0].(obj)["views"] != float64(1) || stats["top"].([]any)[0].(obj)["title"] != "新标题" {
		t.Fatal(stats)
	}
	admin.post(path+"/unpublish", "")
	guest.call("GET", "/articles/"+id, "", 404)
	if admin.get("/admin/posts?status=draft&tag=b").(obj)["total"] != float64(1) {
		t.Fatal("draft/tag")
	}
	admin.post(path+"/approve", "")
	admin.call("DELETE", path, "", 200)
	admin.call("DELETE", imgPath, "", 200)
	if len(admin.get("/admin/images").([]any)) > 0 {
		t.Fatal("delete")
	}
}
