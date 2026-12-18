package chat_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"jobjum/backend/internal/chat"
)

func TestOpenAICompatibleProviderSendsToolsAndParsesResponse(t *testing.T) {
	var gotAuth string
	var gotPath string
	var gotBody map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotAuth = r.Header.Get("Authorization")
		gotPath = r.URL.Path
		if err := json.NewDecoder(r.Body).Decode(&gotBody); err != nil {
			t.Errorf("decode request: %v", err)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"choices": [{
				"message": {
					"role": "assistant",
					"content": "",
					"tool_calls": [{
						"id": "call_1",
						"type": "function",
						"function": {
							"name": "count_applications",
							"arguments": "{}"
						}
					}]
				}
			}]
		}`))
	}))
	defer srv.Close()

	p := chat.NewOpenAICompatibleProvider(srv.URL+"/v1", "sk-test-token", "gpt-4.1-mini")
	res, err := p.Complete(context.Background(), chat.CompletionRequest{
		Messages: []chat.LLMMessage{
			{Role: "system", Content: "sys"},
			{Role: "user", Content: "ฉันยื่นไปกี่ที่แล้ว"},
		},
		Tools: chat.ToolDefinitions(),
	})
	if err != nil {
		t.Fatalf("Complete failed: %v", err)
	}
	if gotAuth != "Bearer sk-test-token" {
		t.Fatalf("Authorization = %q, want Bearer sk-test-token", gotAuth)
	}
	if gotPath != "/v1/chat/completions" {
		t.Fatalf("path = %q, want /v1/chat/completions", gotPath)
	}
	if gotBody["model"] != "gpt-4.1-mini" {
		t.Fatalf("model = %v, want gpt-4.1-mini", gotBody["model"])
	}
	if streamVal, ok := gotBody["stream"].(bool); !ok || streamVal {
		t.Fatalf("stream = %#v, want explicit false", gotBody["stream"])
	}
	if len(res.ToolCalls) != 1 || res.ToolCalls[0].ID != "call_1" || res.ToolCalls[0].Name != "count_applications" {
		t.Fatalf("unexpected tool calls: %+v", res.ToolCalls)
	}
}

func TestOpenAICompatibleProviderHandlesHTTPErrorWithoutLeakingKey(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"error":{"type":"invalid_request_error","code":"invalid_api_key","message":"Incorrect API key provided: secret-api-key-123"}}`))
	}))
	defer srv.Close()

	p := chat.NewOpenAICompatibleProvider(srv.URL, "secret-api-key-123", "model-x")
	_, err := p.Complete(context.Background(), chat.CompletionRequest{
		Messages: []chat.LLMMessage{{Role: "user", Content: "hi"}},
	})
	if err == nil {
		t.Fatal("expected error for 401 status")
	}
	if strings.Contains(err.Error(), "secret-api-key-123") {
		t.Fatalf("error leaked api key: %v", err)
	}
	if !strings.Contains(err.Error(), "401") || !strings.Contains(err.Error(), "invalid_api_key") {
		t.Fatalf("expected status and safe error code in error, got: %v", err)
	}
}

func TestOpenAICompatibleProviderRequiresConfig(t *testing.T) {
	p := chat.NewOpenAICompatibleProvider("", "", "")
	if _, err := p.Complete(context.Background(), chat.CompletionRequest{}); err == nil {
		t.Fatal("expected error when provider is unconfigured")
	}
}

func TestOpenAICompatibleProviderSendsMultimodalImageParts(t *testing.T) {
	var gotBody map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if err := json.NewDecoder(r.Body).Decode(&gotBody); err != nil {
			t.Errorf("decode request: %v", err)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"role":"assistant","content":"นี่คือตารางนัดสัมภาษณ์"}}]}`))
	}))
	defer srv.Close()

	p := chat.NewOpenAICompatibleProvider(srv.URL, "sk-test", "gpt-4.1-mini")
	res, err := p.Complete(context.Background(), chat.CompletionRequest{
		Messages: []chat.LLMMessage{
			{
				Role:    "user",
				Content: "วิเคราะห์รูปนี้ให้หน่อย",
				Images: []chat.ImageInput{
					{MimeType: "image/png", DataBase64: "iVBORw0KGgo="},
				},
			},
		},
	})
	if err != nil {
		t.Fatalf("Complete failed: %v", err)
	}
	if res.Content != "นี่คือตารางนัดสัมภาษณ์" {
		t.Fatalf("Content = %q", res.Content)
	}
	msgs, ok := gotBody["messages"].([]any)
	if !ok || len(msgs) != 1 {
		t.Fatalf("messages = %#v", gotBody["messages"])
	}
	first := msgs[0].(map[string]any)
	parts, ok := first["content"].([]any)
	if !ok || len(parts) != 2 {
		t.Fatalf("expected 2 multimodal content parts, got %#v", first["content"])
	}
	textPart := parts[0].(map[string]any)
	if textPart["type"] != "text" || textPart["text"] != "วิเคราะห์รูปนี้ให้หน่อย" {
		t.Fatalf("unexpected text part: %#v", textPart)
	}
	imgPart := parts[1].(map[string]any)
	imgURL := imgPart["image_url"].(map[string]any)
	if imgPart["type"] != "image_url" || imgURL["url"] != "data:image/png;base64,iVBORw0KGgo=" {
		t.Fatalf("unexpected image part: %#v", imgPart)
	}
}

func TestOpenAICompatibleProviderDetectsVisionUnsupported(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusBadRequest)
		_, _ = w.Write([]byte(`{"error":{"message":"This model does not support image input"}}`))
	}))
	defer srv.Close()

	p := chat.NewOpenAICompatibleProvider(srv.URL, "sk-test", "text-only-model")
	_, err := p.Complete(context.Background(), chat.CompletionRequest{
		Messages: []chat.LLMMessage{
			{
				Role:   "user",
				Images: []chat.ImageInput{{MimeType: "image/png", DataBase64: "iVBORw0KGgo="}},
			},
		},
	})
	if err == nil || !strings.Contains(err.Error(), "vision") {
		t.Fatalf("expected vision unsupported error, got %v", err)
	}
}

func TestOpenAICompatibleProviderParsesSSETextResponse(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		_, _ = w.Write([]byte(strings.Join([]string{
			`data: {"id":"cmpl-1","choices":[{"index":0,"delta":{"role":"assistant","content":"สวัสดี"}}]}`,
			``,
			`data: {"id":"cmpl-1","choices":[{"index":0,"delta":{"content":"ครับ ยื่นไปแล้ว 3 ที่"}}]}`,
			``,
			`data: {"id":"cmpl-1","choices":[]}`,
			``,
			`data: [DONE]`,
			``,
		}, "\n")))
	}))
	defer srv.Close()

	p := chat.NewOpenAICompatibleProvider(srv.URL, "sk-test", "gpt-4.1-mini")
	res, err := p.Complete(context.Background(), chat.CompletionRequest{
		Messages: []chat.LLMMessage{{Role: "user", Content: "hi"}},
	})
	if err != nil {
		t.Fatalf("Complete failed on SSE text: %v", err)
	}
	if res.Content != "สวัสดีครับ ยื่นไปแล้ว 3 ที่" {
		t.Fatalf("Content = %q, want %q", res.Content, "สวัสดีครับ ยื่นไปแล้ว 3 ที่")
	}
	if len(res.ToolCalls) != 0 {
		t.Fatalf("expected no tool calls, got %+v", res.ToolCalls)
	}
}

func TestOpenAICompatibleProviderParsesSSEToolCallsResponse(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		_, _ = w.Write([]byte(strings.Join([]string{
			`data: {"choices":[{"index":0,"delta":{"role":"assistant","tool_calls":[{"index":0,"id":"call_1","type":"function","function":{"name":"list_applications","arguments":"{\"status\":"}}]}}]}`,
			``,
			`data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\"waiting\"}"}}]}}]}`,
			``,
			`data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":1,"id":"call_2","type":"function","function":{"name":"count_applications","arguments":"{}"}}]}}]}`,
			``,
			`data: [DONE]`,
			``,
		}, "\n")))
	}))
	defer srv.Close()

	p := chat.NewOpenAICompatibleProvider(srv.URL, "sk-test", "gpt-4.1-mini")
	res, err := p.Complete(context.Background(), chat.CompletionRequest{
		Messages: []chat.LLMMessage{{Role: "user", Content: "list waiting"}},
	})
	if err != nil {
		t.Fatalf("Complete failed on SSE tool calls: %v", err)
	}
	if len(res.ToolCalls) != 2 {
		t.Fatalf("len(ToolCalls) = %d, want 2: %+v", len(res.ToolCalls), res.ToolCalls)
	}
	if res.ToolCalls[0].ID != "call_1" || res.ToolCalls[0].Name != "list_applications" || res.ToolCalls[0].Arguments != `{"status":"waiting"}` {
		t.Fatalf("ToolCalls[0] = %+v", res.ToolCalls[0])
	}
	if res.ToolCalls[1].ID != "call_2" || res.ToolCalls[1].Name != "count_applications" || res.ToolCalls[1].Arguments != `{}` {
		t.Fatalf("ToolCalls[1] = %+v", res.ToolCalls[1])
	}
}
