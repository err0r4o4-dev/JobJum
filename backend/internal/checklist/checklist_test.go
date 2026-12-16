package checklist_test

import (
	"encoding/json"
	"net/http"
	"slices"
	"testing"

	"jobjum/backend/internal/apitest"
)

func TestChecklistSeededByJobTypeAndCRUD(t *testing.T) {
	env := apitest.New(t)
	alice := env.Login("alice")
	bob := env.Login("bob")

	// Internship application gets university paperwork checklist
	res := env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName": "KBTG",
		"position":    "Software Intern",
		"jobType":     "internship",
		"status":      "waiting",
	}, &alice).Expect(t, http.StatusCreated)
	var internApp struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(res.Body, &internApp); err != nil {
		t.Fatal(err)
	}

	detailRes := env.Do(http.MethodGet, "/api/applications/"+internApp.ID, nil, &alice).Expect(t, http.StatusOK)
	var detail struct {
		ChecklistItems []struct {
			ID     string `json:"id"`
			Label  string `json:"label"`
			IsDone bool   `json:"isDone"`
		} `json:"checklistItems"`
	}
	if err := json.Unmarshal(detailRes.Body, &detail); err != nil {
		t.Fatal(err)
	}
	labels := make([]string, 0, len(detail.ChecklistItems))
	for _, it := range detail.ChecklistItems {
		labels = append(labels, it.Label)
	}
	for _, want := range []string{"หนังสือจากมหาวิทยาลัย", "แบบตอบรับ", "แจ้งอาจารย์"} {
		if !slices.Contains(labels, want) {
			t.Fatalf("internship checklist missing %q, got %v", want, labels)
		}
	}

	// Full-time application gets full-time checklist
	ftRes := env.Do(http.MethodPost, "/api/applications", map[string]any{
		"companyName": "Agoda",
		"position":    "SWE",
		"jobType":     "full_time",
		"status":      "waiting",
	}, &alice).Expect(t, http.StatusCreated)
	var ftApp struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(ftRes.Body, &ftApp); err != nil {
		t.Fatal(err)
	}
	ftDetail := env.Do(http.MethodGet, "/api/applications/"+ftApp.ID, nil, &alice).Expect(t, http.StatusOK)
	if err := json.Unmarshal(ftDetail.Body, &detail); err != nil {
		t.Fatal(err)
	}
	ftLabels := make([]string, 0, len(detail.ChecklistItems))
	for _, it := range detail.ChecklistItems {
		ftLabels = append(ftLabels, it.Label)
	}
	if !slices.Contains(ftLabels, "ตรวจข้อเสนอ") || slices.Contains(ftLabels, "หนังสือจากมหาวิทยาลัย") {
		t.Fatalf("unexpected full_time checklist: %v", ftLabels)
	}

	// Add custom item, toggle, and delete
	addRes := env.Do(http.MethodPost, "/api/applications/"+internApp.ID+"/checklist-items", map[string]any{
		"label": "อัปเดต Portfolio",
	}, &alice).Expect(t, http.StatusCreated)
	var item struct {
		ID     string `json:"id"`
		IsDone bool   `json:"isDone"`
	}
	if err := json.Unmarshal(addRes.Body, &item); err != nil {
		t.Fatal(err)
	}

	// Bob cannot add, patch, or delete Alice's checklist items
	env.Do(http.MethodPost, "/api/applications/"+internApp.ID+"/checklist-items", map[string]any{"label": "x"}, &bob).Expect(t, http.StatusNotFound)
	env.Do(http.MethodPatch, "/api/checklist-items/"+item.ID, map[string]any{"isDone": true}, &bob).Expect(t, http.StatusNotFound)
	env.Do(http.MethodDelete, "/api/checklist-items/"+item.ID, nil, &bob).Expect(t, http.StatusNotFound)

	// Alice toggles and deletes
	patchRes := env.Do(http.MethodPatch, "/api/checklist-items/"+item.ID, map[string]any{"isDone": true}, &alice).Expect(t, http.StatusOK)
	if err := json.Unmarshal(patchRes.Body, &item); err != nil || !item.IsDone {
		t.Fatalf("expected isDone=true, got %s", patchRes.Body)
	}
	env.Do(http.MethodDelete, "/api/checklist-items/"+item.ID, nil, &alice).Expect(t, http.StatusNoContent)
}
