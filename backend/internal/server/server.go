// Package server ประกอบ route และ middleware ทั้งหมดของ API
package server

import (
	"context"
	"fmt"
	"html"
	"net/http"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/labstack/echo/v5"
	"github.com/labstack/echo/v5/middleware"

	"jobjum/backend/internal/applications"
	"jobjum/backend/internal/auth"
	"jobjum/backend/internal/calendar"
	"jobjum/backend/internal/chat"
	"jobjum/backend/internal/checklist"
	"jobjum/backend/internal/companies"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/duplicatecheck"
	"jobjum/backend/internal/interviews"
	"jobjum/backend/internal/notifications"
	"jobjum/backend/internal/platform/httpx"
	"jobjum/backend/internal/today"
	"jobjum/backend/internal/users"
)

// Deps คือสิ่งที่ server ต้องใช้
type Deps struct {
	Pool              *pgxpool.Pool
	Auth              auth.Config
	Exchanger         auth.Exchanger
	Verifier          *oidc.IDTokenVerifier
	AllowedOrigin     string
	InternalJobSecret string
	UnsubscribeSecret string
	EmailSender       notifications.Sender
	ChatProvider      chat.Provider
	ChatConfig        chat.Config
	Now               func() time.Time
}

// New สร้าง Echo พร้อม route ทั้งหมด
func New(d Deps) *echo.Echo {
	if d.Now == nil {
		d.Now = time.Now
	}
	e := echo.NewWithConfig(echo.Config{HTTPErrorHandler: httpx.ErrorHandler})
	e.Use(middleware.Recover())
	q := dbgen.New(d.Pool)

	api := e.Group("/api", httpx.SecurityHeaders, httpx.OriginGuard(d.AllowedOrigin, "/api/internal/", "/api/notifications/unsubscribe"))
	api.GET("/healthz", func(c *echo.Context) error {
		return c.JSON(http.StatusOK, map[string]string{"status": "ok"})
	})

	authHandler := auth.NewHandler(q, d.Exchanger, d.Verifier, d.Auth)
	if d.EmailSender != nil {
		authHandler.SetResetMailer(resetMailerAdapter{sender: d.EmailSender})
	}
	// จำกัดอัตราเริ่ม login ต่อ IP (DESIGN.md › B10) [ข้อเสนอ]: เฉลี่ย 1 ครั้งต่อวินาที ต่อเนื่องได้ 60 ครั้ง (รองรับ NAT ของหอพัก/มหาวิทยาลัย)
	authHandler.Register(api, rateLimit(1, 60, func(c *echo.Context) (string, error) {
		return c.RealIP(), nil
	}))

	private := api.Group("", authHandler.RequireUser)
	users.NewHandler(q).Register(private)
	companies.NewHandler(q).Register(private)
	applications.NewHandler(d.Pool, d.Now).Register(private)
	interviews.NewHandler(q).Register(private)
	checklist.NewHandler(q).Register(private)
	today.NewHandler(q, d.Now).Register(private)
	calendar.NewHandler(q, d.Now).Register(private)
	// จำกัดอัตราเรียกเช็กซ้ำต่อผู้ใช้ (DESIGN.md › B10) [ข้อเสนอ]: เฉลี่ย 2 ครั้งต่อวินาที ต่อเนื่องได้ 30 ครั้ง
	duplicatecheck.NewHandler(q).Register(private, rateLimit(2, 30, func(c *echo.Context) (string, error) {
		return httpx.UUIDString(auth.UserID(c)), nil
	}))
	chat.NewHandler(q, d.ChatProvider, d.ChatConfig, d.Now).Register(private)

	notifications.NewHandler(d.Pool, d.EmailSender, notifications.Config{
		BaseURL:           d.AllowedOrigin,
		InternalJobSecret: d.InternalJobSecret,
		UnsubscribeSecret: d.UnsubscribeSecret,
	}, d.Now).Register(api)

	api.RouteNotFound("/*", func(c *echo.Context) error { return echo.ErrNotFound })
	return e
}

type resetMailerAdapter struct {
	sender notifications.Sender
}

func (a resetMailerAdapter) SendPasswordReset(ctx context.Context, msg auth.ResetEmail) error {
	subject := "JobJum: รีเซ็ตรหัสผ่าน"
	text := fmt.Sprintf("เปิดลิงก์นี้เพื่อตั้งรหัสผ่านใหม่ (ใช้ได้ 30 นาที):\n%s\n\nหากคุณไม่ได้ขอรีเซ็ตรหัสผ่าน สามารถละเว้นอีเมลนี้ได้", msg.ResetURL)
	htmlBody := fmt.Sprintf(`<p>เปิดลิงก์นี้เพื่อตั้งรหัสผ่านใหม่ (ใช้ได้ 30 นาที):</p><p><a href="%s">ตั้งรหัสผ่านใหม่</a></p><p>หากคุณไม่ได้ขอรีเซ็ตรหัสผ่าน สามารถละเว้นอีเมลนี้ได้</p>`, html.EscapeString(msg.ResetURL))
	if msg.Locale == "en" {
		subject = "JobJum: Reset your password"
		text = fmt.Sprintf("Open this link to set a new password (valid for 30 minutes):\n%s\n\nIf you did not request this, you can ignore this email.", msg.ResetURL)
		htmlBody = fmt.Sprintf(`<p>Open this link to set a new password (valid for 30 minutes):</p><p><a href="%s">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>`, html.EscapeString(msg.ResetURL))
	}
	return a.sender.Send(ctx, notifications.EmailMessage{
		To:      msg.To,
		Subject: subject,
		HTML:    htmlBody,
		Text:    text,
	})
}

func rateLimit(perSecond float64, burst int, id middleware.Extractor) echo.MiddlewareFunc {
	store := middleware.NewRateLimiterMemoryStoreWithConfig(middleware.RateLimiterMemoryStoreConfig{
		Rate: perSecond, Burst: burst, ExpiresIn: 10 * time.Minute,
	})
	return middleware.RateLimiterWithConfig(middleware.RateLimiterConfig{
		Store:               store,
		IdentifierExtractor: id,
		DenyHandler: func(*echo.Context, string, error) error {
			return echo.ErrTooManyRequests
		},
		ErrorHandler: func(*echo.Context, error) error {
			return echo.ErrForbidden
		},
	})
}
