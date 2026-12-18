// Package calendar รวมเหตุการณ์สำหรับหน้าปฏิทิน (วันปิดรับ วันติดตามผล วันสัมภาษณ์)
package calendar

import (
	"net/http"
	"sort"
	"time"

	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/auth"
	"jobjum/backend/internal/companies"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/domain"
	"jobjum/backend/internal/platform/httpx"
)

// ประเภทเหตุการณ์บนปฏิทิน (DESIGN.md › A5)
const (
	KindDeadline  = "deadline"
	KindFollowUp  = "follow_up"
	KindInterview = "interview"
)

// Event คือเหตุการณ์หนึ่งรายการบนปฏิทิน
type Event struct {
	ID             string     `json:"id"`
	Kind           string     `json:"kind"`
	Date           string     `json:"date"`
	StartsAt       *time.Time `json:"startsAt"`
	ApplicationID  string     `json:"applicationId"`
	CompanyName    string     `json:"companyName"`
	CompanyDomain  *string    `json:"companyDomain"`
	CompanyLogoURL *string    `json:"companyLogoUrl"`
	Position       string     `json:"position"`
	Status         string     `json:"status"`
	Round          *string    `json:"round"`
	LocationOrLink *string    `json:"locationOrLink"`
}

// Response ของ GET /api/calendar
type Response struct {
	Today  string  `json:"today"`
	From   string  `json:"from"`
	To     string  `json:"to"`
	Events []Event `json:"events"`
}

// Handler ของ GET /api/calendar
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
	g.GET("/calendar", h.get)
}

func (h *Handler) get(c *echo.Context) error {
	today := domain.BangkokToday(h.now())
	fromStr := c.QueryParam("from")
	toStr := c.QueryParam("to")

	var from, to time.Time
	var err error
	if fromStr == "" && toStr == "" {
		// ค่าเริ่มต้น: เดือนปัจจุบันตามปฏิทิน Asia/Bangkok
		from = time.Date(today.Year(), today.Month(), 1, 0, 0, 0, 0, time.UTC)
		to = from.AddDate(0, 1, -1)
	} else {
		from, err = domain.ParseDate(fromStr)
		if err != nil {
			return httpx.BadRequest("from must be YYYY-MM-DD")
		}
		to, err = domain.ParseDate(toStr)
		if err != nil {
			return httpx.BadRequest("to must be YYYY-MM-DD")
		}
		if to.Before(from) {
			return httpx.BadRequest("to must not be before from")
		}
		if to.Sub(from) > 100*24*time.Hour {
			return httpx.BadRequest("date range cannot exceed 100 days")
		}
	}

	ctx := c.Request().Context()
	userID := auth.UserID(c)

	deadlines, err := h.q.ListCalendarDeadlines(ctx, dbgen.ListCalendarDeadlinesParams{
		UserID:   userID,
		FromDate: from,
		ToDate:   to,
	})
	if err != nil {
		return err
	}
	followUps, err := h.q.ListCalendarFollowUps(ctx, dbgen.ListCalendarFollowUpsParams{
		UserID:   userID,
		FromDate: from,
		ToDate:   to,
	})
	if err != nil {
		return err
	}
	ivs, err := h.q.ListInterviewsInRange(ctx, dbgen.ListInterviewsInRangeParams{
		UserID:   userID,
		FromDate: from,
		ToDate:   to,
	})
	if err != nil {
		return err
	}

	events := make([]Event, 0, len(deadlines)+len(followUps)+len(ivs))
	for _, d := range deadlines {
		appID := httpx.UUIDString(d.ApplicationID)
		ds := d.DeadlineDate.Format(domain.DateLayout)
		events = append(events, Event{
			ID:             "deadline:" + appID + ":" + ds,
			Kind:           KindDeadline,
			Date:           ds,
			ApplicationID:  appID,
			CompanyName:    d.CompanyName,
			CompanyDomain:  d.CompanyDomain,
			CompanyLogoURL: companies.LogoURL(d.CompanyID, d.CompanyLogoUpdatedAt),
			Position:       d.Position,
			Status:         d.Status,
		})
	}
	for _, f := range followUps {
		appID := httpx.UUIDString(f.ApplicationID)
		fs := f.FollowUpDate.Format(domain.DateLayout)
		events = append(events, Event{
			ID:             "follow_up:" + appID + ":" + fs,
			Kind:           KindFollowUp,
			Date:           fs,
			ApplicationID:  appID,
			CompanyName:    f.CompanyName,
			CompanyDomain:  f.CompanyDomain,
			CompanyLogoURL: companies.LogoURL(f.CompanyID, f.CompanyLogoUpdatedAt),
			Position:       f.Position,
			Status:         f.Status,
		})
	}
	for _, iv := range ivs {
		appID := httpx.UUIDString(iv.ApplicationID)
		ivID := httpx.UUIDString(iv.ID)
		ts := iv.StartsAt.UTC()
		round := iv.Round
		loc := iv.LocationOrLink
		events = append(events, Event{
			ID:             ivID,
			Kind:           KindInterview,
			Date:           domain.BangkokToday(ts).Format(domain.DateLayout),
			StartsAt:       &ts,
			ApplicationID:  appID,
			CompanyName:    iv.CompanyName,
			CompanyDomain:  iv.CompanyDomain,
			CompanyLogoURL: companies.LogoURL(iv.CompanyID, iv.CompanyLogoUpdatedAt),
			Position:       iv.Position,
			Status:         iv.Status,
			Round:          &round,
			LocationOrLink: &loc,
		})
	}

	kindOrder := map[string]int{KindInterview: 0, KindDeadline: 1, KindFollowUp: 2}
	sort.Slice(events, func(i, j int) bool {
		if events[i].Date != events[j].Date {
			return events[i].Date < events[j].Date
		}
		if events[i].StartsAt != nil && events[j].StartsAt != nil && !events[i].StartsAt.Equal(*events[j].StartsAt) {
			return events[i].StartsAt.Before(*events[j].StartsAt)
		}
		if kindOrder[events[i].Kind] != kindOrder[events[j].Kind] {
			return kindOrder[events[i].Kind] < kindOrder[events[j].Kind]
		}
		return events[i].CompanyName < events[j].CompanyName
	})

	return c.JSON(http.StatusOK, Response{
		Today:  today.Format(domain.DateLayout),
		From:   from.Format(domain.DateLayout),
		To:     to.Format(domain.DateLayout),
		Events: events,
	})
}
