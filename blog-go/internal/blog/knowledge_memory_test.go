package blog

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestKnowledgeCacheLimit(t *testing.T) {
	a := testApp(t)
	guest := client{t, a.Router(), "", "test"}
	admin := guest
	admin.token = guest.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	const path = "/admin/knowledge"
	guest.call("GET", path+"/memory", "", 403)
	// A pre-limit settings row must retain its other settings when loaded.
	old := defaultKnowledge
	old.Size = 500
	raw := strings.Replace(jsonString(old), `"cacheMiB":64,`, "", 1)
	if strings.Contains(raw, "cacheMiB") {
		t.Fatal("fixture must not include the new field")
	}
	if err := a.db.Exec("INSERT INTO knowledge_settings(id,settings) VALUES(1,?)", raw).Error; err != nil {
		t.Fatal(err)
	}
	a.kb.invalidate()
	summary := admin.get(path).(obj)
	settings := summary["settings"].(obj)
	if settings["cacheMiB"] != float64(64) || settings["size"] != float64(500) {
		t.Fatal(settings)
	}
	read := func() knowledgeMemory {
		var m knowledgeMemory
		if err := json.Unmarshal([]byte(jsonString(admin.get(path+"/memory"))), &m); err != nil {
			t.Fatal(err)
		}
		if m.CacheBytes > m.LimitBytes || m.CacheBytes > m.FullBytes || m.RuntimeBytes == 0 || m.HeapBytes == 0 || m.Sampled.IsZero() {
			t.Fatal(m)
		}
		return m
	}
	if m := read(); m.CacheBytes != 0 || m.ColdDocs != 0 {
		t.Fatal(m)
	}
	set := func(cap int) knowledgeMemory {
		settings["cacheMiB"] = cap
		admin.call("PUT", path+"/settings", jsonString(settings), 200)
		admin.get(path)
		m := read()
		if m.LimitBytes != int64(cap)*mib {
			t.Fatal(m)
		}
		return m
	}
	for _, n := range []any{-1, 4097, 0.5} {
		settings["cacheMiB"] = n
		admin.call("PUT", path+"/settings", jsonString(settings), 400)
	}
	var long strings.Builder
	for i := 0; i < 50000; i++ {
		long.WriteRune(rune(0x4e00 + i%15000))
	}
	long.WriteString("\n\n## 结语\n\nOrbitNeedle 远端命中")
	add := func(title, body string) string {
		return admin.post(path+"/documents", jsonString(obj{"title": title, "kind": "markdown", "content": body, "enabled": true})).(obj)["id"].(string)
	}
	big := add("大型文档", long.String())
	small := add("小型文档", "OrbitNeedle 近端命中")
	search := func() string {
		return jsonString(admin.post(path+"/search", `{"question":"OrbitNeedle"}`).(obj)["references"])
	}
	first := search()
	if !strings.Contains(first, big) || !strings.Contains(first, small) {
		t.Fatal("missing baseline result")
	}
	full := read()
	if full.FullBytes <= mib || full.FullBytes != full.CacheBytes || full.CachedDocs != 2 {
		t.Fatal(full)
	}
	prior := a.kb.current.Load()
	partial := set(1)
	if partial.ColdDocs != 1 || partial.CachedDocs != 1 || partial.CacheBytes <= 0 || partial.FullBytes != full.FullBytes {
		t.Fatal(partial)
	}
	if a.kb.current.Load().cache.get(big, false) != nil || prior.cache.get(big, false) == nil {
		t.Fatal("budget change mutated an old snapshot or retained oversized data")
	}
	if res := search(); res != first {
		t.Fatal("mixed retrieval changed ranking or citations", res)
	}
	if !strings.Contains(jsonString(admin.get(path + "/documents/" + big).(obj)["chunks"]), "远端命中") {
		t.Fatal("uncached preview missing")
	}
	off := set(0)
	if off.ColdDocs != 2 || off.CachedDocs != 0 || off.CacheBytes != 0 || off.DirectoryBytes == 0 {
		t.Fatal(off)
	}
	if res := search(); res != first {
		t.Fatal("uncached results changed", res)
	}
	admin.post(path+"/sync", `{"force":true}`)
	if m := read(); m.LimitBytes != 0 || m.CacheBytes != 0 || m.FullBytes != full.FullBytes {
		t.Fatal(m)
	}
	if res := jsonString(guest.post("/assistant/chat", jsonString(obj{"knowledge": true, "question": "总结这篇", "sources": []string{small}}))); !strings.Contains(res, "近端命中") {
		t.Fatal(res)
	}
	if m := set(64); m.ColdDocs != 0 || m.CacheBytes != full.CacheBytes {
		t.Fatal(m)
	}
	if res := search(); res != first {
		t.Fatal("restored results changed")
	}
	set(0)
	admin.call("DELETE", path+"/documents/"+big, "", 200)
	if res := search(); strings.Contains(res, big) || !strings.Contains(res, small) {
		t.Fatal(res)
	}
}

func TestKnowledgeWorkingSet(t *testing.T) {
	a := testApp(t)
	admin := client{t, a.Router(), "", "test"}
	admin.token = admin.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
	settings := defaultKnowledge
	settings.CacheMiB = 1
	admin.call("PUT", "/admin/knowledge/settings", jsonString(settings), 200)
	// Four distinct titles, each with a ~400 KiB index. Only two fit at once.
	var body strings.Builder
	for i := 0; i < 9200; i++ {
		body.WriteRune(rune(0x4e00 + i%670))
	}
	for _, name := range []string{"neptune", "jupiter", "mercury", "venus"} {
		admin.post("/admin/knowledge/documents", jsonString(obj{"title": name, "kind": "markdown", "content": body.String(), "enabled": true}))
	}
	idx, err := a.kb.snapshot(a.db, false)
	if err != nil {
		t.Fatal(err)
	}
	m := idx.memory()
	if m.CachedDocs != 2 || m.ColdDocs != 2 {
		t.Fatal(m)
	}
	var warm, cold []*knowledgeDoc
	for _, d := range idx.docs {
		if idx.cache.get(d.ID, false) != nil {
			warm = append(warm, d)
		} else {
			cold = append(cold, d)
		}
	}
	r := request{App: a, db: a.db, ctx: t.Context()}
	query := func(d *knowledgeDoc) uint64 {
		before := idx.bodyReads.Load()
		hits, err := r.retrieve(idx, d.Title, "", nil)
		if err != nil || len(hits) == 0 || hits[0].ID != d.ID {
			t.Fatal("missing result", err)
		}
		reads := idx.bodyReads.Load() - before
		t.Logf("%s: %d body reads", d.Title, reads)
		if current := idx.memory(); current.CacheBytes > m.LimitBytes || current.CachedDocs != 2 {
			t.Fatal(current)
		}
		return reads
	}
	query(warm[1])
	query(cold[0])
	if idx.cache.get(warm[0].ID, false) != nil || idx.cache.get(warm[1].ID, false) == nil || idx.cache.get(cold[0].ID, false) == nil {
		t.Fatal("wrong eviction order")
	}
	// Bloom false positives may cause extra reads, but never false results.
	expected := uint64(0)
	for _, d := range idx.docs {
		if idx.cache.get(d.ID, false) == nil && d.filter.possible([]uint64{filterHash(cold[0].Title)}) {
			expected++
		}
	}
	if got := query(cold[0]); got != expected {
		t.Fatal(got, expected)
	}
	a.kb.invalidate()
	idx, err = a.kb.snapshot(a.db, false)
	if err != nil || idx.cache.get(cold[0].ID, false) == nil {
		t.Fatal("periodic refresh lost hot entry", err)
	}
	query(cold[1])
	if idx.cache.get(cold[0].ID, false) == nil {
		t.Fatal("lost recency on sync")
	}
}
