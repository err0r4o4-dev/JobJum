// Package companies จัดการบริษัทและชื่อเรียกอื่นของผู้ใช้แต่ละคน
package companies

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/auth"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/duplicatecheck"
	"jobjum/backend/internal/platform/httpx"
)

const (
	MaxNameLength        = 200
	MaxLogoBytes         = 128 * 1024
	maxLogoJSONBodyBytes = 256 * 1024
)

var allowedLogoMimes = map[string]bool{
	"image/png":  true,
	"image/jpeg": true,
	"image/webp": true,
}

func LogoURL(companyID pgtype.UUID, updatedAt *time.Time) *string {
	if updatedAt == nil {
		return nil
	}
	u := fmt.Sprintf("/api/companies/%s/logo?v=%d", httpx.UUIDString(companyID), updatedAt.UnixMilli())
	return &u
}

// ResolveInput ระบุบริษัทด้วย id หรือด้วยชื่อ (และโดเมนจากลิงก์ถ้ามี)
type ResolveInput struct {
	CompanyID *string
	Name      string
	Domain    string // โดเมนหลักที่ไม่ใช่โดเมนกลาง หรือว่าง
}

// Resolve หาบริษัทเดิมของผู้ใช้จาก id, โดเมน หรือชื่อที่ normalize แล้ว ถ้าไม่พบให้สร้างใหม่
func Resolve(ctx context.Context, q *dbgen.Queries, userID pgtype.UUID, in ResolveInput) (dbgen.Company, error) {
	if in.CompanyID != nil {
		id, err := httpx.ParseUUID(*in.CompanyID)
		if err != nil {
			return dbgen.Company{}, err
		}
		c, err := q.GetCompany(ctx, dbgen.GetCompanyParams{ID: id, UserID: userID})
		return c, httpx.NoRowsAs404(err)
	}
	name := strings.TrimSpace(in.Name)
	if name == "" || utf8.RuneCountInString(name) > MaxNameLength {
		return dbgen.Company{}, httpx.BadRequest("companyName is required (max 200 characters)")
	}
	if in.Domain != "" {
		if c, err := q.FindCompanyByDomain(ctx, dbgen.FindCompanyByDomainParams{UserID: userID, Domain: &in.Domain}); err == nil {
			return c, nil
		} else if err := httpx.NoRowsAs404(err); !errors.Is(err, echo.ErrNotFound) {
			return dbgen.Company{}, err
		}
	}
	normalized := duplicatecheck.NormalizeCompanyName(name)
	matches, err := q.FindCompaniesByExactName(ctx, dbgen.FindCompaniesByExactNameParams{UserID: userID, NormalizedName: normalized})
	if err != nil {
		return dbgen.Company{}, err
	}
	if len(matches) > 0 {
		c := matches[0]
		if in.Domain != "" && c.Domain == nil {
			if err := q.SetCompanyDomainIfEmpty(ctx, dbgen.SetCompanyDomainIfEmptyParams{ID: c.ID, UserID: userID, Domain: &in.Domain}); err != nil {
				return dbgen.Company{}, err
			}
		}
		return c, nil
	}
	var domain *string
	if in.Domain != "" {
		domain = &in.Domain
	}
	c, err := q.CreateCompany(ctx, dbgen.CreateCompanyParams{UserID: userID, Name: name, NormalizedName: normalized, Domain: domain})
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" && domain != nil {
		// มีบริษัทโดเมนนี้อยู่แล้ว (request พร้อมกัน)
		return q.FindCompanyByDomain(ctx, dbgen.FindCompanyByDomainParams{UserID: userID, Domain: domain})
	}
	return c, err
}

// DomainOf คืนโดเมนหลักของลิงก์ ถ้าเป็นโดเมนกลางหรือไม่ใช่ลิงก์ให้คืนค่าว่าง
func DomainOf(n duplicatecheck.NormalizedURL) string {
	if n.Domain == "" || duplicatecheck.IsSharedDomain(n.Domain) {
		return ""
	}
	return n.Domain
}

// Handler ของ /api/companies
type Handler struct{ q *dbgen.Queries }

// NewHandler สร้าง Handler
func NewHandler(q *dbgen.Queries) *Handler { return &Handler{q: q} }

// Register ผูก route ใต้ group ที่ต้องล็อกอินแล้ว
func (h *Handler) Register(g *echo.Group) {
	g.PATCH("/companies/:id", h.patch)
	g.GET("/companies/:id/logo", h.getLogo)
	g.PUT("/companies/:id/logo", h.putLogo)
	g.DELETE("/companies/:id/logo", h.deleteLogo)
	g.POST("/companies/:id/aliases", h.createAlias)
}

type companyResponse struct {
	ID      string  `json:"id"`
	Name    string  `json:"name"`
	Domain  *string `json:"domain"`
	LogoURL *string `json:"logoUrl"`
}

type uploadLogoRequest struct {
	MimeType   string `json:"mimeType"`
	DataBase64 string `json:"dataBase64"`
}

func toCompanyResponse(row dbgen.GetCompanySummaryRow) companyResponse {
	return companyResponse{
		ID:      httpx.UUIDString(row.ID),
		Name:    row.Name,
		Domain:  row.Domain,
		LogoURL: LogoURL(row.ID, row.LogoUpdatedAt),
	}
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
		if k != "domain" {
			return httpx.BadRequest(k + " cannot be changed here")
		}
	}
	ctx := c.Request().Context()
	userID := auth.UserID(c)

	if v, ok := raw["domain"]; ok {
		var domainInput *string
		if err := json.Unmarshal(v, &domainInput); err != nil {
			return httpx.BadRequest("domain is invalid")
		}
		var normalized *string
		if domainInput != nil {
			trimmed := strings.TrimSpace(*domainInput)
			if trimmed != "" {
				n, nErr := duplicatecheck.NormalizeURL(trimmed)
				if nErr != nil || n.Domain == "" {
					return httpx.BadRequest("domain must be a valid website or domain")
				}
				if duplicatecheck.IsSharedDomain(n.Domain) {
					return httpx.BadRequest("shared job board domains cannot be set as a company domain")
				}
				d := n.Domain
				normalized = &d
			}
		}
		_, err := h.q.UpdateCompanyDomain(ctx, dbgen.UpdateCompanyDomainParams{
			ID:     id,
			UserID: userID,
			Domain: normalized,
		})
		if err != nil {
			var pgErr *pgconn.PgError
			if errors.As(err, &pgErr) && pgErr.Code == "23505" {
				return echo.NewHTTPError(http.StatusConflict, "domain is already used by another company")
			}
			return httpx.NoRowsAs404(err)
		}
	}

	summary, err := h.q.GetCompanySummary(ctx, dbgen.GetCompanySummaryParams{ID: id, UserID: userID})
	if err != nil {
		return httpx.NoRowsAs404(err)
	}
	return c.JSON(http.StatusOK, toCompanyResponse(summary))
}

func (h *Handler) getLogo(c *echo.Context) error {
	id, err := httpx.ParseUUID(c.Param("id"))
	if err != nil {
		return err
	}
	row, err := h.q.GetCompanyLogo(c.Request().Context(), dbgen.GetCompanyLogoParams{
		CompanyID: id,
		UserID:    auth.UserID(c),
	})
	if err != nil {
		return httpx.NoRowsAs404(err)
	}
	c.Response().Header().Set("X-Content-Type-Options", "nosniff")
	c.Response().Header().Set("Cache-Control", "private, max-age=31536000, immutable")
	return c.Blob(http.StatusOK, row.MimeType, row.Data)
}

func (h *Handler) putLogo(c *echo.Context) error {
	id, err := httpx.ParseUUID(c.Param("id"))
	if err != nil {
		return err
	}
	var req uploadLogoRequest
	if err := httpx.DecodeJSONLimit(c, &req, maxLogoJSONBodyBytes); err != nil {
		return err
	}
	mime := strings.ToLower(strings.TrimSpace(req.MimeType))
	if !allowedLogoMimes[mime] {
		return echo.NewHTTPError(http.StatusUnsupportedMediaType, "only PNG, JPEG, and WebP images are supported")
	}
	b64 := strings.TrimSpace(req.DataBase64)
	if b64 == "" {
		return httpx.BadRequest("dataBase64 is required")
	}
	raw, err := base64.StdEncoding.DecodeString(b64)
	if err != nil {
		return httpx.BadRequest("invalid base64 image")
	}
	if len(raw) == 0 {
		return httpx.BadRequest("logo data is empty")
	}
	if len(raw) > MaxLogoBytes {
		return echo.ErrStatusRequestEntityTooLarge
	}
	detected := http.DetectContentType(raw)
	if !allowedLogoMimes[detected] || detected != mime {
		return echo.NewHTTPError(http.StatusUnsupportedMediaType, "only PNG, JPEG, and WebP images are supported")
	}
	ctx := c.Request().Context()
	userID := auth.UserID(c)
	if _, err := h.q.UpsertCompanyLogo(ctx, dbgen.UpsertCompanyLogoParams{
		CompanyID: id,
		UserID:    userID,
		MimeType:  detected,
		Data:      raw,
	}); err != nil {
		return httpx.NoRowsAs404(err)
	}
	summary, err := h.q.GetCompanySummary(ctx, dbgen.GetCompanySummaryParams{ID: id, UserID: userID})
	if err != nil {
		return httpx.NoRowsAs404(err)
	}
	return c.JSON(http.StatusOK, toCompanyResponse(summary))
}

func (h *Handler) deleteLogo(c *echo.Context) error {
	id, err := httpx.ParseUUID(c.Param("id"))
	if err != nil {
		return err
	}
	ctx := c.Request().Context()
	userID := auth.UserID(c)
	summary, err := h.q.GetCompanySummary(ctx, dbgen.GetCompanySummaryParams{ID: id, UserID: userID})
	if err != nil {
		return httpx.NoRowsAs404(err)
	}
	if err := h.q.DeleteCompanyLogo(ctx, dbgen.DeleteCompanyLogoParams{
		CompanyID: id,
		UserID:    userID,
	}); err != nil {
		return err
	}
	summary.LogoUpdatedAt = nil
	return c.JSON(http.StatusOK, toCompanyResponse(summary))
}

type aliasRequest struct {
	Alias string `json:"alias"`
}

type aliasResponse struct {
	ID        string `json:"id"`
	CompanyID string `json:"companyId"`
	Alias     string `json:"alias"`
}

// createAlias บันทึกชื่อเรียกอื่นหลังผู้ใช้ยืนยันว่าเป็นบริษัทเดียวกัน
func (h *Handler) createAlias(c *echo.Context) error {
	id, err := httpx.ParseUUID(c.Param("id"))
	if err != nil {
		return err
	}
	var req aliasRequest
	if err := httpx.DecodeJSON(c, &req); err != nil {
		return err
	}
	alias := strings.TrimSpace(req.Alias)
	if alias == "" || utf8.RuneCountInString(alias) > MaxNameLength {
		return httpx.BadRequest("alias is required (max 200 characters)")
	}
	a, err := h.q.CreateCompanyAlias(c.Request().Context(), dbgen.CreateCompanyAliasParams{
		CompanyID: id, UserID: auth.UserID(c), Alias: alias, NormalizedAlias: duplicatecheck.NormalizeCompanyName(alias),
	})
	if err != nil {
		return httpx.NoRowsAs404(err)
	}
	return c.JSON(http.StatusCreated, aliasResponse{ID: httpx.UUIDString(a.ID), CompanyID: httpx.UUIDString(a.CompanyID), Alias: a.Alias})
}
