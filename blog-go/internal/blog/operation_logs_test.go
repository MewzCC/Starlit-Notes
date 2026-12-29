package blog

import (
	"net/http/httptest"
	"strings"
	"testing"
)

func TestOperationLogs(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "guest-32"}
	guest.call("GET", "/admin/logs", "", 403)
	guest.call("POST", "/auth/login", `{"username":"admin@example.test","password":"private-value"}`, 401)
	admin := guest
	admin.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	guest.post("/guestbook/messages", `{"content":"测试留言"}`)
	admin.post("/guestbook/messages", `{"content":"管理员留言"}`)
	logs := admin.get("/admin/logs").(obj)
	if logs["total"] != float64(4) || strings.Contains(jsonString(logs), "private-value") || strings.Contains(jsonString(logs), "admin-test-pass") || strings.Contains(jsonString(logs), admin.token) {
		t.Fatal("unexpected count or leaked credentials")
	}
	one := func(filter string) obj {
		t.Helper()
		rows := admin.get("/admin/logs?" + filter).(obj)["list"].([]any)
		if len(rows) != 1 {
			t.Fatalf("%s: %v", filter, rows)
		}
		return rows[0].(obj)
	}
	if one("result=failure")["status"] != float64(401) || one("actor=user&keyword=登录")["userId"] == "" {
		t.Fatal("login attribution")
	}
	row := one("actor=guest&keyword=留言")
	if row["visitorId"] != "guest-32" || row["content"] != "测试留言" || row["createdAt"] == nil || row["ip"] == "" {
		t.Fatal(row)
	}
	req := httptest.NewRequest("POST", "/api/auth/login?debug=private", strings.NewReader("{}"))
	req.Header.Set("X-Real-IP", "8.8.8.8")
	req.Header.Set("Referer", "https://example.org/?page=auth&token=private")
	guest.h.ServeHTTP(httptest.NewRecorder(), req)
	row = admin.get("/admin/logs").(obj)["list"].([]any)[0].(obj)
	if row["ip"] == "8.8.8.8" || row["source"] != "https://example.org/?page=auth" || row["endpoint"] != "POST /api/auth/login" {
		t.Fatal(row)
	}
}

func TestLocalRegionData(t *testing.T) {
	db := loadRegions("../..")
	if db.locate("127.0.0.1") != "本机" || db.locate("192.168.0.1") != "内网" {
		t.Fatal("local IP")
	}
	if db.v4 == nil || db.v6 == nil {
		t.Skip("optional IP data not installed")
	}
	for _, ip := range []string{"114.114.114.114", "2400:3200::1"} {
		location := db.locate(ip)
		t.Log(ip, location)
		if location == "未知" {
			t.Fatal(ip)
		}
	}
}
