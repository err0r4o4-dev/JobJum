// Package interviews จัดการนัดสัมภาษณ์ของแต่ละใบสมัคร (DESIGN.md › B4, B7)
package interviews

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/auth"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/platform/httpx"
)

// Interview คือนัดสัมภาษณ์ใน response ของ API
type Interview struct {
	ID             string    `json:"id"`
	ApplicationID  string    `json:"applicationId"`
	Round          string    `json:"round"`
	StartsAt       time.Time `json:"startsAt"`
	LocationOrLink string    `json:"locationOrLink"`
	CreatedAt      time.Time `json:"createdAt"`
	UpdatedAt      time.Time `json:"updatedAt"`
}

// FromRow แปลงแถวจากฐานข้อมูลเป็น Interview
func FromRow(r dbgen.Interview) Interview {
	return Interview{
		ID:             httpx.UUIDString(r.ID),
		ApplicationID:  httpx.UUIDString(r.ApplicationID),
		Round:          r.Round,
		StartsAt:       r.StartsAt.UTC(),
		LocationOrLink: r.LocationOrLink,
		CreatedAt:      r.CreatedAt,
		UpdatedAt:      r.UpdatedAt,
	}
}

// Handler ของ /api/applications/:id/interviews และ /api/interviews/:id
type Handler struct{ q *dbgen.Queries }

// NewHandler สร้าง Handler
func NewHandler(q *dbgen.Queries) *Handler { return &Handler{q: q} }

// Register ผูก route ใต้ group ที่ต้องล็อกอินแล้ว
func (h *Handler) Register(g *echo.Group) {
	g.GET("/applications/:id/interviews", h.list)
	g.POST("/applications/:id/interviews", h.create)
	g.PATCH("/interviews/:id", h.patch)
	g.DELETE("/interviews/:id", h.remove)
}

func (h *Handler) list(c *echo.Context) error {
	appID, err := httpx.ParseUUID(c.Param("id"))
	if err != nil {
		return err
	}
	ctx := c.Request().Context()
	userID := auth.UserID(c)
	// ตรวจว่าใบสมัครเป็นของผู้ใช้นี้จริง ถ้าไม่ใช่คืน 404
	if _, err := h.q.GetApplication(ctx, dbgen.GetApplicationParams{ID: appID, UserID: userID}); err != nil {
		return httpx.NoRowsAs404(err)
	}
	rows, err := h.q.ListInterviewsByApplication(ctx, dbgen.ListInterviewsByApplicationParams{
		ApplicationID: appID,
		UserID:        userID,
	})
	if err != nil {
		return err
	}
	items := make([]Interview, 0, len(rows))
	for _, r := range rows {
		items = append(items, FromRow(r))
	}
	return c.JSON(http.StatusOK, map[string]any{"items": items})
}

type createRequest struct {
	Round          string `json:"round"`
	StartsAt       string `json:"startsAt"`
	LocationOrLink string `json:"locationOrLink"`
}

func (h *Handler) create(c *echo.Context) error {
	appID, err := httpx.ParseUUID(c.Param("id"))
	if err != nil {
		return err
	}
	var req createRequest
	if err := httpx.DecodeJSON(c, &req); err != nil {
		return err
	}
	round := strings.TrimSpace(req.Round)
	if round == "" || utf8.RuneCountInString(round) > 100 {
		return httpx.BadRequest("round is required (max 100 characters)")
	}
	startsAt, err := time.Parse(time.RFC3339, strings.TrimSpace(req.StartsAt))
	if err != nil {
		return httpx.BadRequest("startsAt must be RFC3339 timestamp")
	}
	loc := strings.TrimSpace(req.LocationOrLink)
	if utf8.RuneCountInString(loc) > 1000 {
		return httpx.BadRequest("locationOrLink is too long")
	}
	row, err := h.q.CreateInterview(c.Request().Context(), dbgen.CreateInterviewParams{
		ID:             appID,
		UserID:         auth.UserID(c),
		Round:          round,
		StartsAt:       startsAt.UTC(),
		LocationOrLink: loc,
	})
	if err != nil {
		return httpx.NoRowsAs404(err)
	}
	return c.JSON(http.StatusCreated, FromRow(row))
}

func (h *Handler) patch(c *echo.Context) error {
	id, err := httpx.ParseUUID(c.Param("id"))
	if err != nil {
		return err
	}
	var raw map[string]json.RawMessage
	if err := httpx.DecodeJSON(c, &raw); err != nil {
		return err
	}
	for k := range raw {
		if k != "round" && k != "startsAt" && k != "locationOrLink" {
			return httpx.BadRequest(k + " cannot be changed here")
		}
	}
	ctx := c.Request().Context()
	userID := auth.UserID(c)
	cur, err := h.q.GetInterview(ctx, dbgen.GetInterviewParams{ID: id, UserID: userID})
	if err != nil {
		return httpx.NoRowsAs404(err)
	}
	round := cur.Round
	startsAt := cur.StartsAt
	loc := cur.LocationOrLink

	if v, ok := raw["round"]; ok {
		var s string
		if err := json.Unmarshal(v, &s); err != nil {
			return httpx.BadRequest("round is invalid")
		}
		round = strings.TrimSpace(s)
		if round == "" || utf8.RuneCountInString(round) > 100 {
			return httpx.BadRequest("round is required (max 100 characters)")
		}
	}
	if v, ok := raw["startsAt"]; ok {
		var s string
		if err := json.Unmarshal(v, &s); err != nil {
			return httpx.BadRequest("startsAt is invalid")
		}
		parsed, err := time.Parse(time.RFC3339, strings.TrimSpace(s))
		if err != nil {
			return httpx.BadRequest("startsAt must be RFC3339 timestamp")
		}
		startsAt = parsed.UTC()
	}
	if v, ok := raw["locationOrLink"]; ok {
		var s string
		if err := json.Unmarshal(v, &s); err != nil {
			return httpx.BadRequest("locationOrLink is invalid")
		}
		loc = strings.TrimSpace(s)
		if utf8.RuneCountInString(loc) > 1000 {
			return httpx.BadRequest("locationOrLink is too long")
		}
	}

	updated, err := h.q.UpdateInterview(ctx, dbgen.UpdateInterviewParams{
		ID:             id,
		UserID:         userID,
		Round:          round,
		StartsAt:       startsAt.UTC(),
		LocationOrLink: loc,
	})
	if err != nil {
		return httpx.NoRowsAs404(err)
	}
	return c.JSON(http.StatusOK, FromRow(updated))
}

func (h *Handler) remove(c *echo.Context) error {
	id, err := httpx.ParseUUID(c.Param("id"))
	if err != nil {
		return err
	}
	n, err := h.q.DeleteInterview(c.Request().Context(), dbgen.DeleteInterviewParams{
		ID:     id,
		UserID: auth.UserID(c),
	})
	if err != nil {
		return err
	}
	if n == 0 {
		return echo.ErrNotFound
	}
	return c.NoContent(http.StatusNoContent)
}
