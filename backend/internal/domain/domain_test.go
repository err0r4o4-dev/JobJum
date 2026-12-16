package domain_test

import (
	"testing"
	"time"

	"jobjum/backend/internal/domain"
)

func TestBangkokTodayAtUTCBoundary(t *testing.T) {
	cases := []struct {
		utc  string
		want string
	}{
		{"2026-12-17T16:59:59Z", "2026-12-17"}, // 23:59:59 ที่กรุงเทพ
		{"2026-12-17T17:00:00Z", "2026-12-18"}, // 00:00 ที่กรุงเทพ วันถัดไป
		{"2026-12-31T17:30:00Z", "2027-01-01"}, // ข้ามปี
		{"2026-12-17T00:00:00Z", "2026-12-17"},
	}
	for _, c := range cases {
		now, _ := time.Parse(time.RFC3339, c.utc)
		got := domain.BangkokToday(now)
		if got.Format(domain.DateLayout) != c.want {
			t.Errorf("BangkokToday(%s) = %s, want %s", c.utc, got.Format(domain.DateLayout), c.want)
		}
		if got.Location() != time.UTC || got.Hour() != 0 {
			t.Errorf("date must be UTC midnight for the date column, got %v", got)
		}
	}
}

func TestParseDate(t *testing.T) {
	d, err := domain.ParseDate("2026-02-28")
	if err != nil || d.Format(domain.DateLayout) != "2026-02-28" {
		t.Fatalf("ParseDate = %v %v", d, err)
	}
	for _, bad := range []string{"2026-02-30", "28/02/2026", "", "2026-2-1"} {
		if _, err := domain.ParseDate(bad); err == nil {
			t.Errorf("ParseDate(%q) should fail", bad)
		}
	}
}

func TestStatusRules(t *testing.T) {
	if domain.CountsAsApplied("interested") {
		t.Error("interested must not count as applied")
	}
	for _, s := range []string{"waiting", "interview", "offer", "accepted", "rejected", "declined", "withdrawn"} {
		if !domain.CountsAsApplied(s) {
			t.Errorf("%s should count as applied", s)
		}
		if !domain.IsStatus(s) {
			t.Errorf("%s should be a status", s)
		}
	}
	if domain.IsStatus("silent") {
		t.Error(`"ยังเงียบ" must not be a status`)
	}
	if !domain.IsInitialStatus("interested") || !domain.IsInitialStatus("waiting") || domain.IsInitialStatus("offer") {
		t.Error("initial status must be interested or waiting")
	}
}
