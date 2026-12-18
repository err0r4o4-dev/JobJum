package applications

import (
	"time"

	"jobjum/backend/internal/checklist"
	"jobjum/backend/internal/companies"
	"jobjum/backend/internal/dbgen"
	"jobjum/backend/internal/domain"
	"jobjum/backend/internal/interviews"
	"jobjum/backend/internal/platform/httpx"
)

// Application คือใบสมัครใน response ของ API
type Application struct {
	ID              string    `json:"id"`
	CompanyID       string    `json:"companyId"`
	CompanyName     string    `json:"companyName"`
	CompanyDomain   *string   `json:"companyDomain"`
	CompanyLogoURL  *string   `json:"companyLogoUrl"`
	Position        string    `json:"position"`
	JobType         string    `json:"jobType"`
	URL             *string   `json:"url"`
	Channel         *string   `json:"channel"`
	Location        *string   `json:"location"`
	SalaryMin       *int32    `json:"salaryMin"`
	SalaryMax       *int32    `json:"salaryMax"`
	Status          string    `json:"status"`
	DeadlineDate    *string   `json:"deadlineDate"`
	AppliedDate     *string   `json:"appliedDate"`
	FollowUpDate    *string   `json:"followUpDate"`
	Notes           string    `json:"notes"`
	IsSilent        bool      `json:"isSilent"`
	StatusUpdatedAt time.Time `json:"statusUpdatedAt"`
	CreatedAt       time.Time `json:"createdAt"`
	UpdatedAt       time.Time `json:"updatedAt"`
}

// Event คือการเปลี่ยนสถานะหนึ่งครั้ง
type Event struct {
	ID         string    `json:"id"`
	FromStatus *string   `json:"fromStatus"`
	ToStatus   string    `json:"toStatus"`
	CreatedAt  time.Time `json:"createdAt"`
}

// Detail คือใบสมัครพร้อม Timeline นัดสัมภาษณ์ และ Checklist
type Detail struct {
	Application
	Events         []Event                `json:"events"`
	Interviews     []interviews.Interview `json:"interviews"`
	ChecklistItems []checklist.Item       `json:"checklistItems"`
}

// IsSilent คำนวณ "ยังเงียบ": สถานะ waiting ที่เลยวันติดตามผลแล้ว (ไม่ใช่สถานะ)
func IsSilent(status string, followUp *time.Time, today time.Time) bool {
	return status == "waiting" && followUp != nil && followUp.Before(today)
}

// FromRow แปลงแถวที่ join ชื่อบริษัทแล้วเป็น response
func FromRow(r dbgen.GetApplicationRow, today time.Time) Application {
	return Application{
		ID: httpx.UUIDString(r.ID), CompanyID: httpx.UUIDString(r.CompanyID), CompanyName: r.CompanyName,
		CompanyDomain: r.CompanyDomain, CompanyLogoURL: companies.LogoURL(r.CompanyID, r.CompanyLogoUpdatedAt),
		Position: r.Position, JobType: r.JobType, URL: r.Url, Channel: r.Channel, Location: r.Location,
		SalaryMin: r.SalaryMin, SalaryMax: r.SalaryMax, Status: r.Status,
		DeadlineDate: domain.FormatDate(r.DeadlineDate), AppliedDate: domain.FormatDate(r.AppliedDate),
		FollowUpDate: domain.FormatDate(r.FollowUpDate), Notes: r.Notes,
		IsSilent:        IsSilent(r.Status, r.FollowUpDate, today),
		StatusUpdatedAt: r.StatusUpdatedAt, CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt,
	}
}
