// Package today รวมข้อมูลหน้า "/app" (วันนี้ต้องทำอะไร) โดยคำนวณ "วันนี้" ตามเขต Asia/Bangkok
package today

import (
	"net/http"
	"time"

	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/applications"
	"jobjum/backend/internal/auth"
	"jobjum/backend/internal/companies"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/domain"
	"jobjum/backend/internal/platform/httpx"
)

// DeadlineLookaheadDays คือจำนวนวันล่วงหน้าสำหรับส่วน "ใกล้ถึงกำหนด" (DESIGN.md › A5) [ข้อเสนอ]
const DeadlineLookaheadDays = 7

// FollowUpItem คือใบสมัครที่ถึงวันติดตามผลวันนี้
type FollowUpItem struct {
	ApplicationID  string  `json:"applicationId"`
	CompanyName    string  `json:"companyName"`
	CompanyDomain  *string `json:"companyDomain"`
	CompanyLogoURL *string `json:"companyLogoUrl"`
	Position       string  `json:"position"`
	Status         string  `json:"status"`
	FollowUpDate   string  `json:"followUpDate"`
}

// InterviewItem คือนัดสัมภาษณ์วันนี้หรือพรุ่งนี้
type InterviewItem struct {
	ID             string    `json:"id"`
	ApplicationID  string    `json:"applicationId"`
	CompanyName    string    `json:"companyName"`
	CompanyDomain  *string   `json:"companyDomain"`
	CompanyLogoURL *string   `json:"companyLogoUrl"`
	Position       string    `json:"position"`
	Round          string    `json:"round"`
	StartsAt       time.Time `json:"startsAt"`
	LocationOrLink string    `json:"locationOrLink"`
	IsToday        bool      `json:"isToday"`
}

// ChecklistTaskItem คือรายการ Checklist ที่ยังไม่เสร็จของใบสมัครที่ยังไม่จบ
type ChecklistTaskItem struct {
	ID             string  `json:"id"`
	ApplicationID  string  `json:"applicationId"`
	CompanyName    string  `json:"companyName"`
	CompanyDomain  *string `json:"companyDomain"`
	CompanyLogoURL *string `json:"companyLogoUrl"`
	Position       string  `json:"position"`
	Label          string  `json:"label"`
	IsDone         bool    `json:"isDone"`
}

// DeadlineItem คือใบสมัครสถานะ interested ที่ใกล้ปิดรับภายใน 7 วัน
type DeadlineItem struct {
	ApplicationID  string  `json:"applicationId"`
	CompanyName    string  `json:"companyName"`
	CompanyDomain  *string `json:"companyDomain"`
	CompanyLogoURL *string `json:"companyLogoUrl"`
	Position       string  `json:"position"`
	DeadlineDate   string  `json:"deadlineDate"`
}

// SilentItem คือใบสมัครสถานะ waiting ที่เลยวันติดตามผลแล้ว ("ยังเงียบ")
type SilentItem struct {
	ApplicationID  string  `json:"applicationId"`
	CompanyName    string  `json:"companyName"`
	CompanyDomain  *string `json:"companyDomain"`
	CompanyLogoURL *string `json:"companyLogoUrl"`
	Position       string  `json:"position"`
	AppliedDate    *string `json:"appliedDate"`
	FollowUpDate   string  `json:"followUpDate"`
}

// Response ของ GET /api/today
type Response struct {
	Today              string                     `json:"today"`
	Counts             map[string]int             `json:"counts"`
	Total              int                        `json:"total"`
	AppliedTotal       int                        `json:"appliedTotal"`
	FollowUpsDue       []FollowUpItem             `json:"followUpsDue"`
	UpcomingInterviews []InterviewItem            `json:"upcomingInterviews"`
	PendingChecklist   []ChecklistTaskItem        `json:"pendingChecklist"`
	UpcomingDeadlines  []DeadlineItem             `json:"upcomingDeadlines"`
	SilentApplications []SilentItem               `json:"silentApplications"`
	RecentApplications []applications.Application `json:"recentApplications"`
}

// Handler ของ GET /api/today
type Handler struct {
	q   *dbgen.Queries
	now func() time.Time
}

// NewHandler สร้าง Handler
func NewHandler(q *dbgen.Queries, now func() time.Time) *Handler {
	return &Handler{q: q, now: now}
}

// Register ผูก route ใต้ group ที่ต้องล็อกอินแล้ว
func (h *Handler) Register(g *echo.Group) {
	g.GET("/today", h.get)
}

func (h *Handler) get(c *echo.Context) error {
	ctx := c.Request().Context()
	userID := auth.UserID(c)
	today := domain.BangkokToday(h.now())
	tomorrow := today.AddDate(0, 0, 1)
	deadlineUntil := today.AddDate(0, 0, DeadlineLookaheadDays)
	todayStr := today.Format(domain.DateLayout)

	countRows, err := h.q.CountApplicationsByStatus(ctx, userID)
	if err != nil {
		return err
	}
	counts := make(map[string]int, len(domain.Statuses))
	for _, s := range domain.Statuses {
		counts[s] = 0
	}
	total, appliedTotal := 0, 0
	for _, r := range countRows {
		n := int(r.Total)
		counts[r.Status] = n
		total += n
		if domain.CountsAsApplied(r.Status) {
			appliedTotal += n
		}
	}

	followRows, err := h.q.ListFollowUpsDueToday(ctx, dbgen.ListFollowUpsDueTodayParams{UserID: userID, Today: today})
	if err != nil {
		return err
	}
	followUps := make([]FollowUpItem, 0, len(followRows))
	for _, r := range followRows {
		followUps = append(followUps, FollowUpItem{
			ApplicationID:  httpx.UUIDString(r.ID),
			CompanyName:    r.CompanyName,
			CompanyDomain:  r.CompanyDomain,
			CompanyLogoURL: companies.LogoURL(r.CompanyID, r.CompanyLogoUpdatedAt),
			Position:       r.Position,
			Status:         r.Status,
			FollowUpDate:   r.FollowUpDate.Format(domain.DateLayout),
		})
	}

	ivRows, err := h.q.ListInterviewsInRange(ctx, dbgen.ListInterviewsInRangeParams{
		UserID:   userID,
		FromDate: today,
		ToDate:   tomorrow,
	})
	if err != nil {
		return err
	}
	ivs := make([]InterviewItem, 0, len(ivRows))
	for _, r := range ivRows {
		ivDate := domain.BangkokToday(r.StartsAt).Format(domain.DateLayout)
		ivs = append(ivs, InterviewItem{
			ID:             httpx.UUIDString(r.ID),
			ApplicationID:  httpx.UUIDString(r.ApplicationID),
			CompanyName:    r.CompanyName,
			CompanyDomain:  r.CompanyDomain,
			CompanyLogoURL: companies.LogoURL(r.CompanyID, r.CompanyLogoUpdatedAt),
			Position:       r.Position,
			Round:          r.Round,
			StartsAt:       r.StartsAt.UTC(),
			LocationOrLink: r.LocationOrLink,
			IsToday:        ivDate == todayStr,
		})
	}

	clRows, err := h.q.ListPendingChecklistForActiveApps(ctx, userID)
	if err != nil {
		return err
	}
	clItems := make([]ChecklistTaskItem, 0, len(clRows))
	for _, r := range clRows {
		clItems = append(clItems, ChecklistTaskItem{
			ID:             httpx.UUIDString(r.ID),
			ApplicationID:  httpx.UUIDString(r.ApplicationID),
			CompanyName:    r.CompanyName,
			CompanyDomain:  r.CompanyDomain,
			CompanyLogoURL: companies.LogoURL(r.CompanyID, r.CompanyLogoUpdatedAt),
			Position:       r.AppPosition,
			Label:          r.Label,
			IsDone:         r.IsDone,
		})
	}

	dlRows, err := h.q.ListUpcomingDeadlines(ctx, dbgen.ListUpcomingDeadlinesParams{
		UserID:    userID,
		Today:     today,
		UntilDate: deadlineUntil,
	})
	if err != nil {
		return err
	}
	deadlines := make([]DeadlineItem, 0, len(dlRows))
	for _, r := range dlRows {
		deadlines = append(deadlines, DeadlineItem{
			ApplicationID:  httpx.UUIDString(r.ID),
			CompanyName:    r.CompanyName,
			CompanyDomain:  r.CompanyDomain,
			CompanyLogoURL: companies.LogoURL(r.CompanyID, r.CompanyLogoUpdatedAt),
			Position:       r.Position,
			DeadlineDate:   r.DeadlineDate.Format(domain.DateLayout),
		})
	}

	silentRows, err := h.q.ListSilentApplications(ctx, dbgen.ListSilentApplicationsParams{UserID: userID, Today: today})
	if err != nil {
		return err
	}
	silent := make([]SilentItem, 0, len(silentRows))
	for _, r := range silentRows {
		silent = append(silent, SilentItem{
			ApplicationID:  httpx.UUIDString(r.ID),
			CompanyName:    r.CompanyName,
			CompanyDomain:  r.CompanyDomain,
			CompanyLogoURL: companies.LogoURL(r.CompanyID, r.CompanyLogoUpdatedAt),
			Position:       r.Position,
			AppliedDate:    domain.FormatDate(r.AppliedDate),
			FollowUpDate:   r.FollowUpDate.Format(domain.DateLayout),
		})
	}

	recentRows, err := h.q.ListRecentApplications(ctx, userID)
	if err != nil {
		return err
	}
	recent := make([]applications.Application, 0, len(recentRows))
	for _, r := range recentRows {
		recent = append(recent, applications.FromRow(dbgen.GetApplicationRow{
			ID: r.ID, UserID: r.UserID, CompanyID: r.CompanyID, Position: r.Position, JobType: r.JobType,
			Url: r.Url, NormalizedUrl: r.NormalizedUrl, Channel: r.Channel, Location: r.Location,
			SalaryMin: r.SalaryMin, SalaryMax: r.SalaryMax, Status: r.Status,
			DeadlineDate: r.DeadlineDate, AppliedDate: r.AppliedDate, FollowUpDate: r.FollowUpDate,
			Notes: r.Notes, StatusUpdatedAt: r.StatusUpdatedAt, CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt,
			CompanyName: r.CompanyName, CompanyDomain: r.CompanyDomain, CompanyLogoUpdatedAt: r.CompanyLogoUpdatedAt,
		}, today))
	}

	return c.JSON(http.StatusOK, Response{
		Today:              todayStr,
		Counts:             counts,
		Total:              total,
		AppliedTotal:       appliedTotal,
		FollowUpsDue:       followUps,
		UpcomingInterviews: ivs,
		PendingChecklist:   clItems,
		UpcomingDeadlines:  deadlines,
		SilentApplications: silent,
		RecentApplications: recent,
	})
}
