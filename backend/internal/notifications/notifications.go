package notifications

import (
	"context"
	"crypto/subtle"
	"errors"
	"fmt"
	"html"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/domain"
	"jobjum/backend/internal/platform/httpx"
)

// Config ของระบบแจ้งเตือน
type Config struct {
	BaseURL           string
	InternalJobSecret string
	UnsubscribeSecret string
}

// RunSummary คือผลลัพธ์ของ job daily-digest
type RunSummary struct {
	Date           string `json:"date"`
	UsersProcessed int    `json:"usersProcessed"`
	EmailsSent     int    `json:"emailsSent"`
	Skipped        int    `json:"skipped"`
	Failed         int    `json:"failed"`
	Unknown        int    `json:"unknown"`
}

// Handler จัดการ /api/internal/jobs/daily-digest และ /api/notifications/unsubscribe
type Handler struct {
	pool   *pgxpool.Pool
	q      *dbgen.Queries
	sender Sender
	cfg    Config
	now    func() time.Time
}

// NewHandler สร้าง Handler
func NewHandler(pool *pgxpool.Pool, sender Sender, cfg Config, now func() time.Time) *Handler {
	if now == nil {
		now = time.Now
	}
	return &Handler{pool: pool, q: dbgen.New(pool), sender: sender, cfg: cfg, now: now}
}

func (h *Handler) unsubSecret() string {
	if h.cfg.UnsubscribeSecret != "" {
		return h.cfg.UnsubscribeSecret
	}
	return h.cfg.InternalJobSecret
}

// Register ผูก route ใต้ /api (ไม่ต้องมี session cookie)
func (h *Handler) Register(api *echo.Group) {
	api.POST("/internal/jobs/daily-digest", h.runDailyDigest)
	api.GET("/notifications/unsubscribe", h.unsubscribePage)
	api.POST("/notifications/unsubscribe", h.unsubscribeConfirm)
}

func (h *Handler) checkInternalSecret(c *echo.Context) bool {
	if h.cfg.InternalJobSecret == "" {
		return false
	}
	got := strings.TrimSpace(c.Request().Header.Get("X-Internal-Secret"))
	if got == "" {
		authz := strings.TrimSpace(c.Request().Header.Get("Authorization"))
		if strings.HasPrefix(authz, "Bearer ") {
			got = strings.TrimSpace(strings.TrimPrefix(authz, "Bearer "))
		}
	}
	if len(got) != len(h.cfg.InternalJobSecret) {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(got), []byte(h.cfg.InternalJobSecret)) == 1
}

func (h *Handler) runDailyDigest(c *echo.Context) error {
	if !h.checkInternalSecret(c) {
		return echo.ErrUnauthorized
	}
	summary, err := h.RunDailyDigest(c.Request().Context())
	if err != nil {
		return err
	}
	return c.JSON(http.StatusOK, summary)
}

// RunDailyDigest สร้างรายการแจ้งเตือนของวันนี้และส่งอีเมลสรุปวันละ 1 ฉบับต่อผู้ใช้
func (h *Handler) RunDailyDigest(ctx context.Context) (RunSummary, error) {
	today := domain.BangkokToday(h.now())
	tomorrow := today.AddDate(0, 0, 1)
	in3Days := today.AddDate(0, 0, 3)
	todayStr := today.Format(domain.DateLayout)

	summary := RunSummary{Date: todayStr}

	// 1. ข้ามรายการ pending ที่ค้างจากวันก่อน เพื่อไม่ให้ส่งเรื่องเก่าย้อนหลังเมื่อผู้ใช้เปิดแจ้งเตือนใหม่ (DESIGN.md › B8)
	if _, err := h.q.SkipStalePendingNotifications(ctx, today); err != nil {
		return summary, err
	}

	// 2. สร้างรายการแจ้งเตือนสำหรับวันนี้ (ON CONFLICT DO NOTHING กันส่งซ้ำ)
	if _, err := h.q.InsertDeadlineNotifications(ctx, dbgen.InsertDeadlineNotificationsParams{
		Today: today, In1Day: tomorrow, In3Days: in3Days,
	}); err != nil {
		return summary, err
	}
	if _, err := h.q.InsertFollowUpNotifications(ctx, today); err != nil {
		return summary, err
	}
	if _, err := h.q.InsertInterviewNotifications(ctx, dbgen.InsertInterviewNotificationsParams{
		Today: today, Tomorrow: tomorrow,
	}); err != nil {
		return summary, err
	}

	// 3. ดึงรายชื่อผู้ใช้ที่มีรายการ pending วันนี้ แล้วจัดการทีละคนใน transaction
	userIDs, err := h.q.ListUsersWithPendingNotificationsForDate(ctx, today)
	if err != nil {
		return summary, err
	}
	for _, uid := range userIDs {
		res, err := h.processUser(ctx, uid, today, tomorrow, in3Days)
		if err != nil {
			slog.Error("daily digest user failed", "user_id", httpx.UUIDString(uid), "err", err)
			continue
		}
		summary.UsersProcessed++
		summary.EmailsSent += res.sent
		summary.Skipped += res.skipped
		summary.Failed += res.failed
		summary.Unknown += res.unknown
	}
	return summary, nil
}

type userResult struct {
	sent, skipped, failed, unknown int
}

func (h *Handler) processUser(ctx context.Context, userID pgtype.UUID, today, tomorrow, in3Days time.Time) (userResult, error) {
	var res userResult
	tx, err := h.pool.Begin(ctx)
	if err != nil {
		return res, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := h.q.WithTx(tx)

	rows, err := q.LockPendingNotificationsForUser(ctx, dbgen.LockPendingNotificationsForUserParams{
		UserID: userID,
		Today:  today,
	})
	if err != nil {
		return res, err
	}
	if len(rows) == 0 {
		return res, tx.Commit(ctx)
	}

	var validRows []dbgen.LockPendingNotificationsForUserRow
	var items []DigestItem
	for _, r := range rows {
		ok, detailDate, err := isStillValid(ctx, q, r, today, tomorrow, in3Days)
		if err != nil {
			return res, err
		}
		if !ok {
			if err := q.MarkNotificationStatus(ctx, dbgen.MarkNotificationStatusParams{ID: r.ID, SendStatus: "skipped"}); err != nil {
				return res, err
			}
			res.skipped++
			continue
		}
		validRows = append(validRows, r)
		items = append(items, DigestItem{
			ApplicationID: httpx.UUIDString(r.ApplicationID),
			Kind:          r.Kind,
			CompanyName:   r.CompanyName,
			Position:      r.Position,
			DetailDate:    detailDate,
		})
	}

	if len(validRows) == 0 {
		return res, tx.Commit(ctx)
	}

	first := validRows[0]
	unsubToken, err := SignUnsubscribeToken(h.unsubSecret(), userID)
	if err != nil {
		return res, err
	}
	unsubURL := strings.TrimRight(h.cfg.BaseURL, "/") + "/api/notifications/unsubscribe?token=" + url.QueryEscape(unsubToken)
	rendered := RenderDigest(first.Locale, h.cfg.BaseURL, unsubURL, items)
	idempKey := fmt.Sprintf("daily-digest-%s-%s", today.Format(domain.DateLayout), httpx.UUIDString(userID))

	sendStatus := "sent"
	if h.sender == nil {
		sendStatus = "failed"
		res.failed += len(validRows)
	} else if err := h.sender.Send(ctx, EmailMessage{
		To:             first.Email,
		Subject:        rendered.Subject,
		HTML:           rendered.HTML,
		Text:           rendered.Text,
		IdempotencyKey: idempKey,
		Headers: map[string]string{
			"List-Unsubscribe":      "<" + unsubURL + ">",
			"List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
		},
	}); err != nil {
		if errors.Is(err, ErrAmbiguousDelivery) {
			sendStatus = "unknown"
			res.unknown += len(validRows)
		} else {
			sendStatus = "failed"
			res.failed += len(validRows)
		}
		slog.Warn("daily digest send error", "user_id", httpx.UUIDString(userID), "status", sendStatus)
	} else {
		res.sent = 1
	}

	for _, r := range validRows {
		if err := q.MarkNotificationStatus(ctx, dbgen.MarkNotificationStatusParams{ID: r.ID, SendStatus: sendStatus}); err != nil {
			return res, err
		}
	}
	return res, tx.Commit(ctx)
}

func isStillValid(ctx context.Context, q *dbgen.Queries, r dbgen.LockPendingNotificationsForUserRow, today, tomorrow, in3Days time.Time) (bool, string, error) {
	if !r.EmailNotificationsEnabled {
		return false, "", nil
	}
	switch r.Kind {
	case "deadline":
		if r.Status != "interested" || r.DeadlineDate == nil {
			return false, "", nil
		}
		if r.DeadlineDate.Equal(tomorrow) || r.DeadlineDate.Equal(in3Days) {
			return true, r.DeadlineDate.Format(domain.DateLayout), nil
		}
		return false, "", nil
	case "follow_up":
		if r.Status != "waiting" || r.FollowUpDate == nil {
			return false, "", nil
		}
		if r.FollowUpDate.Equal(today) {
			return true, r.FollowUpDate.Format(domain.DateLayout), nil
		}
		return false, "", nil
	case "interview":
		if r.Status == "rejected" || r.Status == "declined" || r.Status == "withdrawn" {
			return false, "", nil
		}
		has, err := q.HasInterviewOnDate(ctx, dbgen.HasInterviewOnDateParams{
			ApplicationID: r.ApplicationID,
			TargetDate:    tomorrow,
		})
		if err != nil {
			return false, "", err
		}
		if !has {
			return false, "", nil
		}
		return true, tomorrow.Format(domain.DateLayout), nil
	default:
		return false, "", nil
	}
}

// unsubscribePage (GET) แสดงหน้ายืนยันเท่านั้น ห้ามเปลี่ยนข้อมูลในฐานข้อมูล (DESIGN.md › B7, B8)
func (h *Handler) unsubscribePage(c *echo.Context) error {
	token := strings.TrimSpace(c.QueryParam("token"))
	uid, err := VerifyUnsubscribeToken(h.unsubSecret(), token)
	if err != nil {
		return h.renderUnsubHTML(c, http.StatusBadRequest, "th", false, "", "ลิงก์ปิดการแจ้งเตือนไม่ถูกต้องหรือหมดอายุ")
	}
	user, err := h.q.GetUser(c.Request().Context(), uid)
	if err != nil {
		return h.renderUnsubHTML(c, http.StatusNotFound, "th", false, "", "ไม่พบบัญชีผู้ใช้")
	}
	if strings.Contains(c.Request().Header.Get("Accept"), "application/json") {
		return c.JSON(http.StatusOK, map[string]any{
			"valid":   true,
			"locale":  user.Locale,
			"enabled": user.EmailNotificationsEnabled,
		})
	}
	return h.renderUnsubHTML(c, http.StatusOK, user.Locale, true, token, "")
}

// unsubscribeConfirm (POST) ปิดการแจ้งเตือนทางอีเมลจริง รองรับทั้ง form จากหน้ายืนยัน, JSON และ RFC 8058 one-click
func (h *Handler) unsubscribeConfirm(c *echo.Context) error {
	token := strings.TrimSpace(c.QueryParam("token"))
	if token == "" {
		token = strings.TrimSpace(c.FormValue("token"))
	}
	if token == "" {
		var body struct {
			Token string `json:"token"`
		}
		if err := httpx.DecodeJSON(c, &body); err == nil {
			token = strings.TrimSpace(body.Token)
		}
	}
	uid, err := VerifyUnsubscribeToken(h.unsubSecret(), token)
	if err != nil {
		return httpx.BadRequest("invalid unsubscribe token")
	}
	ctx := c.Request().Context()
	n, err := h.q.DisableUserEmailNotifications(ctx, uid)
	if err != nil {
		return err
	}
	if n == 0 {
		return echo.ErrNotFound
	}
	locale := "th"
	if u, err := h.q.GetUser(ctx, uid); err == nil {
		locale = u.Locale
	}
	if strings.Contains(c.Request().Header.Get("Accept"), "application/json") {
		return c.JSON(http.StatusOK, map[string]any{"emailNotificationsEnabled": false})
	}
	msg := "ปิดการแจ้งเตือนทางอีเมลแล้ว คุณยังดูรายการทั้งหมดได้ตามปกติใน JobJum และเปิดใหม่ได้ทุกเมื่อในหน้าตั้งค่า"
	if locale == "en" {
		msg = "Email notifications are now turned off. You can still view everything in JobJum and turn them back on anytime in Settings."
	}
	return h.renderUnsubHTML(c, http.StatusOK, locale, false, "", msg)
}

func (h *Handler) renderUnsubHTML(c *echo.Context, status int, locale string, showConfirm bool, token, message string) error {
	lang := "th"
	title := "ปิดการแจ้งเตือนทางอีเมล — JobJum"
	heading := "ปิดการแจ้งเตือนทางอีเมล"
	desc := "กดปุ่มด้านล่างเพื่อยืนยันการปิดอีเมลสรุปประจำวัน หน้าเว็บ JobJum จะยังแสดงรายการของคุณตามปกติ"
	btnLabel := "ยืนยันปิดการแจ้งเตือน"
	homeLabel := "ไปที่ JobJum"
	if locale == "en" {
		lang = "en"
		title = "Turn off email notifications — JobJum"
		heading = "Turn off email notifications"
		desc = "Confirm below to stop daily summary emails. Your items on JobJum will continue to show as normal."
		btnLabel = "Confirm turn off"
		homeLabel = "Open JobJum"
	}

	var body string
	if showConfirm {
		body = fmt.Sprintf(
			`<p style="color:#5A6A82;font-size:14px;line-height:1.6;">%s</p>`+
				`<form method="POST" action="/api/notifications/unsubscribe" style="margin-top:20px;">`+
				`<input type="hidden" name="token" value="%s">`+
				`<button type="submit" style="background:#1F66E5;color:#FFFFFF;border:none;border-radius:10px;padding:10px 18px;font-size:14px;font-weight:600;cursor:pointer;">%s</button>`+
				`</form>`,
			html.EscapeString(desc), html.EscapeString(token), html.EscapeString(btnLabel),
		)
	} else {
		body = fmt.Sprintf(
			`<p style="color:#0F172A;font-size:14px;line-height:1.6;">%s</p>`+
				`<p style="margin-top:20px;"><a href="%s/app" style="color:#1F66E5;font-size:14px;font-weight:600;">%s</a></p>`,
			html.EscapeString(message), html.EscapeString(strings.TrimRight(h.cfg.BaseURL, "/")), html.EscapeString(homeLabel),
		)
	}

	page := fmt.Sprintf(
		`<!doctype html><html lang="%s"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>%s</title></head>`+
			`<body style="font-family:sans-serif;background:#F5F7FB;color:#0F172A;padding:32px 16px;">`+
			`<main style="max-width:460px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E7F0;border-radius:12px;padding:28px;">`+
			`<h1 style="font-size:20px;margin:0 0 12px;">%s</h1>%s</main></body></html>`,
		lang, html.EscapeString(title), html.EscapeString(heading), body,
	)
	return c.HTML(status, page)
}
