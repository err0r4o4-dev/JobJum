package chat

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"jobjum/backend/internal/applications"
	"jobjum/backend/internal/checklist"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/domain"
	"jobjum/backend/internal/duplicatecheck"
	"jobjum/backend/internal/interviews"
	"jobjum/backend/internal/platform/httpx"
)

// DBExecutor รัน tools ทั้ง 7 ตัวแบบอ่านอย่างเดียว + propose_change (ไม่เขียน DB) โดยผูกทุก query กับ userID จาก session
type DBExecutor struct {
	q   *dbgen.Queries
	now func() time.Time
}

// NewDBExecutor สร้าง DBExecutor
func NewDBExecutor(q *dbgen.Queries, now func() time.Time) *DBExecutor {
	if now == nil {
		now = time.Now
	}
	return &DBExecutor{q: q, now: now}
}

// Execute ตรวจชื่อ tool และ argument แล้วรันเฉพาะฟังก์ชันที่กำหนดไว้ล่วงหน้า
func (e *DBExecutor) Execute(ctx context.Context, userID pgtype.UUID, name, argsJSON string) ToolExecution {
	switch name {
	case "count_applications":
		return e.countApplications(ctx, userID, argsJSON)
	case "list_applications":
		return e.listApplications(ctx, userID, argsJSON)
	case "get_application_detail":
		return e.getApplicationDetail(ctx, userID, argsJSON)
	case "check_duplicate":
		return e.checkDuplicate(ctx, userID, argsJSON)
	case "get_upcoming_tasks":
		return e.getUpcomingTasks(ctx, userID, argsJSON)
	case "get_statistics":
		return e.getStatistics(ctx, userID, argsJSON)
	case "search_help":
		return e.searchHelp(argsJSON)
	case "propose_change":
		return e.proposeChange(ctx, userID, argsJSON)
	case "propose_create_application":
		return e.proposeCreateApplication(ctx, userID, argsJSON)
	default:
		return toolError("unknown tool: " + name)
	}
}

func decodeStrictArgs(raw string, dst any) error {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		trimmed = "{}"
	}
	dec := json.NewDecoder(bytes.NewReader([]byte(trimmed)))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return errors.New("invalid tool arguments")
	}
	return nil
}

func toolError(msg string) ToolExecution {
	return ToolExecution{Data: map[string]any{"error": msg}}
}

func (e *DBExecutor) today() time.Time {
	return domain.BangkokToday(e.now())
}

func (e *DBExecutor) countApplications(ctx context.Context, userID pgtype.UUID, argsJSON string) ToolExecution {
	var args struct{}
	if err := decodeStrictArgs(argsJSON, &args); err != nil {
		return toolError(err.Error())
	}
	today := e.today()
	rows, err := e.q.CountApplicationsByStatus(ctx, userID)
	if err != nil {
		return toolError("failed to count applications")
	}
	counts := make(map[string]int, len(domain.Statuses))
	for _, s := range domain.Statuses {
		counts[s] = 0
	}
	total, appliedTotal := 0, 0
	for _, r := range rows {
		n := int(r.Total)
		counts[r.Status] = n
		total += n
		if domain.CountsAsApplied(r.Status) {
			appliedTotal += n
		}
	}
	silent, err := e.q.CountSilentApplications(ctx, dbgen.CountSilentApplicationsParams{UserID: userID, Today: today})
	if err != nil {
		return toolError("failed to count silent applications")
	}
	totalCompanies, err := e.q.CountDistinctCompanies(ctx, userID)
	if err != nil {
		return toolError("failed to count companies")
	}
	appliedCompanies, err := e.q.CountDistinctAppliedCompanies(ctx, userID)
	if err != nil {
		return toolError("failed to count applied companies")
	}
	return ToolExecution{
		UsedUserData: true,
		Data: map[string]any{
			"today":             today.Format(domain.DateLayout),
			"total":             total,
			"appliedTotal":      appliedTotal,
			"distinctCompanies": int(totalCompanies),
			"appliedCompanies":  int(appliedCompanies),
			"silentCount":       int(silent),
			"counts":            counts,
		},
	}
}

func (e *DBExecutor) listApplications(ctx context.Context, userID pgtype.UUID, argsJSON string) ToolExecution {
	var args struct {
		Status     *string `json:"status"`
		JobType    *string `json:"jobType"`
		SilentOnly bool    `json:"silentOnly"`
		Query      *string `json:"query"`
		Sort       *string `json:"sort"`
		Limit      *int    `json:"limit"`
	}
	if err := decodeStrictArgs(argsJSON, &args); err != nil {
		return toolError(err.Error())
	}
	today := e.today()
	params := dbgen.ListApplicationsParams{UserID: userID, Today: today, SortBy: "updated"}
	if args.Status != nil && *args.Status != "" {
		if !domain.IsStatus(*args.Status) {
			return toolError("invalid status")
		}
		params.Status = args.Status
	}
	if args.JobType != nil && *args.JobType != "" {
		if !domain.IsJobType(*args.JobType) {
			return toolError("invalid jobType")
		}
		params.JobType = args.JobType
	}
	params.SilentOnly = args.SilentOnly
	if args.Sort != nil && *args.Sort != "" {
		if *args.Sort != "updated" && *args.Sort != "deadline" {
			return toolError("sort must be updated or deadline")
		}
		params.SortBy = *args.Sort
	}
	if args.Query != nil {
		q := strings.TrimSpace(*args.Query)
		if q != "" {
			if utf8.RuneCountInString(q) > 200 {
				return toolError("query too long")
			}
			p := "%" + escapeLike(q) + "%"
			params.Pattern = &p
		}
	}
	limit := 20
	if args.Limit != nil {
		if *args.Limit < 1 || *args.Limit > 50 {
			return toolError("limit must be between 1 and 50")
		}
		limit = *args.Limit
	}

	rows, err := e.q.ListApplications(ctx, params)
	if err != nil {
		return toolError("failed to list applications")
	}
	totalMatched := len(rows)
	if len(rows) > limit {
		rows = rows[:limit]
	}
	items := make([]applications.Application, 0, len(rows))
	links := make([]ApplicationLink, 0, len(rows))
	for _, r := range rows {
		app := applications.FromRow(dbgen.GetApplicationRow(r), today)
		items = append(items, app)
		links = append(links, makeLink(app.ID, app.CompanyName, app.Position, app.Status))
	}
	return ToolExecution{
		UsedUserData: true,
		Links:        links,
		Data: map[string]any{
			"today":        today.Format(domain.DateLayout),
			"totalMatched": totalMatched,
			"returned":     len(items),
			"items":        items,
		},
	}
}

func (e *DBExecutor) getApplicationDetail(ctx context.Context, userID pgtype.UUID, argsJSON string) ToolExecution {
	var args struct {
		ApplicationID string `json:"applicationId"`
	}
	if err := decodeStrictArgs(argsJSON, &args); err != nil {
		return toolError(err.Error())
	}
	id, err := httpx.ParseUUID(strings.TrimSpace(args.ApplicationID))
	if err != nil {
		return ToolExecution{UsedUserData: true, Data: map[string]any{"found": false}}
	}
	row, err := e.q.GetApplication(ctx, dbgen.GetApplicationParams{ID: id, UserID: userID})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ToolExecution{UsedUserData: true, Data: map[string]any{"found": false}}
		}
		return toolError("failed to load application")
	}
	events, err := e.q.ListApplicationEvents(ctx, dbgen.ListApplicationEventsParams{ApplicationID: id, UserID: userID})
	if err != nil {
		return toolError("failed to load events")
	}
	ivRows, err := e.q.ListInterviewsByApplication(ctx, dbgen.ListInterviewsByApplicationParams{ApplicationID: id, UserID: userID})
	if err != nil {
		return toolError("failed to load interviews")
	}
	clRows, err := e.q.ListChecklistItemsByApplication(ctx, dbgen.ListChecklistItemsByApplicationParams{ApplicationID: id, UserID: userID})
	if err != nil {
		return toolError("failed to load checklist")
	}

	app := applications.FromRow(row, e.today())
	evOut := make([]applications.Event, 0, len(events))
	for _, ev := range events {
		evOut = append(evOut, applications.Event{
			ID: httpx.UUIDString(ev.ID), FromStatus: ev.FromStatus, ToStatus: ev.ToStatus, CreatedAt: ev.CreatedAt,
		})
	}
	ivOut := make([]interviews.Interview, 0, len(ivRows))
	for _, iv := range ivRows {
		ivOut = append(ivOut, interviews.FromRow(iv))
	}
	clOut := make([]checklist.Item, 0, len(clRows))
	for _, ci := range clRows {
		clOut = append(clOut, checklist.FromRow(ci))
	}

	return ToolExecution{
		UsedUserData: true,
		Links:        []ApplicationLink{makeLink(app.ID, app.CompanyName, app.Position, app.Status)},
		Data: map[string]any{
			"found": true,
			"detail": applications.Detail{
				Application:    app,
				Events:         evOut,
				Interviews:     ivOut,
				ChecklistItems: clOut,
			},
		},
	}
}

func (e *DBExecutor) checkDuplicate(ctx context.Context, userID pgtype.UUID, argsJSON string) ToolExecution {
	var args struct {
		Query       string  `json:"query"`
		CompanyName *string `json:"companyName"`
	}
	if err := decodeStrictArgs(argsJSON, &args); err != nil {
		return toolError(err.Error())
	}
	q := strings.TrimSpace(args.Query)
	if q == "" || utf8.RuneCountInString(q) > 2000 {
		return toolError("query is required (max 2000 characters)")
	}
	companyName := ""
	if args.CompanyName != nil {
		companyName = strings.TrimSpace(*args.CompanyName)
		if utf8.RuneCountInString(companyName) > 200 {
			return toolError("companyName is too long")
		}
	}
	res, err := duplicatecheck.Check(ctx, e.q, userID, q, companyName)
	if err != nil {
		return toolError("duplicate check failed")
	}
	links := make([]ApplicationLink, 0, len(res.Applications))
	for _, a := range res.Applications {
		links = append(links, makeLink(a.ID, a.CompanyName, a.Position, a.Status))
	}
	return ToolExecution{
		UsedUserData: true,
		Links:        links,
		Data:         res,
	}
}

func (e *DBExecutor) getUpcomingTasks(ctx context.Context, userID pgtype.UUID, argsJSON string) ToolExecution {
	var args struct {
		Days *int `json:"days"`
	}
	if err := decodeStrictArgs(argsJSON, &args); err != nil {
		return toolError(err.Error())
	}
	days := 7
	if args.Days != nil {
		if *args.Days < 1 || *args.Days > 30 {
			return toolError("days must be between 1 and 30")
		}
		days = *args.Days
	}
	today := e.today()
	until := today.AddDate(0, 0, days)
	todayStr := today.Format(domain.DateLayout)

	followRows, err := e.q.ListFollowUpsDueToday(ctx, dbgen.ListFollowUpsDueTodayParams{UserID: userID, Today: today})
	if err != nil {
		return toolError("failed to load follow-ups")
	}
	silentRows, err := e.q.ListSilentApplications(ctx, dbgen.ListSilentApplicationsParams{UserID: userID, Today: today})
	if err != nil {
		return toolError("failed to load silent applications")
	}
	dlRows, err := e.q.ListUpcomingDeadlines(ctx, dbgen.ListUpcomingDeadlinesParams{UserID: userID, Today: today, UntilDate: until})
	if err != nil {
		return toolError("failed to load deadlines")
	}
	ivRows, err := e.q.ListInterviewsInRange(ctx, dbgen.ListInterviewsInRangeParams{UserID: userID, FromDate: today, ToDate: until})
	if err != nil {
		return toolError("failed to load interviews")
	}
	clRows, err := e.q.ListPendingChecklistForActiveApps(ctx, userID)
	if err != nil {
		return toolError("failed to load checklist")
	}

	links := []ApplicationLink{}
	followUps := make([]map[string]any, 0, len(followRows))
	for _, r := range followRows {
		id := httpx.UUIDString(r.ID)
		links = append(links, makeLink(id, r.CompanyName, r.Position, r.Status))
		followUps = append(followUps, map[string]any{
			"applicationId": id, "companyName": r.CompanyName, "position": r.Position,
			"status": r.Status, "followUpDate": r.FollowUpDate.Format(domain.DateLayout),
		})
	}
	silent := make([]map[string]any, 0, len(silentRows))
	for _, r := range silentRows {
		id := httpx.UUIDString(r.ID)
		links = append(links, makeLink(id, r.CompanyName, r.Position, r.Status))
		silent = append(silent, map[string]any{
			"applicationId": id, "companyName": r.CompanyName, "position": r.Position,
			"appliedDate": domain.FormatDate(r.AppliedDate), "followUpDate": r.FollowUpDate.Format(domain.DateLayout),
		})
	}
	deadlines := make([]map[string]any, 0, len(dlRows))
	for _, r := range dlRows {
		id := httpx.UUIDString(r.ID)
		links = append(links, makeLink(id, r.CompanyName, r.Position, r.Status))
		deadlines = append(deadlines, map[string]any{
			"applicationId": id, "companyName": r.CompanyName, "position": r.Position,
			"deadlineDate": r.DeadlineDate.Format(domain.DateLayout),
		})
	}
	ivs := make([]map[string]any, 0, len(ivRows))
	for _, r := range ivRows {
		appID := httpx.UUIDString(r.ApplicationID)
		links = append(links, makeLink(appID, r.CompanyName, r.Position, r.Status))
		ivs = append(ivs, map[string]any{
			"id": httpx.UUIDString(r.ID), "applicationId": appID,
			"companyName": r.CompanyName, "position": r.Position,
			"round": r.Round, "startsAtBangkok": r.StartsAt.In(domain.Bangkok).Format(time.RFC3339),
			"locationOrLink": r.LocationOrLink,
		})
	}
	cl := make([]map[string]any, 0, len(clRows))
	for _, r := range clRows {
		cl = append(cl, map[string]any{
			"id": httpx.UUIDString(r.ID), "applicationId": httpx.UUIDString(r.ApplicationID),
			"companyName": r.CompanyName, "position": r.AppPosition, "label": r.Label,
		})
	}

	return ToolExecution{
		UsedUserData: true,
		Links:        links,
		Data: map[string]any{
			"today":              todayStr,
			"lookaheadDays":      days,
			"followUpsDueToday":  followUps,
			"silentApplications": silent,
			"upcomingDeadlines":  deadlines,
			"upcomingInterviews": ivs,
			"pendingChecklist":   cl,
		},
	}
}

func (e *DBExecutor) getStatistics(ctx context.Context, userID pgtype.UUID, argsJSON string) ToolExecution {
	var args struct{}
	if err := decodeStrictArgs(argsJSON, &args); err != nil {
		return toolError(err.Error())
	}
	today := e.today()
	statusRows, err := e.q.CountApplicationsByStatus(ctx, userID)
	if err != nil {
		return toolError("failed to compute statistics")
	}
	byStatus := make(map[string]int, len(domain.Statuses))
	for _, s := range domain.Statuses {
		byStatus[s] = 0
	}
	total, appliedTotal := 0, 0
	for _, r := range statusRows {
		n := int(r.Total)
		byStatus[r.Status] = n
		total += n
		if domain.CountsAsApplied(r.Status) {
			appliedTotal += n
		}
	}
	silent, err := e.q.CountSilentApplications(ctx, dbgen.CountSilentApplicationsParams{UserID: userID, Today: today})
	if err != nil {
		return toolError("failed to count silent applications")
	}
	distinctCompanies, err := e.q.CountDistinctCompanies(ctx, userID)
	if err != nil {
		return toolError("failed to count companies")
	}
	appliedCompanies, err := e.q.CountDistinctAppliedCompanies(ctx, userID)
	if err != nil {
		return toolError("failed to count applied companies")
	}
	jtRows, err := e.q.CountApplicationsByJobType(ctx, userID)
	if err != nil {
		return toolError("failed to count by job type")
	}
	byJobType := make(map[string]int, len(jtRows))
	for _, r := range jtRows {
		byJobType[r.JobType] = int(r.Total)
	}
	chRows, err := e.q.CountApplicationsByChannel(ctx, userID)
	if err != nil {
		return toolError("failed to count by channel")
	}
	byChannel := make([]map[string]any, 0, len(chRows))
	for _, r := range chRows {
		byChannel = append(byChannel, map[string]any{"channel": r.Channel, "count": int(r.Total)})
	}
	withInterview, err := e.q.CountApplicationsWithInterview(ctx, userID)
	if err != nil {
		return toolError("failed to count interviews")
	}
	withOffer, err := e.q.CountApplicationsWithOffer(ctx, userID)
	if err != nil {
		return toolError("failed to count offers")
	}

	interviewRate := 0.0
	offerRate := 0.0
	if appliedTotal > 0 {
		interviewRate = math.Round(float64(withInterview)/float64(appliedTotal)*1000) / 10
		offerRate = math.Round(float64(withOffer)/float64(appliedTotal)*1000) / 10
	}

	return ToolExecution{
		UsedUserData: true,
		Data: map[string]any{
			"today":                today.Format(domain.DateLayout),
			"total":                total,
			"appliedTotal":         appliedTotal,
			"distinctCompanies":    int(distinctCompanies),
			"appliedCompanies":     int(appliedCompanies),
			"silentCount":          int(silent),
			"byStatus":             byStatus,
			"byJobType":            byJobType,
			"byChannel":            byChannel,
			"reachedInterview":     int(withInterview),
			"reachedOffer":         int(withOffer),
			"interviewRatePercent": interviewRate,
			"offerRatePercent":     offerRate,
		},
	}
}

func (e *DBExecutor) searchHelp(argsJSON string) ToolExecution {
	var args struct {
		Query string `json:"query"`
	}
	if err := decodeStrictArgs(argsJSON, &args); err != nil {
		return toolError(err.Error())
	}
	topics := SearchHelp(args.Query)
	return ToolExecution{
		UsedUserData: false,
		Data: map[string]any{
			"query":  args.Query,
			"topics": topics,
		},
	}
}

func (e *DBExecutor) proposeChange(ctx context.Context, userID pgtype.UUID, argsJSON string) ToolExecution {
	var args struct {
		Action         string  `json:"action"`
		ApplicationID  string  `json:"applicationId"`
		InterviewID    *string `json:"interviewId"`
		Summary        string  `json:"summary"`
		Status         *string `json:"status"`
		AppliedDate    *string `json:"appliedDate"`
		DeadlineDate   *string `json:"deadlineDate"`
		FollowUpDate   *string `json:"followUpDate"`
		Notes          *string `json:"notes"`
		Location       *string `json:"location"`
		Channel        *string `json:"channel"`
		SalaryMin      *int32  `json:"salaryMin"`
		SalaryMax      *int32  `json:"salaryMax"`
		Round          *string `json:"round"`
		StartsAt       *string `json:"startsAt"`
		LocationOrLink *string `json:"locationOrLink"`
		Label          *string `json:"label"`
	}
	if err := decodeStrictArgs(argsJSON, &args); err != nil {
		return toolError(err.Error())
	}
	summary := strings.TrimSpace(args.Summary)
	if summary == "" || utf8.RuneCountInString(summary) > 300 {
		return toolError("summary is required (max 300 characters)")
	}
	id, err := httpx.ParseUUID(strings.TrimSpace(args.ApplicationID))
	if err != nil {
		return toolError("application not found")
	}
	// ตรวจสิทธิ์เจ้าของใบสมัครเสมอ เพื่อให้ AI เสนอแก้ได้เฉพาะรายการของผู้ใช้คนนี้เท่านั้น
	appRow, err := e.q.GetApplication(ctx, dbgen.GetApplicationParams{ID: id, UserID: userID})
	if err != nil {
		return toolError("application not found")
	}
	appID := httpx.UUIDString(appRow.ID)

	var endpoint, method, interviewIDStr string
	payload := map[string]any{}

	switch args.Action {
	case "change_status":
		if args.Status == nil || !domain.IsStatus(*args.Status) {
			return toolError("valid status is required")
		}
		if *args.Status == appRow.Status {
			return toolError("status is already " + appRow.Status)
		}
		payload["status"] = *args.Status
		if args.AppliedDate != nil && strings.TrimSpace(*args.AppliedDate) != "" {
			if _, err := domain.ParseDate(strings.TrimSpace(*args.AppliedDate)); err != nil {
				return toolError("appliedDate must be YYYY-MM-DD")
			}
			payload["appliedDate"] = strings.TrimSpace(*args.AppliedDate)
		}
		endpoint = "/applications/" + appID + "/status"
		method = "POST"

	case "update_application":
		for name, val := range map[string]*string{
			"deadlineDate": args.DeadlineDate,
			"appliedDate":  args.AppliedDate,
			"followUpDate": args.FollowUpDate,
		} {
			if val != nil {
				v := strings.TrimSpace(*val)
				if v == "" {
					payload[name] = nil
				} else {
					if _, err := domain.ParseDate(v); err != nil {
						return toolError(name + " must be YYYY-MM-DD")
					}
					payload[name] = v
				}
			}
		}
		if args.Notes != nil {
			if utf8.RuneCountInString(*args.Notes) > 5000 {
				return toolError("notes too long")
			}
			payload["notes"] = *args.Notes
		}
		if args.Location != nil {
			if utf8.RuneCountInString(*args.Location) > 200 {
				return toolError("location too long")
			}
			payload["location"] = strings.TrimSpace(*args.Location)
		}
		if args.Channel != nil {
			if utf8.RuneCountInString(*args.Channel) > 100 {
				return toolError("channel too long")
			}
			payload["channel"] = strings.TrimSpace(*args.Channel)
		}
		if args.SalaryMin != nil {
			if *args.SalaryMin < 0 {
				return toolError("salaryMin must be non-negative")
			}
			payload["salaryMin"] = *args.SalaryMin
		}
		if args.SalaryMax != nil {
			if *args.SalaryMax < 0 {
				return toolError("salaryMax must be non-negative")
			}
			payload["salaryMax"] = *args.SalaryMax
		}
		if args.SalaryMin != nil && args.SalaryMax != nil && *args.SalaryMin > *args.SalaryMax {
			return toolError("salaryMin cannot exceed salaryMax")
		}
		if len(payload) == 0 {
			return toolError("at least one field to update is required")
		}
		endpoint = "/applications/" + appID
		method = "PATCH"

	case "add_interview":
		round := ""
		if args.Round != nil {
			round = strings.TrimSpace(*args.Round)
		}
		if round == "" || utf8.RuneCountInString(round) > 100 {
			return toolError("round is required (max 100 characters)")
		}
		if args.StartsAt == nil || strings.TrimSpace(*args.StartsAt) == "" {
			return toolError("startsAt (RFC3339) is required")
		}
		parsed, err := time.Parse(time.RFC3339, strings.TrimSpace(*args.StartsAt))
		if err != nil {
			return toolError("startsAt must be RFC3339 timestamp")
		}
		payload["round"] = round
		payload["startsAt"] = parsed.UTC().Format(time.RFC3339)
		if args.LocationOrLink != nil {
			loc := strings.TrimSpace(*args.LocationOrLink)
			if utf8.RuneCountInString(loc) > 1000 {
				return toolError("locationOrLink too long")
			}
			payload["locationOrLink"] = loc
		}
		endpoint = "/applications/" + appID + "/interviews"
		method = "POST"

	case "update_interview":
		if args.InterviewID == nil || strings.TrimSpace(*args.InterviewID) == "" {
			return toolError("interviewId is required")
		}
		ivID, err := httpx.ParseUUID(strings.TrimSpace(*args.InterviewID))
		if err != nil {
			return toolError("interview not found")
		}
		ivRow, err := e.q.GetInterview(ctx, dbgen.GetInterviewParams{ID: ivID, UserID: userID})
		if err != nil || ivRow.ApplicationID != appRow.ID {
			return toolError("interview not found")
		}
		if args.Round != nil {
			round := strings.TrimSpace(*args.Round)
			if round == "" || utf8.RuneCountInString(round) > 100 {
				return toolError("round is required (max 100 characters)")
			}
			payload["round"] = round
		}
		if args.StartsAt != nil {
			parsed, err := time.Parse(time.RFC3339, strings.TrimSpace(*args.StartsAt))
			if err != nil {
				return toolError("startsAt must be RFC3339 timestamp")
			}
			payload["startsAt"] = parsed.UTC().Format(time.RFC3339)
		}
		if args.LocationOrLink != nil {
			loc := strings.TrimSpace(*args.LocationOrLink)
			if utf8.RuneCountInString(loc) > 1000 {
				return toolError("locationOrLink too long")
			}
			payload["locationOrLink"] = loc
		}
		if len(payload) == 0 {
			return toolError("at least one interview field to update is required")
		}
		interviewIDStr = httpx.UUIDString(ivRow.ID)
		endpoint = "/interviews/" + interviewIDStr
		method = "PATCH"

	case "add_checklist_item":
		label := ""
		if args.Label != nil {
			label = strings.TrimSpace(*args.Label)
		}
		if label == "" || utf8.RuneCountInString(label) > 200 {
			return toolError("label is required (max 200 characters)")
		}
		payload["label"] = label
		endpoint = "/applications/" + appID + "/checklist-items"
		method = "POST"

	default:
		return toolError("unsupported action (delete and email actions are forbidden)")
	}

	prop := &ProposedChange{
		ID:            fmt.Sprintf("proposal-%d", e.now().UnixNano()),
		Action:        args.Action,
		ApplicationID: appID,
		InterviewID:   interviewIDStr,
		CompanyName:   appRow.CompanyName,
		Position:      appRow.Position,
		Summary:       summary,
		Endpoint:      endpoint,
		Method:        method,
		Payload:       payload,
	}
	return ToolExecution{
		UsedUserData: true,
		Links:        []ApplicationLink{makeLink(appID, appRow.CompanyName, appRow.Position, appRow.Status)},
		Proposal:     prop,
		Data: map[string]any{
			"proposed":      true,
			"saved":         false,
			"requiresClick": true,
			"summary":       summary,
		},
	}
}

func (e *DBExecutor) proposeCreateApplication(ctx context.Context, userID pgtype.UUID, argsJSON string) ToolExecution {
	var args struct {
		CompanyName             string  `json:"companyName"`
		Position                string  `json:"position"`
		JobType                 string  `json:"jobType"`
		Status                  *string `json:"status"`
		Summary                 string  `json:"summary"`
		URL                     *string `json:"url"`
		Channel                 *string `json:"channel"`
		Location                *string `json:"location"`
		SalaryMin               *int32  `json:"salaryMin"`
		SalaryMax               *int32  `json:"salaryMax"`
		DeadlineDate            *string `json:"deadlineDate"`
		AppliedDate             *string `json:"appliedDate"`
		FollowUpDate            *string `json:"followUpDate"`
		Notes                   *string `json:"notes"`
		InterviewRound          *string `json:"interviewRound"`
		InterviewStartsAt       *string `json:"interviewStartsAt"`
		InterviewLocationOrLink *string `json:"interviewLocationOrLink"`
	}
	if err := decodeStrictArgs(argsJSON, &args); err != nil {
		return toolError(err.Error())
	}
	companyName := strings.TrimSpace(args.CompanyName)
	if companyName == "" || utf8.RuneCountInString(companyName) > 200 {
		return toolError("companyName is required (max 200 characters)")
	}
	position := strings.TrimSpace(args.Position)
	if position == "" || utf8.RuneCountInString(position) > 200 {
		return toolError("position is required (max 200 characters)")
	}
	if !domain.IsJobType(args.JobType) {
		return toolError("valid jobType is required (internship, full_time, part_time, contract)")
	}
	summary := strings.TrimSpace(args.Summary)
	if summary == "" || utf8.RuneCountInString(summary) > 300 {
		return toolError("summary is required (max 300 characters)")
	}
	status := "waiting"
	if args.Status != nil && strings.TrimSpace(*args.Status) != "" {
		status = strings.TrimSpace(*args.Status)
	}
	if !domain.IsInitialStatus(status) {
		return toolError("status must be interested or waiting")
	}

	payload := map[string]any{
		"companyName": companyName,
		"position":    position,
		"jobType":     args.JobType,
		"status":      status,
	}

	rawURL := ""
	if args.URL != nil && strings.TrimSpace(*args.URL) != "" {
		rawURL = strings.TrimSpace(*args.URL)
		if utf8.RuneCountInString(rawURL) > 2000 {
			return toolError("url too long")
		}
		parsedURL, err := url.Parse(rawURL)
		if err != nil || (parsedURL.Scheme != "http" && parsedURL.Scheme != "https") || parsedURL.Host == "" {
			return toolError("url must be a valid http or https URL")
		}
		payload["url"] = rawURL
	}
	if args.Channel != nil && strings.TrimSpace(*args.Channel) != "" {
		ch := strings.TrimSpace(*args.Channel)
		if utf8.RuneCountInString(ch) > 100 {
			return toolError("channel too long")
		}
		payload["channel"] = ch
	}
	if args.Location != nil && strings.TrimSpace(*args.Location) != "" {
		loc := strings.TrimSpace(*args.Location)
		if utf8.RuneCountInString(loc) > 200 {
			return toolError("location too long")
		}
		payload["location"] = loc
	}
	if args.SalaryMin != nil {
		if *args.SalaryMin < 0 {
			return toolError("salaryMin must be non-negative")
		}
		payload["salaryMin"] = *args.SalaryMin
	}
	if args.SalaryMax != nil {
		if *args.SalaryMax < 0 {
			return toolError("salaryMax must be non-negative")
		}
		payload["salaryMax"] = *args.SalaryMax
	}
	if args.SalaryMin != nil && args.SalaryMax != nil && *args.SalaryMin > *args.SalaryMax {
		return toolError("salaryMin cannot exceed salaryMax")
	}
	for name, val := range map[string]*string{
		"deadlineDate": args.DeadlineDate,
		"appliedDate":  args.AppliedDate,
		"followUpDate": args.FollowUpDate,
	} {
		if val != nil && strings.TrimSpace(*val) != "" {
			v := strings.TrimSpace(*val)
			if _, err := domain.ParseDate(v); err != nil {
				return toolError(name + " must be YYYY-MM-DD")
			}
			payload[name] = v
		}
	}
	if args.Notes != nil && strings.TrimSpace(*args.Notes) != "" {
		if utf8.RuneCountInString(*args.Notes) > 5000 {
			return toolError("notes too long")
		}
		payload["notes"] = *args.Notes
	}

	var initialInterview *ProposedInterview
	ivRound := ""
	if args.InterviewRound != nil {
		ivRound = strings.TrimSpace(*args.InterviewRound)
	}
	ivStartsAt := ""
	if args.InterviewStartsAt != nil {
		ivStartsAt = strings.TrimSpace(*args.InterviewStartsAt)
	}
	ivLoc := ""
	if args.InterviewLocationOrLink != nil {
		ivLoc = strings.TrimSpace(*args.InterviewLocationOrLink)
	}
	if ivRound != "" || ivStartsAt != "" || ivLoc != "" {
		if ivRound == "" || utf8.RuneCountInString(ivRound) > 100 {
			return toolError("interviewRound is required when proposing an interview (max 100 characters)")
		}
		if ivStartsAt == "" {
			return toolError("interviewStartsAt (RFC3339) is required when proposing an interview")
		}
		parsedAt, err := time.Parse(time.RFC3339, ivStartsAt)
		if err != nil {
			return toolError("interviewStartsAt must be RFC3339 timestamp")
		}
		if utf8.RuneCountInString(ivLoc) > 1000 {
			return toolError("interviewLocationOrLink too long")
		}
		initialInterview = &ProposedInterview{
			Round:          ivRound,
			StartsAt:       parsedAt.UTC().Format(time.RFC3339),
			LocationOrLink: ivLoc,
		}
	}

	var dupWarn *DuplicateWarning
	var links []ApplicationLink
	if e.q != nil {
		query := companyName
		if rawURL != "" {
			query = rawURL
		}
		if dupRes, err := duplicatecheck.Check(ctx, e.q, userID, query, companyName); err == nil && dupRes.Outcome != duplicatecheck.OutcomeNotFound {
			w := &DuplicateWarning{
				Outcome: dupRes.Outcome,
				Matches: make([]DuplicateWarningMatch, 0, len(dupRes.Applications)),
			}
			if dupRes.MatchedBy != nil {
				w.MatchedBy = *dupRes.MatchedBy
			}
			for _, c := range dupRes.Candidates {
				w.CandidateNames = append(w.CandidateNames, c.Name)
			}
			for _, a := range dupRes.Applications {
				w.Matches = append(w.Matches, DuplicateWarningMatch{
					ApplicationID: a.ID,
					CompanyName:   a.CompanyName,
					Position:      a.Position,
					Status:        a.Status,
				})
				links = append(links, makeLink(a.ID, a.CompanyName, a.Position, a.Status))
			}
			dupWarn = w
		}
	}

	prop := &ProposedChange{
		ID:               fmt.Sprintf("proposal-%d", e.now().UnixNano()),
		Action:           "create_application",
		CompanyName:      companyName,
		Position:         position,
		Summary:          summary,
		Endpoint:         "/applications",
		Method:           "POST",
		Payload:          payload,
		InitialInterview: initialInterview,
		DuplicateWarning: dupWarn,
	}
	resData := map[string]any{
		"proposed":         true,
		"saved":            false,
		"requiresClick":    true,
		"editableInCard":   true,
		"summary":          summary,
		"duplicateChecked": e.q != nil,
	}
	if dupWarn != nil {
		resData["duplicateWarning"] = dupWarn
	} else {
		resData["duplicateOutcome"] = duplicatecheck.OutcomeNotFound
	}
	return ToolExecution{
		UsedUserData: true,
		Links:        links,
		Proposal:     prop,
		Data:         resData,
	}
}

func makeLink(id, companyName, position, status string) ApplicationLink {
	return ApplicationLink{
		ApplicationID: id,
		CompanyName:   companyName,
		Position:      position,
		Status:        status,
		URL:           "/app/applications/" + id,
	}
}

func escapeLike(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}
