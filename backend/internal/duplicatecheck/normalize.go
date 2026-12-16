// Package duplicatecheck ทำกติกาเช็กก่อนยื่น (DESIGN.md › B5)
// ฟังก์ชันในไฟล์นี้ parse string เท่านั้น ไม่เปิด URL ที่ผู้ใช้ส่งมา (กัน SSRF)
package duplicatecheck

import (
	"errors"
	"net"
	"net/url"
	"regexp"
	"strings"
	"unicode"
)

// NormalizedURL คือ URL หลังตัด tracking parameter และ fragment
type NormalizedURL struct {
	URL    string // ใช้เทียบว่าเป็นประกาศเดียวกัน
	Host   string // host หลังตัด www.
	Domain string // โดเมนหลัก เช่น scb.co.th
}

var errNotWebURL = errors.New("not an http(s) URL")

// trackingParams คือ query parameter ที่ใช้ติดตามที่มา ไม่ได้ระบุประกาศ [ข้อเสนอ]
var trackingParams = map[string]bool{
	"gclid": true, "gbraid": true, "wbraid": true, "dclid": true, "fbclid": true, "msclkid": true,
	"yclid": true, "igshid": true, "mc_cid": true, "mc_eid": true, "_hsenc": true, "_hsmi": true,
	"ref": true, "ref_src": true, "refid": true, "trk": true, "trkinfo": true, "trackingid": true,
	"lipi": true, "si": true, "spm": true, "source": true, "src": true, "from": true, "share_source": true,
}

var hostLike = regexp.MustCompile(`^(?i)[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(:\d+)?(/\S*)?$`)

// LooksLikeURL บอกว่าข้อความที่ผู้ใช้กรอกน่าจะเป็นลิงก์ ไม่ใช่ชื่อบริษัท
func LooksLikeURL(s string) bool {
	s = strings.TrimSpace(s)
	if s == "" || strings.ContainsAny(s, " \t\n") {
		return false
	}
	lower := strings.ToLower(s)
	if strings.HasPrefix(lower, "http://") || strings.HasPrefix(lower, "https://") {
		return true
	}
	return hostLike.MatchString(s)
}

// NormalizeURL ตัด tracking parameter, fragment, www. และ port มาตรฐาน แล้วเรียง query
func NormalizeURL(raw string) (NormalizedURL, error) {
	raw = strings.TrimSpace(raw)
	if !LooksLikeURL(raw) {
		return NormalizedURL{}, errNotWebURL
	}
	if !strings.Contains(raw, "://") {
		raw = "https://" + raw
	}
	u, err := url.Parse(raw)
	if err != nil {
		return NormalizedURL{}, errNotWebURL
	}
	scheme := strings.ToLower(u.Scheme)
	if scheme != "http" && scheme != "https" {
		return NormalizedURL{}, errNotWebURL
	}
	host := strings.TrimPrefix(strings.ToLower(u.Hostname()), "www.")
	if host == "" {
		return NormalizedURL{}, errNotWebURL
	}
	port := u.Port()
	if (scheme == "http" && port == "80") || (scheme == "https" && port == "443") {
		port = ""
	}
	hostPort := host
	if port != "" {
		hostPort = net.JoinHostPort(host, port)
	}

	q := u.Query()
	for key := range q {
		lk := strings.ToLower(key)
		if trackingParams[lk] || strings.HasPrefix(lk, "utm_") {
			q.Del(key)
		}
	}
	path := strings.TrimRight(u.EscapedPath(), "/")
	out := scheme + "://" + hostPort + path
	if enc := q.Encode(); enc != "" {
		out += "?" + enc
	}
	return NormalizedURL{URL: out, Host: host, Domain: RegistrableDomain(host)}, nil
}

// secondLevel คือ label ที่ใช้เป็น suffix ชั้นที่สองใต้โดเมนประเทศ เช่น .co.th [ข้อเสนอ]
var secondLevel = map[string]bool{
	"co": true, "ac": true, "go": true, "or": true, "in": true, "net": true, "mi": true,
	"com": true, "org": true, "edu": true, "gov": true, "ne": true,
}

// RegistrableDomain คืนโดเมนหลักของ host โดยรองรับ suffix อย่าง .co.th และ .com.sg
func RegistrableDomain(host string) string {
	host = strings.TrimSuffix(strings.ToLower(host), ".")
	if net.ParseIP(host) != nil {
		return host
	}
	labels := strings.Split(host, ".")
	if len(labels) <= 2 {
		return host
	}
	n := len(labels)
	tld, sld := labels[n-1], labels[n-2]
	if len(tld) == 2 && secondLevel[sld] {
		return strings.Join(labels[n-3:], ".")
	}
	return strings.Join(labels[n-2:], ".")
}

// sharedDomains คือโดเมนกลางที่ใช้ร่วมกันหลายบริษัท จึงห้ามใช้เทียบว่าเป็นบริษัทเดียวกัน
// รายการนี้เป็น [ข้อเสนอ] (PLANS.md › Open questions ข้อ 11)
var sharedDomains = map[string]bool{
	// เว็บหางาน
	"jobsdb.com": true, "jobthai.com": true, "jobbkk.com": true, "jobtopgun.com": true, "linkedin.com": true,
	"lnkd.in": true, "indeed.com": true, "glassdoor.com": true, "careerjet.co.th": true, "jobsugoi.com": true,
	"blognone.com": true, "wantedly.com": true, "jobstreet.com": true, "glints.com": true, "monster.com": true,
	"ziprecruiter.com": true, "wellfound.com": true, "internship.co.th": true,
	// ระบบรับสมัครที่หลายบริษัทใช้
	"myworkdayjobs.com": true, "workday.com": true, "greenhouse.io": true, "lever.co": true,
	"smartrecruiters.com": true, "workable.com": true, "bamboohr.com": true, "ashbyhq.com": true,
	"recruitee.com": true, "breezy.hr": true, "successfactors.com": true, "icims.com": true, "taleo.net": true,
	"jobvite.com": true, "teamtailor.com": true, "personio.com": true,
	// ฟอร์ม ลิงก์ย่อ และโซเชียล
	"google.com": true, "forms.gle": true, "typeform.com": true, "jotform.com": true, "bit.ly": true,
	"facebook.com": true, "fb.com": true, "fb.me": true, "instagram.com": true, "x.com": true, "twitter.com": true,
	"line.me": true, "lin.ee": true, "tiktok.com": true, "notion.site": true, "canva.com": true,
	// ผู้ให้บริการอีเมล
	"gmail.com": true, "googlemail.com": true, "hotmail.com": true, "outlook.com": true, "live.com": true,
	"yahoo.com": true, "icloud.com": true, "proton.me": true,
}

// IsSharedDomain บอกว่าเป็นโดเมนกลางหรือไม่
func IsSharedDomain(domain string) bool {
	return sharedDomains[strings.ToLower(domain)]
}

// คำนำหน้าและคำท้ายชื่อบริษัทที่ตัดออกก่อนเทียบชื่อ [ข้อเสนอ]
var (
	thaiPrefixes  = []string{"ห้างหุ้นส่วนจำกัด", "ห้างหุ้นส่วนสามัญ", "บริษัท", "บจก", "บมจ", "หจก"}
	thaiSuffixes  = []string{"จำกัด", "มหาชน", "ประเทศไทย"}
	latinSuffixes = map[string]bool{
		"co": true, "ltd": true, "limited": true, "company": true, "inc": true, "incorporated": true,
		"corp": true, "corporation": true, "plc": true, "public": true, "llc": true, "pte": true,
		"gmbh": true, "thailand": true, "pcl": true, "lp": true,
	}
)

// NormalizeCompanyName ตัดคำอย่าง "บริษัท", "จำกัด", "Co., Ltd." แล้วคืนชื่อตัวพิมพ์เล็กที่ใช้เทียบ
func NormalizeCompanyName(name string) string {
	s := strings.ToLower(strings.TrimSpace(name))
	s = strings.Map(func(r rune) rune {
		switch {
		case r == '-' || r == '&':
			return r
		case unicode.IsPunct(r) || unicode.IsSymbol(r):
			return ' '
		}
		return r
	}, s)
	tokens := strings.Fields(s)
	if len(tokens) == 0 {
		return ""
	}

	// ตัดคำนำหน้าภาษาไทย ทั้งแบบมีช่องว่างและติดกับชื่อ
	for changed := true; changed && len(tokens) > 0; {
		changed = false
		for _, p := range thaiPrefixes {
			if tokens[0] == p && len(tokens) > 1 {
				tokens = tokens[1:]
				changed = true
			} else if strings.HasPrefix(tokens[0], p) && len(tokens[0]) > len(p) {
				tokens[0] = strings.TrimPrefix(tokens[0], p)
				changed = true
			}
		}
	}
	// ตัดคำท้ายจนกว่าจะเหลือชื่อ
	for changed := true; changed && len(tokens) > 1; {
		changed = false
		last := tokens[len(tokens)-1]
		if latinSuffixes[last] {
			tokens = tokens[:len(tokens)-1]
			changed = true
			continue
		}
		for _, sfx := range thaiSuffixes {
			if last == sfx {
				tokens = tokens[:len(tokens)-1]
				changed = true
				break
			}
		}
	}
	// คำท้ายภาษาไทยที่ติดกับชื่อ เช่น "สมใจการค้าจำกัด"
	last := tokens[len(tokens)-1]
	for _, sfx := range thaiSuffixes {
		if strings.HasSuffix(last, sfx) && len(last) > len(sfx) {
			tokens[len(tokens)-1] = strings.TrimSuffix(last, sfx)
		}
	}
	return strings.Join(tokens, " ")
}
