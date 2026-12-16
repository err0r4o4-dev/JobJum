// Package users จัดการโปรไฟล์และการตั้งค่าของผู้ใช้ที่ล็อกอิน
package users

import (
	"net/http"

	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/auth"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/domain"
	"jobjum/backend/internal/platform/httpx"
)

// Me คือ response ของ /api/me
type Me struct {
	ID                        string   `json:"id"`
	Name                      string   `json:"name"`
	Email                     string   `json:"email"`
	PictureURL                string   `json:"pictureUrl"`
	DefaultJobTypes           []string `json:"defaultJobTypes"`
	Locale                    string   `json:"locale"`
	EmailNotificationsEnabled bool     `json:"emailNotificationsEnabled"`
	Onboarded                 bool     `json:"onboarded"`
}

// ToMe แปลงแถวในฐานข้อมูลเป็น response
func ToMe(u dbgen.User) Me {
	jt := u.DefaultJobTypes
	if jt == nil {
		jt = []string{}
	}
	return Me{
		ID: httpx.UUIDString(u.ID), Name: u.Name, Email: u.Email, PictureURL: u.PictureUrl,
		DefaultJobTypes: jt, Locale: u.Locale,
		EmailNotificationsEnabled: u.EmailNotificationsEnabled, Onboarded: u.Onboarded,
	}
}

type patchMeRequest struct {
	DefaultJobTypes           *[]string `json:"defaultJobTypes"`
	Locale                    *string   `json:"locale"`
	EmailNotificationsEnabled *bool     `json:"emailNotificationsEnabled"`
	Onboarded                 *bool     `json:"onboarded"`
}

// Handler ของ /api/me
type Handler struct{ q *dbgen.Queries }

// NewHandler สร้าง Handler
func NewHandler(q *dbgen.Queries) *Handler { return &Handler{q: q} }

// Register ผูก route ใต้ group ที่ต้องล็อกอินแล้ว
func (h *Handler) Register(g *echo.Group) {
	g.GET("/me", h.get)
	g.PATCH("/me", h.patch)
}

func (h *Handler) get(c *echo.Context) error {
	u, err := h.q.GetUser(c.Request().Context(), auth.UserID(c))
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, ToMe(u))
}

func (h *Handler) patch(c *echo.Context) error {
	var req patchMeRequest
	if err := httpx.DecodeJSON(c, &req); err != nil {
		return err
	}
	params := dbgen.UpdateUserSettingsParams{ID: auth.UserID(c)}
	if req.DefaultJobTypes != nil {
		if !domain.ValidJobTypeList(*req.DefaultJobTypes) {
			return httpx.BadRequest("defaultJobTypes is invalid")
		}
		params.DefaultJobTypes = *req.DefaultJobTypes
		if params.DefaultJobTypes == nil {
			params.DefaultJobTypes = []string{}
		}
	}
	if req.Locale != nil {
		if !domain.IsLocale(*req.Locale) {
			return httpx.BadRequest("locale is invalid")
		}
		params.Locale = req.Locale
	}
	params.EmailNotificationsEnabled = req.EmailNotificationsEnabled
	params.Onboarded = req.Onboarded
	u, err := h.q.UpdateUserSettings(c.Request().Context(), params)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, ToMe(u))
}
