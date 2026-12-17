// Package apitest ยิง request ผ่าน router จริงของ server พร้อม session จริงในฐานข้อมูล test
package apitest

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/auth"
	"jobjum/backend/internal/chat"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/notifications"
	"jobjum/backend/internal/server"
	"jobjum/backend/internal/testutil"
)

const (
	Origin         = "http://localhost:5173"
	InternalSecret = "test-internal-secret"
)

// FakeEmailSender เก็บอีเมลใน memory เพื่อไม่ให้ส่งอีเมลจริงใน test (AGENTS.md)
type FakeEmailSender struct {
	Sent []notifications.EmailMessage
	Err  error
}

func (f *FakeEmailSender) Send(_ context.Context, msg notifications.EmailMessage) error {
	if f.Err != nil {
		return f.Err
	}
	f.Sent = append(f.Sent, msg)
	return nil
}

// Env ของ API test
type Env struct {
	T      *testing.T
	E      *echo.Echo
	Pool   *pgxpool.Pool
	Q      *dbgen.Queries
	Now    time.Time
	Mailer *FakeEmailSender
}

// New สร้าง server พร้อมฐานข้อมูลที่ว่างเปล่า
func New(t *testing.T) *Env {
	t.Helper()
	return NewWithChat(t, nil, chat.Config{})
}

// NewWithChat สร้าง server พร้อม fake chat provider และ config สำหรับทดสอบแชทผู้ช่วย
func NewWithChat(t *testing.T, provider chat.Provider, cfg chat.Config) *Env {
	t.Helper()
	pool := testutil.DB(t)
	mailer := &FakeEmailSender{}
	env := &Env{T: t, Pool: pool, Q: dbgen.New(pool), Now: time.Now(), Mailer: mailer}
	env.E = server.New(server.Deps{
		Pool: pool,
		Auth: auth.Config{BaseURL: Origin, SessionTTL: time.Hour, FlowTTL: time.Minute},
		// login จริงทดสอบใน package auth ส่วน API test ใช้ session ที่สร้างตรงในฐานข้อมูล
		Exchanger:         nil,
		Verifier:          nil,
		AllowedOrigin:     Origin,
		InternalJobSecret: InternalSecret,
		UnsubscribeSecret: InternalSecret,
		EmailSender:       mailer,
		ChatProvider:      provider,
		ChatConfig:        cfg,
		Now:               func() time.Time { return env.Now },
	})
	return env
}

// User คือผู้ใช้ที่ล็อกอินแล้วใน test
type User struct {
	Row    dbgen.User
	Cookie *http.Cookie
}

// Login สร้างผู้ใช้และ session แล้วคืน cookie
func (env *Env) Login(sub string) User {
	env.T.Helper()
	u := testutil.CreateUser(env.T, env.Q, sub)
	token := "session-token-" + sub
	sum := sha256.Sum256([]byte(token))
	if err := env.Q.CreateSession(context.Background(), dbgen.CreateSessionParams{
		UserID: u.ID, TokenHash: sum[:], ExpiresAt: time.Now().Add(time.Hour),
	}); err != nil {
		env.T.Fatalf("create session: %v", err)
	}
	return User{Row: u, Cookie: &http.Cookie{Name: auth.SessionCookieName, Value: token}}
}

// Response ที่อ่าน body แล้ว
type Response struct {
	Code   int
	Body   []byte
	Header http.Header
}

// JSON แปลง body เป็น v
func (r Response) JSON(t *testing.T, v any) {
	t.Helper()
	if err := json.Unmarshal(r.Body, v); err != nil {
		t.Fatalf("decode %s: %v", r.Body, err)
	}
}

// Do ยิง request พร้อม Origin ที่ถูกต้อง
func (env *Env) Do(method, path string, body any, u *User) Response {
	env.T.Helper()
	return env.DoWithHeaders(method, path, body, u, map[string]string{"Origin": Origin})
}

// DoWithHeaders ยิง request โดยกำหนด header เอง
func (env *Env) DoWithHeaders(method, path string, body any, u *User, headers map[string]string) Response {
	env.T.Helper()
	var r io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			env.T.Fatal(err)
		}
		r = bytes.NewReader(b)
	}
	req := httptest.NewRequest(method, path, r)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	if u != nil {
		req.AddCookie(u.Cookie)
	}
	rec := httptest.NewRecorder()
	env.E.ServeHTTP(rec, req)
	return Response{Code: rec.Code, Body: rec.Body.Bytes(), Header: rec.Header()}
}

// Expect ตรวจ status code
func (r Response) Expect(t *testing.T, code int) Response {
	t.Helper()
	if r.Code != code {
		t.Fatalf("status = %d, want %d, body = %s", r.Code, code, r.Body)
	}
	return r
}
