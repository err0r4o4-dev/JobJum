package applications_test

import (
	"context"
	"net/http"
	"testing"
	"time"

	"jobjum/backend/internal/apitest"
)

type app struct {
	ID              string  `json:"id"`
	CompanyID       string  `json:"companyId"`
	CompanyName     string  `json:"companyName"`
	Position        string  `json:"position"`
	JobType         string  `json:"jobType"`
	URL             *string `json:"url"`
	Channel         *string `json:"channel"`
	Location        *string `json:"location"`
	SalaryMin       *int    `json:"salaryMin"`
	SalaryMax       *int    `json:"salaryMax"`
	Status          string  `json:"status"`
	DeadlineDate    *string `json:"deadlineDate"`
	AppliedDate     *string `json:"appliedDate"`
	FollowUpDate    *string `json:"followUpDate"`
	Notes           string  `json:"notes"`
	StatusUpdatedAt string  `json:"statusUpdatedAt"`
	IsSilent        bool    `json:"isSilent"`
	Events          []struct {
		FromStatus *string `json:"fromStatus"`
		ToStatus   string  `json:"toStatus"`
		CreatedAt  string  `json:"createdAt"`
	} `json:"events"`
}

type list struct {
	Items       []app          `json:"items"`
	Counts      map[string]int `json:"counts"`
	SilentCount int            `json:"silentCount"`
	Total       int            `json:"total"`
}

// 2026-12-17 10:00 ที่กรุงเทพ
var fixedNow = time.Date(2026, 12, 17, 3, 0, 0, 0, time.UTC)

func newEnv(t *testing.T) *apitest.Env {
	env := apitest.New(t)
	env.Now = fixedNow
	return env
}

func post(t *testing.T, env *apitest.Env, u *apitest.User, body map[string]any) app {
	t.Helper()
	var a app
	env.Do(http.MethodPost, "/api/applications", body, u).Expect(t, http.StatusCreated).JSON(t, &a)
	return a
}

func base(extra map[string]any) map[string]any {
	m := map[string]any{"companyName": "Agoda", "position": "Backend Engineer", "jobType": "full_time", "status": "waiting"}
	for k, v := range extra {
		m[k] = v
	}
	return m
}

func get(t *testing.T, env *apitest.Env, u *apitest.User, id string) app {
	t.Helper()
	var a app
	env.Do(http.MethodGet, "/api/applications/"+id, nil, u).Expect(t, http.StatusOK).JSON(t, &a)
	return a
}

func TestCreateWaitingSetsAppliedAndFollowUpDates(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")

	a := post(t, env, &u, base(nil))

	if a.Status != "waiting" || a.CompanyName != "Agoda" || a.AppliedDate == nil || *a.AppliedDate != "2026-12-17" {
		t.Fatalf("got %+v", a)
	}
	if a.FollowUpDate == nil || *a.FollowUpDate != "2026-12-31" {
		t.Errorf("follow-up = %v, want applied + 14 days", a.FollowUpDate)
	}
	d := get(t, env, &u, a.ID)
	if len(d.Events) != 1 || d.Events[0].FromStatus != nil || d.Events[0].ToStatus != "waiting" {
		t.Fatalf("create must record an event: %+v", d.Events)
	}
}

func TestCreateKeepsUserDates(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")
	a := post(t, env, &u, base(map[string]any{"appliedDate": "2026-12-01", "followUpDate": "2026-12-05"}))
	if *a.AppliedDate != "2026-12-01" || *a.FollowUpDate != "2026-12-05" {
		t.Fatalf("got %+v", a)
	}
}

func TestCreateInterestedHasNoAppliedDate(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")
	a := post(t, env, &u, base(map[string]any{"status": "interested", "deadlineDate": "2026-12-20"}))
	if a.AppliedDate != nil || a.FollowUpDate != nil || *a.DeadlineDate != "2026-12-20" {
		t.Fatalf("got %+v", a)
	}
}

func TestCreateStoresOptionalFields(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")
	a := post(t, env, &u, base(map[string]any{
		"url": "https://careers.agoda.com/jobs/1?utm_source=x", "channel": "เว็บบริษัท", "location": "กรุงเทพฯ (Hybrid)",
		"salaryMin": 40000, "salaryMax": 60000, "notes": "<b>ไม่ใช่ HTML</b>",
	}))
	if *a.URL != "https://careers.agoda.com/jobs/1?utm_source=x" || *a.Channel != "เว็บบริษัท" || *a.SalaryMin != 40000 ||
		*a.SalaryMax != 60000 || a.Notes != "<b>ไม่ใช่ HTML</b>" || *a.Location != "กรุงเทพฯ (Hybrid)" {
		t.Fatalf("got %+v", a)
	}
}

func TestCreateValidation(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")
	bad := []map[string]any{
		base(map[string]any{"position": ""}),
		base(map[string]any{"companyName": ""}),
		base(map[string]any{"jobType": "freelance"}),
		base(map[string]any{"status": "offer"}),
		base(map[string]any{"status": "silent"}),
		base(map[string]any{"salaryMin": 50000, "salaryMax": 10000}),
		base(map[string]any{"salaryMin": -1}),
		base(map[string]any{"deadlineDate": "31/12/2026"}),
		base(map[string]any{"url": "javascript:alert(1)"}),
		base(map[string]any{"url": "ftp://example.com/x"}),
		base(map[string]any{"unknownField": 1}),
	}
	for i, body := range bad {
		if r := env.Do(http.MethodPost, "/api/applications", body, &u); r.Code != http.StatusBadRequest {
			t.Errorf("case %d: status = %d, want 400 (%s)", i, r.Code, r.Body)
		}
	}
}

func TestCreateReusesCompanyByDomainAndName(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")
	a1 := post(t, env, &u, base(map[string]any{"companyName": "Agoda Services Co., Ltd.", "url": "https://careers.agoda.com/jobs/1"}))
	a2 := post(t, env, &u, base(map[string]any{"companyName": "อโกด้า", "url": "https://www.agoda.com/careers/2"}))
	a3 := post(t, env, &u, base(map[string]any{"companyName": "AGODA SERVICES", "position": "Data"}))
	a4 := post(t, env, &u, base(map[string]any{"companyName": "Agoda", "url": "https://th.jobsdb.com/job/3"}))
	if a1.CompanyID != a2.CompanyID || a1.CompanyID != a3.CompanyID {
		t.Fatalf("expected the same company: %s %s %s", a1.CompanyID, a2.CompanyID, a3.CompanyID)
	}
	if a4.CompanyID == a1.CompanyID {
		t.Fatal(`"agoda" is a different normalized name and jobsdb is a shared domain, so it must be a new company`)
	}
}

func TestCreateWithCompanyID(t *testing.T) {
	env := newEnv(t)
	alice := env.Login("alice")
	bob := env.Login("bob")
	a := post(t, env, &alice, base(nil))
	b := post(t, env, &alice, map[string]any{"companyId": a.CompanyID, "position": "PM", "jobType": "internship", "status": "interested"})
	if b.CompanyID != a.CompanyID {
		t.Fatal("companyId not used")
	}
	env.Do(http.MethodPost, "/api/applications",
		map[string]any{"companyId": a.CompanyID, "position": "PM", "jobType": "internship", "status": "waiting"}, &bob).
		Expect(t, http.StatusNotFound)
}

func TestSaveIsAllowedEvenWhenDuplicate(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")
	post(t, env, &u, base(map[string]any{"url": "https://careers.agoda.com/jobs/1"}))
	post(t, env, &u, base(map[string]any{"url": "https://careers.agoda.com/jobs/1"}))
}

func TestStatusChangeRecordsEventAndDates(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")
	a := post(t, env, &u, base(map[string]any{"status": "interested"}))
	before := a.StatusUpdatedAt

	env.Now = fixedNow.Add(48 * time.Hour)
	var changed app
	env.Do(http.MethodPost, "/api/applications/"+a.ID+"/status", map[string]any{"status": "waiting"}, &u).
		Expect(t, http.StatusOK).JSON(t, &changed)

	if changed.Status != "waiting" || *changed.AppliedDate != "2026-12-19" || *changed.FollowUpDate != "2027-01-02" {
		t.Fatalf("got %+v", changed)
	}
	if changed.StatusUpdatedAt == before {
		t.Error("statusUpdatedAt must change")
	}
	d := get(t, env, &u, a.ID)
	if len(d.Events) != 2 || *d.Events[1].FromStatus != "interested" || d.Events[1].ToStatus != "waiting" {
		t.Fatalf("events = %+v", d.Events)
	}
}

func TestStatusChangeKeepsUserFollowUpAndAcceptsAppliedDate(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")
	a := post(t, env, &u, base(map[string]any{"status": "interested", "followUpDate": "2027-02-01"}))
	var changed app
	env.Do(http.MethodPost, "/api/applications/"+a.ID+"/status",
		map[string]any{"status": "waiting", "appliedDate": "2026-12-10"}, &u).Expect(t, http.StatusOK).JSON(t, &changed)
	if *changed.AppliedDate != "2026-12-10" || *changed.FollowUpDate != "2027-02-01" {
		t.Fatalf("got %+v", changed)
	}
}

func TestStatusChangeAllowsCorrectionsOutsideTheUsualFlow(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")
	a := post(t, env, &u, base(nil))
	for _, s := range []string{"offer", "interview", "rejected", "waiting"} {
		env.Do(http.MethodPost, "/api/applications/"+a.ID+"/status", map[string]any{"status": s}, &u).Expect(t, http.StatusOK)
	}
	if d := get(t, env, &u, a.ID); len(d.Events) != 5 {
		t.Fatalf("events = %d, want 5", len(d.Events))
	}
}

func TestStatusChangeValidation(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")
	a := post(t, env, &u, base(nil))
	env.Do(http.MethodPost, "/api/applications/"+a.ID+"/status", map[string]any{"status": "silent"}, &u).Expect(t, http.StatusBadRequest)
	env.Do(http.MethodPost, "/api/applications/"+a.ID+"/status", map[string]any{"status": "waiting"}, &u).Expect(t, http.StatusBadRequest)
}

func TestPatchUpdatesFields(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")
	a := post(t, env, &u, base(map[string]any{"notes": "เดิม", "location": "เดิม"}))
	var p app
	env.Do(http.MethodPatch, "/api/applications/"+a.ID, map[string]any{
		"position": "Senior Backend", "notes": "ใหม่", "location": nil, "deadlineDate": "2027-01-10", "companyName": "Grab",
	}, &u).Expect(t, http.StatusOK).JSON(t, &p)
	if p.Position != "Senior Backend" || p.Notes != "ใหม่" || p.Location != nil || *p.DeadlineDate != "2027-01-10" ||
		p.CompanyName != "Grab" || p.Status != "waiting" || p.JobType != "full_time" {
		t.Fatalf("got %+v", p)
	}
	env.Do(http.MethodPatch, "/api/applications/"+a.ID, map[string]any{"status": "offer"}, &u).Expect(t, http.StatusBadRequest)
}

func TestDelete(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")
	a := post(t, env, &u, base(nil))
	env.Do(http.MethodDelete, "/api/applications/"+a.ID, nil, &u).Expect(t, http.StatusNoContent)
	env.Do(http.MethodGet, "/api/applications/"+a.ID, nil, &u).Expect(t, http.StatusNotFound)
}

func TestListFiltersSortAndCounts(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")
	post(t, env, &u, base(map[string]any{"companyName": "Agoda", "position": "Backend", "deadlineDate": "2027-01-20"}))
	post(t, env, &u, base(map[string]any{"companyName": "Grab", "position": "Data Analyst", "jobType": "internship", "status": "interested", "deadlineDate": "2026-12-20"}))
	silent := post(t, env, &u, base(map[string]any{"companyName": "Shopee", "position": "PM", "appliedDate": "2026-11-01", "followUpDate": "2026-11-15"}))
	other := env.Login("bob")
	post(t, env, &other, base(map[string]any{"companyName": "Agoda", "position": "Bob's job"}))

	var all list
	env.Do(http.MethodGet, "/api/applications", nil, &u).Expect(t, http.StatusOK).JSON(t, &all)
	if all.Total != 3 || len(all.Items) != 3 || all.Counts["waiting"] != 2 || all.Counts["interested"] != 1 || all.SilentCount != 1 {
		t.Fatalf("got total=%d counts=%v silent=%d", all.Total, all.Counts, all.SilentCount)
	}

	var byStatus list
	env.Do(http.MethodGet, "/api/applications?status=interested", nil, &u).Expect(t, http.StatusOK).JSON(t, &byStatus)
	if len(byStatus.Items) != 1 || byStatus.Items[0].CompanyName != "Grab" {
		t.Fatalf("status filter: %+v", byStatus.Items)
	}

	var byType list
	env.Do(http.MethodGet, "/api/applications?jobType=internship", nil, &u).Expect(t, http.StatusOK).JSON(t, &byType)
	if len(byType.Items) != 1 {
		t.Fatalf("jobType filter: %+v", byType.Items)
	}

	var bySilent list
	env.Do(http.MethodGet, "/api/applications?silent=true", nil, &u).Expect(t, http.StatusOK).JSON(t, &bySilent)
	if len(bySilent.Items) != 1 || bySilent.Items[0].ID != silent.ID || !bySilent.Items[0].IsSilent {
		t.Fatalf("silent filter: %+v", bySilent.Items)
	}

	var search list
	env.Do(http.MethodGet, "/api/applications?q=analyst", nil, &u).Expect(t, http.StatusOK).JSON(t, &search)
	if len(search.Items) != 1 || search.Items[0].CompanyName != "Grab" {
		t.Fatalf("search by position: %+v", search.Items)
	}
	var wildcard list
	env.Do(http.MethodGet, "/api/applications?q=%25", nil, &u).Expect(t, http.StatusOK).JSON(t, &wildcard)
	if len(wildcard.Items) != 0 {
		t.Fatalf("%% must be treated literally: %+v", wildcard.Items)
	}

	var sorted list
	env.Do(http.MethodGet, "/api/applications?sort=deadline", nil, &u).Expect(t, http.StatusOK).JSON(t, &sorted)
	if sorted.Items[0].CompanyName != "Grab" || sorted.Items[1].CompanyName != "Agoda" {
		t.Fatalf("deadline sort: %s, %s", sorted.Items[0].CompanyName, sorted.Items[1].CompanyName)
	}

	env.Do(http.MethodGet, "/api/applications?status=silent", nil, &u).Expect(t, http.StatusBadRequest)
	env.Do(http.MethodGet, "/api/applications?sort=drop", nil, &u).Expect(t, http.StatusBadRequest)
}

func TestSearchMatchesAlias(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")
	a := post(t, env, &u, base(map[string]any{"companyName": "Kasikorn Bank"}))
	env.Do(http.MethodPost, "/api/companies/"+a.CompanyID+"/aliases", map[string]any{"alias": "กสิกรไทย"}, &u).Expect(t, http.StatusCreated)
	var l list
	env.Do(http.MethodGet, "/api/applications?q=กสิกร", nil, &u).Expect(t, http.StatusOK).JSON(t, &l)
	if len(l.Items) != 1 {
		t.Fatalf("alias search: %+v", l.Items)
	}
}

// ผู้ใช้คนหนึ่งเข้าถึงใบสมัครของผู้ใช้อื่นไม่ได้ในทุก endpoint (DESIGN.md › B10)
func TestUserIsolationOnEveryEndpoint(t *testing.T) {
	env := newEnv(t)
	alice := env.Login("alice")
	bob := env.Login("bob")
	a := post(t, env, &alice, base(nil))
	path := "/api/applications/" + a.ID

	env.Do(http.MethodGet, path, nil, &bob).Expect(t, http.StatusNotFound)
	env.Do(http.MethodPatch, path, map[string]any{"position": "hacked"}, &bob).Expect(t, http.StatusNotFound)
	env.Do(http.MethodPost, path+"/status", map[string]any{"status": "rejected"}, &bob).Expect(t, http.StatusNotFound)
	env.Do(http.MethodDelete, path, nil, &bob).Expect(t, http.StatusNotFound)
	var l list
	env.Do(http.MethodGet, "/api/applications", nil, &bob).Expect(t, http.StatusOK).JSON(t, &l)
	if l.Total != 0 {
		t.Fatal("bob must not list alice's applications")
	}

	d := get(t, env, &alice, a.ID)
	if d.Position != "Backend Engineer" || d.Status != "waiting" || len(d.Events) != 1 {
		t.Fatalf("alice's application changed: %+v", d)
	}
}

func TestInvalidIDIs404(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")
	env.Do(http.MethodGet, "/api/applications/not-a-uuid", nil, &u).Expect(t, http.StatusNotFound)
}

func TestEveryStatusChangeIsLogged(t *testing.T) {
	env := newEnv(t)
	u := env.Login("alice")
	a := post(t, env, &u, base(nil))
	env.Do(http.MethodPost, "/api/applications/"+a.ID+"/status", map[string]any{"status": "interview"}, &u).Expect(t, http.StatusOK)
	var events, apps int
	if err := env.Pool.QueryRow(context.Background(), "SELECT count(*) FROM application_events").Scan(&events); err != nil {
		t.Fatal(err)
	}
	if err := env.Pool.QueryRow(context.Background(), "SELECT count(*) FROM applications").Scan(&apps); err != nil {
		t.Fatal(err)
	}
	if events != 2 || apps != 1 {
		t.Fatalf("events=%d apps=%d", events, apps)
	}
}
