package blog

import (
	"strings"
	"testing"
)

func TestUserManagement(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "users"}
	admin := guest
	admin.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	guest.call("GET", "/admin/users", "", 403)
	input := obj{"name": "Test customer", "email": "customer@example.test", "password": "customer-pass", "role": "user", "status": "active", "bio": "Customer bio"}
	guest.call("POST", "/admin/users", jsonString(input), 403)
	created := admin.post("/admin/users", jsonString(input)).(obj)
	id := created["id"].(string)
	if created["role"] != "user" || created["status"] != "active" || created["password"] != nil || created["password_hash"] != nil {
		t.Fatal(created)
	}
	admin.call("POST", "/admin/users", jsonString(input), 409)
	user := guest
	user.token = guest.post("/auth/login", `{"username":"customer@example.test","password":"customer-pass"}`).(obj)["token"].(string)
	user.call("GET", "/admin/users", "", 403)
	user.call("PUT", "/admin/users/"+id, jsonString(input), 403)
	for _, query := range []string{"keyword=customer%40example.test", "role=user&status=active", "keyword=Test%20customer"} {
		rows := admin.get("/admin/users?" + query).(obj)
		if rows["total"] != float64(1) {
			t.Fatal(rows)
		}
	}
	delete(input, "password")
	input["status"] = "disabled"
	admin.call("PUT", "/admin/users/"+id, jsonString(input), 200)
	user.call("GET", "/auth/me", "", 403)
	guest.call("POST", "/auth/login", `{"username":"customer@example.test","password":"customer-pass"}`, 403)
	input["status"] = "active"
	input["role"] = "admin"
	admin.call("PUT", "/admin/users/"+id, jsonString(input), 200)
	user.get("/admin/users")
	input["role"] = "user"
	input["name"] = "Updated customer"
	input["email"] = "updated@example.test"
	admin.call("PUT", "/admin/users/"+id, jsonString(input), 200)
	user.call("GET", "/admin/users", "", 403)
	guest.call("POST", "/auth/login", `{"username":"customer@example.test","password":"customer-pass"}`, 401)
	guest.post("/auth/login", `{"username":"updated@example.test","password":"customer-pass"}`)
	self := admin.get("/admin/users?role=admin").(obj)["list"].([]any)[0].(obj)
	protected := obj{"name": self["name"], "email": self["email"], "bio": "", "role": "admin", "status": "active"}
	for _, field := range []string{"role", "status", "email"} {
		badInput := obj{}
		for k, v := range protected {
			badInput[k] = v
		}
		badInput[field] = map[string]string{"role": "user", "status": "disabled", "email": "changed@example.test"}[field]
		admin.call("PUT", "/admin/users/"+self["id"].(string), jsonString(badInput), 400)
	}
	input["email"] = "admin@example.test"
	admin.call("PUT", "/admin/users/"+id, jsonString(input), 409)
	input["email"] = "updated@example.test"
	admin.call("PUT", "/admin/users/missing", jsonString(input), 404)
	logs := admin.get("/admin/logs?keyword=" + id).(obj)
	if strings.Contains(jsonString(logs), "customer-pass") || logs["total"].(float64) == 0 {
		t.Fatal("missing audit trail or leaked password")
	}
}

func TestManagedUserValidation(t *testing.T) {
	valid := managedUserInput{Name: "user", Email: "user@example.test", Role: "user", Status: "active", Password: "password"}
	if err := valid.validate(true); err != nil {
		t.Fatal(err)
	}
	for _, field := range []string{"name", "email", "role", "status", "bio", "password"} {
		in := valid
		switch field {
		case "name":
			in.Name = " "
		case "email":
			in.Email = "invalid"
		case "role":
			in.Role = "root"
		case "status":
			in.Status = "deleted"
		case "bio":
			in.Bio = strings.Repeat("文", 2001)
		case "password":
			in.Password = strings.Repeat("文", 25)
		}
		if err := in.validate(true); err == nil {
			t.Fatal("accepted invalid", field)
		}
	}
}
