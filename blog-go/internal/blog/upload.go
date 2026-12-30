package blog

import (
	"bytes"
	"encoding/binary"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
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
	key := "video_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	name := key + ext
	url := "/uploads/" + key + ext
	path, err := r.saveUpload(r.ctx, name, io.MultiReader(bytes.NewReader(header), f), h.Size, mime)
	if err != nil {
		return nil, err
	}
	saved := false
	defer func() {
		if !saved {
			r.discardUpload(name)
		}
	}()
	n := h.Size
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

const imageCache = "public, max-age=3600, s-maxage=300"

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
	if strings.HasPrefix(mime, "image/") {
		for _, width := range thumbWidths {
			if c.Query("w") != strconv.Itoa(width) {
				continue
			}
			thumb := thumbnailName(name, width)
			file, modified, err := a.openUpload(c.Request.Context(), thumb)
			if err == nil {
				defer file.Close()
				c.Header("Content-Type", "image/webp")
				c.Header("Cache-Control", imageCache)
				c.Header("X-Content-Type-Options", "nosniff")
				http.ServeContent(c.Writer, c.Request, thumb, modified, file)
				return
			}
			break
		}
	}
	file, modified, err := a.openUpload(c.Request.Context(), name)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			c.Status(404)
		} else {
			c.Status(503)
		}
		return
	}
	defer file.Close()
	if strings.HasPrefix(mime, "image/") {
		c.Header("Cache-Control", imageCache)
	}
	c.Header("Content-Type", mime)
	c.Header("X-Content-Type-Options", "nosniff")
	http.ServeContent(c.Writer, c.Request, name, modified, file)
}
