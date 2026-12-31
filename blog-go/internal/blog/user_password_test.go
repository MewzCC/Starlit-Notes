package blog

import (
	"strings"
	"testing"

	"golang.org/x/crypto/bcrypt"
)

func TestChangeManagedPassword(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "password-test"}
	admin := guest
	admin.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	created := admin.post("/admin/users", `{"name":"Password customer","email":"password@example.test","password":"original-password","role":"user","status":"active","bio":"Preserve this"}`).(obj)
	id := created["id"].(string)
	path := "/admin/users/" + id + "/password"
	input := jsonString(obj{"password": "changed-password", "confirmPassword": "changed-password"})
	user := guest
	user.token = guest.post("/auth/login", `{"username":"password@example.test","password":"original-password"}`).(obj)["token"].(string)
	otherDevice := user
	otherDevice.token = guest.post("/auth/login", `{"username":"password@example.test","password":"original-password"}`).(obj)["token"].(string)
	guest.call("PUT", path, input, 403)
	user.call("PUT", path, input, 403)
	for _, password := range []string{"", "short", strings.Repeat("a", 73), strings.Repeat("文", 25)} {
		admin.call("PUT", path, jsonString(obj{"password": password, "confirmPassword": password}), 400)
	}
	admin.call("PUT", path, `{"password":"changed-password","confirmPassword":"wrong-password"}`, 400)
	admin.call("PUT", path, `{"password":"changed-password"}`, 400)
	admin.call("PUT", "/admin/users/missing/password", input, 404)
	if result := admin.call("PUT", path, input, 200); result != nil {
		t.Fatal("password endpoint returned data", result)
	}
	guest.call("POST", "/auth/login", `{"username":"password@example.test","password":"original-password"}`, 401)
	user.call("GET", "/auth/me", "", 403)
	otherDevice.call("GET", "/auth/me", "", 403)
	admin.get("/auth/me")
	guest.post("/auth/login", `{"username":"password@example.test","password":"changed-password"}`)
	var stored account
	if err := a.db.Table("users").Where("id=?", id).Take(&stored).Error; err != nil {
		t.Fatal(err)
	}
	if bcrypt.CompareHashAndPassword([]byte(stored.PasswordHash), []byte("changed-password")) != nil || stored.Name != "Password customer" || stored.Status != "active" || stored.Roles != "user" || *stored.Bio != "Preserve this" {
		t.Fatal("password or profile incorrect")
	}
	logs := admin.get("/admin/logs?keyword=" + id).(obj)
	if strings.Contains(jsonString(logs), "changed-password") || strings.Contains(jsonString(logs), stored.PasswordHash) || !strings.Contains(jsonString(logs), "修改用户密码") {
		t.Fatal("incorrect password audit trail")
	}
	// Protected administrator accounts can also change their password.
	self := admin.get("/admin/users?role=admin").(obj)["list"].([]any)[0].(obj)
	admin.call("PUT", "/admin/users/"+self["id"].(string)+"/password", input, 200)
	admin.call("GET", "/auth/me", "", 403)
	guest.post("/auth/login", `{"username":"admin@example.test","password":"changed-password"}`)
}
