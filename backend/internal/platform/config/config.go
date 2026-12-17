// Package config อ่านค่าตั้งจาก environment variable เท่านั้น (ไม่อ่านไฟล์ .env)
package config

import (
	"errors"
	"fmt"
	"net/url"
	"strconv"
	"strings"
)

// Config ของ API
type Config struct {
	Env                string
	Port               string
	DatabaseURL        string
	BaseURL            string
	OIDCIssuer         string
	GoogleClientID     string
	GoogleClientSecret string
	InternalJobSecret  string
	UnsubscribeSecret  string
	ResendAPIKey       string
	ResendFrom         string
	AIAPIURL           string
	AIAPIKey           string
	AIModel            string
	ChatDailyLimit     int
	CookieSecure       bool
	AutoMigrate        bool
}

// IsProduction บอกว่ารันใน production หรือไม่
func (c Config) IsProduction() bool { return c.Env == "production" }

// Load อ่านค่าจาก getenv (ปกติคือ os.Getenv)
func Load(getenv func(string) string) (Config, error) {
	get := func(k, def string) string {
		if v := strings.TrimSpace(getenv(k)); v != "" {
			return v
		}
		return def
	}
	c := Config{
		Env:                get("APP_ENV", "development"),
		Port:               get("PORT", "8080"),
		DatabaseURL:        get("DATABASE_URL", ""),
		BaseURL:            strings.TrimRight(get("APP_BASE_URL", "http://localhost:5173"), "/"),
		OIDCIssuer:         get("OIDC_ISSUER", "https://accounts.google.com"),
		GoogleClientID:     get("GOOGLE_CLIENT_ID", ""),
		GoogleClientSecret: get("GOOGLE_CLIENT_SECRET", ""),
		InternalJobSecret:  get("INTERNAL_JOB_SECRET", ""),
		UnsubscribeSecret:  get("UNSUBSCRIBE_SECRET", ""),
		ResendAPIKey:       get("RESEND_API_KEY", ""),
		ResendFrom:         get("RESEND_FROM", ""),
		AIAPIURL:           strings.TrimRight(get("AI_API_URL", "https://api.openai.com/v1"), "/"),
		AIAPIKey:           get("AI_API_KEY", ""),
		AIModel:            get("AI_MODEL", ""),
	}
	if raw := get("CHAT_DAILY_LIMIT", ""); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 0 {
			return c, errors.New("CHAT_DAILY_LIMIT must be a non-negative integer")
		}
		c.ChatDailyLimit = n
	}
	if c.Env != "development" && c.Env != "production" {
		return c, fmt.Errorf("APP_ENV must be development or production")
	}
	var missing []string
	for k, v := range map[string]string{
		"DATABASE_URL": c.DatabaseURL, "GOOGLE_CLIENT_ID": c.GoogleClientID, "GOOGLE_CLIENT_SECRET": c.GoogleClientSecret,
	} {
		if v == "" {
			missing = append(missing, k)
		}
	}
	if len(missing) > 0 {
		return c, fmt.Errorf("missing required environment variables: %s", strings.Join(missing, ", "))
	}

	secure, err := boolEnv(get("SESSION_COOKIE_SECURE", ""), c.IsProduction())
	if err != nil {
		return c, fmt.Errorf("SESSION_COOKIE_SECURE: %w", err)
	}
	c.CookieSecure = secure
	c.AutoMigrate, err = boolEnv(get("AUTO_MIGRATE", ""), !c.IsProduction())
	if err != nil {
		return c, fmt.Errorf("AUTO_MIGRATE: %w", err)
	}

	if c.IsProduction() {
		u, err := url.Parse(c.BaseURL)
		if err != nil || u.Scheme != "https" {
			return c, errors.New("APP_BASE_URL must use https in production")
		}
		if !c.CookieSecure {
			return c, errors.New("SESSION_COOKIE_SECURE cannot be false in production")
		}
		if !strings.HasPrefix(c.OIDCIssuer, "https://") {
			return c, errors.New("OIDC_ISSUER must use https in production")
		}
	}
	return c, nil
}

func boolEnv(v string, def bool) (bool, error) {
	if v == "" {
		return def, nil
	}
	return strconv.ParseBool(v)
}
