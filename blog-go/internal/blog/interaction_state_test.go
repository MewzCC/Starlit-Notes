package blog

import "testing"

func TestInteractionStateSurvivesReload(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "persistent-visitor"}
	admin := guest
	admin.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	id := admin.post("/articles", `{"title":"Persistence","summary":"State test","content":"body","category":"test","tags":["test"]}`).(obj)["id"].(string)
	path := "/articles/" + id
	comment := admin.post(path+"/comments", `{"content":"Root comment"}`).(obj)["id"].(string)
	reply := admin.post(path+"/comments", jsonString(obj{"content": "Reply", "parentId": comment})).(obj)["id"].(string)
	for _, actor := range []client{guest, admin} {
		actor.post(path+"/like", "")
		actor.post(path+"/favorite", "")
		actor.post("/comments/"+comment+"/like", "")
		actor.post("/comments/"+reply+"/like", "")
		actor.post("/comments/"+comment+"/report", "")
		// Build a new router and, for accounts, log in on another device.
		reload := client{t, a.Router(), actor.token, actor.visitor}
		if actor.token != "" {
			reload.visitor = "different-device"
			reload.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
		}
		detail := reload.get(path).(obj)
		if detail["isLiked"] != true || detail["isFavorited"] != true {
			t.Fatal("detail lost state", detail)
		}
		list := reload.get("/articles").(obj)["list"].([]any)[0].(obj)
		if list["isLiked"] != true || list["isFavorited"] != true {
			t.Fatal("feed lost state", list)
		}
		favorites := reload.get("/articles?favorited=true").(obj)
		if favorites["total"] != float64(1) {
			t.Fatal("favorites missing", favorites)
		}
		root := reload.get(path + "/comments").([]any)[0].(obj)
		child := root["replies"].([]any)[0].(obj)
		if root["isLiked"] != true || root["isReported"] != true || child["isLiked"] != true {
			t.Fatal("comment states lost", root)
		}
		stranger := client{t, a.Router(), "", "stranger"}
		if stranger.get(path).(obj)["isLiked"] != false || stranger.get("/articles?favorited=true").(obj)["total"] != float64(0) {
			t.Fatal("another visitor inherited states")
		}
		reload.post(path+"/like", "")
		reload.post(path+"/favorite", "")
		reload.post("/comments/"+comment+"/like", "")
		if reload.get(path).(obj)["isLiked"] != false || reload.get("/articles?favorited=true").(obj)["total"] != float64(0) || reload.get(path + "/comments").([]any)[0].(obj)["isLiked"] != false {
			t.Fatal("cancellation not persisted")
		}
	}
}
