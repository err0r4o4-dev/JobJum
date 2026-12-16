package interviews_test

import (
	"encoding/json"
	"net/http"
	"testing"

	"jobjum/backend/internal/apitest"
)

func createApp(t *testing.T, env *apitest.Env, u *apitest.User) string {
	t.Helper()
	r := env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName": "SCB TechX",
		"position":    "Backend Engineer",
		"jobType":     "full_time",
		"status":      "waiting",
	}, u).Expect(t, http.StatusCreated)
	var out struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(r.Body, &out); err != nil {
		t.Fatal(err)
	}
	return out.ID
}

func TestInterviewCRUDAndUserIsolation(t *testing.T) {
	env := apitest.New(t)
	alice := env.Login("alice")
	bob := env.Login("bob")
	appID := createApp(t, env, &alice)

	// Create
	r := env.Do(http.MethodPost, "/api/applications/"+appID+"/interviews", map[string]any{
		"round":          "รอบที่ 1 — Technical",
		"startsAt":       "2026-06-15T07:00:00Z",
		"locationOrLink": "https://meet.google.com/abc-defg-hij",
	}, &alice).Expect(t, http.StatusCreated)
	var created struct {
		ID             string `json:"id"`
		Round          string `json:"round"`
		LocationOrLink string `json:"locationOrLink"`
	}
	if err := json.Unmarshal(r.Body, &created); err != nil {
		t.Fatal(err)
	}
	if created.Round != "รอบที่ 1 — Technical" {
		t.Fatalf("round = %q", created.Round)
	}

	// List
	listRes := env.Do(http.MethodGet, "/api/applications/"+appID+"/interviews", nil, &alice).Expect(t, http.StatusOK)
	var listed struct {
		Items []map[string]any `json:"items"`
	}
	if err := json.Unmarshal(listRes.Body, &listed); err != nil || len(listed.Items) != 1 {
		t.Fatalf("listed = %s", listRes.Body)
	}

	// Bob cannot read, create, patch, or delete Alice's interviews
	env.Do(http.MethodGet, "/api/applications/"+appID+"/interviews", nil, &bob).Expect(t, http.StatusNotFound)
	env.Do(http.MethodPost, "/api/applications/"+appID+"/interviews", map[string]any{
		"round": "Hijack", "startsAt": "2026-06-15T07:00:00Z",
	}, &bob).Expect(t, http.StatusNotFound)
	env.Do(http.MethodPatch, "/api/interviews/"+created.ID, map[string]any{"round": "Hijack"}, &bob).Expect(t, http.StatusNotFound)
	env.Do(http.MethodDelete, "/api/interviews/"+created.ID, nil, &bob).Expect(t, http.StatusNotFound)

	// Patch
	patchRes := env.Do(http.MethodPatch, "/api/interviews/"+created.ID, map[string]any{
		"round": "รอบที่ 2 — Culture Fit",
	}, &alice).Expect(t, http.StatusOK)
	var patched struct {
		Round string `json:"round"`
	}
	if err := json.Unmarshal(patchRes.Body, &patched); err != nil || patched.Round != "รอบที่ 2 — Culture Fit" {
		t.Fatalf("patched = %s", patchRes.Body)
	}

	// Delete
	env.Do(http.MethodDelete, "/api/interviews/"+created.ID, nil, &alice).Expect(t, http.StatusNoContent)
	env.Do(http.MethodDelete, "/api/interviews/"+created.ID, nil, &alice).Expect(t, http.StatusNotFound)
}
