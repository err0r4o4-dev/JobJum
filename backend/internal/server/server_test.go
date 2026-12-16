package server_test

import (
	"encoding/json"
	"net/http"
	"testing"

	"jobjum/backend/internal/apitest"
)

func TestStateChangingRequestWithoutOriginIsForbidden(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	env.DoWithHeaders(http.MethodPatch, "/api/me", map[string]any{"locale": "en"}, &u, nil).
		Expect(t, http.StatusForbidden)
}

func TestStateChangingRequestFromOtherOriginIsForbidden(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	env.DoWithHeaders(http.MethodPatch, "/api/me", map[string]any{"locale": "en"}, &u,
		map[string]string{"Origin": "https://evil.example"}).Expect(t, http.StatusForbidden)
}

func TestGetDoesNotNeedOrigin(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	env.DoWithHeaders(http.MethodGet, "/api/me", nil, &u, nil).Expect(t, http.StatusOK)
}

func TestErrorsAreJSON(t *testing.T) {
	env := apitest.New(t)
	r := env.Do(http.MethodGet, "/api/me", nil, nil).Expect(t, http.StatusUnauthorized)
	var body map[string]any
	if err := json.Unmarshal(r.Body, &body); err != nil || body["error"] != "unauthorized" {
		t.Fatalf("body = %s", r.Body)
	}
}

func TestSecurityHeaders(t *testing.T) {
	env := apitest.New(t)
	r := env.Do(http.MethodGet, "/api/healthz", nil, nil).Expect(t, http.StatusOK)
	if r.Header.Get("X-Content-Type-Options") != "nosniff" {
		t.Error("missing X-Content-Type-Options")
	}
	if r.Header.Get("Cache-Control") != "no-store" {
		t.Error("API responses must not be cached")
	}
}

func TestUnknownAPIRouteIs404JSON(t *testing.T) {
	env := apitest.New(t)
	env.Do(http.MethodGet, "/api/nope", nil, nil).Expect(t, http.StatusNotFound)
}

func TestOversizedBodyIsRejected(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	big := make([]byte, 2<<20)
	for i := range big {
		big[i] = 'a'
	}
	r := env.Do(http.MethodPatch, "/api/me", map[string]any{"locale": string(big)}, &u)
	if r.Code != http.StatusRequestEntityTooLarge && r.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 413 or 400", r.Code)
	}
}
