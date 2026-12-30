package blog

import (
	"strings"
	"time"
	_ "time/tzdata"
	"unicode/utf8"

	"github.com/google/uuid"
)

type islandHoliday struct {
	ID              string    `json:"id"`
	Name            string    `json:"name"`
	Decoration      string    `json:"decoration"`
	StartsAt        time.Time `json:"startsAt"`
	TimeZone        string    `json:"timeZone"`
	DurationMinutes int       `json:"durationMinutes"`
	Enabled         bool      `json:"enabled"`
	Priority        int       `json:"priority"`
	StartLocal      string    `json:"startLocal" gorm:"-"`
}

func (islandHoliday) TableName() string { return "island_holidays" }
func (h *islandHoliday) validate() error {
	h.Name = strings.TrimSpace(h.Name)
	if h.Name == "" || utf8.RuneCountInString(h.Name) > 80 {
		return bad("节日名称需为 1 至 80 个字")
	}
	if h.Decoration != "spring" && h.Decoration != "christmas" && h.Decoration != "birthday" {
		return bad("请选择有效的节日装饰")
	}
	loc, err := time.LoadLocation(h.TimeZone)
	if err != nil || h.TimeZone == "" || h.TimeZone == "Local" || len(h.TimeZone) > 64 {
		return bad("请输入有效的 IANA 时区，例如 Asia/Shanghai")
	}
	start, err := time.ParseInLocation("2006-01-02T15:04", h.StartLocal, loc)
	if err != nil || start.Format("2006-01-02T15:04") != h.StartLocal || start.Year() < 2000 || start.Year() > 2100 {
		return bad("开始时间无效，或处于夏令时跳过的时段")
	}
	if h.DurationMinutes < 1 || h.DurationMinutes > 527040 || h.Priority < 0 || h.Priority > 100 {
		return bad("持续时间需为 1 至 527040 分钟，优先级为 0 至 100")
	}
	h.StartsAt = start.UTC()
	return nil
}
func (h islandHoliday) active(at time.Time) bool {
	return h.Enabled && !at.Before(h.StartsAt) && at.Before(h.StartsAt.Add(time.Duration(h.DurationMinutes)*time.Minute))
}
func holidayRows(r *request, active bool) ([]islandHoliday, error) {
	rows := []islandHoliday{}
	q := r.db.Order("priority DESC, starts_at DESC, id ASC")
	if active {
		q = q.Where("enabled = ? AND starts_at <= ? AND DATE_ADD(starts_at, INTERVAL duration_minutes MINUTE) > ?", true, now().Add(time.Minute), now())
	}
	if err := q.Find(&rows).Error; err != nil {
		return nil, err
	}
	for i := range rows {
		loc, err := time.LoadLocation(rows[i].TimeZone)
		if err == nil {
			rows[i].StartLocal = rows[i].StartsAt.In(loc).Format("2006-01-02T15:04")
		}
	}
	return rows, nil
}
func listHolidays(r *request) (any, error) { return holidayRows(r, false) }
func activeHolidays(r *request) (any, error) {
	r.Header("Cache-Control", "private, no-store")
	return holidayRows(r, true)
}
func saveHoliday(r *request) (any, error) {
	var input struct {
		Name            string `json:"name"`
		Decoration      string `json:"decoration"`
		StartLocal      string `json:"startLocal"`
		TimeZone        string `json:"timeZone"`
		DurationMinutes int    `json:"durationMinutes"`
		Enabled         bool   `json:"enabled"`
		Priority        int    `json:"priority"`
	}
	if err := r.bind(&input); err != nil {
		return nil, err
	}
	h := islandHoliday{Name: input.Name, Decoration: input.Decoration, StartLocal: input.StartLocal, TimeZone: input.TimeZone, DurationMinutes: input.DurationMinutes, Enabled: input.Enabled, Priority: input.Priority}
	if err := h.validate(); err != nil {
		return nil, err
	}
	r.logContent = h.Name
	h.ID = r.Param("id")
	if h.ID == "" {
		h.ID = uuid.NewString()
		if err := r.db.Create(&h).Error; err != nil {
			return nil, err
		}
	} else {
		var count int64
		if err := r.db.Model(&islandHoliday{}).Where("id=?", h.ID).Count(&count).Error; err != nil {
			return nil, err
		}
		if count == 0 {
			return nil, notFound("节日不存在")
		}
		if err := r.db.Model(&islandHoliday{}).Where("id=?", h.ID).Select("name", "decoration", "starts_at", "time_zone", "duration_minutes", "enabled", "priority").Updates(&h).Error; err != nil {
			return nil, err
		}
	}
	return h, nil
}
func deleteHoliday(r *request) (any, error) {
	result := r.db.Where("id=?", r.Param("id")).Delete(&islandHoliday{})
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		return nil, notFound("节日不存在")
	}
	return nil, nil
}
