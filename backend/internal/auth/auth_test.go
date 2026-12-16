package auth_test

import (
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/go-jose/go-jose/v4"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/auth"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/testutil"
)

const (
	testIssuer   = "https://issuer.test"
	testClientID = "test-client"
	baseURL      = "http://localhost:5173"
)

// fakeExchanger แทน Google token endpoint และคืน ID token ที่ test กำหนด
type fakeExchanger struct {
	idToken      string
	gotVerifier  string
	exchangeHits int
}

func (f *fakeExchanger) AuthCodeURL(state, nonce, verifier string) string {
	return "https://issuer.test/auth?state=" + url.QueryEscape(state) + "&nonce=" + url.QueryEscape(nonce)
}

func (f *fakeExchanger) Exchange(_ context.Context, _ string, verifier string) (string, error) {
	f.exchangeHits++
	f.gotVerifier = verifier
	return f.idToken, nil
}

type env struct {
	e       *echo.Echo
	pool    *pgxpool.Pool
	q       *dbgen.Queries
	ex      *fakeExchanger
	key     *rsa.PrivateKey
	now     time.Time
	handler *auth.Handler
}

func newEnv(t *testing.T) *env {
	t.Helper()
	pool := testutil.DB(t)
	q := dbgen.New(pool)
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	en := &env{pool: pool, q: q, key: key, now: time.Now(), ex: &fakeExchanger{}}
	verifier := oidc.NewVerifier(testIssuer,
		&oidc.StaticKeySet{PublicKeys: []crypto.PublicKey{&key.PublicKey}},
		&oidc.Config{ClientID: testClientID, Now: func() time.Time { return en.now }})
	en.handler = auth.NewHandler(q, en.ex, verifier, auth.Config{
		BaseURL:      baseURL,
		CookieSecure: false,
		SessionTTL:   24 * time.Hour,
		FlowTTL:      10 * time.Minute,
	})
	en.e = echo.New()
	api := en.e.Group("/api")
	en.handler.Register(api)
	protected := api.Group("", en.handler.RequireUser)
	protected.GET("/whoami", func(c *echo.Context) error {
		return c.String(http.StatusOK, testutil.UUIDString(auth.UserID(c)))
	})
	return en
}

func (en *env) do(req *http.Request) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	en.e.ServeHTTP(rec, req)
	return rec
}

func (en *env) signIDToken(t *testing.T, claims map[string]any) string {
	t.Helper()
	signer, err := jose.NewSigner(jose.SigningKey{Algorithm: jose.RS256, Key: en.key},
		(&jose.SignerOptions{}).WithType("JWT"))
	if err != nil {
		t.Fatal(err)
	}
	payload, _ := json.Marshal(claims)
	obj, err := signer.Sign(payload)
	if err != nil {
		t.Fatal(err)
	}
	raw, err := obj.CompactSerialize()
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

func (en *env) validClaims(nonce string) map[string]any {
	return map[string]any{
		"iss":            testIssuer,
		"aud":            testClientID,
		"sub":            "google-sub-1",
		"email":          "user@example.com",
		"email_verified": true,
		"name":           "ผู้ใช้ทดสอบ",
		"nonce":          nonce,
		"iat":            en.now.Unix(),
		"exp":            en.now.Add(time.Hour).Unix(),
	}
}

// start เรียก /start แล้วคืน state, nonce และ cookie ของ flow
func (en *env) start(t *testing.T) (state, nonce string, flowCookie *http.Cookie) {
	t.Helper()
	rec := en.do(httptest.NewRequest(http.MethodGet, "/api/auth/google/start", nil))
	if rec.Code != http.StatusFound {
		t.Fatalf("start status = %d, want 302", rec.Code)
	}
	loc, err := url.Parse(rec.Header().Get("Location"))
	if err != nil {
		t.Fatal(err)
	}
	state = loc.Query().Get("state")
	nonce = loc.Query().Get("nonce")
	if state == "" || nonce == "" {
		t.Fatalf("missing state or nonce in %s", loc)
	}
	for _, c := range rec.Result().Cookies() {
		if c.Name == auth.FlowCookieName {
			flowCookie = c
		}
	}
	if flowCookie == nil {
		t.Fatal("flow cookie not set")
	}
	if !flowCookie.HttpOnly {
		t.Error("flow cookie must be HttpOnly")
	}
	return state, nonce, flowCookie
}

func (en *env) callback(state string, flowCookie *http.Cookie) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodGet, "/api/auth/google/callback?code=abc&state="+url.QueryEscape(state), nil)
	if flowCookie != nil {
		req.AddCookie(flowCookie)
	}
	return en.do(req)
}

func sessionCookie(rec *httptest.ResponseRecorder) *http.Cookie {
	for _, c := range rec.Result().Cookies() {
		if c.Name == auth.SessionCookieName && c.Value != "" {
			return c
		}
	}
	return nil
}

func countRows(t *testing.T, en *env, table string) int {
	t.Helper()
	var n int
	if err := en.pool.QueryRow(context.Background(), "SELECT count(*) FROM "+table).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func TestStartUsesPKCE(t *testing.T) {
	en := newEnv(t)
	en.start(t)
	if countRows(t, en, "oauth_flows") != 1 {
		t.Fatal("start must store one oauth flow")
	}
}

func TestCallbackSuccessCreatesHttpOnlySession(t *testing.T) {
	en := newEnv(t)
	state, nonce, flow := en.start(t)
	en.ex.idToken = en.signIDToken(t, en.validClaims(nonce))

	rec := en.callback(state, flow)

	if rec.Code != http.StatusFound || rec.Header().Get("Location") != baseURL+"/app" {
		t.Fatalf("callback = %d %q, want redirect to /app", rec.Code, rec.Header().Get("Location"))
	}
	if en.ex.gotVerifier == "" {
		t.Error("exchange must receive the PKCE verifier")
	}
	sc := sessionCookie(rec)
	if sc == nil {
		t.Fatal("session cookie not set")
	}
	if !sc.HttpOnly || sc.SameSite != http.SameSiteLaxMode || sc.Path != "/" {
		t.Errorf("session cookie attrs: HttpOnly=%v SameSite=%v Path=%q", sc.HttpOnly, sc.SameSite, sc.Path)
	}
	var stored []byte
	if err := en.pool.QueryRow(context.Background(), "SELECT token_hash FROM sessions").Scan(&stored); err != nil {
		t.Fatal(err)
	}
	if string(stored) == sc.Value {
		t.Error("database must store a hash, not the raw token")
	}

	req := httptest.NewRequest(http.MethodGet, "/api/whoami", nil)
	req.AddCookie(sc)
	if r := en.do(req); r.Code != http.StatusOK || r.Body.String() == "" {
		t.Fatalf("whoami = %d", r.Code)
	}
}

func TestCallbackRejectsStateMismatch(t *testing.T) {
	en := newEnv(t)
	_, nonce, flow := en.start(t)
	en.ex.idToken = en.signIDToken(t, en.validClaims(nonce))

	rec := en.callback("other-state", flow)

	assertLoginFailed(t, en, rec)
}

func TestCallbackRejectsMissingFlowCookie(t *testing.T) {
	en := newEnv(t)
	state, nonce, _ := en.start(t)
	en.ex.idToken = en.signIDToken(t, en.validClaims(nonce))

	rec := en.callback(state, nil)

	assertLoginFailed(t, en, rec)
}

func TestCallbackRejectsReusedState(t *testing.T) {
	en := newEnv(t)
	state, nonce, flow := en.start(t)
	en.ex.idToken = en.signIDToken(t, en.validClaims(nonce))
	if sessionCookie(en.callback(state, flow)) == nil {
		t.Fatal("first callback should succeed")
	}

	rec := en.callback(state, flow)

	if rec.Header().Get("Location") != baseURL+"/login?error=1" {
		t.Fatalf("reused state must fail, got %q", rec.Header().Get("Location"))
	}
}

func TestCallbackRejectsNonceMismatch(t *testing.T) {
	en := newEnv(t)
	state, _, flow := en.start(t)
	en.ex.idToken = en.signIDToken(t, en.validClaims("wrong-nonce"))

	rec := en.callback(state, flow)

	assertLoginFailed(t, en, rec)
}

func TestCallbackRejectsExpiredIDToken(t *testing.T) {
	en := newEnv(t)
	state, nonce, flow := en.start(t)
	claims := en.validClaims(nonce)
	claims["iat"] = en.now.Add(-2 * time.Hour).Unix()
	claims["exp"] = en.now.Add(-time.Hour).Unix()
	en.ex.idToken = en.signIDToken(t, claims)

	rec := en.callback(state, flow)

	assertLoginFailed(t, en, rec)
}

func TestCallbackRejectsWrongAudience(t *testing.T) {
	en := newEnv(t)
	state, nonce, flow := en.start(t)
	claims := en.validClaims(nonce)
	claims["aud"] = "someone-else"
	en.ex.idToken = en.signIDToken(t, claims)

	assertLoginFailed(t, en, en.callback(state, flow))
}

func TestCallbackRejectsUnverifiedEmail(t *testing.T) {
	en := newEnv(t)
	state, nonce, flow := en.start(t)
	claims := en.validClaims(nonce)
	claims["email_verified"] = false
	en.ex.idToken = en.signIDToken(t, claims)

	assertLoginFailed(t, en, en.callback(state, flow))
}

func TestCallbackRejectsExpiredFlow(t *testing.T) {
	en := newEnv(t)
	state, nonce, flow := en.start(t)
	en.ex.idToken = en.signIDToken(t, en.validClaims(nonce))
	if _, err := en.pool.Exec(context.Background(), "UPDATE oauth_flows SET expires_at = now() - interval '1 minute'"); err != nil {
		t.Fatal(err)
	}

	assertLoginFailed(t, en, en.callback(state, flow))
}

func TestRequireUserWithoutCookieIs401(t *testing.T) {
	en := newEnv(t)
	rec := en.do(httptest.NewRequest(http.MethodGet, "/api/whoami", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
}

func TestDeletedSessionIsRejected(t *testing.T) {
	en := newEnv(t)
	sc := en.login(t)
	if _, err := en.pool.Exec(context.Background(), "DELETE FROM sessions"); err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodGet, "/api/whoami", nil)
	req.AddCookie(sc)
	if rec := en.do(req); rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
}

func TestExpiredSessionIsRejected(t *testing.T) {
	en := newEnv(t)
	sc := en.login(t)
	if _, err := en.pool.Exec(context.Background(), "UPDATE sessions SET expires_at = now() - interval '1 second'"); err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodGet, "/api/whoami", nil)
	req.AddCookie(sc)
	if rec := en.do(req); rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
}

func TestLogoutInvalidatesSession(t *testing.T) {
	en := newEnv(t)
	sc := en.login(t)

	req := httptest.NewRequest(http.MethodPost, "/api/auth/logout", nil)
	req.AddCookie(sc)
	rec := en.do(req)
	if rec.Code != http.StatusNoContent {
		t.Fatalf("logout status = %d, want 204", rec.Code)
	}
	cleared := false
	for _, c := range rec.Result().Cookies() {
		if c.Name == auth.SessionCookieName && c.MaxAge < 0 {
			cleared = true
		}
	}
	if !cleared {
		t.Error("logout must clear the session cookie")
	}

	again := httptest.NewRequest(http.MethodGet, "/api/whoami", nil)
	again.AddCookie(sc)
	if r := en.do(again); r.Code != http.StatusUnauthorized {
		t.Fatalf("old cookie after logout = %d, want 401", r.Code)
	}
}

func (en *env) login(t *testing.T) *http.Cookie {
	t.Helper()
	state, nonce, flow := en.start(t)
	en.ex.idToken = en.signIDToken(t, en.validClaims(nonce))
	sc := sessionCookie(en.callback(state, flow))
	if sc == nil {
		t.Fatal("login failed")
	}
	return sc
}

func assertLoginFailed(t *testing.T, en *env, rec *httptest.ResponseRecorder) {
	t.Helper()
	if rec.Code != http.StatusFound || !strings.HasPrefix(rec.Header().Get("Location"), baseURL+"/login?error=") {
		t.Fatalf("callback = %d %q, want redirect to /login?error=", rec.Code, rec.Header().Get("Location"))
	}
	if sessionCookie(rec) != nil {
		t.Error("failed login must not set a session cookie")
	}
	if n := countRows(t, en, "sessions"); n != 0 {
		t.Errorf("sessions = %d, want 0", n)
	}
}
