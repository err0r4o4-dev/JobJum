package calendar_test

import (
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"jobjum/backend/internal/apitest"
	"jobjum/backend/internal/calendar"
)

func TestCalendarEventsAndBangkokBoundary(t *testing.T) {
	env := apitest.New(t)
	// 2026-06-30 18:00 UTC = 2026-07-01 01:00 Asia/Bangkok
	env.Now = time.Date(2026, 6, 30, 18, 0, 0, 0, time.UTC)

	alice := env.Login("alice")
	bob := env.Login("bob")

	res := env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName":  "LINE Thailand",
		"position":     "Go Developer",
		"jobType":      "full_time",
		"status":       "waiting",
		"deadlineDate": "2026-07-05",
		"appliedDate":  "2026-07-01",
		"followUpDate": "2026-07-15",
	}, &alice).Expect(t, http.StatusCreated)
	var app struct {
		ID string `json:"id"`
	}
	_ = json.Unmarshal(res.Body, &app)

	// Interview at 2026-07-01 00:30 Bangkok (= 2026-06-30 17:30 UTC) -> must appear on 2026-07-01!
	env.Do(http.MethodPost, "/api/applications/"+app.ID+"/interviews", map[string]any{
		"round":    "HR Call",
		"startsAt": "2026-06-30T17:30:00Z",
	}, &alice).Expect(t, http.StatusCreated)

	// Bob's application in same month must not leak
	env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName":  "Bob Co",
		"position":     "Dev",
		"jobType":      "full_time",
		"status":       "interested",
		"deadlineDate": "2026-07-10",
	}, &bob).Expect(t, http.StatusCreated)

	calRes := env.Do(http.MethodGet, "/api/calendar?from=2026-07-01&to=2026-07-31", nil, &alice).Expect(t, http.StatusOK)
	var out calendar.Response
	if err := json.Unmarshal(calRes.Body, &out); err != nil {
		t.Fatal(err)
	}
	if out.Today != "2026-07-01" {
		t.Fatalf("today = %q, want 2026-07-01", out.Today)
	}
	if len(out.Events) != 3 {
		t.Fatalf("expected 3 events (interview, deadline, follow_up), got %+v", out.Events)
	}
	if out.Events[0].Kind != calendar.KindInterview || out.Events[0].Date != "2026-07-01" {
		t.Fatalf("first event = %+v, want interview on 2026-07-01", out.Events[0])
	}
	if out.Events[1].Kind != calendar.KindDeadline || out.Events[1].Date != "2026-07-05" {
		t.Fatalf("second event = %+v", out.Events[1])
	}
	if out.Events[2].Kind != calendar.KindFollowUp || out.Events[2].Date != "2026-07-15" {
		t.Fatalf("third event = %+v", out.Events[2])
	}

	// Invalid range -> 400
	env.Do(http.MethodGet, "/api/calendar?from=2026-07-31&to=2026-07-01", nil, &alice).Expect(t, http.StatusBadRequest)
}
