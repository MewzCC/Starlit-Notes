package blog

import (
	"bytes"
	"context"
	"errors"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/disintegration/imaging"
	"github.com/gen2brain/webp"
	"github.com/google/uuid"
	_ "golang.org/x/image/webp"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var imageMIME = map[string]string{".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}

var imageWorkers = make(chan struct{}, 2)
var thumbWidths = [...]int{384, 768}

func thumbnailName(name string, width int) string {
	return "thumb_" + strconv.Itoa(width) + "_" + name + ".webp"
}

func (a *App) removeImage(ctx context.Context, name string) error {
	for _, width := range thumbWidths {
		if err := a.removeUpload(ctx, thumbnailName(name, width)); err != nil {
			return err
		}
	}
	return a.removeUpload(ctx, name)
}

func (a *App) discardImage(name string) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = a.removeImage(ctx, name)
}

type imageAsset struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	URL       string    `json:"url"`
	Size      int64     `json:"size"`
	Width     int       `json:"width"`
	Height    int       `json:"height"`
	CreatedAt time.Time `json:"createdAt"`
	Uses      int64     `json:"uses" gorm:"->"`
}

const usedBy = "LOCATE(i.url,a.cover)>0 OR LOCATE(i.url,a.content)>0"

func listImages(r *request) (any, error) {
	items := []imageAsset{}
	err := r.db.Raw("SELECT i.*,(SELECT COUNT(*) FROM articles a WHERE " + usedBy + ") AS `uses` FROM image_assets i ORDER BY created_at DESC").Scan(&items).Error
	return items, err
}

func uploadImage(r *request) (any, error) {
	const limit = 8 << 20
	r.Request.Body = http.MaxBytesReader(r.Writer, r.Request.Body, limit+(128<<10))
	f, h, err := r.Request.FormFile("file")
	if err != nil {
		return nil, bad("请选择不超过 8 MB 的图片")
	}
	defer f.Close()
	r.logContent = h.Filename
	if h.Size > limit || utf8.RuneCountInString(h.Filename) > 255 {
		return nil, bad("图片超过 8 MB 或文件名过长")
	}
	b, err := io.ReadAll(f)
	if err != nil {
		return nil, bad("无法读取图片")
	}
	cfg, kind, err := image.DecodeConfig(bytes.NewReader(b))
	ext := "." + kind
	if kind == "jpeg" {
		ext = ".jpg"
	}
	if err != nil || imageMIME[ext] == "" || cfg.Width < 1 || cfg.Height < 1 || cfg.Width > 16384 || cfg.Height > 16384 || cfg.Width*cfg.Height > 24000000 {
		return nil, bad("请使用 2400 万像素以内的 JPG、PNG 或 WebP 图片")
	}
	// Bound peak decode memory, including EXIF rotation and WebP encoding.
	select {
	case imageWorkers <- struct{}{}:
		defer func() { <-imageWorkers }()
	case <-r.ctx.Done():
		return nil, r.ctx.Err()
	}
	source, err := imaging.Decode(bytes.NewReader(b), imaging.AutoOrientation(true))
	if err != nil {
		return nil, bad("图片内容损坏")
	}
	id := uuid.NewString()
	name := "image_" + id + ext
	if _, err = r.saveUpload(r.ctx, name, bytes.NewReader(b), int64(len(b)), imageMIME[ext]); err != nil {
		return nil, err
	}
	// A missing derivative falls back to the original, including pre-upgrade files.
	for _, width := range thumbWidths {
		small := imaging.Fit(source, width, width*2, imaging.Linear)
		var encoded bytes.Buffer
		if err := webp.Encode(&encoded, small, webp.Options{Quality: 80, Method: 3}); err != nil || encoded.Len() >= len(b) {
			continue
		}
		_, _ = r.saveUpload(r.ctx, thumbnailName(name, width), &encoded, int64(encoded.Len()), "image/webp")
	}
	item := imageAsset{ID: id, Name: h.Filename, URL: "/uploads/" + name, Size: h.Size, Width: cfg.Width, Height: cfg.Height, CreatedAt: now()}
	if err = r.db.Create(&item).Error; err != nil {
		r.discardImage(name)
		return nil, err
	}
	return item, nil
}

func deleteImage(r *request) (any, error) {
	var item imageAsset
	err := r.db.Transaction(func(tx *gorm.DB) error {
		err := tx.Where("id=?", r.Param("id")).Clauses(clause.Locking{Strength: "UPDATE"}).Take(&item).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return notFound("图片不存在")
		}
		if err != nil {
			return err
		}
		var count int64
		if err := tx.Raw("SELECT COUNT(*) FROM image_assets i JOIN articles a ON ("+usedBy+") WHERE i.id=?", item.ID).Row().Scan(&count); err != nil {
			return err
		}
		if count > 0 {
			return fail(409, "图片仍用于文章封面或正文，请先移除引用")
		}
		name := filepath.Base(item.URL)
		if !strings.HasPrefix(name, "image_"+item.ID+".") || imageMIME[filepath.Ext(name)] == "" {
			return bad("图片路径无效")
		}
		if err := tx.Delete(&item).Error; err != nil {
			return err
		}
		if err := r.removeImage(r.ctx, name); err != nil {
			return err
		}
		return nil
	})
	return nil, err
}
