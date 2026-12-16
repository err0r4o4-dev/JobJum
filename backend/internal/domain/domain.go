// Package domain เก็บค่า enum และกติกาที่ใช้ร่วมกันหลาย module
package domain

import (
	"errors"
	"slices"
	"time"
	_ "time/tzdata" // ฝังฐานข้อมูล timezone ไว้ใน binary เพื่อให้หา Asia/Bangkok ได้ทุกเครื่อง
)

// JobTypes ตาม DESIGN.md › A3 และ A7
var JobTypes = []string{"internship", "full_time", "part_time", "contract"}

// Locales ที่รองรับ
var Locales = []string{"th", "en"}

// Statuses ตาม DESIGN.md › A6 ("ยังเงียบ" ไม่ใช่สถานะ)
var Statuses = []string{"interested", "waiting", "interview", "offer", "accepted", "rejected", "declined", "withdrawn"}

// DateLayout คือรูปแบบวันที่ใน API
const DateLayout = "2006-01-02"

// FollowUpDays คือจำนวนวันหลังยื่นที่ตั้งเป็นวันติดตามผลถ้าผู้ใช้ไม่ได้ตั้งเอง (DESIGN.md › B4)
const FollowUpDays = 14

// Bangkok คือเขตเวลาที่ใช้คำนวณ "วันนี้"
var Bangkok = mustLoad("Asia/Bangkok")

func mustLoad(name string) *time.Location {
	loc, err := time.LoadLocation(name)
	if err != nil {
		panic(err)
	}
	return loc
}

// BangkokToday คืนวันที่ตามปฏิทิน Asia/Bangkok ของเวลา now ในรูปเที่ยงคืน UTC (ใช้กับคอลัมน์ date)
func BangkokToday(now time.Time) time.Time {
	y, m, d := now.In(Bangkok).Date()
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

// ParseDate อ่านวันที่รูปแบบ YYYY-MM-DD
func ParseDate(s string) (time.Time, error) {
	t, err := time.Parse(DateLayout, s)
	if err != nil {
		return time.Time{}, errors.New("date must be YYYY-MM-DD")
	}
	return t, nil
}

// FormatDate แปลงวันที่เป็น YYYY-MM-DD
func FormatDate(t *time.Time) *string {
	if t == nil {
		return nil
	}
	s := t.Format(DateLayout)
	return &s
}

// IsStatus ตรวจว่าเป็นสถานะที่รู้จัก
func IsStatus(status string) bool { return slices.Contains(Statuses, status) }

// IsInitialStatus ตรวจสถานะเริ่มต้นของใบสมัครใหม่ ("แค่สนใจ" หรือ "ยื่นแล้ว")
func IsInitialStatus(status string) bool { return status == "interested" || status == "waiting" }

// CountsAsApplied บอกว่าสถานะนี้นับว่ายื่นแล้วหรือไม่ (interested ไม่นับ)
func CountsAsApplied(status string) bool { return IsStatus(status) && status != "interested" }

// IsJobType ตรวจว่าเป็น job_type ที่รู้จัก
func IsJobType(s string) bool { return slices.Contains(JobTypes, s) }

// IsLocale ตรวจว่าเป็นภาษาที่รองรับ
func IsLocale(s string) bool { return slices.Contains(Locales, s) }

// ValidJobTypeList ตรวจว่าทุกค่าเป็น job_type ที่รู้จักและไม่ซ้ำกัน
func ValidJobTypeList(list []string) bool {
	seen := map[string]bool{}
	for _, v := range list {
		if !IsJobType(v) || seen[v] {
			return false
		}
		seen[v] = true
	}
	return true
}
