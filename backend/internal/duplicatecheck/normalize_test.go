package duplicatecheck_test

import (
	"testing"

	"jobjum/backend/internal/duplicatecheck"
)

func TestNormalizeURLStripsTrackingAndFragment(t *testing.T) {
	cases := []struct{ in, want string }{
		{"https://careers.example.com/jobs/123?utm_source=fb&utm_medium=social#apply", "https://careers.example.com/jobs/123"},
		{"HTTPS://WWW.Example.COM/Jobs/Dev/", "https://example.com/Jobs/Dev"},
		{"https://www.linkedin.com/jobs/view/4012345/?refId=abc&trackingId=xyz&trk=public", "https://linkedin.com/jobs/view/4012345"},
		{"https://th.jobsdb.com/job/12345?type=standout&ref=search&gclid=1", "https://th.jobsdb.com/job/12345?type=standout"},
		{"https://example.com/apply?b=2&a=1&fbclid=x", "https://example.com/apply?a=1&b=2"},
		{"example.co.th/careers", "https://example.co.th/careers"},
		{"http://example.com:80/x", "http://example.com/x"},
		{"https://example.com:443/", "https://example.com"},
	}
	for _, c := range cases {
		got, err := duplicatecheck.NormalizeURL(c.in)
		if err != nil {
			t.Errorf("NormalizeURL(%q) error: %v", c.in, err)
			continue
		}
		if got.URL != c.want {
			t.Errorf("NormalizeURL(%q) = %q, want %q", c.in, got.URL, c.want)
		}
	}
}

func TestNormalizeURLRejectsNonWebURLs(t *testing.T) {
	for _, in := range []string{"ftp://example.com/x", "javascript:alert(1)", "file:///etc/passwd", "not a url", "Agoda", "https://", "mailto:hr@example.com"} {
		if _, err := duplicatecheck.NormalizeURL(in); err == nil {
			t.Errorf("NormalizeURL(%q) should fail", in)
		}
	}
}

func TestLooksLikeURL(t *testing.T) {
	yes := []string{"https://a.com", "www.agoda.com/careers", "agoda.com", "jobs.example.co.th/1"}
	no := []string{"Agoda", "บริษัท ไทยเบฟ จำกัด", "Agoda Services Co., Ltd.", "S.C. Asset", ""}
	for _, s := range yes {
		if !duplicatecheck.LooksLikeURL(s) {
			t.Errorf("LooksLikeURL(%q) = false", s)
		}
	}
	for _, s := range no {
		if duplicatecheck.LooksLikeURL(s) {
			t.Errorf("LooksLikeURL(%q) = true", s)
		}
	}
}

func TestRegistrableDomain(t *testing.T) {
	cases := map[string]string{
		"careers.agoda.com":         "agoda.com",
		"agoda.com":                 "agoda.com",
		"www.scb.co.th":             "scb.co.th",
		"jobs.chula.ac.th":          "chula.ac.th",
		"th.jobsdb.com":             "jobsdb.com",
		"apply.workable.com":        "workable.com",
		"shopee.com.sg":             "shopee.com.sg",
		"careers.example.co.uk":     "example.co.uk",
		"localhost":                 "localhost",
		"boards.greenhouse.io":      "greenhouse.io",
		"a.b.c.example.or.th":       "example.or.th",
		"careers.lazada.co.id":      "lazada.co.id",
		"grab.careers":              "grab.careers",
		"jobs.lever.co":             "lever.co",
		"company.myworkdayjobs.com": "myworkdayjobs.com",
	}
	for in, want := range cases {
		if got := duplicatecheck.RegistrableDomain(in); got != want {
			t.Errorf("RegistrableDomain(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestSharedDomains(t *testing.T) {
	shared := []string{"jobsdb.com", "linkedin.com", "gmail.com", "jobthai.com", "jobbkk.com", "indeed.com", "lever.co", "greenhouse.io", "myworkdayjobs.com", "forms.gle", "google.com", "facebook.com"}
	for _, d := range shared {
		if !duplicatecheck.IsSharedDomain(d) {
			t.Errorf("IsSharedDomain(%q) = false", d)
		}
	}
	for _, d := range []string{"agoda.com", "scb.co.th", "lineman.line.me"} {
		if duplicatecheck.IsSharedDomain(d) {
			t.Errorf("IsSharedDomain(%q) = true", d)
		}
	}
}

func TestNormalizeCompanyName(t *testing.T) {
	cases := map[string]string{
		"บริษัท ไทยเบฟเวอเรจ จำกัด (มหาชน)": "ไทยเบฟเวอเรจ",
		"บจก. ซีพี ออลล์":                   "ซีพี ออลล์",
		"บมจ.ปตท.": "ปตท",
		"ห้างหุ้นส่วนจำกัด สมใจการค้า": "สมใจการค้า",
		"Agoda Services Co., Ltd.":                    "agoda services",
		"AGODA SERVICES CO.,LTD":                      "agoda services",
		"Siam Commercial Bank Public Company Limited": "siam commercial bank",
		"LINE Company (Thailand) Limited":             "line",
		"Grab Inc.":                                   "grab",
		"  Shopee   (Thailand)  Co.,Ltd. ":            "shopee",
		"Acme Pte. Ltd.":                              "acme",
		"KBTG":                                        "kbtg",
		"Co-op Corp":                                  "co-op",
	}
	for in, want := range cases {
		if got := duplicatecheck.NormalizeCompanyName(in); got != want {
			t.Errorf("NormalizeCompanyName(%q) = %q, want %q", in, got, want)
		}
	}
}
