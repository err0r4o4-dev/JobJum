package duplicatecheck_test

import (
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"

	"jobjum/backend/internal/apitest"
)

type checkApp struct {
	ID          string  `json:"id"`
	Position    string  `json:"position"`
	Status      string  `json:"status"`
	AppliedDate *string `json:"appliedDate"`
}

type checkResult struct {
	Outcome   string `json:"outcome"`
	MatchedBy string `json:"matchedBy"`
	Company   *struct {
		ID   string `json:"id"`
		Name string `json:"name"`
	} `json:"company"`
	Applications []checkApp `json:"applications"`
	Candidates   []struct {
		CompanyID string  `json:"companyId"`
		Name      string  `json:"name"`
		Score     float64 `json:"score"`
	} `json:"candidates"`
	Input struct {
		IsURL         bool   `json:"isUrl"`
		NormalizedURL string `json:"normalizedUrl"`
		Domain        string `json:"domain"`
		SharedDomain  bool   `json:"sharedDomain"`
	} `json:"input"`
}

func check(t *testing.T, env *apitest.Env, u *apitest.User, body map[string]any) checkResult {
	t.Helper()
	var r checkResult
	env.Do(http.MethodPost, "/api/duplicate-check", body, u).Expect(t, http.StatusOK).JSON(t, &r)
	return r
}

func create(t *testing.T, env *apitest.Env, u *apitest.User, body map[string]any) map[string]any {
	t.Helper()
	if body["jobType"] == nil {
		body["jobType"] = "full_time"
	}
	if body["status"] == nil {
		body["status"] = "waiting"
	}
	var out map[string]any
	env.Do(http.MethodPost, "/api/applications", body, u).Expect(t, http.StatusCreated).JSON(t, &out)
	return out
}

func TestCheckRequiresLogin(t *testing.T) {
	env := apitest.New(t)
	env.Do(http.MethodPost, "/api/duplicate-check", map[string]any{"query": "Agoda"}, nil).Expect(t, http.StatusUnauthorized)
}

func TestCheckValidatesInput(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	env.Do(http.MethodPost, "/api/duplicate-check", map[string]any{"query": "  "}, &u).Expect(t, http.StatusBadRequest)
	long := make([]byte, 2100)
	for i := range long {
		long[i] = 'a'
	}
	env.Do(http.MethodPost, "/api/duplicate-check", map[string]any{"query": string(long)}, &u).Expect(t, http.StatusBadRequest)
}

func TestCheckNotFound(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	r := check(t, env, &u, map[string]any{"query": "Agoda"})
	if r.Outcome != "not_found" || r.Company != nil || len(r.Applications) != 0 {
		t.Fatalf("got %+v", r)
	}
}

func TestCheckSameURLIgnoringTracking(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	app := create(t, env, &u, map[string]any{
		"companyName": "Agoda", "position": "Backend Engineer",
		"url": "https://careers.agoda.com/jobs/123?utm_source=linkedin",
	})

	r := check(t, env, &u, map[string]any{"query": "https://careers.agoda.com/jobs/123/?fbclid=abc#top"})

	if r.Outcome != "same_position" || r.MatchedBy != "url" || len(r.Applications) != 1 || r.Applications[0].ID != app["id"] {
		t.Fatalf("got %+v", r)
	}
	if r.Applications[0].AppliedDate == nil || r.Applications[0].Status != "waiting" {
		t.Errorf("same_position must include applied date and status: %+v", r.Applications[0])
	}
}

func TestCheckSameURLButOnlyInterested(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	create(t, env, &u, map[string]any{
		"companyName": "Agoda", "position": "Backend Engineer", "status": "interested",
		"url": "https://careers.agoda.com/jobs/123",
	})
	r := check(t, env, &u, map[string]any{"query": "careers.agoda.com/jobs/123"})
	if r.Outcome != "interested" {
		t.Fatalf("outcome = %q, want interested", r.Outcome)
	}
}

func TestCheckSameCompanyByDomain(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	create(t, env, &u, map[string]any{"companyName": "Agoda", "position": "Backend", "url": "https://careers.agoda.com/jobs/1"})
	create(t, env, &u, map[string]any{"companyName": "Agoda", "position": "Data", "url": "https://careers.agoda.com/jobs/2"})

	r := check(t, env, &u, map[string]any{"query": "https://www.agoda.com/careers/jobs/999"})

	if r.Outcome != "same_company" || r.MatchedBy != "domain" || len(r.Applications) != 2 || r.Company == nil || r.Company.Name != "Agoda" {
		t.Fatalf("got %+v", r)
	}
}

func TestCheckSharedDomainIsNotTreatedAsCompany(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	create(t, env, &u, map[string]any{"companyName": "Agoda", "position": "Backend", "url": "https://th.jobsdb.com/job/1"})

	r := check(t, env, &u, map[string]any{"query": "https://th.jobsdb.com/job/2"})
	if r.Outcome != "not_found" || !r.Input.SharedDomain {
		t.Fatalf("shared domain must not match by domain: %+v", r)
	}

	// เมื่อผู้ใช้กรอกชื่อบริษัทเพิ่ม ให้เช็กด้วยชื่อต่อ
	r = check(t, env, &u, map[string]any{"query": "https://th.jobsdb.com/job/2", "companyName": "Agoda Co., Ltd."})
	if r.Outcome != "same_company" || r.MatchedBy != "name" {
		t.Fatalf("expected name match, got %+v", r)
	}
	// ชื่อที่แค่คล้ายต้องให้ผู้ใช้ยืนยันก่อน (B5)
	r = check(t, env, &u, map[string]any{"query": "https://th.jobsdb.com/job/2", "companyName": "Agoda Services Co., Ltd."})
	if r.Outcome != "similar" {
		t.Fatalf("expected similar, got %+v", r)
	}
}

func TestCheckExactNameAfterNormalizing(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	create(t, env, &u, map[string]any{"companyName": "ไทยเบฟเวอเรจ", "position": "นักวิเคราะห์ข้อมูล"})

	r := check(t, env, &u, map[string]any{"query": "บริษัท ไทยเบฟเวอเรจ จำกัด (มหาชน)"})
	if r.Outcome != "same_company" || r.MatchedBy != "name" || len(r.Applications) != 1 {
		t.Fatalf("got %+v", r)
	}
}

func TestCheckCompanyWithOnlyInterestedApplications(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	create(t, env, &u, map[string]any{"companyName": "Agoda", "position": "Backend", "status": "interested"})
	r := check(t, env, &u, map[string]any{"query": "Agoda"})
	if r.Outcome != "interested" {
		t.Fatalf("outcome = %q, want interested", r.Outcome)
	}
}

func TestCheckSimilarNameAsksForConfirmationThenAliasMatches(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	app := create(t, env, &u, map[string]any{"companyName": "LINE MAN Wongnai", "position": "PM"})

	r := check(t, env, &u, map[string]any{"query": "LINEMAN Wongnai"})
	if r.Outcome != "similar" || len(r.Candidates) == 0 || r.Candidates[0].CompanyID != app["companyId"] {
		t.Fatalf("got %+v", r)
	}

	env.Do(http.MethodPost, "/api/companies/"+r.Candidates[0].CompanyID+"/aliases",
		map[string]any{"alias": "LINEMAN Wongnai"}, &u).Expect(t, http.StatusCreated)

	r = check(t, env, &u, map[string]any{"query": "LINEMAN Wongnai"})
	if r.Outcome != "same_company" || r.MatchedBy != "name" {
		t.Fatalf("after alias: %+v", r)
	}
}

func TestAliasOnOtherUsersCompanyIs404(t *testing.T) {
	env := apitest.New(t)
	alice := env.Login("alice")
	bob := env.Login("bob")
	app := create(t, env, &alice, map[string]any{"companyName": "Agoda", "position": "PM"})
	env.Do(http.MethodPost, "/api/companies/"+app["companyId"].(string)+"/aliases",
		map[string]any{"alias": "Agoda TH"}, &bob).Expect(t, http.StatusNotFound)
}

func TestCheckOnlySeesOwnData(t *testing.T) {
	env := apitest.New(t)
	alice := env.Login("alice")
	bob := env.Login("bob")
	create(t, env, &alice, map[string]any{"companyName": "Agoda", "position": "PM", "url": "https://careers.agoda.com/jobs/1"})

	for _, q := range []string{"https://careers.agoda.com/jobs/1", "https://agoda.com/x", "Agoda", "Agoda Service"} {
		if r := check(t, env, &bob, map[string]any{"query": q}); r.Outcome != "not_found" {
			t.Errorf("bob sees alice's data for %q: %+v", q, r)
		}
	}
}

// server ต้อง parse URL เท่านั้น ห้ามเปิด URL ที่ผู้ใช้ส่งมา (กัน SSRF)
func TestCheckNeverFetchesTheURL(t *testing.T) {
	var hits atomic.Int32
	target := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { hits.Add(1) }))
	defer target.Close()

	env := apitest.New(t)
	u := env.Login("alice")
	check(t, env, &u, map[string]any{"query": target.URL + "/job/1"})
	create(t, env, &u, map[string]any{"companyName": "Local", "position": "X", "url": target.URL + "/job/1"})
	check(t, env, &u, map[string]any{"query": target.URL + "/job/1"})

	if hits.Load() != 0 {
		t.Fatalf("server fetched the user URL %d times", hits.Load())
	}
}

// ชุดข้อมูลที่ใช้เลือก threshold 0.4 (PLANS.md › Decisions)
func TestSimilarityThresholdDataset(t *testing.T) {
	env := apitest.New(t)
	u := env.Login("alice")
	saved := []string{"LINE MAN Wongnai", "Kasikorn Bank", "True Digital Group", "Siam Commercial Bank", "ซีพี ออลล์",
		"Grab", "Bitkub Online", "Shopee", "ไทยเบฟเวอเรจ", "เซ็นทรัล รีเทล", "ธนาคารกสิกรไทย", "Agoda", "Krungthai Bank"}
	for _, name := range saved {
		create(t, env, &u, map[string]any{"companyName": name, "position": "X"})
	}
	shouldSuggest := []string{"LINEMAN Wongnai", "KasikornBank", "True Digital", "Siam Commerical Bank", "ซีพีออลล์",
		"Grab Taxi", "Bitkub", "Shopee Express", "ไทยเบฟ", "เซ็นทรัลรีเทล คอร์ปอเรชั่น", "กสิกรไทย", "Agoda Services",
		// ผลบวกลวงที่ยอมรับได้ เพราะผู้ใช้ต้องกดยืนยันก่อน
		"Krungsri Bank"}
	shouldNot := []string{"Lazada", "KBTG", "True Money", "ปูนซิเมนต์ไทย", "Garena", "Central Pattana", "ไทยพาณิชย์", "Shopify", "Seagate"}
	for _, q := range shouldSuggest {
		r := check(t, env, &u, map[string]any{"query": q})
		if r.Outcome != "similar" && r.Outcome != "same_company" {
			t.Errorf("%q: outcome = %q, want similar", q, r.Outcome)
		}
	}
	for _, q := range shouldNot {
		if r := check(t, env, &u, map[string]any{"query": q}); r.Outcome != "not_found" {
			t.Errorf("%q: outcome = %q, want not_found (%+v)", q, r.Outcome, r.Candidates)
		}
	}
}
