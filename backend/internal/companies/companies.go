// Package companies จัดการบริษัทและชื่อเรียกอื่นของผู้ใช้แต่ละคน
package companies

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/auth"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/duplicatecheck"
	"jobjum/backend/internal/platform/httpx"
)

// MaxNameLength ของชื่อบริษัทและชื่อเรียกอื่น
const MaxNameLength = 200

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
	g.POST("/companies/:id/aliases", h.createAlias)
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
