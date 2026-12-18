package chat

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/auth"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/domain"
	"jobjum/backend/internal/platform/httpx"
)

const (
	maxMessageRunes = 2000
	maxHistoryItems = 12
)

// Config ของระบบแชทผู้ช่วย
type Config struct {
	// DailyLimit = 0 หมายถึงไม่จำกัด (ค่าเริ่มต้นตามที่เจ้าของโปรเจกต์เลือก; เปิดบังคับเพดานได้ผ่าน CHAT_DAILY_LIMIT)
	DailyLimit int
}

// UsageResponse คือข้อมูลสิทธิ์การใช้งานแชทวันนี้ของผู้ใช้
type UsageResponse struct {
	Configured bool `json:"configured"`
	UsedToday  int  `json:"usedToday"`
	DailyLimit *int `json:"dailyLimit"`
	Remaining  *int `json:"remaining"`
}

// ChatRequest คือ body ของ POST /api/chat
type ChatRequest struct {
	Message string           `json:"message"`
	History []HistoryMessage `json:"history,omitempty"`
	Images  []ImageInput     `json:"images,omitempty"`
}

// ChatResponse คือผลของ POST /api/chat
type ChatResponse struct {
	Reply           string            `json:"reply"`
	Source          string            `json:"source"`
	Links           []ApplicationLink `json:"links"`
	ProposedChanges []ProposedChange  `json:"proposedChanges"`
	Usage           UsageResponse     `json:"usage"`
}

// Handler ของ /api/chat และ /api/chat/usage
type Handler struct {
	q        *dbgen.Queries
	provider Provider
	engine   *Engine
	cfg      Config
	now      func() time.Time
}

// NewHandler สร้าง Handler
func NewHandler(q *dbgen.Queries, provider Provider, cfg Config, now func() time.Time) *Handler {
	if now == nil {
		now = time.Now
	}
	var eng *Engine
	if provider != nil {
		eng = NewEngine(provider, NewDBExecutor(q, now), now)
	}
	return &Handler{q: q, provider: provider, engine: eng, cfg: cfg, now: now}
}

// Register ผูก route ใต้ group ที่ต้องล็อกอินแล้ว
func (h *Handler) Register(g *echo.Group, mw ...echo.MiddlewareFunc) {
	g.GET("/chat/usage", h.usage)
	g.POST("/chat", h.post, mw...)
}

func (h *Handler) buildUsage(used int) UsageResponse {
	res := UsageResponse{
		Configured: h.provider != nil,
		UsedToday:  used,
	}
	if h.cfg.DailyLimit > 0 {
		limit := h.cfg.DailyLimit
		rem := limit - used
		if rem < 0 {
			rem = 0
		}
		res.DailyLimit = &limit
		res.Remaining = &rem
	}
	return res
}

func (h *Handler) usage(c *echo.Context) error {
	ctx := c.Request().Context()
	userID := auth.UserID(c)
	today := domain.BangkokToday(h.now())
	count, err := h.q.GetChatUsage(ctx, dbgen.GetChatUsageParams{UserID: userID, UsageDate: today})
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	return c.JSON(http.StatusOK, h.buildUsage(int(count)))
}

func (h *Handler) post(c *echo.Context) error {
	var req ChatRequest
	if err := httpx.DecodeJSONLimit(c, &req, MaxChatBodyBytes); err != nil {
		return err
	}
	images, err := ValidateImages(req.Images)
	if err != nil {
		return httpx.BadRequest(err.Error())
	}
	msg := strings.TrimSpace(req.Message)
	if (msg == "" && len(images) == 0) || utf8.RuneCountInString(msg) > maxMessageRunes {
		return httpx.BadRequest("message or at least one image is required (max 2000 characters)")
	}
	if len(req.History) > maxHistoryItems {
		req.History = req.History[len(req.History)-maxHistoryItems:]
	}
	for _, item := range req.History {
		if item.Role != "user" && item.Role != "assistant" {
			return httpx.BadRequest("history role must be user or assistant")
		}
		if utf8.RuneCountInString(item.Content) > maxMessageRunes*2 {
			return httpx.BadRequest("history content is too long")
		}
	}

	if h.engine == nil {
		return echo.NewHTTPError(http.StatusServiceUnavailable, "chat assistant is not configured")
	}

	ctx := c.Request().Context()
	userID := auth.UserID(c)
	today := domain.BangkokToday(h.now())

	// ตรวจและนับจำนวนคำถามต่อวันแบบ atomic ก่อนเรียกผู้ให้บริการ AI (DESIGN.md › B9, B10)
	var used int32
	if h.cfg.DailyLimit > 0 {
		used, err = h.q.IncrementChatUsageIfUnderLimit(ctx, dbgen.IncrementChatUsageIfUnderLimitParams{
			UserID:     userID,
			UsageDate:  today,
			DailyLimit: int32(h.cfg.DailyLimit),
		})
		if errors.Is(err, pgx.ErrNoRows) {
			return echo.NewHTTPError(http.StatusTooManyRequests, "daily chat limit reached")
		}
	} else {
		used, err = h.q.IncrementChatUsage(ctx, dbgen.IncrementChatUsageParams{
			UserID:    userID,
			UsageDate: today,
		})
	}
	if err != nil {
		return err
	}

	locale := "th"
	if u, uErr := h.q.GetUser(ctx, userID); uErr == nil && domain.IsLocale(u.Locale) {
		locale = u.Locale
	}

	out, err := h.engine.Run(ctx, userID, locale, msg, req.History, images...)
	if err != nil {
		if errors.Is(err, ErrVisionUnsupported) {
			return httpx.BadRequest("configured AI model does not support image analysis")
		}
		// ไม่ log เนื้อหาข้อความแชท (DESIGN.md › B10) — log เฉพาะสาเหตุจาก provider ที่ปลอดภัย
		slog.ErrorContext(ctx, "chat assistant error", "err", err)
		return echo.NewHTTPError(http.StatusBadGateway, "chat assistant failed")
	}

	return c.JSON(http.StatusOK, ChatResponse{
		Reply:           out.Reply,
		Source:          out.Source,
		Links:           out.Links,
		ProposedChanges: out.ProposedChanges,
		Usage:           h.buildUsage(int(used)),
	})
}
