package auth_test

import (
	"context"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/auth"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/fakeoidc"
	"jobjum/backend/internal/testutil"
)

// TestGoogleFlowAgainstFakeProvider รัน flow จริงผ่าน discovery, PKCE, token endpoint และ JWKS
func TestGoogleFlowAgainstFakeProvider(t *testing.T) {
	pool := testutil.DB(t)
	q := dbgen.New(pool)

	idp := httptest.NewServer(nil)
	defer idp.Close()
	idp.Config.Handler = fakeoidc.New(idp.URL, "client-1", "secret-1")

	e := echo.New()
	app := httptest.NewServer(e)
	defer app.Close()

	ctx := context.Background()
	ex, verifier, err := auth.NewGoogleClient(ctx, auth.GoogleConfig{
		Issuer: idp.URL, ClientID: "client-1", ClientSecret: "secret-1",
		RedirectURL: app.URL + "/api/auth/google/callback",
	})
	if err != nil {
		t.Fatalf("NewGoogleClient: %v", err)
	}
	h := auth.NewHandler(q, ex, verifier, auth.Config{BaseURL: app.URL, SessionTTL: time.Hour, FlowTTL: time.Minute})
	api := e.Group("/api")
	h.Register(api)
	api.GET("/app-ok", func(c *echo.Context) error { return c.String(200, "ok") }, h.RequireUser)
	e.GET("/app", func(c *echo.Context) error { return c.String(200, "app") })

	jar, _ := cookiejar.New(nil)
	client := &http.Client{Jar: jar}

	// เปิดหน้า login ของ fake provider
	resp, err := client.Get(app.URL + "/api/auth/google/start")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK || !strings.HasPrefix(resp.Request.URL.String(), idp.URL+"/authorize") {
		t.Fatalf("expected provider login page, got %d %s", resp.StatusCode, resp.Request.URL)
	}
	if resp.Request.URL.Query().Get("code_challenge_method") != "S256" {
		t.Fatal("authorize request must use PKCE S256")
	}

	// ส่งฟอร์มของ fake provider แล้วระบบต้องพากลับมาที่ /app พร้อม session
	form := url.Values{"email": {"e2e@example.com"}, "name": {"E2E"}}
	for k, v := range resp.Request.URL.Query() {
		form[k] = v
	}
	resp, err = client.PostForm(idp.URL+"/authorize", form)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.Request.URL.Path != "/app" {
		t.Fatalf("final URL = %s, want /app", resp.Request.URL)
	}
	resp, err = client.Get(app.URL + "/api/app-ok")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("session not usable: %d", resp.StatusCode)
	}
	var email string
	if err := pool.QueryRow(ctx, "SELECT email FROM users").Scan(&email); err != nil || email != "e2e@example.com" {
		t.Fatalf("user email = %q, err = %v", email, err)
	}
}

func TestFakeProviderRejectsWrongPKCEVerifier(t *testing.T) {
	idp := httptest.NewServer(nil)
	defer idp.Close()
	idp.Config.Handler = fakeoidc.New(idp.URL, "client-1", "secret-1")

	// ขอ code ด้วย challenge ของ verifier หนึ่ง แล้วแลกด้วย verifier อื่น
	noRedirect := &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	resp, err := noRedirect.PostForm(idp.URL+"/authorize", url.Values{
		"client_id": {"client-1"}, "redirect_uri": {"http://app.test/cb"}, "state": {"s"}, "nonce": {"n"},
		"code_challenge":        {"E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"}, // S256 ของ "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
		"code_challenge_method": {"S256"}, "email": {"a@example.com"},
	})
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	loc, _ := url.Parse(resp.Header.Get("Location"))
	code := loc.Query().Get("code")
	if code == "" {
		t.Fatalf("no code in %s", loc)
	}
	tokResp, err := http.PostForm(idp.URL+"/token", url.Values{
		"grant_type": {"authorization_code"}, "code": {code}, "code_verifier": {"wrong-verifier"},
		"client_id": {"client-1"}, "client_secret": {"secret-1"}, "redirect_uri": {"http://app.test/cb"},
	})
	if err != nil {
		t.Fatal(err)
	}
	tokResp.Body.Close()
	if tokResp.StatusCode != http.StatusBadRequest {
		t.Fatalf("token status = %d, want 400", tokResp.StatusCode)
	}
}
