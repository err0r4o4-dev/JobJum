package config_test

import (
	"testing"

	"jobjum/backend/internal/platform/config"
)

func env(m map[string]string) func(string) string {
	return func(k string) string { return m[k] }
}

var base = map[string]string{
	"DATABASE_URL":         "postgres://x",
	"GOOGLE_CLIENT_ID":     "id",
	"GOOGLE_CLIENT_SECRET": "secret",
}

func with(extra map[string]string) map[string]string {
	m := map[string]string{}
	for k, v := range base {
		m[k] = v
	}
	for k, v := range extra {
		m[k] = v
	}
	return m
}

func TestDevelopmentDefaults(t *testing.T) {
	c, err := config.Load(env(base))
	if err != nil {
		t.Fatal(err)
	}
	if c.Env != "development" || c.Port != "8080" || c.BaseURL != "http://localhost:5173" ||
		c.OIDCIssuer != "https://accounts.google.com" || c.CookieSecure {
		t.Fatalf("unexpected defaults: %+v", c)
	}
}

func TestMissingRequiredValues(t *testing.T) {
	for _, k := range []string{"DATABASE_URL", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"} {
		m := with(nil)
		delete(m, k)
		if _, err := config.Load(env(m)); err == nil {
			t.Errorf("missing %s must fail", k)
		}
	}
}

func TestProductionRequiresHTTPSAndSecureCookie(t *testing.T) {
	if _, err := config.Load(env(with(map[string]string{"APP_ENV": "production"}))); err == nil {
		t.Error("production with http base URL must fail")
	}
	c, err := config.Load(env(with(map[string]string{
		"APP_ENV": "production", "APP_BASE_URL": "https://jobjum.example", "INTERNAL_JOB_SECRET": "0123456789abcdef0123456789abcdef",
	})))
	if err != nil {
		t.Fatal(err)
	}
	if !c.CookieSecure {
		t.Error("production must use Secure cookies")
	}
	if _, err := config.Load(env(with(map[string]string{
		"APP_ENV": "production", "APP_BASE_URL": "https://jobjum.example", "SESSION_COOKIE_SECURE": "false",
	}))); err == nil {
		t.Error("production must not allow insecure cookies")
	}
}

func TestSecureCookieOverride(t *testing.T) {
	c, err := config.Load(env(with(map[string]string{"SESSION_COOKIE_SECURE": "true"})))
	if err != nil || !c.CookieSecure {
		t.Fatalf("override failed: %+v %v", c, err)
	}
}

func TestAIConfigAndChatLimit(t *testing.T) {
	c, err := config.Load(env(base))
	if err != nil {
		t.Fatal(err)
	}
	if c.AIAPIURL != "https://api.openai.com/v1" || c.AIAPIKey != "" || c.AIModel != "" || c.ChatDailyLimit != 0 {
		t.Fatalf("unexpected AI defaults: %+v", c)
	}

	c, err = config.Load(env(with(map[string]string{
		"AI_API_URL":       "https://openrouter.ai/api/v1/",
		"AI_API_KEY":       "test-key",
		"AI_MODEL":         "gpt-4.1-mini",
		"CHAT_DAILY_LIMIT": "25",
	})))
	if err != nil {
		t.Fatal(err)
	}
	if c.AIAPIURL != "https://openrouter.ai/api/v1" || c.AIAPIKey != "test-key" || c.AIModel != "gpt-4.1-mini" || c.ChatDailyLimit != 25 {
		t.Fatalf("unexpected AI config: %+v", c)
	}

	if _, err := config.Load(env(with(map[string]string{"CHAT_DAILY_LIMIT": "-1"}))); err == nil {
		t.Error("negative CHAT_DAILY_LIMIT must fail")
	}
	if _, err := config.Load(env(with(map[string]string{"CHAT_DAILY_LIMIT": "abc"}))); err == nil {
		t.Error("non-integer CHAT_DAILY_LIMIT must fail")
	}
}
