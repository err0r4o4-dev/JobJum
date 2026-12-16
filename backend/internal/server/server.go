// Package server ประกอบ route และ middleware ทั้งหมดของ API
package server

import (
	"net/http"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/auth"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/platform/httpx"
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
	Now               func() time.Time
}

// New สร้าง Echo พร้อม route ทั้งหมด
func New(d Deps) *echo.Echo {
	if d.Now == nil {
		d.Now = time.Now
	}
	e := echo.NewWithConfig(echo.Config{HTTPErrorHandler: httpx.ErrorHandler})
	q := dbgen.New(d.Pool)

	api := e.Group("/api", httpx.SecurityHeaders, httpx.OriginGuard(d.AllowedOrigin, "/api/internal/"))
	api.GET("/healthz", func(c *echo.Context) error {
		return c.JSON(http.StatusOK, map[string]string{"status": "ok"})
	})

	authHandler := auth.NewHandler(q, d.Exchanger, d.Verifier, d.Auth)
	authHandler.Register(api)

	private := api.Group("", authHandler.RequireUser)
	users.NewHandler(q).Register(private)

	api.RouteNotFound("/*", func(c *echo.Context) error { return echo.ErrNotFound })
	return e
}
