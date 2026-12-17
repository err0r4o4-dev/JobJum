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
	"net/url"
	"strings"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/platform/httpx"
)

const (
	SessionCookieName = "jj_session"
	FlowCookieName    = "jj_oauth_state"
	userIDKey         = "auth.user_id"

	defaultShortSessionTTL = 24 * time.Hour
	defaultResetTokenTTL   = 30 * time.Minute
)

// Config ของ auth
type Config struct {
	BaseURL         string // origin ของ frontend เช่น http://localhost:5173
	CookieSecure    bool   // เปิดเฉพาะเมื่อรันบน HTTPS
	SessionTTL      time.Duration
	ShortSessionTTL time.Duration
	FlowTTL         time.Duration
	ResetTokenTTL   time.Duration
}

// ResetEmail คือข้อมูลสำหรับส่งลิงก์รีเซ็ตรหัสผ่าน
type ResetEmail struct {
	To       string
	Locale   string
	ResetURL string
}

// ResetMailer ส่งอีเมลรีเซ็ตรหัสผ่าน
type ResetMailer interface {
	SendPasswordReset(ctx context.Context, msg ResetEmail) error
}

// Exchanger แยกส่วนที่คุยกับ token endpoint ของ Google ออกมาเพื่อให้ test แทนได้
type Exchanger interface {
	AuthCodeURL(state, nonce, verifier string) string
	Exchange(ctx context.Context, code, verifier string) (rawIDToken string, err error)
}

// Handler ของ endpoint auth
type Handler struct {
	q           *dbgen.Queries
	ex          Exchanger
	verifier    *oidc.IDTokenVerifier
	cfg         Config
	resetMailer ResetMailer
}

// NewHandler สร้าง Handler
func NewHandler(q *dbgen.Queries, ex Exchanger, verifier *oidc.IDTokenVerifier, cfg Config) *Handler {
	return &Handler{q: q, ex: ex, verifier: verifier, cfg: cfg}
}

// SetResetMailer ตั้งค่าผู้ส่งอีเมลรีเซ็ตรหัสผ่าน
func (h *Handler) SetResetMailer(m ResetMailer) {
	h.resetMailer = m
}

// Register ผูก route ของ auth ใต้ group /api และใส่ loginMW (เช่น rate limit) ให้ route login
func (h *Handler) Register(g *echo.Group, loginMW ...echo.MiddlewareFunc) {
	g.GET("/auth/google/start", h.start, loginMW...)
	g.GET("/auth/google/callback", h.callback, loginMW...)
	g.POST("/auth/register", h.register, loginMW...)
	g.POST("/auth/login", h.loginWithPassword, loginMW...)
	g.POST("/auth/forgot-password", h.forgotPassword, loginMW...)
	g.POST("/auth/reset-password", h.resetPassword, loginMW...)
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
		if errors.Is(err, errEmailExists) {
			return c.Redirect(http.StatusFound, h.cfg.BaseURL+"/login?error=email_exists")
		}
		return c.Redirect(http.StatusFound, h.cfg.BaseURL+"/login?error=1")
	}
	if err := h.createSessionAndSetCookie(c, userID, true); err != nil {
		return err
	}
	return c.Redirect(http.StatusFound, h.cfg.BaseURL+"/app")
}

var (
	errStateMismatch   = errors.New("state mismatch")
	errFlowNotFound    = errors.New("oauth flow not found or expired")
	errNonceMismatch   = errors.New("nonce mismatch")
	errEmailUnverified = errors.New("email not verified")
	errEmailExists     = errors.New("email already registered")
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
	sub := tok.Subject
	user, err := h.q.UpsertUserByGoogleSub(ctx, dbgen.UpsertUserByGoogleSubParams{
		GoogleSub: &sub, Name: claims.Name, Email: strings.ToLower(strings.TrimSpace(claims.Email)), PictureUrl: claims.Picture,
	})
	if err != nil {
		if isUniqueViolation(err) {
			return pgtype.UUID{}, errEmailExists
		}
		return pgtype.UUID{}, err
	}
	return user.ID, nil
}

type authUserResponse struct {
	ID                        string   `json:"id"`
	Name                      string   `json:"name"`
	Email                     string   `json:"email"`
	PictureURL                string   `json:"pictureUrl"`
	DefaultJobTypes           []string `json:"defaultJobTypes"`
	Locale                    string   `json:"locale"`
	EmailNotificationsEnabled bool     `json:"emailNotificationsEnabled"`
	Onboarded                 bool     `json:"onboarded"`
}

func toAuthUser(u dbgen.User) authUserResponse {
	jt := u.DefaultJobTypes
	if jt == nil {
		jt = []string{}
	}
	return authUserResponse{
		ID:                        httpx.UUIDString(u.ID),
		Name:                      u.Name,
		Email:                     u.Email,
		PictureURL:                u.PictureUrl,
		DefaultJobTypes:           jt,
		Locale:                    u.Locale,
		EmailNotificationsEnabled: u.EmailNotificationsEnabled,
		Onboarded:                 u.Onboarded,
	}
}

type registerRequest struct {
	Name       string `json:"name"`
	Email      string `json:"email"`
	Password   string `json:"password"`
	RememberMe *bool  `json:"rememberMe"`
}

func (h *Handler) register(c *echo.Context) error {
	var req registerRequest
	if err := httpx.DecodeJSON(c, &req); err != nil {
		return err
	}
	email, ok := normalizeEmail(req.Email)
	if !ok {
		return httpx.BadRequest("invalid email")
	}
	if !validatePassword(req.Password) {
		return httpx.BadRequest("password must be 8-128 characters")
	}
	name := strings.TrimSpace(req.Name)
	if len([]rune(name)) > maxNameLength {
		return httpx.BadRequest("name is too long")
	}
	if name == "" {
		if at := strings.Index(email, "@"); at > 0 {
			name = email[:at]
		}
	}
	hash, err := HashPassword(req.Password)
	if err != nil {
		return err
	}
	u, err := h.q.CreateEmailUser(c.Request().Context(), dbgen.CreateEmailUserParams{
		Name:         name,
		Email:        email,
		PasswordHash: &hash,
	})
	if err != nil {
		if isUniqueViolation(err) {
			return echo.NewHTTPError(http.StatusConflict, "email already registered")
		}
		return err
	}
	remember := true
	if req.RememberMe != nil {
		remember = *req.RememberMe
	}
	if err := h.createSessionAndSetCookie(c, u.ID, remember); err != nil {
		return err
	}
	return c.JSON(http.StatusCreated, toAuthUser(u))
}

type loginRequest struct {
	Email      string `json:"email"`
	Password   string `json:"password"`
	RememberMe *bool  `json:"rememberMe"`
}

func (h *Handler) loginWithPassword(c *echo.Context) error {
	var req loginRequest
	if err := httpx.DecodeJSON(c, &req); err != nil {
		return err
	}
	email, ok := normalizeEmail(req.Email)
	if !ok || req.Password == "" || len(req.Password) > maxPasswordLength {
		VerifyPassword(req.Password, dummyPasswordHash)
		return echo.NewHTTPError(http.StatusUnauthorized, "invalid credentials")
	}
	u, err := h.q.GetUserByEmail(c.Request().Context(), email)
	if errors.Is(err, pgx.ErrNoRows) {
		VerifyPassword(req.Password, dummyPasswordHash)
		return echo.NewHTTPError(http.StatusUnauthorized, "invalid credentials")
	}
	if err != nil {
		return err
	}
	if u.PasswordHash == nil || *u.PasswordHash == "" {
		VerifyPassword(req.Password, dummyPasswordHash)
		return echo.NewHTTPError(http.StatusUnauthorized, "invalid credentials")
	}
	if !VerifyPassword(req.Password, *u.PasswordHash) {
		return echo.NewHTTPError(http.StatusUnauthorized, "invalid credentials")
	}
	remember := true
	if req.RememberMe != nil {
		remember = *req.RememberMe
	}
	if err := h.createSessionAndSetCookie(c, u.ID, remember); err != nil {
		return err
	}
	return c.JSON(http.StatusOK, toAuthUser(u))
}

type forgotPasswordRequest struct {
	Email string `json:"email"`
}

func (h *Handler) forgotPassword(c *echo.Context) error {
	var req forgotPasswordRequest
	if err := httpx.DecodeJSON(c, &req); err != nil {
		return err
	}
	email, ok := normalizeEmail(req.Email)
	if !ok {
		return httpx.BadRequest("invalid email")
	}
	ctx := c.Request().Context()
	_ = h.q.DeleteExpiredPasswordResetTokens(ctx)
	u, err := h.q.GetUserByEmail(ctx, email)
	if err == nil && u.PasswordHash != nil && *u.PasswordHash != "" && h.resetMailer != nil {
		token, err := randomToken()
		if err != nil {
			return err
		}
		ttl := h.cfg.ResetTokenTTL
		if ttl <= 0 {
			ttl = defaultResetTokenTTL
		}
		if err := h.q.DeletePasswordResetTokensByUserID(ctx, u.ID); err != nil {
			return err
		}
		if err := h.q.CreatePasswordResetToken(ctx, dbgen.CreatePasswordResetTokenParams{
			TokenHash: hashToken(token),
			UserID:    u.ID,
			ExpiresAt: time.Now().Add(ttl),
		}); err != nil {
			return err
		}
		resetURL := strings.TrimRight(h.cfg.BaseURL, "/") + "/login?mode=reset&token=" + url.QueryEscape(token)
		if err := h.resetMailer.SendPasswordReset(ctx, ResetEmail{
			To:       u.Email,
			Locale:   u.Locale,
			ResetURL: resetURL,
		}); err != nil {
			slog.WarnContext(ctx, "password reset email failed", "err", err)
		}
	}
	return c.JSON(http.StatusOK, map[string]bool{"ok": true})
}

type resetPasswordRequest struct {
	Token    string `json:"token"`
	Password string `json:"password"`
}

func (h *Handler) resetPassword(c *echo.Context) error {
	var req resetPasswordRequest
	if err := httpx.DecodeJSON(c, &req); err != nil {
		return err
	}
	token := strings.TrimSpace(req.Token)
	if token == "" {
		return httpx.BadRequest("invalid or expired reset token")
	}
	if !validatePassword(req.Password) {
		return httpx.BadRequest("password must be 8-128 characters")
	}
	ctx := c.Request().Context()
	row, err := h.q.TakePasswordResetToken(ctx, hashToken(token))
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && time.Now().After(row.ExpiresAt)) {
		return httpx.BadRequest("invalid or expired reset token")
	}
	if err != nil {
		return err
	}
	hash, err := HashPassword(req.Password)
	if err != nil {
		return err
	}
	if err := h.q.UpdateUserPassword(ctx, dbgen.UpdateUserPasswordParams{
		ID:           row.UserID,
		PasswordHash: &hash,
	}); err != nil {
		return err
	}
	if err := h.q.DeleteSessionsByUserID(ctx, row.UserID); err != nil {
		return err
	}
	return c.JSON(http.StatusOK, map[string]bool{"ok": true})
}

func (h *Handler) createSessionAndSetCookie(c *echo.Context, userID pgtype.UUID, rememberMe bool) error {
	token, err := randomToken()
	if err != nil {
		return err
	}
	ttl := h.cfg.SessionTTL
	if !rememberMe {
		ttl = h.cfg.ShortSessionTTL
		if ttl <= 0 {
			ttl = defaultShortSessionTTL
		}
	}
	expires := time.Now().Add(ttl)
	if err := h.q.CreateSession(c.Request().Context(), dbgen.CreateSessionParams{
		UserID: userID, TokenHash: hashToken(token), ExpiresAt: expires,
	}); err != nil {
		return err
	}
	cookie := &http.Cookie{
		Name:     SessionCookieName,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		Secure:   h.cfg.CookieSecure,
		SameSite: http.SameSiteLaxMode,
	}
	if rememberMe {
		cookie.Expires = expires
		cookie.MaxAge = int(ttl.Seconds())
	}
	c.SetCookie(cookie)
	return nil
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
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
