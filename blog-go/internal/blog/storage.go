package blog

import (
	"context"
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/minio/minio-go/v7"
	miniocredentials "github.com/minio/minio-go/v7/pkg/credentials"
)

type objectConfig struct {
	Endpoint, AccessKey, SecretKey, Bucket, Region string
	Secure                                         bool
}

func newObjectClient(cfg objectConfig) (*minio.Client, error) {
	if cfg.Endpoint == "" {
		if cfg.AccessKey != "" || cfg.SecretKey != "" || cfg.Bucket != "" {
			return nil, errors.New("MINIO_ENDPOINT is required when object storage is configured")
		}
		return nil, nil
	}
	if cfg.AccessKey == "" || cfg.SecretKey == "" || cfg.Bucket == "" {
		return nil, errors.New("MINIO_ACCESS_KEY, MINIO_SECRET_KEY and MINIO_BUCKET are required")
	}
	return minio.New(cfg.Endpoint, &minio.Options{
		Creds:  miniocredentials.NewStaticV4(cfg.AccessKey, cfg.SecretKey, ""),
		Secure: cfg.Secure, Region: cfg.Region, BucketLookup: minio.BucketLookupPath,
	})
}

// Persistent URLs stay under /uploads/. Only explicit public URL overrides
// are exposed to browsers, never the internal object endpoint or credentials.
func (a *App) saveUpload(ctx context.Context, name string, src io.Reader, size int64, mime string) (string, error) {
	if a.objects != nil {
		options := minio.PutObjectOptions{ContentType: mime}
		if a.cfg.PublicBucketURL != "" && strings.HasPrefix(mime, "image/") {
			options.CacheControl = imageCache
		}
		_, err := a.objects.PutObject(ctx, a.cfg.Objects.Bucket, name, src, size, options)
		return "s3://" + a.cfg.Objects.Bucket + "/" + name, err
	}
	if err := os.MkdirAll(a.cfg.UploadDir, 0755); err != nil {
		return "", err
	}
	path := filepath.Join(a.cfg.UploadDir, name)
	f, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_EXCL, 0644)
	if err != nil {
		return "", err
	}
	n, copyErr := io.Copy(f, src)
	closeErr := f.Close()
	if copyErr != nil || closeErr != nil || n != size {
		_ = os.Remove(path)
		return "", errors.New("upload save failed")
	}
	return path, nil
}

func (a *App) removeUpload(ctx context.Context, name string) error {
	if a.objects != nil {
		if err := a.objects.RemoveObject(ctx, a.cfg.Objects.Bucket, name, minio.RemoveObjectOptions{}); err != nil {
			return err
		}
	}
	// Also remove a legacy local copy, so fallback cannot resurrect deleted images.
	err := os.Remove(filepath.Join(a.cfg.UploadDir, name))
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	return err
}

func (a *App) discardUpload(name string) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = a.removeUpload(ctx, name)
}

func (a *App) openUpload(ctx context.Context, name string) (io.ReadSeekCloser, time.Time, error) {
	if a.objects != nil {
		obj, err := a.objects.GetObject(ctx, a.cfg.Objects.Bucket, name, minio.GetObjectOptions{})
		if err != nil {
			return nil, time.Time{}, err
		}
		info, err := obj.Stat()
		if err == nil {
			return obj, info.LastModified, nil
		}
		_ = obj.Close()
		if code := minio.ToErrorResponse(err).Code; code != "NoSuchKey" && code != "NoSuchObject" {
			return nil, time.Time{}, err
		}
	}
	f, err := os.OpenInRoot(a.cfg.UploadDir, name)
	if err != nil {
		return nil, time.Time{}, err
	}
	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() {
		_ = f.Close()
		return nil, time.Time{}, os.ErrNotExist
	}
	return f, info.ModTime(), nil
}
