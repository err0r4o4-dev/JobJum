// Package chat จัดการแชทผู้ช่วย (DESIGN.md › B9) ผ่าน tool calling แบบอ่านอย่างเดียวและการ์ดยืนยันการแก้ไข
package chat

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"sort"
	"strings"
	"time"
)

// ToolCall คือคำขอเรียก tool จากผู้ให้บริการ AI
type ToolCall struct {
	ID        string
	Name      string
	Arguments string
}

// ErrVisionUnsupported คืนเมื่อโมเดล AI ที่ตั้งค่าไว้ไม่รองรับการรับภาพ
var ErrVisionUnsupported = errors.New("ai model does not support vision/image inputs")

// LLMMessage คือข้อความหนึ่งรายการในคำขอไปยังโมเดล
type LLMMessage struct {
	Role       string
	Content    string
	Images     []ImageInput
	ToolCallID string
	ToolCalls  []ToolCall
}

// ToolSpec คือคำอธิบาย tool ที่ส่งให้โมเดล (ไม่มี user_id ใน schema)
type ToolSpec struct {
	Name        string
	Description string
	Parameters  map[string]any
}

// CompletionRequest คือคำขอหนึ่งรอบไปยังผู้ให้บริการ AI
type CompletionRequest struct {
	Messages []LLMMessage
	Tools    []ToolSpec
}

// CompletionResponse คือผลหนึ่งรอบจากผู้ให้บริการ AI
type CompletionResponse struct {
	Content   string
	ToolCalls []ToolCall
}

// Provider เป็น interface ของผู้ให้บริการ AI ที่รองรับ tool calling
type Provider interface {
	Complete(ctx context.Context, req CompletionRequest) (CompletionResponse, error)
}

// OpenAICompatibleProvider เรียก endpoint แบบ OpenAI Chat Completions ผ่าน net/http
type OpenAICompatibleProvider struct {
	BaseURL string
	APIKey  string
	Model   string
	Client  *http.Client
}

// NewOpenAICompatibleProvider สร้าง provider โดยไม่เพิ่ม dependency นอก standard library
func NewOpenAICompatibleProvider(baseURL, apiKey, model string) *OpenAICompatibleProvider {
	return &OpenAICompatibleProvider{
		BaseURL: strings.TrimRight(strings.TrimSpace(baseURL), "/"),
		APIKey:  strings.TrimSpace(apiKey),
		Model:   strings.TrimSpace(model),
		Client:  &http.Client{Timeout: 45 * time.Second},
	}
}

type openAIRequest struct {
	Model      string          `json:"model"`
	Messages   []openAIMessage `json:"messages"`
	Tools      []openAITool    `json:"tools,omitempty"`
	ToolChoice string          `json:"tool_choice,omitempty"`
	Stream     bool            `json:"stream"`
}

type openAIMessage struct {
	Role       string           `json:"role"`
	Content    any              `json:"content"`
	ToolCallID string           `json:"tool_call_id,omitempty"`
	ToolCalls  []openAIToolCall `json:"tool_calls,omitempty"`
}

type openAIContentPart struct {
	Type     string          `json:"type"`
	Text     string          `json:"text,omitempty"`
	ImageURL *openAIImageURL `json:"image_url,omitempty"`
}

type openAIImageURL struct {
	URL string `json:"url"`
}

type openAITool struct {
	Type     string         `json:"type"`
	Function openAIFunction `json:"function"`
}

type openAIFunction struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	Parameters  map[string]any `json:"parameters"`
}

type openAIToolCall struct {
	ID       string             `json:"id"`
	Type     string             `json:"type"`
	Function openAIToolCallFunc `json:"function"`
}

type openAIToolCallFunc struct {
	Name      string `json:"name"`
	Arguments string `json:"arguments"`
}

type openAIResponse struct {
	Choices []struct {
		Message struct {
			Content   string           `json:"content"`
			ToolCalls []openAIToolCall `json:"tool_calls"`
		} `json:"message"`
	} `json:"choices"`
}

// Complete ส่งข้อความและรายการ tool ไปยัง OpenAI-compatible Chat Completions API
func (p *OpenAICompatibleProvider) Complete(ctx context.Context, req CompletionRequest) (CompletionResponse, error) {
	if p == nil || p.BaseURL == "" || p.APIKey == "" || p.Model == "" {
		return CompletionResponse{}, errors.New("ai provider is not configured")
	}

	hasImages := false
	msgs := make([]openAIMessage, 0, len(req.Messages))
	for _, m := range req.Messages {
		om := openAIMessage{
			Role:       m.Role,
			Content:    m.Content,
			ToolCallID: m.ToolCallID,
		}
		if len(m.Images) > 0 {
			hasImages = true
			parts := make([]openAIContentPart, 0, len(m.Images)+1)
			if strings.TrimSpace(m.Content) != "" {
				parts = append(parts, openAIContentPart{
					Type: "text",
					Text: m.Content,
				})
			}
			for _, img := range m.Images {
				parts = append(parts, openAIContentPart{
					Type: "image_url",
					ImageURL: &openAIImageURL{
						URL: "data:" + img.MimeType + ";base64," + img.DataBase64,
					},
				})
			}
			om.Content = parts
		}
		if len(m.ToolCalls) > 0 {
			om.ToolCalls = make([]openAIToolCall, 0, len(m.ToolCalls))
			for _, tc := range m.ToolCalls {
				om.ToolCalls = append(om.ToolCalls, openAIToolCall{
					ID:   tc.ID,
					Type: "function",
					Function: openAIToolCallFunc{
						Name:      tc.Name,
						Arguments: tc.Arguments,
					},
				})
			}
			if m.Content == "" {
				om.Content = nil
			}
		}
		msgs = append(msgs, om)
	}

	payload := openAIRequest{
		Model:    p.Model,
		Messages: msgs,
	}
	if len(req.Tools) > 0 {
		payload.Tools = make([]openAITool, 0, len(req.Tools))
		for _, t := range req.Tools {
			payload.Tools = append(payload.Tools, openAITool{
				Type: "function",
				Function: openAIFunction{
					Name:        t.Name,
					Description: t.Description,
					Parameters:  t.Parameters,
				},
			})
		}
		payload.ToolChoice = "auto"
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return CompletionResponse{}, err
	}
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, p.BaseURL+"/chat/completions", bytes.NewReader(body))
	if err != nil {
		return CompletionResponse{}, err
	}
	httpReq.Header.Set("Authorization", "Bearer "+p.APIKey)
	httpReq.Header.Set("Content-Type", "application/json")

	client := p.Client
	if client == nil {
		client = &http.Client{Timeout: 45 * time.Second}
	}
	resp, err := client.Do(httpReq)
	if err != nil {
		return CompletionResponse{}, fmt.Errorf("ai provider request failed: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return CompletionResponse{}, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		if hasImages && (resp.StatusCode == http.StatusBadRequest || resp.StatusCode == http.StatusUnprocessableEntity) {
			lower := strings.ToLower(string(raw))
			if strings.Contains(lower, "image") || strings.Contains(lower, "vision") || strings.Contains(lower, "multimodal") {
				return CompletionResponse{}, ErrVisionUnsupported
			}
		}
		if detail := summarizeProviderError(raw, p.APIKey); detail != "" {
			return CompletionResponse{}, fmt.Errorf("ai provider returned status %d (%s)", resp.StatusCode, detail)
		}
		return CompletionResponse{}, fmt.Errorf("ai provider returned status %d", resp.StatusCode)
	}

	if isSSEResponse(resp.Header.Get("Content-Type"), raw) {
		return parseSSEResponse(raw, p.APIKey)
	}

	var parsed openAIResponse
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return CompletionResponse{}, fmt.Errorf("ai provider invalid JSON: %w", err)
	}
	if len(parsed.Choices) == 0 {
		return CompletionResponse{}, errors.New("ai provider returned no choices")
	}

	msg := parsed.Choices[0].Message
	out := CompletionResponse{
		Content:   msg.Content,
		ToolCalls: make([]ToolCall, 0, len(msg.ToolCalls)),
	}
	for _, tc := range msg.ToolCalls {
		out.ToolCalls = append(out.ToolCalls, ToolCall{
			ID:        tc.ID,
			Name:      tc.Function.Name,
			Arguments: tc.Function.Arguments,
		})
	}
	return out, nil
}

type openAISSEToolCallDelta struct {
	Index    int                `json:"index"`
	ID       string             `json:"id"`
	Type     string             `json:"type"`
	Function openAIToolCallFunc `json:"function"`
}

type openAISSEChunk struct {
	Error   *json.RawMessage `json:"error,omitempty"`
	Choices []struct {
		Delta struct {
			Content   string                   `json:"content"`
			ToolCalls []openAISSEToolCallDelta `json:"tool_calls"`
		} `json:"delta"`
		Message struct {
			Content   string           `json:"content"`
			ToolCalls []openAIToolCall `json:"tool_calls"`
		} `json:"message"`
	} `json:"choices"`
}

func isSSEResponse(contentType string, raw []byte) bool {
	if strings.Contains(strings.ToLower(contentType), "text/event-stream") {
		return true
	}
	trimmed := bytes.TrimSpace(raw)
	return bytes.HasPrefix(trimmed, []byte("data:")) || bytes.HasPrefix(trimmed, []byte("event:"))
}

func parseSSEResponse(raw []byte, apiKey string) (CompletionResponse, error) {
	var content strings.Builder
	type accToolCall struct {
		id   string
		name strings.Builder
		args strings.Builder
	}
	toolByIndex := map[int]*accToolCall{}
	sawChunk := false

	for _, line := range bytes.Split(raw, []byte("\n")) {
		s := strings.TrimSpace(string(bytes.TrimSuffix(line, []byte("\r"))))
		if s == "" || !strings.HasPrefix(s, "data:") {
			continue
		}
		data := strings.TrimSpace(strings.TrimPrefix(s, "data:"))
		if data == "" || data == "[DONE]" {
			continue
		}
		var chunk openAISSEChunk
		if err := json.Unmarshal([]byte(data), &chunk); err != nil {
			return CompletionResponse{}, fmt.Errorf("ai provider invalid SSE JSON: %w", err)
		}
		if chunk.Error != nil && len(*chunk.Error) > 0 && string(*chunk.Error) != "null" {
			detail := summarizeProviderError([]byte(data), apiKey)
			if detail != "" {
				return CompletionResponse{}, fmt.Errorf("ai provider stream error (%s)", detail)
			}
			return CompletionResponse{}, errors.New("ai provider stream error")
		}
		sawChunk = true
		if len(chunk.Choices) == 0 {
			continue
		}
		ch := chunk.Choices[0]
		if ch.Delta.Content != "" {
			content.WriteString(ch.Delta.Content)
		} else if ch.Message.Content != "" {
			content.WriteString(ch.Message.Content)
		}
		for _, tc := range ch.Delta.ToolCalls {
			acc, ok := toolByIndex[tc.Index]
			if !ok {
				acc = &accToolCall{}
				toolByIndex[tc.Index] = acc
			}
			if tc.ID != "" {
				acc.id = tc.ID
			}
			if tc.Function.Name != "" {
				acc.name.WriteString(tc.Function.Name)
			}
			if tc.Function.Arguments != "" {
				acc.args.WriteString(tc.Function.Arguments)
			}
		}
		if len(ch.Delta.ToolCalls) == 0 && len(ch.Message.ToolCalls) > 0 {
			for i, tc := range ch.Message.ToolCalls {
				acc, ok := toolByIndex[i]
				if !ok {
					acc = &accToolCall{}
					toolByIndex[i] = acc
				}
				if tc.ID != "" {
					acc.id = tc.ID
				}
				if tc.Function.Name != "" {
					acc.name.Reset()
					acc.name.WriteString(tc.Function.Name)
				}
				if tc.Function.Arguments != "" {
					acc.args.Reset()
					acc.args.WriteString(tc.Function.Arguments)
				}
			}
		}
	}

	if !sawChunk {
		return CompletionResponse{}, errors.New("ai provider returned empty stream")
	}

	indices := make([]int, 0, len(toolByIndex))
	for idx := range toolByIndex {
		indices = append(indices, idx)
	}
	sort.Ints(indices)

	toolCalls := make([]ToolCall, 0, len(indices))
	for _, idx := range indices {
		acc := toolByIndex[idx]
		toolCalls = append(toolCalls, ToolCall{
			ID:        acc.id,
			Name:      acc.name.String(),
			Arguments: acc.args.String(),
		})
	}
	return CompletionResponse{
		Content:   content.String(),
		ToolCalls: toolCalls,
	}, nil
}

func summarizeProviderError(raw []byte, apiKey string) string {
	var parsed struct {
		Error struct {
			Type    string `json:"type"`
			Code    any    `json:"code"`
			Message string `json:"message"`
		} `json:"error"`
		Message string `json:"message"`
	}
	parts := make([]string, 0, 3)
	if err := json.Unmarshal(raw, &parsed); err == nil {
		if t := strings.TrimSpace(parsed.Error.Type); t != "" {
			parts = append(parts, "type="+t)
		}
		if parsed.Error.Code != nil {
			if c := strings.TrimSpace(fmt.Sprint(parsed.Error.Code)); c != "" && c != "<nil>" {
				parts = append(parts, "code="+c)
			}
		}
		msg := strings.TrimSpace(parsed.Error.Message)
		if msg == "" {
			msg = strings.TrimSpace(parsed.Message)
		}
		if msg != "" {
			parts = append(parts, msg)
		}
	}
	summary := strings.Join(parts, " ")
	if summary == "" {
		summary = strings.TrimSpace(string(raw))
	}
	summary = strings.Join(strings.Fields(summary), " ")
	if apiKey != "" {
		summary = strings.ReplaceAll(summary, apiKey, "[REDACTED]")
	}
	runes := []rune(summary)
	if len(runes) > 240 {
		summary = string(runes[:240]) + "..."
	}
	return summary
}
