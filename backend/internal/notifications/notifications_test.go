package notifications_test

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"

	"jobjum/backend/internal/apitest"
	"jobjum/backend/internal/notifications"
)

func triggerDigest(t *testing.T, env *apitest.Env) notifications.RunSummary {
	t.Helper()
	r := env.DoWithHeaders(http.MethodPost, "/api/internal/jobs/daily-digest", nil, nil, map[string]string{
		"Authorization": "Bearer " + apitest.InternalSecret,
	}).Expect(t, http.StatusOK)
	var out notifications.RunSummary
	r.JSON(t, &out)
	return out
}

func TestDailyDigestRequiresSecret(t *testing.T) {
	env := apitest.New(t)
	env.DoWithHeaders(http.MethodPost, "/api/internal/jobs/daily-digest", nil, nil, nil).
		Expect(t, http.StatusUnauthorized)
	env.DoWithHeaders(http.MethodPost, "/api/internal/jobs/daily-digest", nil, nil, map[string]string{
		"Authorization": "Bearer wrong-secret",
	}).Expect(t, http.StatusUnauthorized)
}

func TestDailyDigestSelectionIdempotencyAndNeutralSubject(t *testing.T) {
	env := apitest.New(t)
	// 2026-06-15 02:00 UTC = 2026-06-15 09:00 Asia/Bangkok
	env.Now = time.Date(2026, 6, 15, 2, 0, 0, 0, time.UTC)

	alice := env.Login("alice")

	// 1. deadline ใน 3 วัน (2026-06-18) สถานะ interested -> ต้องเข้าสรุป
	env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName":  "SecretCorp",
		"position":     "Backend",
		"jobType":      "full_time",
		"status":       "interested",
		"deadlineDate": "2026-06-18",
	}, &alice).Expect(t, http.StatusCreated)

	// 2. follow_up วันนี้ (2026-06-15) สถานะ waiting -> ต้องเข้าสรุป
	env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName":  "WaitCorp",
		"position":     "Frontend",
		"jobType":      "full_time",
		"status":       "waiting",
		"appliedDate":  "2026-06-01",
		"followUpDate": "2026-06-15",
	}, &alice).Expect(t, http.StatusCreated)

	// 3. interview พรุ่งนี้ (2026-06-16 09:30 Bangkok = 02:30 UTC) -> ต้องเข้าสรุป
	ivAppRes := env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName": "InterviewCorp",
		"position":    "SRE",
		"jobType":     "full_time",
		"status":      "waiting",
	}, &alice).Expect(t, http.StatusCreated)
	var ivApp struct {
		ID string `json:"id"`
	}
	ivAppRes.JSON(t, &ivApp)
	env.Do(http.MethodPost, "/api/applications/"+ivApp.ID+"/interviews", map[string]any{
		"round":    "Technical",
		"startsAt": "2026-06-16T02:30:00Z",
	}, &alice).Expect(t, http.StatusCreated)

	// รัน job ครั้งแรก -> รวมเป็นอีเมลฉบับเดียวต่อผู้ใช้ต่อวัน
	sum1 := triggerDigest(t, env)
	if sum1.Date != "2026-06-15" || sum1.EmailsSent != 1 {
		t.Fatalf("sum1 = %+v, want 1 email sent on 2026-06-15", sum1)
	}
	if len(env.Mailer.Sent) != 1 {
		t.Fatalf("sent emails = %d, want 1", len(env.Mailer.Sent))
	}
	msg := env.Mailer.Sent[0]

	// หัวข้ออีเมลต้องเป็นกลาง ไม่มีชื่อบริษัทหรือคำว่าสมัครงาน (DESIGN.md › B8)
	subjLower := strings.ToLower(msg.Subject)
	for _, forbidden := range []string{"secretcorp", "waitcorp", "interviewcorp", "สมัครงาน", "job", "application"} {
		if strings.Contains(subjLower, forbidden) {
			t.Fatalf("subject %q must not contain %q", msg.Subject, forbidden)
		}
	}
	// มี Idempotency-Key และ List-Unsubscribe + List-Unsubscribe-Post (RFC 8058)
	if msg.IdempotencyKey == "" {
		t.Fatal("missing Idempotency-Key")
	}
	if !strings.Contains(msg.Headers["List-Unsubscribe"], "/api/notifications/unsubscribe?token=") {
		t.Fatalf("unexpected List-Unsubscribe: %q", msg.Headers["List-Unsubscribe"])
	}
	if msg.Headers["List-Unsubscribe-Post"] != "List-Unsubscribe=One-Click" {
		t.Fatalf("unexpected List-Unsubscribe-Post: %q", msg.Headers["List-Unsubscribe-Post"])
	}
	// เนื้อหามีครบทั้ง 3 บริษัท และลิงก์ไปหน้ารายละเอียด
	for _, want := range []string{"SecretCorp", "WaitCorp", "InterviewCorp", "/app/applications/"} {
		if !strings.Contains(msg.HTML, want) {
			t.Fatalf("email HTML missing %q", want)
		}
	}

	// รัน job ซ้ำในวันเดียวกัน -> ห้ามส่งอีเมลซ้ำ
	sum2 := triggerDigest(t, env)
	if sum2.EmailsSent != 0 || len(env.Mailer.Sent) != 1 {
		t.Fatalf("second run sent duplicate email: sum2=%+v sent=%d", sum2, len(env.Mailer.Sent))
	}
}

func TestStatusChangeBeforeSendSkipsNotification(t *testing.T) {
	env := apitest.New(t)
	env.Now = time.Date(2026, 6, 15, 2, 0, 0, 0, time.UTC)
	alice := env.Login("alice")

	// สร้างใบสมัคร interested ที่ deadline อีก 1 วัน (2026-06-16)
	res := env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName":  "FastApply",
		"position":     "Dev",
		"jobType":      "full_time",
		"status":       "interested",
		"deadlineDate": "2026-06-16",
	}, &alice).Expect(t, http.StatusCreated)
	var app struct {
		ID string `json:"id"`
	}
	res.JSON(t, &app)

	// จำลองว่ามีรายการ pending ถูกสร้างไว้แล้ว จากนั้นผู้ใช้เปลี่ยนสถานะเป็น waiting (ยื่นแล้ว)
	_, err := env.Pool.Exec(context.Background(),
		`INSERT INTO notifications (application_id, kind, due_date, send_status) VALUES ($1, 'deadline', '2026-06-15', 'pending')`,
		app.ID,
	)
	if err != nil {
		t.Fatal(err)
	}
	env.Do(http.MethodPost, "/api/applications/"+app.ID+"/status", map[string]any{
		"status": "waiting",
	}, &alice).Expect(t, http.StatusOK)

	// รัน job -> ต้องเช็กสถานะล่าสุดแล้วเปลี่ยนเป็น skipped ไม่ส่งอีเมลเตือนปิดรับ
	sum := triggerDigest(t, env)
	if sum.EmailsSent != 0 || sum.Skipped != 1 {
		t.Fatalf("sum = %+v, want 0 sent and 1 skipped", sum)
	}
	var status string
	if err := env.Pool.QueryRow(context.Background(),
		`SELECT send_status FROM notifications WHERE application_id = $1 AND kind = 'deadline'`, app.ID,
	).Scan(&status); err != nil {
		t.Fatal(err)
	}
	if status != "skipped" {
		t.Fatalf("send_status = %q, want skipped", status)
	}
}

func TestUnsubscribeGetDoesNotMutateAndReEnableDoesNotSendOldItems(t *testing.T) {
	env := apitest.New(t)
	env.Now = time.Date(2026, 6, 15, 2, 0, 0, 0, time.UTC)
	alice := env.Login("alice")

	// สร้างใบสมัครที่มี follow_up วันนี้ (2026-06-15)
	env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName":  "OldFollowUp",
		"position":     "Dev",
		"jobType":      "full_time",
		"status":       "waiting",
		"appliedDate":  "2026-06-01",
		"followUpDate": "2026-06-15",
	}, &alice).Expect(t, http.StatusCreated)

	tok, err := notifications.SignUnsubscribeToken(apitest.InternalSecret, alice.Row.ID)
	if err != nil {
		t.Fatal(err)
	}

	// GET ลิงก์ปิดการแจ้งเตือน -> แสดงหน้ายืนยันเท่านั้น ห้ามเปลี่ยนสถานะใน DB
	env.DoWithHeaders(http.MethodGet, "/api/notifications/unsubscribe?token="+tok, nil, nil, nil).
		Expect(t, http.StatusOK)
	var me struct {
		EmailNotificationsEnabled bool `json:"emailNotificationsEnabled"`
	}
	env.Do(http.MethodGet, "/api/me", nil, &alice).Expect(t, http.StatusOK).JSON(t, &me)
	if !me.EmailNotificationsEnabled {
		t.Fatal("GET /api/notifications/unsubscribe must NOT disable notifications")
	}

	// POST ปิดการแจ้งเตือนจริง (ไม่ต้องมี Origin header เพราะ email client / form ส่งมาได้)
	env.DoWithHeaders(http.MethodPost, "/api/notifications/unsubscribe?token="+tok, nil, nil, map[string]string{
		"Accept": "application/json",
	}).Expect(t, http.StatusOK)
	env.Do(http.MethodGet, "/api/me", nil, &alice).Expect(t, http.StatusOK).JSON(t, &me)
	if me.EmailNotificationsEnabled {
		t.Fatal("POST /api/notifications/unsubscribe should disable notifications")
	}

	// ปิดแจ้งเตือนแล้ว: หน้า /app (/api/today) ยังต้องแสดงรายการตามปกติ
	todayRes := env.Do(http.MethodGet, "/api/today", nil, &alice).Expect(t, http.StatusOK)
	var todayBody struct {
		FollowUpsDue []map[string]any `json:"followUpsDue"`
	}
	if err := json.Unmarshal(todayRes.Body, &todayBody); err != nil || len(todayBody.FollowUpsDue) != 1 {
		t.Fatalf("today should still show items when notifications disabled: %s", todayRes.Body)
	}

	// รัน job วันที่ 15 -> ไม่ส่งเพราะปิดแจ้งเตือนอยู่
	sum15 := triggerDigest(t, env)
	if sum15.EmailsSent != 0 {
		t.Fatalf("should not send when disabled: %+v", sum15)
	}

	// วันถัดมา (2026-06-16) ผู้ใช้เปิดแจ้งเตือนใหม่ -> ห้ามส่งเรื่องเก่าของวันที่ 15 ย้อนหลัง
	env.Now = time.Date(2026, 6, 16, 2, 0, 0, 0, time.UTC)
	env.Do(http.MethodPatch, "/api/me", map[string]any{"emailNotificationsEnabled": true}, &alice).
		Expect(t, http.StatusOK)
	sum16 := triggerDigest(t, env)
	if sum16.EmailsSent != 0 || len(env.Mailer.Sent) != 0 {
		t.Fatalf("re-enabling notifications must not send old items retroactively: %+v", sum16)
	}
}

func TestAmbiguousDeliveryMarkedUnknownAndNotRetried(t *testing.T) {
	env := apitest.New(t)
	env.Now = time.Date(2026, 6, 15, 2, 0, 0, 0, time.UTC)
	alice := env.Login("alice")

	env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName":  "TimeoutCo",
		"position":     "Dev",
		"jobType":      "full_time",
		"status":       "waiting",
		"appliedDate":  "2026-06-01",
		"followUpDate": "2026-06-15",
	}, &alice).Expect(t, http.StatusCreated)

	env.Mailer.Err = notifications.ErrAmbiguousDelivery
	sum1 := triggerDigest(t, env)
	if sum1.Unknown != 1 || sum1.EmailsSent != 0 {
		t.Fatalf("sum1 = %+v, want unknown=1", sum1)
	}

	// รันซ้ำแม้ mailer หาย error แล้ว ต้องไม่ส่งซ้ำอัตโนมัติ (สถานะเป็น unknown ไม่ใช่ pending)
	env.Mailer.Err = nil
	sum2 := triggerDigest(t, env)
	if sum2.EmailsSent != 0 || len(env.Mailer.Sent) != 0 {
		t.Fatalf("unknown notifications must not be auto-retried: %+v", sum2)
	}
}
