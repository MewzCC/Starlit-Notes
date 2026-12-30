package blog

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestIslandHolidayBoundaries(t *testing.T) {
	h := islandHoliday{Name: "春节", Decoration: "spring", StartLocal: "2027-02-06T00:00", TimeZone: "Asia/Shanghai", DurationMinutes: 1440, Enabled: true}
	if err := h.validate(); err != nil {
		t.Fatal(err)
	}
	if h.StartsAt.Format(time.RFC3339) != "2027-02-05T16:00:00Z" {
		t.Fatal(h.StartsAt)
	}
	if h.active(h.StartsAt.Add(-time.Second)) || !h.active(h.StartsAt) || h.active(h.StartsAt.Add(24*time.Hour)) {
		t.Fatal("schedule boundaries")
	}
	h.Enabled = false
	if h.active(h.StartsAt) {
		t.Fatal("disabled holiday active")
	}
	for _, modify := range []func(*islandHoliday){func(h *islandHoliday) { h.TimeZone = "invalid" }, func(h *islandHoliday) { h.DurationMinutes = 0 }, func(h *islandHoliday) { h.Decoration = "other" }, func(h *islandHoliday) { h.Priority = 101 }, func(h *islandHoliday) { h.StartLocal = "2027-03-14T02:30"; h.TimeZone = "America/New_York" }} {
		invalid := h
		modify(&invalid)
		if invalid.validate() == nil {
			t.Fatal("accepted invalid schedule", invalid)
		}
	}
}
func TestIslandConditions(t *testing.T) {
	for code, want := range map[int]string{0: "sunny", 3: "cloudy", 45: "fog", 48: "fog", 51: "rain", 65: "rain", 95: "rain", 71: "snow", 77: "snow", 85: "snow", 86: "snow", 100: "unknown"} {
		if got := weatherKind(code); got != want {
			t.Fatalf("%d: %s", code, got)
		}
	}
	provider := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Path == "/geo/8.8.8.8" {
			_, _ = w.Write([]byte(`{"success":true,"city":"测试城市","latitude":31.2,"longitude":121.5,"timezone":{"id":"Asia/Shanghai"}}`))
			return
		}
		if r.URL.Path == "/forecast" {
			if r.URL.Query().Get("timeformat") != "unixtime" {
				t.Error("missing time format")
			}
			_, _ = w.Write([]byte(`{"current":{"time":` + timeNowUnix() + `,"temperature_2m":0,"weather_code":71,"wind_speed_10m":12}}`))
			return
		}
		_, _ = w.Write([]byte(`{"success":false}`))
	}))
	defer provider.Close()
	result := fetchIslandConditions(context.Background(), provider.Client(), "8.8.8.8", provider.URL+"/geo/", provider.URL+"/forecast")
	if result.Status != "ready" || result.Weather != "snow" || result.Temperature == nil || *result.Temperature != 0 || result.TimeZone != "Asia/Shanghai" {
		t.Fatal(result)
	}
	missing := fetchIslandConditions(context.Background(), provider.Client(), "8.8.8.8", provider.URL+"/geo/", provider.URL+"/missing")
	if missing.Status != "unavailable" || missing.TimeZone != "Asia/Shanghai" || missing.Weather != "" {
		t.Fatal(missing)
	}
	failure := fetchIslandConditions(context.Background(), provider.Client(), "1.1.1.1", provider.URL+"/geo/", provider.URL+"/forecast")
	if failure.Status != "unavailable" || failure.TimeZone != "" {
		t.Fatal(failure)
	}
}
func timeNowUnix() string { return fmt.Sprint(time.Now().Unix()) }
func TestIslandHolidayAPI(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "island"}
	owner := guest
	owner.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	guest.call("GET", "/admin/holidays", "", 403)
	input := obj{"startsAt": "", "name": "测试生日", "decoration": "birthday", "startLocal": now().Add(-time.Minute).Format("2006-01-02T15:04"), "timeZone": "UTC", "durationMinutes": 60, "enabled": true, "priority": 5}
	guest.call("POST", "/admin/holidays", jsonString(input), 403)
	h := owner.post("/admin/holidays", jsonString(input)).(obj)
	id := h["id"].(string)
	if len(guest.get("/island/holidays").([]any)) != 1 {
		t.Fatal("active holiday missing")
	}
	input["enabled"] = false
	input["priority"] = 0
	owner.call("PUT", "/admin/holidays/"+id, jsonString(input), 200)
	if len(guest.get("/island/holidays").([]any)) != 0 {
		t.Fatal("disabled holiday returned")
	}
	rows := owner.get("/admin/holidays").([]any)
	if rows[0].(obj)["priority"] != float64(0) {
		t.Fatal("zero priority not saved")
	}
	guest.call("DELETE", "/admin/holidays/"+id, "", 403)
	owner.call("DELETE", "/admin/holidays/"+id, "", 200)
	owner.call("DELETE", "/admin/holidays/"+id, "", 404)
	req := httptest.NewRequest("GET", "/api/island/environment", nil)
	req.RemoteAddr = "127.0.0.1:12345"
	response := httptest.NewRecorder()
	a.Router().ServeHTTP(response, req)
	if response.Code != 200 || !strings.Contains(response.Body.String(), `"status":"unavailable"`) {
		t.Fatal(response.Body.String())
	}
}
