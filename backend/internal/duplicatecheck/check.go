package duplicatecheck

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/auth"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/domain"
	"jobjum/backend/internal/platform/httpx"
)

// SimilarityThreshold ของชื่อบริษัท เลือกจากชุดข้อมูลใน check_test.go [ข้อเสนอ]
const SimilarityThreshold = 0.4

// ผลเช็กตาม DESIGN.md › B5
const (
	OutcomeNotFound     = "not_found"     // ไม่พบในรายการที่ผู้ใช้บันทึกไว้
	OutcomeSamePosition = "same_position" // ลิงก์ประกาศเดียวกัน
	OutcomeSameCompany  = "same_company"  // บริษัทเดิม คนละตำแหน่ง
	OutcomeInterested   = "interested"    // บันทึกไว้แต่ยังไม่ยื่น
	OutcomeSimilar      = "similar"       // ชื่อคล้าย ต้องให้ผู้ใช้ยืนยัน
)

// MatchedApplication คือใบสมัครเดิมที่เกี่ยวข้อง
type MatchedApplication struct {
	ID          string    `json:"id"`
	CompanyName string    `json:"companyName"`
	Position    string    `json:"position"`
	JobType     string    `json:"jobType"`
	Status      string    `json:"status"`
	AppliedDate *string   `json:"appliedDate"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

// Company ที่ตรงกัน
type Company struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

// Candidate คือบริษัทที่ชื่อคล้ายกัน
type Candidate struct {
	CompanyID string  `json:"companyId"`
	Name      string  `json:"name"`
	Score     float32 `json:"score"`
}

// Input สรุปว่า server ตีความข้อความที่กรอกอย่างไร
type Input struct {
	IsURL         bool   `json:"isUrl"`
	NormalizedURL string `json:"normalizedUrl,omitempty"`
	Domain        string `json:"domain,omitempty"`
	SharedDomain  bool   `json:"sharedDomain"`
}

// Result ของการเช็ก
type Result struct {
	Outcome      string               `json:"outcome"`
	MatchedBy    *string              `json:"matchedBy"`
	Company      *Company             `json:"company"`
	Applications []MatchedApplication `json:"applications"`
	Candidates   []Candidate          `json:"candidates"`
	Input        Input                `json:"input"`
}

// Handler ของ /api/duplicate-check
type Handler struct{ q *dbgen.Queries }

// NewHandler สร้าง Handler
func NewHandler(q *dbgen.Queries) *Handler { return &Handler{q: q} }

// Register ผูก route ใต้ group ที่ต้องล็อกอินแล้ว
func (h *Handler) Register(g *echo.Group, mw ...echo.MiddlewareFunc) {
	g.POST("/duplicate-check", h.check, mw...)
}

type checkRequest struct {
	Query       string  `json:"query"`
	CompanyName *string `json:"companyName"`
}

func (h *Handler) check(c *echo.Context) error {
	var req checkRequest
	if err := httpx.DecodeJSON(c, &req); err != nil {
		return err
	}
	query := strings.TrimSpace(req.Query)
	if query == "" || utf8.RuneCountInString(query) > 2000 {
		return httpx.BadRequest("query is required (max 2000 characters)")
	}
	companyName := ""
	if req.CompanyName != nil {
		companyName = strings.TrimSpace(*req.CompanyName)
		if utf8.RuneCountInString(companyName) > 200 {
			return httpx.BadRequest("companyName is too long")
		}
	}
	res, err := Check(c.Request().Context(), h.q, auth.UserID(c), query, companyName)
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, res)
}

func matched(by string) *string { return &by }

// Check ทำการเช็กตามลำดับ URL → โดเมนบริษัท → ชื่อ โดยค้นเฉพาะข้อมูลของ userID
func Check(ctx context.Context, q *dbgen.Queries, userID pgtype.UUID, query, companyName string) (Result, error) {
	res := Result{Outcome: OutcomeNotFound, Applications: []MatchedApplication{}, Candidates: []Candidate{}}
	name := query
	if LooksLikeURL(query) {
		if n, err := NormalizeURL(query); err == nil {
			name = companyName
			res.Input = Input{IsURL: true, NormalizedURL: n.URL, Domain: n.Domain, SharedDomain: IsSharedDomain(n.Domain)}

			// 1. URL ตรงกันหลังตัด tracking parameter
			rows, err := q.ListApplicationsByURL(ctx, dbgen.ListApplicationsByURLParams{UserID: userID, NormalizedUrl: &n.URL})
			if err != nil {
				return res, err
			}
			if len(rows) > 0 {
				apps := make([]dbgen.GetApplicationRow, len(rows))
				for i, r := range rows {
					apps[i] = dbgen.GetApplicationRow(r)
				}
				return fill(res, OutcomeSamePosition, "url", apps), nil
			}

			// 2. โดเมนบริษัทตรงกัน (ไม่นับโดเมนกลาง)
			if !res.Input.SharedDomain {
				company, err := q.FindCompanyByDomain(ctx, dbgen.FindCompanyByDomainParams{UserID: userID, Domain: &n.Domain})
				if err != nil && !errors.Is(err, pgx.ErrNoRows) {
					return res, err
				}
				if err == nil {
					apps, err := companyApps(ctx, q, userID, company.ID)
					if err != nil {
						return res, err
					}
					if len(apps) > 0 {
						return fill(res, OutcomeSameCompany, "domain", apps), nil
					}
				}
			}
		}
	}
	if name == "" {
		return res, nil
	}

	// 3. ชื่อหรือชื่อเรียกอื่นตรงกันหลัง normalize
	normalized := NormalizeCompanyName(name)
	exact, err := q.FindCompaniesByExactName(ctx, dbgen.FindCompaniesByExactNameParams{UserID: userID, NormalizedName: normalized})
	if err != nil {
		return res, err
	}
	for _, company := range exact {
		apps, err := companyApps(ctx, q, userID, company.ID)
		if err != nil {
			return res, err
		}
		if len(apps) > 0 {
			return fill(res, OutcomeSameCompany, "name", apps), nil
		}
	}

	// 4. ชื่อคล้ายกัน ต้องให้ผู้ใช้ยืนยันก่อนนับว่าเป็นบริษัทเดียวกัน
	similar, err := q.FindSimilarCompanies(ctx, dbgen.FindSimilarCompaniesParams{UserID: userID, NormalizedName: normalized, Threshold: SimilarityThreshold})
	if err != nil {
		return res, err
	}
	for _, s := range similar {
		res.Candidates = append(res.Candidates, Candidate{CompanyID: httpx.UUIDString(s.ID), Name: s.Name, Score: s.Score})
	}
	if len(res.Candidates) > 0 {
		res.Outcome = OutcomeSimilar
		res.MatchedBy = matched("name")
	}
	return res, nil
}

func companyApps(ctx context.Context, q *dbgen.Queries, userID, companyID pgtype.UUID) ([]dbgen.GetApplicationRow, error) {
	rows, err := q.ListApplicationsByCompany(ctx, dbgen.ListApplicationsByCompanyParams{UserID: userID, CompanyID: companyID})
	if err != nil {
		return nil, err
	}
	out := make([]dbgen.GetApplicationRow, len(rows))
	for i, r := range rows {
		out[i] = dbgen.GetApplicationRow(r)
	}
	return out, nil
}

// fill ใส่รายการเดิม และเปลี่ยนเป็น "interested" ถ้าทุกรายการยังไม่ได้ยื่น
func fill(res Result, outcome, by string, apps []dbgen.GetApplicationRow) Result {
	anyApplied := false
	for _, a := range apps {
		if domain.CountsAsApplied(a.Status) {
			anyApplied = true
		}
		res.Applications = append(res.Applications, MatchedApplication{
			ID: httpx.UUIDString(a.ID), CompanyName: a.CompanyName, Position: a.Position, JobType: a.JobType,
			Status: a.Status, AppliedDate: domain.FormatDate(a.AppliedDate), UpdatedAt: a.UpdatedAt,
		})
	}
	if !anyApplied {
		outcome = OutcomeInterested
	}
	res.Outcome = outcome
	res.MatchedBy = matched(by)
	res.Company = &Company{ID: httpx.UUIDString(apps[0].CompanyID), Name: apps[0].CompanyName}
	return res
}
