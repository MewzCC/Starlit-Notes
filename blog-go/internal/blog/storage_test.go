package blog

import (
	"bytes"
	"context"
	"image"
	"image/png"
	"io"
	"mime/multipart"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/minio/minio-go/v7"
)

func checkStoredUpload(t *testing.T, a *App) {
	t.Helper()
	ctx := context.Background()
	name := "image_" + uuid.NewString() + ".png"
	data := []byte("test image bytes")
	if _, err := a.saveUpload(ctx, name, bytes.NewReader(data), int64(len(data)), "image/png"); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = a.removeUpload(ctx, name) })
	h := gin.New()
	h.GET("/uploads/:file", a.serveUpload)
	h.HEAD("/uploads/:file", a.serveUpload)
	for _, tc := range []struct {
		method, span string
		status       int
		body         string
	}{
		{"GET", "", 200, string(data)},
		{"GET", "bytes=5-9", 206, "image"},
		{"HEAD", "", 200, ""},
		{"GET", "bytes=999-", 416, ""},
	} {
		r := httptest.NewRequest(tc.method, "/uploads/"+name, nil)
		r.Header.Set("Range", tc.span)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != tc.status || (tc.status != 416 && w.Body.String() != tc.body) {
			t.Fatalf("%s %s: status=%d body=%q", tc.method, tc.span, w.Code, w.Body.String())
		}
	}
	if err := a.removeUpload(ctx, name); err != nil {
		t.Fatal(err)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest("GET", "/uploads/"+name, nil))
	if w.Code != 404 {
		t.Fatalf("deleted upload: %d", w.Code)
	}
}

func TestLocalUploads(t *testing.T) {
	checkStoredUpload(t, &App{cfg: Config{UploadDir: t.TempDir()}})
}

func TestObjectConfigRequiresCompleteCredentials(t *testing.T) {
	for _, cfg := range []objectConfig{{Bucket: "blog"}, {Endpoint: "localhost:9000"}} {
		if _, err := newObjectClient(cfg); err == nil {
			t.Fatal("incomplete object storage configuration accepted")
		}
	}
}

// Run against an isolated MinIO instance, never against a production account.
func TestMinIOUploads(t *testing.T) {
	endpoint := os.Getenv("BLOG_TEST_MINIO_ENDPOINT")
	if endpoint == "" {
		t.Skip("BLOG_TEST_MINIO_ENDPOINT not configured")
	}
	cfg := objectConfig{Endpoint: endpoint, AccessKey: os.Getenv("BLOG_TEST_MINIO_ACCESS_KEY"), SecretKey: os.Getenv("BLOG_TEST_MINIO_SECRET_KEY"), Bucket: "blog-test-" + uuid.NewString(), Region: "us-east-1"}
	c, err := newObjectClient(cfg)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	if err = c.MakeBucket(ctx, cfg.Bucket, minio.MakeBucketOptions{}); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := c.RemoveBucket(ctx, cfg.Bucket); err != nil {
			t.Error(err)
		}
	})
	a := &App{cfg: Config{UploadDir: t.TempDir(), Objects: cfg}, objects: c}
	checkStoredUpload(t, a)
	// Existing local uploads remain readable without copying them or changing URLs.
	legacy := "image_legacy.png"
	if err := os.WriteFile(filepath.Join(a.cfg.UploadDir, legacy), []byte("legacy"), 0600); err != nil {
		t.Fatal(err)
	}
	f, _, err := a.openUpload(ctx, legacy)
	if err != nil {
		t.Fatal(err)
	}
	b, err := io.ReadAll(f)
	_ = f.Close()
	if err != nil || string(b) != "legacy" {
		t.Fatal("legacy fallback", err)
	}
	t.Run("API", func(t *testing.T) {
		app := testApp(t)
		app.cfg.Objects, app.objects = cfg, c
		admin := client{t: t, h: app.Router(), visitor: "minio-test"}
		admin.token = admin.post("/auth/login", `{"username":"admin@example.test","password":"admin-test-pass"}`).(obj)["token"].(string)
		var body, picture bytes.Buffer
		// The source is large enough to exercise both WebP variants.
		if err := png.Encode(&picture, image.NewRGBA(image.Rect(0, 0, 1024, 512))); err != nil {
			t.Fatal(err)
		}
		m := multipart.NewWriter(&body)
		part, err := m.CreateFormFile("file", "minio-test.png")
		if err != nil {
			t.Fatal(err)
		}
		_, _ = part.Write(picture.Bytes())
		_ = m.Close()
		asset := admin.do("POST", "/admin/images", &body, m.FormDataContentType(), 200).(obj)
		name := filepath.Base(asset["url"].(string))
		t.Cleanup(func() { _ = app.removeImage(ctx, name) })
		if _, err = c.StatObject(ctx, cfg.Bucket, name, minio.StatObjectOptions{}); err != nil {
			t.Fatal(err)
		}
		if files, err := os.ReadDir(app.cfg.UploadDir); err != nil || len(files) != 0 {
			t.Fatal("object upload duplicated locally", err)
		}
		for _, width := range thumbWidths {
			w := httptest.NewRecorder()
			admin.h.ServeHTTP(w, httptest.NewRequest("GET", "/uploads/"+name+"?w="+strconv.Itoa(width), nil))
			img, kind, err := image.DecodeConfig(w.Body)
			if err != nil || kind != "webp" || img.Width != width || img.Height != width/2 ||
				w.Header().Get("Cache-Control") != imageCache || w.Header().Get("Content-Type") != "image/webp" {
				t.Fatalf("bad %d preview: %s %v %v", width, kind, img, err)
			}
		}
		admin.call("DELETE", "/admin/images/"+asset["id"].(string), "", 200)
		for _, width := range thumbWidths {
			if _, err := c.StatObject(ctx, cfg.Bucket, thumbnailName(name, width), minio.StatObjectOptions{}); minio.ToErrorResponse(err).Code != "NoSuchKey" {
				t.Fatal("preview not deleted", err)
			}
		}
		if _, err = c.StatObject(ctx, cfg.Bucket, name, minio.StatObjectOptions{}); minio.ToErrorResponse(err).Code != "NoSuchKey" {
			t.Fatal("object not deleted", err)
		}
		video := admin.upload([]byte("\x00\x00\x00\x10ftypisom0000"), 200).(obj)
		videoName := filepath.Base(video["url"].(string))
		t.Cleanup(func() { _ = app.removeUpload(ctx, videoName) })
		var path string
		if err := app.db.Table("video_assets").Select("file_path").Where("video_key=?", video["videoKey"]).Row().Scan(&path); err != nil || !strings.HasPrefix(path, "s3://"+cfg.Bucket+"/") {
			t.Fatal("video object path", path, err)
		}
		w := httptest.NewRecorder()
		r := httptest.NewRequest("GET", video["url"].(string), nil)
		r.Header.Set("Range", "bytes=4-7")
		admin.h.ServeHTTP(w, r)
		if w.Code != 206 || w.Body.String() != "ftyp" {
			t.Fatal("object video range", w.Code)
		}
	})
	// A MinIO failure must not silently write new uploads onto local disk.
	bad := cfg
	bad.SecretKey = "invalid-test-secret"
	a.objects, err = newObjectClient(bad)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = a.saveUpload(ctx, "image_denied.png", bytes.NewReader([]byte("x")), 1, "image/png"); err == nil {
		t.Fatal("invalid credentials accepted")
	}
	if _, err = os.Stat(filepath.Join(a.cfg.UploadDir, "image_denied.png")); !os.IsNotExist(err) {
		t.Fatal("failed object upload saved locally")
	}
	h := gin.New()
	h.GET("/uploads/:file", a.serveUpload)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest("GET", "/uploads/"+legacy, nil))
	if w.Code != 503 {
		t.Fatalf("storage failure should return 503, got %d", w.Code)
	}
}
