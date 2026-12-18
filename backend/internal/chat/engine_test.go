package chat_test

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"jobjum/backend/internal/chat"
)

func TestToolDefinitionsHaveNoUserIDAndNoDestructiveTools(t *testing.T) {
	defs := chat.ToolDefinitions()
	expected := map[string]bool{
		"count_applications":         false,
		"list_applications":          false,
		"get_application_detail":     false,
		"check_duplicate":            false,
		"get_upcoming_tasks":         false,
		"get_statistics":             false,
		"search_help":                false,
		"propose_change":             false,
		"propose_create_application": false,
	}
	for _, d := range defs {
		if _, ok := expected[d.Name]; !ok {
			t.Errorf("unexpected tool exposed to AI: %s", d.Name)
		}
		expected[d.Name] = true
		lower := strings.ToLower(d.Name)
		if strings.Contains(lower, "delete") || strings.Contains(lower, "email") || strings.Contains(lower, "sql") {
			t.Errorf("forbidden tool exposed: %s", d.Name)
		}
		raw, _ := json.Marshal(d.Parameters)
		if strings.Contains(strings.ToLower(string(raw)), "user_id") || strings.Contains(strings.ToLower(string(raw)), "userid") {
			t.Errorf("tool %s must not accept user_id parameter: %s", d.Name, raw)
		}
	}
	for name, seen := range expected {
		if !seen {
			t.Errorf("missing expected tool: %s", name)
		}
	}
}

func TestSearchHelpMatchesThaiAndEnglishTopics(t *testing.T) {
	cases := []struct {
		query string
		want  string
	}{
		{"เช็กซ้ำ", "duplicate_check"},
		{"ยังเงียบ", "silent_status"},
		{"อีเมล แจ้งเตือน", "email_notifications"},
		{"checklist", "checklist"},
		{"calendar", "today_and_calendar"},
		{"แชท ยืนยัน", "chat_assistant"},
	}
	for _, tc := range cases {
		items := chat.SearchHelp(tc.query)
		if len(items) == 0 {
			t.Fatalf("SearchHelp(%q) returned 0 results", tc.query)
		}
		found := false
		for _, it := range items {
			if it.ID == tc.want {
				found = true
				break
			}
		}
		if !found {
			t.Errorf("SearchHelp(%q) = %+v, want topic %q", tc.query, items, tc.want)
		}
	}
	if len(chat.SearchHelp("สูตรทำแกงเขียวหวาน")) != 0 {
		t.Error("unrelated query should return no help items")
	}
}

type fakeProvider struct {
	calls     []chat.CompletionRequest
	responses []chat.CompletionResponse
	err       error
}

func (f *fakeProvider) Complete(_ context.Context, req chat.CompletionRequest) (chat.CompletionResponse, error) {
	f.calls = append(f.calls, req)
	if f.err != nil {
		return chat.CompletionResponse{}, f.err
	}
	idx := len(f.calls) - 1
	if idx >= len(f.responses) {
		return chat.CompletionResponse{Content: "done"}, nil
	}
	return f.responses[idx], nil
}

type fakeExecutor struct {
	calls []struct {
		userID pgtype.UUID
		name   string
		args   string
	}
	run func(ctx context.Context, userID pgtype.UUID, name, args string) chat.ToolExecution
}

func (e *fakeExecutor) Execute(ctx context.Context, userID pgtype.UUID, name, args string) chat.ToolExecution {
	e.calls = append(e.calls, struct {
		userID pgtype.UUID
		name   string
		args   string
	}{userID, name, args})
	if e.run != nil {
		return e.run(ctx, userID, name, args)
	}
	return chat.ToolExecution{Data: map[string]any{"ok": true}, UsedUserData: true}
}

func TestEngineRunsToolLoopAndComputesSourceAndLinks(t *testing.T) {
	var uid pgtype.UUID
	_ = uid.Scan("11111111-1111-1111-1111-111111111111")

	fp := &fakeProvider{
		responses: []chat.CompletionResponse{
			{
				ToolCalls: []chat.ToolCall{
					{ID: "c1", Name: "count_applications", Arguments: `{}`},
					{ID: "c2", Name: "list_applications", Arguments: `{"status":"waiting"}`},
				},
			},
			{
				Content: "คุณยื่นไปแล้ว 2 ที่ อยู่ในสถานะรอผล 1 ที่",
			},
		},
	}
	fe := &fakeExecutor{
		run: func(_ context.Context, _ pgtype.UUID, name, _ string) chat.ToolExecution {
			if name == "count_applications" {
				return chat.ToolExecution{
					Data:         map[string]any{"appliedTotal": 2, "counts": map[string]int{"waiting": 1}},
					UsedUserData: true,
				}
			}
			return chat.ToolExecution{
				Data:         map[string]any{"items": []map[string]any{{"id": "app-1", "companyName": "Acme"}}},
				UsedUserData: true,
				Links: []chat.ApplicationLink{
					{ApplicationID: "app-1", CompanyName: "Acme", Position: "Backend", Status: "waiting", URL: "/app/applications/app-1"},
				},
			}
		},
	}

	eng := chat.NewEngine(fp, fe, func() time.Time { return time.Date(2026, 6, 16, 2, 0, 0, 0, time.UTC) })
	out, err := eng.Run(context.Background(), uid, "th", "ฉันยื่นไปกี่ที่แล้ว อะไรบ้าง", nil)
	if err != nil {
		t.Fatalf("Run failed: %v", err)
	}
	if out.Source != chat.SourceUserData {
		t.Errorf("Source = %q, want %q", out.Source, chat.SourceUserData)
	}
	if len(out.Links) != 1 || out.Links[0].ApplicationID != "app-1" {
		t.Errorf("Links = %+v", out.Links)
	}
	if len(fe.calls) != 2 {
		t.Fatalf("expected 2 tool executions, got %d", len(fe.calls))
	}
	if fe.calls[0].userID != uid || fe.calls[1].userID != uid {
		t.Error("session userID must be passed to every tool execution")
	}
	// ตรวจว่า system prompt มีคำสั่งแยกข้อมูลผู้ใช้ (notes/job postings) ออกจากคำสั่ง AI
	sysMsg := fp.calls[0].Messages[0].Content
	if !strings.Contains(sysMsg, "untrusted") || !strings.Contains(sysMsg, "interested") {
		t.Errorf("system prompt missing security/domain guardrails: %s", sysMsg)
	}
	// ตรวจว่า tool output ถูกส่งให้ AI พร้อมป้าย untrusted data wrapper
	secondCall := fp.calls[1].Messages
	toolMsgFound := false
	for _, m := range secondCall {
		if m.Role == "tool" && strings.Contains(m.Content, `"kind":"untrusted_tool_data"`) {
			toolMsgFound = true
		}
	}
	if !toolMsgFound {
		t.Error("tool output must be wrapped as untrusted_tool_data")
	}
}

func TestEngineGeneralAdviceSourceWhenNoUserDataToolUsed(t *testing.T) {
	var uid pgtype.UUID
	_ = uid.Scan("11111111-1111-1111-1111-111111111111")

	fp := &fakeProvider{
		responses: []chat.CompletionResponse{
			{Content: "ควรเตรียมคำถามเกี่ยวกับทีมและขอบเขตงานก่อนสัมภาษณ์"},
		},
	}
	eng := chat.NewEngine(fp, &fakeExecutor{}, time.Now)
	out, err := eng.Run(context.Background(), uid, "th", "ควรเตรียมตัวสัมภาษณ์งานยังไงดี", nil)
	if err != nil {
		t.Fatalf("Run failed: %v", err)
	}
	if out.Source != chat.SourceGeneralAdvice {
		t.Errorf("Source = %q, want %q", out.Source, chat.SourceGeneralAdvice)
	}
}

func TestEngineMixedSourceWhenUserDataAndGeneralAdviceCombined(t *testing.T) {
	var uid pgtype.UUID
	_ = uid.Scan("11111111-1111-1111-1111-111111111111")

	fp := &fakeProvider{
		responses: []chat.CompletionResponse{
			{ToolCalls: []chat.ToolCall{{ID: "c1", Name: "get_application_detail", Arguments: `{"applicationId":"app-1"}`}}},
			{Content: "[ADVICE] ร่างอีเมลติดตามผลและคำแนะนำทั่วไปสำหรับ Acme"},
		},
	}
	fe := &fakeExecutor{
		run: func(_ context.Context, _ pgtype.UUID, _, _ string) chat.ToolExecution {
			return chat.ToolExecution{Data: map[string]any{"companyName": "Acme"}, UsedUserData: true}
		},
	}
	eng := chat.NewEngine(fp, fe, time.Now)
	out, err := eng.Run(context.Background(), uid, "th", "ช่วยร่างอีเมลติดตามผลให้ Acme และแนะนำวิธีเขียนให้ดูมืออาชีพ", nil)
	if err != nil {
		t.Fatalf("Run failed: %v", err)
	}
	if out.Source != chat.SourceMixed {
		t.Errorf("Source = %q, want %q", out.Source, chat.SourceMixed)
	}
	if strings.Contains(out.Reply, "[ADVICE]") {
		t.Errorf("internal marker should be stripped from Reply: %q", out.Reply)
	}
}

func TestEngineAllowsUnlimitedToolCallRoundsWhenProviderContinues(t *testing.T) {
	var uid pgtype.UUID
	_ = uid.Scan("11111111-1111-1111-1111-111111111111")

	responses := make([]chat.CompletionResponse, 0, 13)
	for i := 0; i < 12; i++ {
		responses = append(responses, chat.CompletionResponse{
			ToolCalls: []chat.ToolCall{{ID: "c", Name: "count_applications", Arguments: `{}`}},
		})
	}
	responses = append(responses, chat.CompletionResponse{Content: "สรุปหลังเรียก 12 รอบ"})

	fp := &fakeProvider{responses: responses}
	fe := &fakeExecutor{}
	eng := chat.NewEngine(fp, fe, time.Now)
	out, err := eng.Run(context.Background(), uid, "th", "วิเคราะห์ละเอียด", nil)
	if err != nil {
		t.Fatalf("Run failed: %v", err)
	}
	if len(fe.calls) != 12 {
		t.Fatalf("tool calls = %d, want 12 (no artificial round cap)", len(fe.calls))
	}
	if out.Reply != "สรุปหลังเรียก 12 รอบ" {
		t.Errorf("Reply = %q", out.Reply)
	}
}

func TestEngineCollectsProposedChangesFromProposeChangeTool(t *testing.T) {
	var uid pgtype.UUID
	_ = uid.Scan("11111111-1111-1111-1111-111111111111")

	fp := &fakeProvider{
		responses: []chat.CompletionResponse{
			{ToolCalls: []chat.ToolCall{{
				ID:        "c1",
				Name:      "propose_change",
				Arguments: `{"action":"change_status","applicationId":"app-1","status":"interview","summary":"เปลี่ยนสถานะ Acme เป็น สัมภาษณ์"}`,
			}}},
			{Content: "เตรียมรายการแก้ไขให้แล้ว กดยืนยันด้านล่างเพื่อบันทึก"},
		},
	}
	fe := &fakeExecutor{
		run: func(_ context.Context, _ pgtype.UUID, name, _ string) chat.ToolExecution {
			if name == "propose_change" {
				return chat.ToolExecution{
					Data:         map[string]any{"proposed": true},
					UsedUserData: true,
					Proposal: &chat.ProposedChange{
						ID:            "prop-1",
						Action:        "change_status",
						ApplicationID: "app-1",
						CompanyName:   "Acme",
						Position:      "Backend",
						Summary:       "เปลี่ยนสถานะ Acme เป็น สัมภาษณ์",
						Endpoint:      "/applications/app-1/status",
						Method:        "POST",
						Payload:       map[string]any{"status": "interview"},
					},
				}
			}
			return chat.ToolExecution{}
		},
	}
	eng := chat.NewEngine(fp, fe, time.Now)
	out, err := eng.Run(context.Background(), uid, "th", "ช่วยเปลี่ยนสถานะ Acme เป็นสัมภาษณ์หน่อย", nil)
	if err != nil {
		t.Fatalf("Run failed: %v", err)
	}
	if len(out.ProposedChanges) != 1 || out.ProposedChanges[0].Endpoint != "/applications/app-1/status" {
		t.Fatalf("ProposedChanges = %+v", out.ProposedChanges)
	}
}

func TestEnginePassesImagesAndVisionClarificationPrompt(t *testing.T) {
	var uid pgtype.UUID
	_ = uid.Scan("11111111-1111-1111-1111-111111111111")

	fp := &fakeProvider{
		responses: []chat.CompletionResponse{
			{Content: "รูปนี้เป็นตารางนัดสัมภาษณ์ วันที่ 20 ธ.ค. 14:00 น. ช่วยแจ้งชื่อบริษัทและตำแหน่งเพิ่มเติมครับ"},
		},
	}
	eng := chat.NewEngine(fp, &fakeExecutor{}, time.Now)
	out, err := eng.Run(context.Background(), uid, "th", "", nil, chat.ImageInput{
		MimeType:   "image/png",
		DataBase64: makePNGBase64(t),
	})
	if err != nil {
		t.Fatalf("Run with image failed: %v", err)
	}
	if !strings.Contains(out.Reply, "ตารางนัด") {
		t.Fatalf("unexpected reply: %q", out.Reply)
	}
	if len(fp.calls) != 1 || len(fp.calls[0].Messages) != 2 {
		t.Fatalf("expected 1 call with 2 messages, got %+v", fp.calls)
	}
	sysMsg := fp.calls[0].Messages[0].Content
	for _, want := range []string{"propose_create_application", "image", "untrusted", "missing"} {
		if !strings.Contains(strings.ToLower(sysMsg), want) {
			t.Errorf("system prompt missing %q guidance: %s", want, sysMsg)
		}
	}
	userMsg := fp.calls[0].Messages[1]
	if len(userMsg.Images) != 1 || userMsg.Images[0].MimeType != "image/png" {
		t.Fatalf("user message missing image: %+v", userMsg)
	}
	if strings.TrimSpace(userMsg.Content) == "" {
		t.Error("expected default non-empty text prompt when message is empty with images")
	}
}

func TestProposeCreateApplicationValidationAndProposalStructure(t *testing.T) {
	var uid pgtype.UUID
	_ = uid.Scan("11111111-1111-1111-1111-111111111111")
	exec := chat.NewDBExecutor(nil, func() time.Time { return time.Date(2026, 12, 18, 3, 0, 0, 0, time.UTC) })

	// ขาดฟิลด์จำเป็น -> error
	resMissing := exec.Execute(context.Background(), uid, "propose_create_application", `{"companyName":"Acme","summary":"เพิ่ม Acme"}`)
	if resMissing.Proposal != nil {
		t.Fatal("missing position/jobType must not produce a proposal")
	}

	// URL อันตราย -> error
	resBadURL := exec.Execute(context.Background(), uid, "propose_create_application", `{"companyName":"Acme","position":"BE","jobType":"full_time","url":"javascript:alert(1)","summary":"เพิ่ม Acme"}`)
	if resBadURL.Proposal != nil {
		t.Fatal("javascript URL must be rejected")
	}

	// สถานะเริ่มต้นที่ไม่ใช่ interested/waiting -> error
	resBadStatus := exec.Execute(context.Background(), uid, "propose_create_application", `{"companyName":"Acme","position":"BE","jobType":"full_time","status":"offer","summary":"เพิ่ม Acme"}`)
	if resBadStatus.Proposal != nil {
		t.Fatal("initial status 'offer' must be rejected")
	}

	// นัดสัมภาษณ์ให้เฉพาะ round ไม่มี startsAt -> error
	resPartialIv := exec.Execute(context.Background(), uid, "propose_create_application", `{"companyName":"Acme","position":"BE","jobType":"full_time","interviewRound":"HR","summary":"เพิ่ม Acme"}`)
	if resPartialIv.Proposal != nil {
		t.Fatal("partial interview without startsAt must be rejected")
	}

	// ข้อมูลครบพร้อมนัดสัมภาษณ์เริ่มต้น -> ได้ proposal create_application
	resValid := exec.Execute(context.Background(), uid, "propose_create_application", `{
		"companyName": "Acme Thailand",
		"position": "Backend Engineer",
		"jobType": "full_time",
		"status": "waiting",
		"channel": "LinkedIn",
		"appliedDate": "2026-12-18",
		"interviewRound": "Technical",
		"interviewStartsAt": "2026-12-20T14:00:00+07:00",
		"interviewLocationOrLink": "https://meet.google.com/abc",
		"summary": "เพิ่มใบสมัคร Acme Thailand ตำแหน่ง Backend Engineer พร้อมนัดรอบ Technical"
	}`)
	if resValid.Proposal == nil {
		t.Fatalf("expected valid proposal, got %+v", resValid.Data)
	}
	p := resValid.Proposal
	if p.Action != "create_application" || p.Method != "POST" || p.Endpoint != "/applications" {
		t.Fatalf("unexpected proposal routing: %+v", p)
	}
	if p.CompanyName != "Acme Thailand" || p.Position != "Backend Engineer" {
		t.Fatalf("unexpected proposal labels: %+v", p)
	}
	if p.InitialInterview == nil || p.InitialInterview.Round != "Technical" || p.InitialInterview.StartsAt != "2026-12-20T07:00:00Z" {
		t.Fatalf("unexpected InitialInterview: %+v", p.InitialInterview)
	}
	if p.Payload["companyName"] != "Acme Thailand" || p.Payload["jobType"] != "full_time" || p.Payload["status"] != "waiting" {
		t.Fatalf("unexpected payload: %+v", p.Payload)
	}
}

func TestEngineExternalURLAndFormalTonePrompt(t *testing.T) {
	var uid pgtype.UUID
	_ = uid.Scan("11111111-1111-1111-1111-111111111111")

	const scbURL = "https://careers.scb.co.th/th/internship/detail/internship/"
	fp := &fakeProvider{
		responses: []chat.CompletionResponse{
			{
				ToolCalls: []chat.ToolCall{{
					ID:        "c-url",
					Name:      "check_duplicate",
					Arguments: `{"query":"https://careers.scb.co.th/th/internship/detail/internship/"}`,
				}},
			},
			{
				Content: "ขออภัย ระบบไม่สามารถเข้าถึงเว็บไซต์ภายนอกได้โดยตรง กรุณาแนบภาพหน้าจอหรือระบุตำแหน่งและวันเวลาที่ต้องการบันทึก ทั้งนี้ไม่พบในรายการที่คุณบันทึกไว้",
			},
		},
	}
	fe := &fakeExecutor{
		run: func(_ context.Context, _ pgtype.UUID, name, args string) chat.ToolExecution {
			if name == "check_duplicate" && strings.Contains(args, scbURL) {
				return chat.ToolExecution{
					Data:         map[string]any{"outcome": "not_found", "matches": []any{}},
					UsedUserData: true,
				}
			}
			return chat.ToolExecution{}
		},
	}

	eng := chat.NewEngine(fp, fe, func() time.Time { return time.Date(2026, 12, 18, 5, 0, 0, 0, time.UTC) })
	out, err := eng.Run(context.Background(), uid, "th", scbURL+" ฉันกรอกฝึกงานที่นี้ ลงเวลาให้หน่อย เเละเข้าถึงเว็ปเพื่อดูเวลาได้", nil)
	if err != nil {
		t.Fatalf("Run failed: %v", err)
	}
	if out.Source != chat.SourceUserData {
		t.Errorf("Source = %q, want %q", out.Source, chat.SourceUserData)
	}
	if len(out.ProposedChanges) != 0 {
		t.Fatalf("must not create proposal when required fields are missing: %+v", out.ProposedChanges)
	}
	if len(fp.calls) < 1 || len(fp.calls[0].Messages) < 2 {
		t.Fatalf("unexpected provider calls: %+v", fp.calls)
	}

	sysMsg := strings.ToLower(fp.calls[0].Messages[0].Content)
	for _, want := range []string{
		"formal",
		"external",
		"cannot open",
		"check_duplicate",
		"screenshot",
		"paste",
	} {
		if !strings.Contains(sysMsg, want) {
			t.Errorf("system prompt missing %q guidance:\n%s", want, fp.calls[0].Messages[0].Content)
		}
	}
}

func TestEnginePromptEnforcesPlainTextAndNaturalFormalTone(t *testing.T) {
	var uid pgtype.UUID
	_ = uid.Scan("11111111-1111-1111-1111-111111111111")

	fp := &fakeProvider{
		responses: []chat.CompletionResponse{{Content: "รับทราบครับ"}},
	}
	eng := chat.NewEngine(fp, &fakeExecutor{}, func() time.Time { return time.Date(2026, 12, 18, 5, 0, 0, 0, time.UTC) })
	if _, err := eng.Run(context.Background(), uid, "th", "สวัสดี", nil); err != nil {
		t.Fatalf("Run failed: %v", err)
	}

	sysMsg := strings.ToLower(fp.calls[0].Messages[0].Content)
	for _, want := range []string{"plain text", "markdown", "**", "backtick", "natural"} {
		if !strings.Contains(sysMsg, want) {
			t.Errorf("system prompt missing %q guidance:\n%s", want, fp.calls[0].Messages[0].Content)
		}
	}
}

func TestEngineSanitizesMarkdownFormattingFromReply(t *testing.T) {
	var uid pgtype.UUID
	_ = uid.Scan("11111111-1111-1111-1111-111111111111")

	rawReply := "### สรุปข้อมูล\n" +
		"จากการตรวจสอบ **ยังไม่พบรายการฝึกงานของ SCB** ในระบบ และอ้างอิงลิงก์ https://careers.example.co.th/job_detail/a__b\n" +
		"1. **ตำแหน่งฝึกงาน (Position)** ที่สมัคร\n" +
		"2. __วันและเวลาที่ต้องการบันทึก__ เช่น `2026-12-18` เวลาไทย (`Asia/Bangkok`)\n" +
		"```text\nตัวอย่างข้อความ\n```"

	fp := &fakeProvider{
		responses: []chat.CompletionResponse{{Content: rawReply}},
	}
	eng := chat.NewEngine(fp, &fakeExecutor{}, time.Now)
	out, err := eng.Run(context.Background(), uid, "th", "ตรวจสอบให้หน่อย", nil)
	if err != nil {
		t.Fatalf("Run failed: %v", err)
	}

	for _, forbidden := range []string{"**", "### ", "`", "```"} {
		if strings.Contains(out.Reply, forbidden) {
			t.Errorf("sanitized reply still contains %q:\n%s", forbidden, out.Reply)
		}
	}
	if strings.Contains(out.Reply, "__วันและเวลา") || strings.Contains(out.Reply, "บันทึก__") {
		t.Errorf("sanitized reply still contains markdown underline:\n%s", out.Reply)
	}
	for _, want := range []string{
		"สรุปข้อมูล",
		"ยังไม่พบรายการฝึกงานของ SCB",
		"https://careers.example.co.th/job_detail/a__b",
		"1. ตำแหน่งฝึกงาน (Position) ที่สมัคร",
		"2. วันและเวลาที่ต้องการบันทึก เช่น 2026-12-18 เวลาไทย (Asia/Bangkok)",
		"ตัวอย่างข้อความ",
	} {
		if !strings.Contains(out.Reply, want) {
			t.Errorf("sanitized reply missing expected text %q:\n%s", want, out.Reply)
		}
	}
}
