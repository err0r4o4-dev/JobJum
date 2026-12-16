package applications

import (
	"time"
	"unicode/utf8"

	"jobjum/backend/internal/domain"
	"jobjum/backend/internal/duplicatecheck"
	"jobjum/backend/internal/platform/httpx"
)

// fields คือข้อมูลใบสมัครที่ผู้ใช้แก้ได้ (ไม่รวมสถานะ)
type fields struct {
	Position      string
	JobType       string
	URL           *string
	NormalizedURL *string
	Domain        string
	Channel       *string
	Location      *string
	SalaryMin     *int32
	SalaryMax     *int32
	DeadlineDate  *time.Time
	AppliedDate   *time.Time
	FollowUpDate  *time.Time
	Notes         string
}

func tooLong(s *string, max int) bool {
	return s != nil && utf8.RuneCountInString(*s) > max
}

// validate ตรวจทุกช่องฝั่ง server (DESIGN.md › B10)
func (f *fields) validate() error {
	switch {
	case f.Position == "" || utf8.RuneCountInString(f.Position) > 200:
		return httpx.BadRequest("position is required (max 200 characters)")
	case !domain.IsJobType(f.JobType):
		return httpx.BadRequest("jobType is invalid")
	case tooLong(f.URL, 2000):
		return httpx.BadRequest("url is too long")
	case tooLong(f.Channel, 100):
		return httpx.BadRequest("channel is too long")
	case tooLong(f.Location, 200):
		return httpx.BadRequest("location is too long")
	case utf8.RuneCountInString(f.Notes) > 5000:
		return httpx.BadRequest("notes is too long")
	case (f.SalaryMin != nil && *f.SalaryMin < 0) || (f.SalaryMax != nil && *f.SalaryMax < 0):
		return httpx.BadRequest("salary must not be negative")
	case f.SalaryMin != nil && f.SalaryMax != nil && *f.SalaryMin > *f.SalaryMax:
		return httpx.BadRequest("salaryMin must not exceed salaryMax")
	}
	return nil
}

// setURL ตรวจลิงก์และเก็บรูปที่ normalize แล้วไว้ใช้เช็กซ้ำ (parse อย่างเดียว ไม่เปิดลิงก์)
func (f *fields) setURL(raw *string) error {
	raw = httpx.TrimOptional(raw)
	f.URL, f.NormalizedURL, f.Domain = nil, nil, ""
	if raw == nil {
		return nil
	}
	n, err := duplicatecheck.NormalizeURL(*raw)
	if err != nil {
		return httpx.BadRequest("url must be an http or https link")
	}
	f.URL, f.NormalizedURL = raw, &n.URL
	if !duplicatecheck.IsSharedDomain(n.Domain) {
		f.Domain = n.Domain
	}
	return nil
}

func parseOptionalDate(s *string, name string) (*time.Time, error) {
	s = httpx.TrimOptional(s)
	if s == nil {
		return nil, nil
	}
	d, err := domain.ParseDate(*s)
	if err != nil {
		return nil, httpx.BadRequest(name + " must be YYYY-MM-DD")
	}
	return &d, nil
}
