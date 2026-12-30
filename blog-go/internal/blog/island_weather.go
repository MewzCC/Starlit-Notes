package blog

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/netip"
	"net/url"
	"strconv"
	"sync"
	"time"
)

type islandConditions struct {
	Status      string     `json:"status"`
	Message     string     `json:"message,omitempty"`
	Location    string     `json:"location,omitempty"`
	TimeZone    string     `json:"timeZone,omitempty"`
	Weather     string     `json:"weather,omitempty"`
	WeatherCode int        `json:"weatherCode"`
	Temperature *float64   `json:"temperature,omitempty"`
	WindSpeed   *float64   `json:"windSpeed,omitempty"`
	ObservedAt  *time.Time `json:"observedAt,omitempty"`
	ServerNow   time.Time  `json:"serverNow"`
}
type weatherEntry struct {
	value islandConditions
	until time.Time
}
type weatherCache struct {
	mu      sync.Mutex
	entries map[string]weatherEntry
}

var weatherSlots = make(chan struct{}, 8)
var weatherHTTP = &http.Client{Timeout: 7 * time.Second}

func getWeatherJSON(ctx context.Context, client *http.Client, endpoint string, target any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return err
	}
	res, err := client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return errors.New("weather provider unavailable")
	}
	return json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(target)
}
func weatherKind(code int) string {
	switch {
	case code == 0:
		return "sunny"
	case code >= 1 && code <= 3:
		return "cloudy"
	case code == 45 || code == 48:
		return "fog"
	case code >= 71 && code <= 77 || code == 85 || code == 86:
		return "snow"
	case code >= 51 && code <= 67 || code >= 80 && code <= 82 || code >= 95 && code <= 99:
		return "rain"
	default:
		return "unknown"
	}
}
func fetchIslandConditions(ctx context.Context, client *http.Client, ip, geoURL, forecastURL string) islandConditions {
	result := islandConditions{Status: "unavailable", Message: "暂时无法获取 IP 所在地，请稍后重试"}
	var geo struct {
		Success               bool
		City, Region, Country string
		Latitude, Longitude   *float64
		Timezone              struct{ ID string }
	}
	if err := getWeatherJSON(ctx, client, geoURL+url.PathEscape(ip)+"?lang=zh", &geo); err != nil || !geo.Success || geo.Latitude == nil || geo.Longitude == nil {
		return result
	}
	if *geo.Latitude < -90 || *geo.Latitude > 90 || *geo.Longitude < -180 || *geo.Longitude > 180 {
		return result
	}
	if _, err := time.LoadLocation(geo.Timezone.ID); err != nil {
		return result
	}
	result.TimeZone = geo.Timezone.ID
	result.Location = geo.City
	if result.Location == "" {
		result.Location = geo.Region
	}
	if result.Location == "" {
		result.Location = geo.Country
	}
	result.Message = "当地时间已同步，天气暂不可用"
	q := url.Values{"latitude": {strconv.FormatFloat(*geo.Latitude, 'f', 4, 64)}, "longitude": {strconv.FormatFloat(*geo.Longitude, 'f', 4, 64)}, "current": {"temperature_2m,weather_code,wind_speed_10m"}, "timeformat": {"unixtime"}, "timezone": {"GMT"}}
	var forecast struct {
		Current struct {
			Time        int64
			Temperature *float64 `json:"temperature_2m"`
			Code        *int     `json:"weather_code"`
			Wind        *float64 `json:"wind_speed_10m"`
		}
	}
	if err := getWeatherJSON(ctx, client, forecastURL+"?"+q.Encode(), &forecast); err != nil {
		return result
	}
	c := forecast.Current
	if c.Code == nil || c.Temperature == nil || c.Time <= 0 || time.Since(time.Unix(c.Time, 0)) > 2*time.Hour || time.Until(time.Unix(c.Time, 0)) > time.Hour {
		return result
	}
	result.Weather = weatherKind(*c.Code)
	if result.Weather == "unknown" {
		return result
	}
	observed := time.Unix(c.Time, 0).UTC()
	result.Status = "ready"
	result.Message = ""
	result.WeatherCode = *c.Code
	result.Temperature = c.Temperature
	result.WindSpeed = c.Wind
	result.ObservedAt = &observed
	return result
}
func islandEnvironment(r *request) (any, error) {
	r.Header("Cache-Control", "private, no-store")
	ip, err := netip.ParseAddr(r.ClientIP())
	fallback := islandConditions{Status: "unavailable", Message: "当前 IP 无法定位，使用设备时间", ServerNow: now()}
	if err != nil || !ip.IsGlobalUnicast() || ip.IsPrivate() || ip.IsLoopback() || netip.MustParsePrefix("100.64.0.0/10").Contains(ip.Unmap()) {
		return fallback, nil
	}
	key := ip.Unmap().String()
	cache := &r.App.islandWeather
	cache.mu.Lock()
	entry, ok := cache.entries[key]
	cache.mu.Unlock()
	if ok && now().Before(entry.until) {
		entry.value.ServerNow = now()
		return entry.value, nil
	}
	select {
	case weatherSlots <- struct{}{}:
		defer func() { <-weatherSlots }()
	default:
		fallback.Message = "天气服务繁忙，请稍后重试"
		return fallback, nil
	}
	ctx, cancel := context.WithTimeout(r.ctx, 8*time.Second)
	defer cancel()
	result := fetchIslandConditions(ctx, weatherHTTP, key, "https://ipwho.is/", "https://api.open-meteo.com/v1/forecast")
	ttl := 15 * time.Minute
	if result.Status != "ready" {
		ttl = time.Minute
	}
	cache.mu.Lock()
	if cache.entries == nil {
		cache.entries = map[string]weatherEntry{}
	}
	if len(cache.entries) >= 1024 {
		for k, v := range cache.entries {
			if now().After(v.until) {
				delete(cache.entries, k)
			}
		}
		if len(cache.entries) >= 1024 {
			for k := range cache.entries {
				delete(cache.entries, k)
				break
			}
		}
	}
	cache.entries[key] = weatherEntry{value: result, until: now().Add(ttl)}
	cache.mu.Unlock()
	result.ServerNow = now()
	return result, nil
}
