// Package checklist จัดการรายการ Checklist ของแต่ละใบสมัครตาม job_type (DESIGN.md › A7)
package checklist

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/auth"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/platform/httpx"
)

// Item คือรายการ Checklist ใน response ของ API
type Item struct {
	ID            string    `json:"id"`
	ApplicationID string    `json:"applicationId"`
	Label         string    `json:"label"`
	IsDone        bool      `json:"isDone"`
	Position      int32     `json:"position"`
	CreatedAt     time.Time `json:"createdAt"`
}

// FromRow แปลงแถวจากฐานข้อมูลเป็น Item
func FromRow(r dbgen.ChecklistItem) Item {
	return Item{
		ID:            httpx.UUIDString(r.ID),
		ApplicationID: httpx.UUIDString(r.ApplicationID),
		Label:         r.Label,
		IsDone:        r.IsDone,
		Position:      r.Position,
		CreatedAt:     r.CreatedAt,
	}
}

// TemplatesForJobType คืนรายการ Checklist เริ่มต้น (รายการกลาง + รายการตาม job_type ตาม DESIGN.md › A5, A7)
func TemplatesForJobType(jobType, locale string) []string {
	if locale == "en" {
		base := []string{"Research company and role"}
		switch jobType {
		case "internship":
			return append(base, "University letter", "Acceptance form", "Notify advisor")
		case "full_time":
			return append(base, "Review offer", "Agree on start date", "Give notice at current job (if any)")
		case "part_time", "contract":
			return append(base, "Working hours", "Pay rate", "Contract length")
		default:
			return base
		}
	}
	base := []string{"เตรียมข้อมูลบริษัทและตำแหน่ง"}
	switch jobType {
	case "internship":
		// ลำดับของหนังสือจากมหาวิทยาลัยไม่ผูกกับลำดับการยื่น (PLANS.md › Decisions OQ4)
		return append(base, "หนังสือจากมหาวิทยาลัย", "แบบตอบรับ", "แจ้งอาจารย์")
	case "full_time":
		return append(base, "ตรวจข้อเสนอ", "ตกลงวันเริ่มงาน", "แจ้งลาออกที่เดิม (ถ้ามี)")
	case "part_time", "contract":
		return append(base, "เวลาทำงาน", "ค่าจ้าง", "ระยะสัญญา")
	default:
		return base
	}
}

// Seed สร้างรายการ Checklist เริ่มต้นเมื่อสร้างใบสมัครใหม่
func Seed(ctx context.Context, q *dbgen.Queries, applicationID pgtype.UUID, jobType, locale string) error {
	for idx, label := range TemplatesForJobType(jobType, locale) {
		if _, err := q.CreateChecklistItemWithPosition(ctx, dbgen.CreateChecklistItemWithPositionParams{
			ApplicationID: applicationID,
			Label:         label,
			Position:      int32(idx),
		}); err != nil {
			return err
		}
	}
	return nil
}

// Handler ของ /api/applications/:id/checklist-items และ /api/checklist-items/:id
type Handler struct{ q *dbgen.Queries }

// NewHandler สร้าง Handler
func NewHandler(q *dbgen.Queries) *Handler { return &Handler{q: q} }

// Register ผูก route ใต้ group ที่ต้องล็อกอินแล้ว
func (h *Handler) Register(g *echo.Group) {
	g.POST("/applications/:id/checklist-items", h.create)
	g.PATCH("/checklist-items/:id", h.patch)
	g.DELETE("/checklist-items/:id", h.remove)
}

type createRequest struct {
	Label string `json:"label"`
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
	label := strings.TrimSpace(req.Label)
	if label == "" || utf8.RuneCountInString(label) > 200 {
		return httpx.BadRequest("label is required (max 200 characters)")
	}
	row, err := h.q.CreateChecklistItem(c.Request().Context(), dbgen.CreateChecklistItemParams{
		ID:     appID,
		UserID: auth.UserID(c),
		Label:  label,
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
		if k != "label" && k != "isDone" {
			return httpx.BadRequest(k + " cannot be changed here")
		}
	}
	ctx := c.Request().Context()
	userID := auth.UserID(c)
	cur, err := h.q.GetChecklistItem(ctx, dbgen.GetChecklistItemParams{ID: id, UserID: userID})
	if err != nil {
		return httpx.NoRowsAs404(err)
	}
	label := cur.Label
	isDone := cur.IsDone
	if v, ok := raw["label"]; ok {
		var s string
		if err := json.Unmarshal(v, &s); err != nil {
			return httpx.BadRequest("label is invalid")
		}
		label = strings.TrimSpace(s)
		if label == "" || utf8.RuneCountInString(label) > 200 {
			return httpx.BadRequest("label is required (max 200 characters)")
		}
	}
	if v, ok := raw["isDone"]; ok {
		if err := json.Unmarshal(v, &isDone); err != nil {
			return httpx.BadRequest("isDone is invalid")
		}
	}
	updated, err := h.q.UpdateChecklistItem(ctx, dbgen.UpdateChecklistItemParams{
		ID:     id,
		UserID: userID,
		Label:  label,
		IsDone: isDone,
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
	n, err := h.q.DeleteChecklistItem(c.Request().Context(), dbgen.DeleteChecklistItemParams{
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
