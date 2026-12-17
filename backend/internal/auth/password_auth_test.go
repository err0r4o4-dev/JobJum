package auth_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"jobjum/backend/internal/auth"
)

type fakeResetMailer struct {
	sent []auth.ResetEmail
}

func (f *fakeResetMailer) SendPasswordReset(_ context.Context, msg auth.ResetEmail) error {
	f.sent = append(f.sent, msg)
	return nil
}

func postJSON(en *env, path string, payload any) *httptest.ResponseRecorder {
	b, _ := json.Marshal(payload)
	req := httptest.NewRequest(http.MethodPost, path, bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	return en.do(req)
}

func TestHashAndVerifyPassword(t *testing.T) {
	h1, err := auth.HashPassword("StrongPass123!")
	if err != nil {
		t.Fatalf("HashPassword: %v", err)
	}
	h2, err := auth.HashPassword("StrongPass123!")
	if err != nil {
		t.Fatalf("HashPassword second: %v", err)
	}
	if h1 == h2 {
		t.Fatal("same password must produce different salted hashes")
	}
	if !auth.VerifyPassword("StrongPass123!", h1) {
		t.Fatal("VerifyPassword must accept matching password")
	}
	if auth.VerifyPassword("WrongPass123!", h1) {
		t.Fatal("VerifyPassword must reject non-matching password")
	}
	if auth.VerifyPassword("StrongPass123!", "malformed-hash") {
		t.Fatal("VerifyPassword must reject malformed hash")
	}
}

func TestRegisterAndLoginWithEmailPassword(t *testing.T) {
	en := newEnv(t)

	rec := postJSON(en, "/api/auth/register", map[string]any{
		"name":       "สมชาย ใจดี",
		"email":      "Somchai@Example.com",
		"password":   "SecurePass123!",
		"rememberMe": true,
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("register status = %d, body = %s, want 201", rec.Code, rec.Body.String())
	}
	sc := sessionCookie(rec)
	if sc == nil || !sc.HttpOnly || sc.SameSite != http.SameSiteLaxMode || sc.MaxAge <= 0 {
		t.Fatalf("register must set persistent HttpOnly cookie, got %+v", sc)
	}

	var storedHash string
	if err := en.pool.QueryRow(context.Background(), "SELECT password_hash FROM users WHERE lower(email) = 'somchai@example.com'").Scan(&storedHash); err != nil {
		t.Fatal(err)
	}
	if storedHash == "" || strings.Contains(storedHash, "SecurePass123!") {
		t.Fatalf("password must be stored as a hash, got %q", storedHash)
	}

	dup := postJSON(en, "/api/auth/register", map[string]any{
		"name":     "Another",
		"email":    "somchai@example.com",
		"password": "AnotherPass123!",
	})
	if dup.Code != http.StatusConflict {
		t.Fatalf("duplicate register status = %d, want 409", dup.Code)
	}

	badLogin := postJSON(en, "/api/auth/login", map[string]any{
		"email":    "somchai@example.com",
		"password": "WrongPassword!",
	})
	if badLogin.Code != http.StatusUnauthorized {
		t.Fatalf("wrong password status = %d, want 401", badLogin.Code)
	}
	if sessionCookie(badLogin) != nil {
		t.Fatal("failed login must not set session cookie")
	}

	shortLogin := postJSON(en, "/api/auth/login", map[string]any{
		"email":      "SOMCHAI@example.com",
		"password":   "SecurePass123!",
		"rememberMe": false,
	})
	if shortLogin.Code != http.StatusOK {
		t.Fatalf("login status = %d, body = %s, want 200", shortLogin.Code, shortLogin.Body.String())
	}
	shortCookie := sessionCookie(shortLogin)
	if shortCookie == nil || !shortCookie.HttpOnly || shortCookie.MaxAge != 0 || !shortCookie.Expires.IsZero() {
		t.Fatalf("rememberMe=false must set session-only cookie, got %+v", shortCookie)
	}

	whoReq := httptest.NewRequest(http.MethodGet, "/api/whoami", nil)
	whoReq.AddCookie(shortCookie)
	if r := en.do(whoReq); r.Code != http.StatusOK {
		t.Fatalf("whoami with email session = %d, want 200", r.Code)
	}
}

func TestRegisterValidation(t *testing.T) {
	en := newEnv(t)

	for _, tc := range []struct {
		name string
		body map[string]any
	}{
		{"invalid email", map[string]any{"name": "Test", "email": "not-an-email", "password": "Password123"}},
		{"short password", map[string]any{"name": "Test", "email": "ok@example.com", "password": "short"}},
		{"whitespace password", map[string]any{"name": "Test", "email": "ok@example.com", "password": "        "}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := postJSON(en, "/api/auth/register", tc.body)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("%s status = %d, want 400", tc.name, rec.Code)
			}
		})
	}
}

func TestGoogleAndEmailAccountIsolation(t *testing.T) {
	en := newEnv(t)

	// Register email account first, then attempt Google login with same email: must not silently merge
	rec := postJSON(en, "/api/auth/register", map[string]any{
		"name":     "Existing User",
		"email":    "user@example.com",
		"password": "Password123!",
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("register status = %d, want 201", rec.Code)
	}

	state, nonce, flow := en.start(t)
	en.ex.idToken = en.signIDToken(t, en.validClaims(nonce))
	cb := en.callback(state, flow)
	if cb.Code != http.StatusFound || cb.Header().Get("Location") != baseURL+"/login?error=email_exists" {
		t.Fatalf("google callback on existing password account = %d %q, want /login?error=email_exists", cb.Code, cb.Header().Get("Location"))
	}
}

func TestGoogleOnlyAccountCannotLoginWithPassword(t *testing.T) {
	en := newEnv(t)
	_ = en.login(t) // creates Google-only user@example.com

	rec := postJSON(en, "/api/auth/login", map[string]any{
		"email":    "user@example.com",
		"password": "AnyPassword123!",
	})
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("password login on Google-only user = %d, want 401", rec.Code)
	}

	reg := postJSON(en, "/api/auth/register", map[string]any{
		"name":     "Dup",
		"email":    "user@example.com",
		"password": "AnyPassword123!",
	})
	if reg.Code != http.StatusConflict {
		t.Fatalf("register on Google-only email = %d, want 409", reg.Code)
	}
}

func TestForgotAndResetPasswordFlow(t *testing.T) {
	en := newEnv(t)
	mailer := &fakeResetMailer{}
	en.handler.SetResetMailer(mailer)

	reg := postJSON(en, "/api/auth/register", map[string]any{
		"name":     "Reset User",
		"email":    "reset@example.com",
		"password": "OldPassword123!",
	})
	if reg.Code != http.StatusCreated {
		t.Fatalf("register = %d", reg.Code)
	}
	oldCookie := sessionCookie(reg)

	// Unknown email still returns 200 and sends nothing
	unknown := postJSON(en, "/api/auth/forgot-password", map[string]any{"email": "nobody@example.com"})
	if unknown.Code != http.StatusOK || len(mailer.sent) != 0 {
		t.Fatalf("unknown forgot = %d sent=%d", unknown.Code, len(mailer.sent))
	}

	// Known password user receives reset email
	known := postJSON(en, "/api/auth/forgot-password", map[string]any{"email": "RESET@example.com"})
	if known.Code != http.StatusOK || len(mailer.sent) != 1 {
		t.Fatalf("known forgot = %d sent=%d", known.Code, len(mailer.sent))
	}
	parsed, err := url.Parse(mailer.sent[0].ResetURL)
	if err != nil {
		t.Fatal(err)
	}
	token := parsed.Query().Get("token")
	if token == "" || parsed.Query().Get("mode") != "reset" {
		t.Fatalf("unexpected reset url %q", mailer.sent[0].ResetURL)
	}

	// Reset password succeeds and invalidates old sessions
	reset := postJSON(en, "/api/auth/reset-password", map[string]any{
		"token":    token,
		"password": "NewPassword456!",
	})
	if reset.Code != http.StatusOK {
		t.Fatalf("reset status = %d body=%s, want 200", reset.Code, reset.Body.String())
	}

	// Old session must be revoked
	who := httptest.NewRequest(http.MethodGet, "/api/whoami", nil)
	who.AddCookie(oldCookie)
	if r := en.do(who); r.Code != http.StatusUnauthorized {
		t.Fatalf("old session after reset = %d, want 401", r.Code)
	}

	// Token cannot be reused
	reuse := postJSON(en, "/api/auth/reset-password", map[string]any{
		"token":    token,
		"password": "ThirdPassword789!",
	})
	if reuse.Code != http.StatusBadRequest {
		t.Fatalf("reused token status = %d, want 400", reuse.Code)
	}

	// New password works, old password fails
	if r := postJSON(en, "/api/auth/login", map[string]any{"email": "reset@example.com", "password": "OldPassword123!"}); r.Code != http.StatusUnauthorized {
		t.Fatalf("old password login = %d, want 401", r.Code)
	}
	if r := postJSON(en, "/api/auth/login", map[string]any{"email": "reset@example.com", "password": "NewPassword456!"}); r.Code != http.StatusOK {
		t.Fatalf("new password login = %d, want 200", r.Code)
	}

	// Expired token is rejected
	known2 := postJSON(en, "/api/auth/forgot-password", map[string]any{"email": "reset@example.com"})
	if known2.Code != http.StatusOK || len(mailer.sent) != 2 {
		t.Fatalf("second forgot failed")
	}
	parsed2, _ := url.Parse(mailer.sent[1].ResetURL)
	if _, err := en.pool.Exec(context.Background(), "UPDATE password_reset_tokens SET expires_at = now() - interval '1 minute'"); err != nil {
		t.Fatal(err)
	}
	exp := postJSON(en, "/api/auth/reset-password", map[string]any{
		"token":    parsed2.Query().Get("token"),
		"password": "ExpiredTry123!",
	})
	if exp.Code != http.StatusBadRequest {
		t.Fatalf("expired token status = %d, want 400", exp.Code)
	}
	_ = time.Second
}
