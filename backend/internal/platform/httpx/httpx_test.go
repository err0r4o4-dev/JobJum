package httpx_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/labstack/echo/v5"

	"jobjum/backend/internal/platform/httpx"
)

func TestDecodeJSONLimitAllowsLargerPayloadWithinLimit(t *testing.T) {
	e := echo.New()
	big := strings.Repeat("a", httpx.MaxBodyBytes+1024)
	raw, _ := json.Marshal(map[string]string{"data": big})

	req := httptest.NewRequest(http.MethodPost, "/test", bytes.NewReader(raw))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	c := e.NewContext(req, rec)

	var dst struct {
		Data string `json:"data"`
	}
	if err := httpx.DecodeJSONLimit(c, &dst, 2<<20); err != nil {
		t.Fatalf("DecodeJSONLimit failed: %v", err)
	}
	if len(dst.Data) != len(big) {
		t.Fatalf("len(Data) = %d, want %d", len(dst.Data), len(big))
	}
}

func TestDecodeJSONLimitRejectsPayloadOverLimit(t *testing.T) {
	e := echo.New()
	raw, _ := json.Marshal(map[string]string{"data": strings.Repeat("a", 4096)})

	req := httptest.NewRequest(http.MethodPost, "/test", bytes.NewReader(raw))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	c := e.NewContext(req, rec)

	var dst struct {
		Data string `json:"data"`
	}
	err := httpx.DecodeJSONLimit(c, &dst, 1024)
	if err != echo.ErrStatusRequestEntityTooLarge {
		t.Fatalf("err = %v, want ErrStatusRequestEntityTooLarge", err)
	}
}
