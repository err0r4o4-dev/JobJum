// Package applications จัดการใบสมัคร สถานะ และ application_events
package applications

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/auth"
	"jobjum/backend/internal/checklist"
	"jobjum/backend/internal/companies"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/domain"
	"jobjum/backend/internal/interviews"
	"jobjum/backend/internal/platform/httpx"
)

// Handler ของ /api/applications
type Handler struct {
	pool *pgxpool.Pool
	q    *dbgen.Queries
	now  func() time.Time
}

// NewHandler สร้าง Handler
func NewHandler(pool *pgxpool.Pool, now func() time.Time) *Handler {
	return &Handler{pool: pool, q: dbgen.New(pool), now: now}
}

// Register ผูก route ใต้ group ที่ต้องล็อกอินแล้ว
func (h *Handler) Register(g *echo.Group) {
	g.GET("/applications", h.list)
	g.POST("/applications", h.create)
	g.GET("/applications/:id", h.get)
	g.PATCH("/applications/:id", h.patch)
	g.DELETE("/applications/:id", h.remove)
	g.POST("/applications/:id/status", h.changeStatus)
}

func (h *Handler) today() time.Time { return domain.BangkokToday(h.now()) }

func (h *Handler) inTx(ctx context.Context, fn func(q *dbgen.Queries) error) error {
	tx, err := h.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(h.q.WithTx(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

type createRequest struct {
	CompanyID    *string `json:"companyId"`
	CompanyName  *string `json:"companyName"`
	Position     string  `json:"position"`
	JobType      string  `json:"jobType"`
	Status       string  `json:"status"`
	URL          *string `json:"url"`
	Channel      *string `json:"channel"`
	Location     *string `json:"location"`
	SalaryMin    *int32  `json:"salaryMin"`
	SalaryMax    *int32  `json:"salaryMax"`
	DeadlineDate *string `json:"deadlineDate"`
	AppliedDate  *string `json:"appliedDate"`
	FollowUpDate *string `json:"followUpDate"`
	Notes        *string `json:"notes"`
}

func (h *Handler) create(c *echo.Context) error {
	var req createRequest
	if err := httpx.DecodeJSON(c, &req); err != nil {
		return err
	}
	if !domain.IsInitialStatus(req.Status) {
		return httpx.BadRequest("status must be interested or waiting")
	}
	f := fields{
		Position: strings.TrimSpace(req.Position), JobType: req.JobType,
		Channel: httpx.TrimOptional(req.Channel), Location: httpx.TrimOptional(req.Location),
		SalaryMin: req.SalaryMin, SalaryMax: req.SalaryMax,
	}
	if req.Notes != nil {
		f.Notes = *req.Notes
	}
	if err := f.setURL(req.URL); err != nil {
		return err
	}
	var err error
	if f.DeadlineDate, err = parseOptionalDate(req.DeadlineDate, "deadlineDate"); err != nil {
		return err
	}
	if f.AppliedDate, err = parseOptionalDate(req.AppliedDate, "appliedDate"); err != nil {
		return err
	}
	if f.FollowUpDate, err = parseOptionalDate(req.FollowUpDate, "followUpDate"); err != nil {
		return err
	}
	if err := f.validate(); err != nil {
		return err
	}
	if req.CompanyID == nil && req.CompanyName == nil {
		return httpx.BadRequest("companyName or companyId is required")
	}
	if domain.CountsAsApplied(req.Status) {
		f.AppliedDate, f.FollowUpDate = appliedDates(f.AppliedDate, f.FollowUpDate, nil, h.today())
	}

	ctx := c.Request().Context()
	userID := auth.UserID(c)
	var id pgtype.UUID
	err = h.inTx(ctx, func(q *dbgen.Queries) error {
		name := ""
		if req.CompanyName != nil {
			name = *req.CompanyName
		}
		company, err := companies.Resolve(ctx, q, userID, companies.ResolveInput{CompanyID: req.CompanyID, Name: name, Domain: f.Domain})
		if err != nil {
			return err
		}
		a, err := q.CreateApplication(ctx, dbgen.CreateApplicationParams{
			UserID: userID, CompanyID: company.ID, Position: f.Position, JobType: f.JobType,
			Url: f.URL, NormalizedUrl: f.NormalizedURL, Channel: f.Channel, Location: f.Location,
			SalaryMin: f.SalaryMin, SalaryMax: f.SalaryMax, Status: req.Status,
			DeadlineDate: f.DeadlineDate, AppliedDate: f.AppliedDate, FollowUpDate: f.FollowUpDate, Notes: f.Notes,
		})
		if err != nil {
			return err
		}
		id = a.ID
		if err := q.CreateApplicationEvent(ctx, dbgen.CreateApplicationEventParams{ApplicationID: a.ID, ToStatus: req.Status}); err != nil {
			return err
		}
		locale := "th"
		if u, err := q.GetUser(ctx, userID); err == nil {
			locale = u.Locale
		}
		return checklist.Seed(ctx, q, a.ID, f.JobType, locale)
	})
	if err != nil {
		return err
	}
	return h.respond(c, http.StatusCreated, id)
}

// appliedDates ตั้งวันยื่นเป็นวันนี้ถ้ายังไม่มี และวันติดตามผลเป็นวันยื่น + 14 วันถ้าผู้ใช้ยังไม่ได้ตั้ง (DESIGN.md › B4)
func appliedDates(applied, followUp, requested *time.Time, today time.Time) (*time.Time, *time.Time) {
	if requested != nil {
		applied = requested
	}
	if applied == nil {
		t := today
		applied = &t
	}
	if followUp == nil {
		t := applied.AddDate(0, 0, domain.FollowUpDays)
		followUp = &t
	}
	return applied, followUp
}

func (h *Handler) respond(c *echo.Context, status int, id pgtype.UUID) error {
	row, err := h.q.GetApplication(c.Request().Context(), dbgen.GetApplicationParams{ID: id, UserID: auth.UserID(c)})
	if err != nil {
		return httpx.NoRowsAs404(err)
	}
	return c.JSON(status, FromRow(row, h.today()))
}

func (h *Handler) get(c *echo.Context) error {
	id, err := httpx.ParseUUID(c.Param("id"))
	if err != nil {
		return err
	}
	ctx := c.Request().Context()
	userID := auth.UserID(c)
	row, err := h.q.GetApplication(ctx, dbgen.GetApplicationParams{ID: id, UserID: userID})
	if err != nil {
		return httpx.NoRowsAs404(err)
	}
	events, err := h.q.ListApplicationEvents(ctx, dbgen.ListApplicationEventsParams{ApplicationID: id, UserID: userID})
	if err != nil {
		return err
	}
	ivRows, err := h.q.ListInterviewsByApplication(ctx, dbgen.ListInterviewsByApplicationParams{ApplicationID: id, UserID: userID})
	if err != nil {
		return err
	}
	clRows, err := h.q.ListChecklistItemsByApplication(ctx, dbgen.ListChecklistItemsByApplicationParams{ApplicationID: id, UserID: userID})
	if err != nil {
		return err
	}
	out := Detail{
		Application:    FromRow(row, h.today()),
		Events:         make([]Event, 0, len(events)),
		Interviews:     make([]interviews.Interview, 0, len(ivRows)),
		ChecklistItems: make([]checklist.Item, 0, len(clRows)),
	}
	for _, e := range events {
		out.Events = append(out.Events, Event{ID: httpx.UUIDString(e.ID), FromStatus: e.FromStatus, ToStatus: e.ToStatus, CreatedAt: e.CreatedAt})
	}
	for _, iv := range ivRows {
		out.Interviews = append(out.Interviews, interviews.FromRow(iv))
	}
	for _, ci := range clRows {
		out.ChecklistItems = append(out.ChecklistItems, checklist.FromRow(ci))
	}
	return c.JSON(http.StatusOK, out)
}

type listResponse struct {
	Items       []Application  `json:"items"`
	Counts      map[string]int `json:"counts"`
	SilentCount int            `json:"silentCount"`
	Total       int            `json:"total"`
}

func (h *Handler) list(c *echo.Context) error {
	ctx := c.Request().Context()
	userID := auth.UserID(c)
	today := h.today()
	params := dbgen.ListApplicationsParams{UserID: userID, Today: today, SortBy: "updated"}
	if s := c.QueryParam("status"); s != "" {
		if !domain.IsStatus(s) {
			return httpx.BadRequest("status is invalid")
		}
		params.Status = &s
	}
	if jt := c.QueryParam("jobType"); jt != "" {
		if !domain.IsJobType(jt) {
			return httpx.BadRequest("jobType is invalid")
		}
		params.JobType = &jt
	}
	switch c.QueryParam("silent") {
	case "", "false":
	case "true":
		params.SilentOnly = true
	default:
		return httpx.BadRequest("silent must be true or false")
	}
	switch s := c.QueryParam("sort"); s {
	case "", "updated":
	case "deadline":
		params.SortBy = s
	default:
		return httpx.BadRequest("sort must be updated or deadline")
	}
	if q := strings.TrimSpace(c.QueryParam("q")); q != "" {
		if len([]rune(q)) > 200 {
			return httpx.BadRequest("q is too long")
		}
		p := "%" + escapeLike(q) + "%"
		params.Pattern = &p
	}

	rows, err := h.q.ListApplications(ctx, params)
	if err != nil {
		return err
	}
	counts, err := h.q.CountApplicationsByStatus(ctx, userID)
	if err != nil {
		return err
	}
	silent, err := h.q.CountSilentApplications(ctx, dbgen.CountSilentApplicationsParams{UserID: userID, Today: today})
	if err != nil {
		return err
	}
	out := listResponse{Items: make([]Application, 0, len(rows)), Counts: map[string]int{}, SilentCount: int(silent)}
	for _, s := range domain.Statuses {
		out.Counts[s] = 0
	}
	for _, r := range counts {
		out.Counts[r.Status] = int(r.Total)
		out.Total += int(r.Total)
	}
	for _, r := range rows {
		out.Items = append(out.Items, FromRow(dbgen.GetApplicationRow(r), today))
	}
	return c.JSON(http.StatusOK, out)
}

// escapeLike ให้ % _ และ \ ในคำค้นถูกตีความตามตัวอักษร
func escapeLike(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

var patchable = map[string]bool{
	"companyId": true, "companyName": true, "position": true, "jobType": true, "url": true, "channel": true,
	"location": true, "salaryMin": true, "salaryMax": true, "deadlineDate": true, "appliedDate": true,
	"followUpDate": true, "notes": true,
}

func decodeField(raw map[string]json.RawMessage, key string, dst any) error {
	v, ok := raw[key]
	if !ok {
		return nil
	}
	if err := json.Unmarshal(v, dst); err != nil {
		return httpx.BadRequest(key + " is invalid")
	}
	return nil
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
		if !patchable[k] {
			// สถานะเปลี่ยนผ่าน /status เท่านั้น เพื่อให้บันทึก application_events ทุกครั้ง
			return httpx.BadRequest(k + " cannot be changed here")
		}
	}
	ctx := c.Request().Context()
	userID := auth.UserID(c)
	err = h.inTx(ctx, func(q *dbgen.Queries) error {
		cur, err := q.GetApplicationForUpdate(ctx, dbgen.GetApplicationForUpdateParams{ID: id, UserID: userID})
		if err != nil {
			return httpx.NoRowsAs404(err)
		}
		f := fields{
			Position: cur.Position, JobType: cur.JobType, URL: cur.Url, NormalizedURL: cur.NormalizedUrl,
			Channel: cur.Channel, Location: cur.Location, SalaryMin: cur.SalaryMin, SalaryMax: cur.SalaryMax,
			DeadlineDate: cur.DeadlineDate, AppliedDate: cur.AppliedDate, FollowUpDate: cur.FollowUpDate, Notes: cur.Notes,
		}
		var position, jobType, notes *string
		var url, channel, location, deadline, applied, followUp, companyID, companyName *string
		for key, dst := range map[string]any{
			"position": &position, "jobType": &jobType, "notes": &notes, "url": &url, "channel": &channel,
			"location": &location, "salaryMin": &f.SalaryMin, "salaryMax": &f.SalaryMax, "deadlineDate": &deadline,
			"appliedDate": &applied, "followUpDate": &followUp, "companyId": &companyID, "companyName": &companyName,
		} {
			if err := decodeField(raw, key, dst); err != nil {
				return err
			}
		}
		if _, ok := raw["position"]; ok {
			f.Position = ""
			if position != nil {
				f.Position = strings.TrimSpace(*position)
			}
		}
		if _, ok := raw["jobType"]; ok {
			f.JobType = ""
			if jobType != nil {
				f.JobType = *jobType
			}
		}
		if _, ok := raw["notes"]; ok {
			f.Notes = ""
			if notes != nil {
				f.Notes = *notes
			}
		}
		if _, ok := raw["url"]; ok {
			if err := f.setURL(url); err != nil {
				return err
			}
		}
		if _, ok := raw["channel"]; ok {
			f.Channel = httpx.TrimOptional(channel)
		}
		if _, ok := raw["location"]; ok {
			f.Location = httpx.TrimOptional(location)
		}
		for key, pair := range map[string]struct {
			src *string
			dst **time.Time
		}{"deadlineDate": {deadline, &f.DeadlineDate}, "appliedDate": {applied, &f.AppliedDate}, "followUpDate": {followUp, &f.FollowUpDate}} {
			if _, ok := raw[key]; ok {
				d, err := parseOptionalDate(pair.src, key)
				if err != nil {
					return err
				}
				*pair.dst = d
			}
		}
		if err := f.validate(); err != nil {
			return err
		}
		companyRef := cur.CompanyID
		if companyID != nil || companyName != nil {
			name := ""
			if companyName != nil {
				name = *companyName
			}
			company, err := companies.Resolve(ctx, q, userID, companies.ResolveInput{CompanyID: companyID, Name: name, Domain: f.Domain})
			if err != nil {
				return err
			}
			companyRef = company.ID
		}
		_, err = q.UpdateApplication(ctx, dbgen.UpdateApplicationParams{
			ID: id, UserID: userID, CompanyID: companyRef, Position: f.Position, JobType: f.JobType,
			Url: f.URL, NormalizedUrl: f.NormalizedURL, Channel: f.Channel, Location: f.Location,
			SalaryMin: f.SalaryMin, SalaryMax: f.SalaryMax, DeadlineDate: f.DeadlineDate,
			AppliedDate: f.AppliedDate, FollowUpDate: f.FollowUpDate, Notes: f.Notes,
		})
		return err
	})
	if err != nil {
		return err
	}
	return h.respond(c, http.StatusOK, id)
}

type statusRequest struct {
	Status      string  `json:"status"`
	AppliedDate *string `json:"appliedDate"`
}

// changeStatus เปลี่ยนสถานะตามที่ผู้ใช้เลือก และบันทึก application_events ทุกครั้ง
func (h *Handler) changeStatus(c *echo.Context) error {
	id, err := httpx.ParseUUID(c.Param("id"))
	if err != nil {
		return err
	}
	var req statusRequest
	if err := httpx.DecodeJSON(c, &req); err != nil {
		return err
	}
	if !domain.IsStatus(req.Status) {
		return httpx.BadRequest("status is invalid")
	}
	requested, err := parseOptionalDate(req.AppliedDate, "appliedDate")
	if err != nil {
		return err
	}
	ctx := c.Request().Context()
	userID := auth.UserID(c)
	err = h.inTx(ctx, func(q *dbgen.Queries) error {
		cur, err := q.GetApplicationForUpdate(ctx, dbgen.GetApplicationForUpdateParams{ID: id, UserID: userID})
		if err != nil {
			return httpx.NoRowsAs404(err)
		}
		if cur.Status == req.Status {
			return httpx.BadRequest("status is unchanged")
		}
		applied, followUp := cur.AppliedDate, cur.FollowUpDate
		if domain.CountsAsApplied(req.Status) && (applied == nil || requested != nil) {
			applied, followUp = appliedDates(applied, followUp, requested, h.today())
		}
		if _, err := q.UpdateApplicationStatus(ctx, dbgen.UpdateApplicationStatusParams{
			ID: id, UserID: userID, Status: req.Status, AppliedDate: applied, FollowUpDate: followUp,
		}); err != nil {
			return err
		}
		from := cur.Status
		return q.CreateApplicationEvent(ctx, dbgen.CreateApplicationEventParams{ApplicationID: id, FromStatus: &from, ToStatus: req.Status})
	})
	if err != nil {
		return err
	}
	return h.respond(c, http.StatusOK, id)
}

func (h *Handler) remove(c *echo.Context) error {
	id, err := httpx.ParseUUID(c.Param("id"))
	if err != nil {
		return err
	}
	n, err := h.q.DeleteApplication(c.Request().Context(), dbgen.DeleteApplicationParams{ID: id, UserID: auth.UserID(c)})
	if err != nil {
		return err
	}
	if n == 0 {
		return echo.ErrNotFound
	}
	return c.NoContent(http.StatusNoContent)
}
