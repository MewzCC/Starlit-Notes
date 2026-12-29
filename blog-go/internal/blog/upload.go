package blog

import (
	"bytes"
	"encoding/binary"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func validVideo(ext string, b []byte, size int64) bool {
	switch ext {
	case ".webm":
		return bytes.HasPrefix(b, []byte{0x1a, 0x45, 0xdf, 0xa3}) && bytes.Contains(b[4:], []byte{0x42, 0x82, 0x84, 'w', 'e', 'b', 'm'})
	case ".mp4":
		if len(b) < 16 || string(b[4:8]) != "ftyp" {
			return false
		}
		box := int64(binary.BigEndian.Uint32(b))
		if box < 16 || box > size {
			return false
		}
		switch string(b[8:12]) {
		case "isom", "iso2", "iso3", "iso4", "iso5", "iso6", "mp41", "mp42", "avc1", "M4V ", "MSNV", "dash":
			return true
		}
	}
	return false
}

func upload(r *request) (any, error) {
	r.Request.Body = http.MaxBytesReader(r.Writer, r.Request.Body, 101<<20)
	f, h, err := r.Request.FormFile("file")
	if err != nil {
		var limit *http.MaxBytesError
		if errors.As(err, &limit) {
			return nil, fail(413, "上传文件超出大小限制")
		}
		return nil, bad("请选择要上传的视频文件")
	}
	defer f.Close()
	if h.Size == 0 {
		return nil, bad("请选择要上传的视频文件")
	}
	if h.Size > 100<<20 {
		return nil, fail(413, "上传文件超出大小限制")
	}
	r.logContent = filepath.Base(h.Filename)
	ext := strings.ToLower(filepath.Ext(h.Filename))
	if ext != ".mp4" && ext != ".webm" {
		return nil, bad("仅支持 MP4 或 WebM 视频")
	}
	mime := "video/" + ext[1:]
	if !strings.EqualFold(h.Header.Get("Content-Type"), mime) {
		return nil, bad("视频扩展名与文件类型不匹配")
	}
	header, err := io.ReadAll(io.LimitReader(f, 4096))
	if err != nil {
		return nil, bad("无法读取视频文件")
	}
	if !validVideo(ext, header, h.Size) {
		return nil, bad("文件内容不是有效的 MP4 或 WebM 视频")
	}
	if err := os.MkdirAll(r.cfg.UploadDir, 0755); err != nil {
		return nil, err
	}
	key := "video_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	path := filepath.Join(r.cfg.UploadDir, key+ext)
	url := "/uploads/" + key + ext
	out, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_EXCL, 0644)
	if err != nil {
		return nil, err
	}
	saved := false
	defer func() {
		if !saved {
			os.Remove(path)
		}
	}()
	n, err := io.Copy(out, io.MultiReader(bytes.NewReader(header), f))
	closeErr := out.Close()
	if err != nil || closeErr != nil || n != h.Size {
		return nil, fail(500, "视频保存失败")
	}
	t := now()
	err = r.db.Exec(`INSERT INTO video_assets(id,created_at,updated_at,video_key,file_path,public_url,mime,size)
 VALUES(?,?,?,?,?,?,?,?)`, uuid.NewString(), t, t, key, path, url, mime, n).Error
	if err != nil {
		return nil, err
	}
	saved = true
	r.cache.SAdd(r.ctx, "video:analytics:keys", key)
	return gin.H{"videoKey": key, "url": url, "mime": mime, "size": n, "poster": nil, "thumbnailsVtt": nil}, nil
}

func (a *App) serveUpload(c *gin.Context) {
	name := c.Param("file")
	ext := strings.ToLower(filepath.Ext(name))
	mime := imageMIME[ext]
	if ext == ".mp4" || ext == ".webm" {
		mime = "video/" + ext[1:]
	} else if !strings.HasPrefix(name, "image_") {
		mime = ""
	}
	if !filepath.IsLocal(name) || filepath.Base(name) != name || mime == "" {
		c.Status(404)
		return
	}
	file, err := os.OpenInRoot(a.cfg.UploadDir, name)
	if err != nil {
		c.Status(404)
		return
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || !info.Mode().IsRegular() {
		c.Status(404)
		return
	}
	c.Header("Content-Type", mime)
	c.Header("X-Content-Type-Options", "nosniff")
	http.ServeContent(c.Writer, c.Request, name, info.ModTime(), file)
}
