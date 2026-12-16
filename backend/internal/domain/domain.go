// Package domain เก็บค่า enum และกติกาที่ใช้ร่วมกันหลาย module
package domain

import "slices"

// JobTypes ตาม DESIGN.md › A3 และ A7
var JobTypes = []string{"internship", "full_time", "part_time", "contract"}

// Locales ที่รองรับ
var Locales = []string{"th", "en"}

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
