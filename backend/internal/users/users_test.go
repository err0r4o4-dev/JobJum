package users_test

import (
	"net/http"
	"testing"

	"jobjum/backend/internal/apitest"
)

type me struct {
	ID                        string   `json:"id"`
	Name                      string   `json:"name"`
	Email                     string   `json:"email"`
	DefaultJobTypes           []string `json:"defaultJobTypes"`
	Locale                    string   `json:"locale"`
	EmailNotificationsEnabled bool     `json:"emailNotificationsEnabled"`
	Onboarded                 bool     `json:"onboarded"`
}

func TestGetMeRequiresLogin(t *testing.T) {
	env := apitest.New(t)
	env.Do(http.MethodGet, "/api/me", nil, nil).Expect(t, http.StatusUnauthorized)
}

func TestGetMeReturnsOwnProfile(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	env.Login("bob")

	var got me
	env.Do(http.MethodGet, "/api/me", nil, &u).Expect(t, http.StatusOK).JSON(t, &got)

	if got.Email != "alice@example.com" || got.Locale != "th" || got.Onboarded || !got.EmailNotificationsEnabled {
		t.Fatalf("unexpected profile: %+v", got)
	}
	if got.DefaultJobTypes == nil {
		t.Error("defaultJobTypes must be an empty array, not null")
	}
}

func TestPatchMeUpdatesSettings(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")

	var got me
	env.Do(http.MethodPatch, "/api/me", map[string]any{
		"defaultJobTypes":           []string{"internship", "full_time"},
		"locale":                    "en",
		"emailNotificationsEnabled": false,
		"onboarded":                 true,
	}, &u).Expect(t, http.StatusOK).JSON(t, &got)

	if got.Locale != "en" || got.EmailNotificationsEnabled || !got.Onboarded || len(got.DefaultJobTypes) != 2 {
		t.Fatalf("unexpected profile: %+v", got)
	}
}

func TestPatchMeKeepsFieldsNotSent(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	env.Do(http.MethodPatch, "/api/me", map[string]any{"locale": "en"}, &u).Expect(t, http.StatusOK)

	var got me
	env.Do(http.MethodPatch, "/api/me", map[string]any{"onboarded": true}, &u).Expect(t, http.StatusOK).JSON(t, &got)

	if got.Locale != "en" || !got.EmailNotificationsEnabled {
		t.Fatalf("fields not sent must stay unchanged: %+v", got)
	}
}

func TestPatchMeRejectsInvalidValues(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	cases := []map[string]any{
		{"locale": "fr"},
		{"defaultJobTypes": []string{"freelance"}},
		{"defaultJobTypes": []string{"internship", "internship"}},
	}
	for _, body := range cases {
		env.Do(http.MethodPatch, "/api/me", body, &u).Expect(t, http.StatusBadRequest)
	}
}

func TestPatchMeRejectsUnknownFields(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	env.Do(http.MethodPatch, "/api/me", map[string]any{"email": "evil@example.com"}, &u).Expect(t, http.StatusBadRequest)
}
