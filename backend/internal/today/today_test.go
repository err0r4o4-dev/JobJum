package today_test

import (
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"jobjum/backend/internal/apitest"
	"jobjum/backend/internal/today"
)

func TestTodayBangkokBoundaryAndSilentCondition(t *testing.T) {
	// 2026-06-15 18:30 UTC = 2026-06-16 01:30 Asia/Bangkok (ข้ามเที่ยงคืนไทยแล้ว แต่ยังเป็นวันที่ 15 ใน UTC)
	env := apitest.New(t)
	env.Now = time.Date(2026, 6, 15, 18, 30, 0, 0, time.UTC)

	alice := env.Login("alice")
	bob := env.Login("bob")

	// 1. waiting ที่ follow_up_date = 2026-06-16 (วันนี้ตามเวลาไทย) -> อยู่ใน followUpsDue ไม่ใช่ silent
	env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName":  "DueToday Co",
		"position":     "Backend",
		"jobType":      "full_time",
		"status":       "waiting",
		"appliedDate":  "2026-06-02",
		"followUpDate": "2026-06-16",
	}, &alice).Expect(t, http.StatusCreated)

	// 2. waiting ที่ follow_up_date = 2026-06-15 (เมื่อวานตามเวลาไทย แต่วันนี้ใน UTC!) -> ต้องถือว่า "ยังเงียบ"
	env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName":  "Silent Co",
		"position":     "Frontend",
		"jobType":      "full_time",
		"status":       "waiting",
		"appliedDate":  "2026-06-01",
		"followUpDate": "2026-06-15",
	}, &alice).Expect(t, http.StatusCreated)

	// 3. interested ที่ deadline ภายใน 7 วัน (2026-06-20) -> อยู่ใน upcomingDeadlines และไม่ถูกนับใน appliedTotal
	env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName":  "Soon Co",
		"position":     "Intern",
		"jobType":      "internship",
		"status":       "interested",
		"deadlineDate": "2026-06-20",
	}, &alice).Expect(t, http.StatusCreated)

	// 4. interested ที่ deadline เกิน 7 วัน (2026-06-30) -> ไม่แสดงใน upcomingDeadlines
	env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName":  "Far Co",
		"position":     "Intern",
		"jobType":      "internship",
		"status":       "interested",
		"deadlineDate": "2026-06-30",
	}, &alice).Expect(t, http.StatusCreated)

	// 5. นัดสัมภาษณ์เวลา 2026-06-15T19:00:00Z (= 2026-06-16 02:00 ไทย = วันนี้!)
	ivAppRes := env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName": "Interview Co",
		"position":    "SRE",
		"jobType":     "full_time",
		"status":      "waiting",
	}, &alice).Expect(t, http.StatusCreated)
	var ivApp struct {
		ID string `json:"id"`
	}
	_ = json.Unmarshal(ivAppRes.Body, &ivApp)
	env.Do(http.MethodPost, "/api/applications/"+ivApp.ID+"/interviews", map[string]any{
		"round":    "Round 1",
		"startsAt": "2026-06-15T19:00:00Z",
	}, &alice).Expect(t, http.StatusCreated)

	// Bob มีข้อมูลของตัวเอง ต้องไม่ปนมาที่ Alice
	env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName":  "Bob Secret Co",
		"position":     "CEO",
		"jobType":      "full_time",
		"status":       "waiting",
		"followUpDate": "2026-06-15",
	}, &bob).Expect(t, http.StatusCreated)

	res := env.Do(http.MethodGet, "/api/today", nil, &alice).Expect(t, http.StatusOK)
	var out today.Response
	if err := json.Unmarshal(res.Body, &out); err != nil {
		t.Fatal(err)
	}
	if out.Today != "2026-06-16" {
		t.Fatalf("today = %q, want 2026-06-16 (Asia/Bangkok)", out.Today)
	}
	if out.Total != 5 || out.AppliedTotal != 3 {
		t.Fatalf("total=%d appliedTotal=%d, want 5 and 3 (interested must not count as applied)", out.Total, out.AppliedTotal)
	}
	if len(out.FollowUpsDue) != 1 || out.FollowUpsDue[0].CompanyName != "DueToday Co" {
		t.Fatalf("followUpsDue = %+v", out.FollowUpsDue)
	}
	if len(out.SilentApplications) != 1 || out.SilentApplications[0].CompanyName != "Silent Co" {
		t.Fatalf("silentApplications = %+v", out.SilentApplications)
	}
	if len(out.UpcomingDeadlines) != 1 || out.UpcomingDeadlines[0].CompanyName != "Soon Co" {
		t.Fatalf("upcomingDeadlines = %+v", out.UpcomingDeadlines)
	}
	if len(out.UpcomingInterviews) != 1 || !out.UpcomingInterviews[0].IsToday {
		t.Fatalf("upcomingInterviews = %+v", out.UpcomingInterviews)
	}
	if len(out.PendingChecklist) == 0 {
		t.Fatal("expected pending checklist items from newly created applications")
	}
	if len(out.RecentApplications) != 5 {
		t.Fatalf("recentApplications = %d, want 5", len(out.RecentApplications))
	}
}
