package notifications

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"time"
)

// EmailMessage คือข้อมูลอีเมลที่จะส่งออกผ่าน Sender
type EmailMessage struct {
	To             string
	Subject        string
	HTML           string
	Text           string
	IdempotencyKey string
	Headers        map[string]string
}

// Sender เป็น interface สำหรับส่งอีเมล (ใช้ ResendSender ใน production และ fake sender ใน test)
type Sender interface {
	Send(ctx context.Context, msg EmailMessage) error
}

// ErrAmbiguousDelivery แทนกรณีส่งแล้วไม่รู้ผลแน่ชัด (เช่น timeout) เพื่อให้บันทึกเป็น unknown และไม่ส่งซ้ำอัตโนมัติ
var ErrAmbiguousDelivery = errors.New("ambiguous email delivery result")

// ResendSender ส่งอีเมลผ่าน Resend HTTP API (POST https://api.resend.com/emails)
// ใช้ Idempotency-Key header (Resend เก็บไว้ 24 ชม.) และ List-Unsubscribe + List-Unsubscribe-Post (RFC 8058)
type ResendSender struct {
	APIKey  string
	From    string
	BaseURL string
	Client  *http.Client
}

// NewResendSender สร้าง ResendSender
func NewResendSender(apiKey, from string) *ResendSender {
	return &ResendSender{
		APIKey:  apiKey,
		From:    from,
		BaseURL: "https://api.resend.com",
		Client:  &http.Client{Timeout: 15 * time.Second},
	}
}

type resendPayload struct {
	From    string            `json:"from"`
	To      []string          `json:"to"`
	Subject string            `json:"subject"`
	HTML    string            `json:"html"`
	Text    string            `json:"text"`
	Headers map[string]string `json:"headers,omitempty"`
}

// Send ส่งอีเมลหนึ่งฉบับผ่าน Resend API
func (s *ResendSender) Send(ctx context.Context, msg EmailMessage) error {
	if s.APIKey == "" || s.From == "" {
		return errors.New("resend is not configured")
	}
	bodyBytes, err := json.Marshal(resendPayload{
		From:    s.From,
		To:      []string{msg.To},
		Subject: msg.Subject,
		HTML:    msg.HTML,
		Text:    msg.Text,
		Headers: msg.Headers,
	})
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.BaseURL+"/emails", bytes.NewReader(bodyBytes))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+s.APIKey)
	req.Header.Set("Content-Type", "application/json")
	if msg.IdempotencyKey != "" {
		req.Header.Set("Idempotency-Key", msg.IdempotencyKey)
	}

	client := s.Client
	if client == nil {
		client = &http.Client{Timeout: 15 * time.Second}
	}
	resp, err := client.Do(req)
	if err != nil {
		var netErr net.Error
		if errors.Is(err, context.DeadlineExceeded) || (errors.As(err, &netErr) && netErr.Timeout()) {
			return fmt.Errorf("%w: %v", ErrAmbiguousDelivery, err)
		}
		return err
	}
	defer func() { _ = resp.Body.Close() }()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))

	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		return nil
	}
	if resp.StatusCode >= 500 {
		return fmt.Errorf("%w: resend status %d", ErrAmbiguousDelivery, resp.StatusCode)
	}
	return fmt.Errorf("resend rejected request with status %d", resp.StatusCode)
}
