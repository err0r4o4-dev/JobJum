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
	if len(res.ToolCalls) != 1 || res.ToolCalls[0].ID != "call_1" || res.ToolCalls[0].Name != "count_applications" {
		t.Fatalf("unexpected tool calls: %+v", res.ToolCalls)
	}
}

func TestOpenAICompatibleProviderHandlesHTTPErrorWithoutLeakingKey(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, "upstream error", http.StatusBadGateway)
	}))
	defer srv.Close()

	p := chat.NewOpenAICompatibleProvider(srv.URL, "secret-api-key-123", "model-x")
	_, err := p.Complete(context.Background(), chat.CompletionRequest{
		Messages: []chat.LLMMessage{{Role: "user", Content: "hi"}},
	})
	if err == nil {
		t.Fatal("expected error for 502 status")
	}
	if strings.Contains(err.Error(), "secret-api-key-123") {
		t.Fatalf("error leaked api key: %v", err)
	}
}

func TestOpenAICompatibleProviderRequiresConfig(t *testing.T) {
	p := chat.NewOpenAICompatibleProvider("", "", "")
	if _, err := p.Complete(context.Background(), chat.CompletionRequest{}); err == nil {
		t.Fatal("expected error when provider is unconfigured")
	}
}
