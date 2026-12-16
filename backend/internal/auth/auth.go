// Package auth จัดการ Google OpenID Connect, session และ middleware ที่ใส่ user_id ลง context
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/dbgen"
)

const (
	SessionCookieName = "jj_session"
	FlowCookieName    = "jj_oauth_state"
	userIDKey         = "auth.user_id"
)

// Config ของ auth
type Config struct {
	BaseURL      string // origin ของ frontend เช่น http://localhost:5173
	CookieSecure bool   // เปิดเฉพาะเมื่อรันบน HTTPS
	SessionTTL   time.Duration
	FlowTTL      time.Duration
}

// Exchanger แยกส่วนที่คุยกับ token endpoint ของ Google ออกมาเพื่อให้ test แทนได้
type Exchanger interface {
	AuthCodeURL(state, nonce, verifier string) string
	Exchange(ctx context.Context, code, verifier string) (rawIDToken string, err error)
}

// Handler ของ endpoint auth
type Handler struct {
	q        *dbgen.Queries
	ex       Exchanger
	verifier *oidc.IDTokenVerifier
	cfg      Config
}

// NewHandler สร้าง Handler
func NewHandler(q *dbgen.Queries, ex Exchanger, verifier *oidc.IDTokenVerifier, cfg Config) *Handler {
	return &Handler{q: q, ex: ex, verifier: verifier, cfg: cfg}
}

// Register ผูก route ของ auth ใต้ group /api และใส่ loginMW (เช่น rate limit) ให้ route login
func (h *Handler) Register(g *echo.Group, loginMW ...echo.MiddlewareFunc) {
	g.GET("/auth/google/start", h.start, loginMW...)
	g.GET("/auth/google/callback", h.callback, loginMW...)
	g.POST("/auth/logout", h.logout)
}

func (h *Handler) start(c *echo.Context) error {
	ctx := c.Request().Context()
	state, err := randomToken()
	if err != nil {
		return err
	}
	nonce, err := randomToken()
	if err != nil {
		return err
	}
	verifier, err := randomToken()
	if err != nil {
		return err
	}
	_ = h.q.DeleteExpiredOAuthFlows(ctx)
	if err := h.q.CreateOAuthFlow(ctx, dbgen.CreateOAuthFlowParams{
		StateHash:    hashToken(state),
		Nonce:        nonce,
		CodeVerifier: verifier,
		ExpiresAt:    time.Now().Add(h.cfg.FlowTTL),
	}); err != nil {
		return err
	}
	// ผูก state กับ browser นี้ด้วย cookie เพื่อกัน login CSRF
	c.SetCookie(&http.Cookie{
		Name:     FlowCookieName,
		Value:    state,
		Path:     "/api/auth/google",
		MaxAge:   int(h.cfg.FlowTTL.Seconds()),
		HttpOnly: true,
		Secure:   h.cfg.CookieSecure,
		SameSite: http.SameSiteLaxMode,
	})
	return c.Redirect(http.StatusFound, h.ex.AuthCodeURL(state, nonce, verifier))
}

func (h *Handler) callback(c *echo.Context) error {
	ctx := c.Request().Context()
	h.clearCookie(c, FlowCookieName, "/api/auth/google")
	userID, err := h.completeLogin(c)
	if err != nil {
		slog.WarnContext(ctx, "login failed", "reason", err.Error())
		return c.Redirect(http.StatusFound, h.cfg.BaseURL+"/login?error=1")
	}
	token, err := randomToken()
	if err != nil {
		return err
	}
	expires := time.Now().Add(h.cfg.SessionTTL)
	if err := h.q.CreateSession(ctx, dbgen.CreateSessionParams{
		UserID: userID, TokenHash: hashToken(token), ExpiresAt: expires,
	}); err != nil {
		return err
	}
	c.SetCookie(&http.Cookie{
		Name:     SessionCookieName,
		Value:    token,
		Path:     "/",
		Expires:  expires,
		MaxAge:   int(h.cfg.SessionTTL.Seconds()),
		HttpOnly: true,
		Secure:   h.cfg.CookieSecure,
		SameSite: http.SameSiteLaxMode,
	})
	return c.Redirect(http.StatusFound, h.cfg.BaseURL+"/app")
}

var (
	errStateMismatch   = errors.New("state mismatch")
	errFlowNotFound    = errors.New("oauth flow not found or expired")
	errNonceMismatch   = errors.New("nonce mismatch")
	errEmailUnverified = errors.New("email not verified")
)

type idClaims struct {
	Sub           string `json:"sub"`
	Email         string `json:"email"`
	EmailVerified bool   `json:"email_verified"`
	Name          string `json:"name"`
	Picture       string `json:"picture"`
	Nonce         string `json:"nonce"`
}

func (h *Handler) completeLogin(c *echo.Context) (pgtype.UUID, error) {
	ctx := c.Request().Context()
	state := c.QueryParam("state")
	code := c.QueryParam("code")
	cookie, err := c.Cookie(FlowCookieName)
	if err != nil || state == "" || code == "" ||
		subtle.ConstantTimeCompare([]byte(cookie.Value), []byte(state)) != 1 {
		return pgtype.UUID{}, errStateMismatch
	}
	flow, err := h.q.TakeOAuthFlow(ctx, hashToken(state))
	if err != nil || time.Now().After(flow.ExpiresAt) {
		return pgtype.UUID{}, errFlowNotFound
	}
	raw, err := h.ex.Exchange(ctx, code, flow.CodeVerifier)
	if err != nil {
		return pgtype.UUID{}, err
	}
	// ตรวจ signature, issuer, audience และ expiry
	tok, err := h.verifier.Verify(ctx, raw)
	if err != nil {
		return pgtype.UUID{}, err
	}
	var claims idClaims
	if err := tok.Claims(&claims); err != nil {
		return pgtype.UUID{}, err
	}
	if subtle.ConstantTimeCompare([]byte(claims.Nonce), []byte(flow.Nonce)) != 1 {
		return pgtype.UUID{}, errNonceMismatch
	}
	if !claims.EmailVerified || claims.Email == "" {
		return pgtype.UUID{}, errEmailUnverified
	}
	user, err := h.q.UpsertUserByGoogleSub(ctx, dbgen.UpsertUserByGoogleSubParams{
		GoogleSub: tok.Subject, Name: claims.Name, Email: claims.Email, PictureUrl: claims.Picture,
	})
	if err != nil {
		return pgtype.UUID{}, err
	}
	return user.ID, nil
}

func (h *Handler) logout(c *echo.Context) error {
	if cookie, err := c.Cookie(SessionCookieName); err == nil && cookie.Value != "" {
		if err := h.q.DeleteSession(c.Request().Context(), hashToken(cookie.Value)); err != nil {
			return err
		}
	}
	h.clearCookie(c, SessionCookieName, "/")
	return c.NoContent(http.StatusNoContent)
}

// RequireUser ตอบ 401 ถ้าไม่มี session ที่ใช้ได้ และใส่ user_id ลง context ถ้ามี
func (h *Handler) RequireUser(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c *echo.Context) error {
		cookie, err := c.Cookie(SessionCookieName)
		if err != nil || cookie.Value == "" {
			return echo.ErrUnauthorized
		}
		userID, err := h.q.GetSessionUserID(c.Request().Context(), hashToken(cookie.Value))
		if errors.Is(err, pgx.ErrNoRows) {
			return echo.ErrUnauthorized
		}
		if err != nil {
			return err
		}
		c.Set(userIDKey, userID)
		return next(c)
	}
}

// UserID คืน user_id จาก session ของ request นี้ ใช้หลัง RequireUser เท่านั้น
func UserID(c *echo.Context) pgtype.UUID {
	id, _ := c.Get(userIDKey).(pgtype.UUID)
	return id
}

func (h *Handler) clearCookie(c *echo.Context, name, path string) {
	c.SetCookie(&http.Cookie{
		Name: name, Value: "", Path: path, MaxAge: -1,
		HttpOnly: true, Secure: h.cfg.CookieSecure, SameSite: http.SameSiteLaxMode,
	})
}

func randomToken() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

func hashToken(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}
