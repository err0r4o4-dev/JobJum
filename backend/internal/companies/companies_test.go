package companies_test

import (
	"bytes"
	"encoding/base64"
	"image"
	"image/color"
	"image/png"
	"net/http"
	"strings"
	"testing"
	"time"

	"jobjum/backend/internal/apitest"
)

type companyResp struct {
	ID      string  `json:"id"`
	Name    string  `json:"name"`
	Domain  *string `json:"domain"`
	LogoURL *string `json:"logoUrl"`
}

type createdApp struct {
	ID             string  `json:"id"`
	CompanyID      string  `json:"companyId"`
	CompanyName    string  `json:"companyName"`
	CompanyDomain  *string `json:"companyDomain"`
	CompanyLogoURL *string `json:"companyLogoUrl"`
}

func makeTinyPNG(t *testing.T) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 2, 2))
	img.Set(0, 0, color.RGBA{R: 29, G: 99, B: 220, A: 255})
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatalf("encode png: %v", err)
	}
	return buf.Bytes()
}

func createApp(t *testing.T, env *apitest.Env, u *apitest.User, body map[string]any) createdApp {
	t.Helper()
	var a createdApp
	env.Do(http.MethodPost, "/api/applications", body, u).Expect(t, http.StatusCreated).JSON(t, &a)
	return a
}

func TestUpdateCompanyDomainAndValidation(t *testing.T) {
	env := apitest.New(t)
	alice := env.Login("alice")
	bob := env.Login("bob")

	a1 := createApp(t, env, &alice, map[string]any{
		"companyName": "Agoda",
		"position":    "Backend Engineer",
		"jobType":     "full_time",
		"status":      "waiting",
	})
	a2 := createApp(t, env, &alice, map[string]any{
		"companyName": "KBTG",
		"position":    "Frontend Engineer",
		"jobType":     "full_time",
		"status":      "waiting",
	})

	var updated companyResp
	env.Do(http.MethodPatch, "/api/companies/"+a1.CompanyID, map[string]any{
		"domain": "https://careers.agoda.com/jobs/123?utm_source=test",
	}, &alice).Expect(t, http.StatusOK).JSON(t, &updated)
	if updated.Domain == nil || *updated.Domain != "agoda.com" {
		t.Fatalf("domain = %v, want agoda.com", updated.Domain)
	}

	env.Do(http.MethodPatch, "/api/companies/"+a2.CompanyID, map[string]any{
		"domain": "kbtg.tech",
	}, &alice).Expect(t, http.StatusOK).JSON(t, &updated)
	if updated.Domain == nil || *updated.Domain != "kbtg.tech" {
		t.Fatalf("domain = %v, want kbtg.tech", updated.Domain)
	}

	env.Do(http.MethodPatch, "/api/companies/"+a2.CompanyID, map[string]any{
		"domain": "linkedin.com",
	}, &alice).Expect(t, http.StatusBadRequest)

	env.Do(http.MethodPatch, "/api/companies/"+a2.CompanyID, map[string]any{
		"domain": "not a valid domain",
	}, &alice).Expect(t, http.StatusBadRequest)

	env.Do(http.MethodPatch, "/api/companies/"+a2.CompanyID, map[string]any{
		"domain": "agoda.com",
	}, &alice).Expect(t, http.StatusConflict)

	env.Do(http.MethodPatch, "/api/companies/"+a1.CompanyID, map[string]any{
		"domain": "agoda.com",
	}, &bob).Expect(t, http.StatusNotFound)

	env.Do(http.MethodPatch, "/api/companies/"+a1.CompanyID, map[string]any{
		"domain": nil,
	}, &alice).Expect(t, http.StatusOK).JSON(t, &updated)
	if updated.Domain != nil {
		t.Fatalf("domain after clear = %v, want nil", *updated.Domain)
	}
}

func TestUploadGetDeleteCompanyLogo(t *testing.T) {
	env := apitest.New(t)
	alice := env.Login("alice")
	bob := env.Login("bob")

	app := createApp(t, env, &alice, map[string]any{
		"companyName": "SCB",
		"position":    "Software Engineer",
		"jobType":     "full_time",
		"status":      "waiting",
	})

	env.Do(http.MethodGet, "/api/companies/"+app.CompanyID+"/logo", nil, &alice).Expect(t, http.StatusNotFound)

	pngBytes := makeTinyPNG(t)
	var uploaded companyResp
	env.Do(http.MethodPut, "/api/companies/"+app.CompanyID+"/logo", map[string]any{
		"mimeType":   "image/png",
		"dataBase64": base64.StdEncoding.EncodeToString(pngBytes),
	}, &alice).Expect(t, http.StatusOK).JSON(t, &uploaded)

	wantPrefix := "/api/companies/" + app.CompanyID + "/logo?v="
	if uploaded.LogoURL == nil || !strings.HasPrefix(*uploaded.LogoURL, wantPrefix) {
		t.Fatalf("logoUrl = %v, want prefix %q", uploaded.LogoURL, wantPrefix)
	}

	got := env.Do(http.MethodGet, *uploaded.LogoURL, nil, &alice).Expect(t, http.StatusOK)
	if !bytes.Equal(got.Body, pngBytes) {
		t.Fatalf("downloaded logo bytes mismatch: got %d bytes, want %d bytes", len(got.Body), len(pngBytes))
	}
	if ct := got.Header.Get("Content-Type"); ct != "image/png" {
		t.Fatalf("Content-Type = %q, want image/png", ct)
	}
	if nosniff := got.Header.Get("X-Content-Type-Options"); nosniff != "nosniff" {
		t.Fatalf("X-Content-Type-Options = %q, want nosniff", nosniff)
	}
	if cc := got.Header.Get("Cache-Control"); !strings.Contains(cc, "private") {
		t.Fatalf("Cache-Control = %q, want private", cc)
	}

	env.Do(http.MethodGet, *uploaded.LogoURL, nil, &bob).Expect(t, http.StatusNotFound)
	env.Do(http.MethodPut, "/api/companies/"+app.CompanyID+"/logo", map[string]any{
		"mimeType":   "image/png",
		"dataBase64": base64.StdEncoding.EncodeToString(pngBytes),
	}, &bob).Expect(t, http.StatusNotFound)
	env.Do(http.MethodDelete, "/api/companies/"+app.CompanyID+"/logo", nil, &bob).Expect(t, http.StatusNotFound)

	var deleted companyResp
	env.Do(http.MethodDelete, "/api/companies/"+app.CompanyID+"/logo", nil, &alice).Expect(t, http.StatusOK).JSON(t, &deleted)
	if deleted.LogoURL != nil {
		t.Fatalf("logoUrl after delete = %v, want nil", *deleted.LogoURL)
	}
	env.Do(http.MethodGet, "/api/companies/"+app.CompanyID+"/logo", nil, &alice).Expect(t, http.StatusNotFound)
}

func TestUploadCompanyLogoRejectsUnsafeAndOversizedPayloads(t *testing.T) {
	env := apitest.New(t)
	alice := env.Login("alice")

	app := createApp(t, env, &alice, map[string]any{
		"companyName": "LINE MAN",
		"position":    "Engineer",
		"jobType":     "full_time",
		"status":      "waiting",
	})

	svgPayload := []byte(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`)
	env.Do(http.MethodPut, "/api/companies/"+app.CompanyID+"/logo", map[string]any{
		"mimeType":   "image/png",
		"dataBase64": base64.StdEncoding.EncodeToString(svgPayload),
	}, &alice).Expect(t, http.StatusUnsupportedMediaType)

	env.Do(http.MethodPut, "/api/companies/"+app.CompanyID+"/logo", map[string]any{
		"mimeType":   "image/svg+xml",
		"dataBase64": base64.StdEncoding.EncodeToString(svgPayload),
	}, &alice).Expect(t, http.StatusUnsupportedMediaType)

	env.Do(http.MethodPut, "/api/companies/"+app.CompanyID+"/logo", map[string]any{
		"mimeType":   "image/png",
		"dataBase64": "",
	}, &alice).Expect(t, http.StatusBadRequest)

	oversized := append(makeTinyPNG(t), bytes.Repeat([]byte{0x00}, 131073)...)
	env.Do(http.MethodPut, "/api/companies/"+app.CompanyID+"/logo", map[string]any{
		"mimeType":   "image/png",
		"dataBase64": base64.StdEncoding.EncodeToString(oversized),
	}, &alice).Expect(t, http.StatusRequestEntityTooLarge)
}

func TestApplicationsTodayAndCalendarExposeCompanyDomainAndLogoURL(t *testing.T) {
	env := apitest.New(t)
	env.Now = time.Date(2026, 12, 17, 3, 0, 0, 0, time.UTC)
	alice := env.Login("alice")

	app := createApp(t, env, &alice, map[string]any{
		"companyName":  "Agoda",
		"position":     "Backend Engineer",
		"jobType":      "full_time",
		"status":       "waiting",
		"url":          "https://careers.agoda.com/jobs/42",
		"appliedDate":  "2026-12-10",
		"followUpDate": "2026-12-17",
	})

	pngBytes := makeTinyPNG(t)
	var uploaded companyResp
	env.Do(http.MethodPut, "/api/companies/"+app.CompanyID+"/logo", map[string]any{
		"mimeType":   "image/png",
		"dataBase64": base64.StdEncoding.EncodeToString(pngBytes),
	}, &alice).Expect(t, http.StatusOK).JSON(t, &uploaded)

	env.Do(http.MethodPost, "/api/applications/"+app.ID+"/interviews", map[string]any{
		"round":          "Tech",
		"startsAt":       "2026-12-17T07:00:00Z",
		"locationOrLink": "https://meet.google.com/abc",
	}, &alice).Expect(t, http.StatusCreated)

	var detail createdApp
	env.Do(http.MethodGet, "/api/applications/"+app.ID, nil, &alice).Expect(t, http.StatusOK).JSON(t, &detail)
	if detail.CompanyDomain == nil || *detail.CompanyDomain != "agoda.com" {
		t.Fatalf("detail.companyDomain = %v, want agoda.com", detail.CompanyDomain)
	}
	if detail.CompanyLogoURL == nil || *detail.CompanyLogoURL != *uploaded.LogoURL {
		t.Fatalf("detail.companyLogoUrl = %v, want %v", detail.CompanyLogoURL, *uploaded.LogoURL)
	}

	var todayResp struct {
		FollowUpsDue []struct {
			CompanyDomain  *string `json:"companyDomain"`
			CompanyLogoURL *string `json:"companyLogoUrl"`
		} `json:"followUpsDue"`
		UpcomingInterviews []struct {
			CompanyDomain  *string `json:"companyDomain"`
			CompanyLogoURL *string `json:"companyLogoUrl"`
		} `json:"upcomingInterviews"`
		RecentApplications []createdApp `json:"recentApplications"`
	}
	env.Do(http.MethodGet, "/api/today", nil, &alice).Expect(t, http.StatusOK).JSON(t, &todayResp)
	if len(todayResp.FollowUpsDue) != 1 || todayResp.FollowUpsDue[0].CompanyDomain == nil || *todayResp.FollowUpsDue[0].CompanyDomain != "agoda.com" || todayResp.FollowUpsDue[0].CompanyLogoURL == nil {
		t.Fatalf("today.followUpsDue missing domain/logo: %+v", todayResp.FollowUpsDue)
	}
	if len(todayResp.UpcomingInterviews) != 1 || todayResp.UpcomingInterviews[0].CompanyLogoURL == nil {
		t.Fatalf("today.upcomingInterviews missing logo: %+v", todayResp.UpcomingInterviews)
	}
	if len(todayResp.RecentApplications) != 1 || todayResp.RecentApplications[0].CompanyLogoURL == nil {
		t.Fatalf("today.recentApplications missing logo: %+v", todayResp.RecentApplications)
	}

	var calResp struct {
		Events []struct {
			Kind           string  `json:"kind"`
			CompanyDomain  *string `json:"companyDomain"`
			CompanyLogoURL *string `json:"companyLogoUrl"`
		} `json:"events"`
	}
	env.Do(http.MethodGet, "/api/calendar?from=2026-12-01&to=2026-12-31", nil, &alice).Expect(t, http.StatusOK).JSON(t, &calResp)
	if len(calResp.Events) < 2 {
		t.Fatalf("calendar events = %d, want >= 2", len(calResp.Events))
	}
	for _, ev := range calResp.Events {
		if ev.CompanyDomain == nil || *ev.CompanyDomain != "agoda.com" || ev.CompanyLogoURL == nil {
			t.Fatalf("calendar event missing domain/logo: %+v", ev)
		}
	}
}
