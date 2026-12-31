package blog

import (
	"context"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"
)

func TestSlidingSessions(t *testing.T) {
	a := testApp(t)
	clock := miniredis.RunT(t)
	a.cache.Close()
	a.cache = redis.NewClient(&redis.Options{Addr: clock.Addr(), MaxRetries: -1})
	ctx := context.Background()
	guest := client{t, a.Router(), "", "sessions"}
	login := func() string {
		return guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	}
	token := login()
	key := sessionKey(token)
	if len(token) != 55 || !strings.HasPrefix(token, "sn_") || strings.Contains(key, token) {
		t.Fatal("invalid bearer token or plaintext storage")
	}
	if ttl := clock.TTL(key); ttl != 72*time.Hour {
		t.Fatal("initial session ttl", ttl)
	}
	active := guest
	active.token = token
	clock.FastForward(71 * time.Hour)
	active.get("/auth/me")
	if ttl := clock.TTL(key); ttl != 72*time.Hour {
		t.Fatal("not renewed", ttl)
	}
	clock.FastForward(71 * time.Hour)
	active.get("/auth/me") // Still works past the original issue time + 72 hours.
	other := &App{cfg: a.cfg, db: a.db, cache: redis.NewClient(&redis.Options{Addr: clock.Addr(), MaxRetries: -1})}
	defer other.cache.Close()
	peer := client{t, other.Router(), token, "peer"}
	peer.get("/auth/me")
	independent := login()
	if independent == token {
		t.Fatal("reused token")
	}
	active.post("/auth/logout", "")
	active.call("GET", "/auth/me", "", 403)
	if clock.Exists(key) {
		t.Fatal("logout resurrected a session")
	}
	active.token = independent
	active.get("/auth/me")
	clock.FastForward(72 * time.Hour)
	active.call("GET", "/auth/me", "", 403)
	if clock.Exists(sessionKey(independent)) {
		t.Fatal("expired session was recreated")
	}
	req := httptest.NewRequest("GET", "/api/site/settings", nil)
	req.Header.Set("Authorization", "Bearer "+independent)
	res := httptest.NewRecorder()
	guest.h.ServeHTTP(res, req)
	if res.Code != 200 || res.Header().Get("X-Auth-Expired") != "1" {
		t.Fatal("missing expired session signal", res.Code, res.Header())
	}
	// Legacy JWT-shaped and random unknown credentials never create sessions.
	for _, invalid := range []string{"eyJhbGciOiJIUzI1NiJ9.invalid.old", "sn_" + strings.Repeat("a", 52)} {
		active.token = invalid
		active.call("GET", "/auth/me", "", 403)
	}
	token = login()
	active.token = token
	if err := a.cache.Close(); err != nil {
		t.Fatal(err)
	}
	active.call("GET", "/auth/me", "", 503)
	guest.call("POST", "/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`, 503)
	// Public anonymous content remains available during an auth cache outage.
	guest.get("/site/settings")
	if _, err := other.cache.Get(ctx, sessionKey(token)).Result(); err != nil {
		t.Fatal("session unexpectedly lost", err)
	}
}
