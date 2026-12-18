// Package httpx มี helper ของ HTTP ที่ใช้ร่วมกันทุก module
package httpx

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/labstack/echo/v5"
)

// MaxBodyBytes จำกัดขนาด body ของ request JSON
const MaxBodyBytes = 1 << 20

// ErrorBody คือรูปแบบ error ของ API
type ErrorBody struct {
	Error   string `json:"error"`
	Message string `json:"message,omitempty"`
}

var codeByStatus = map[int]string{
	http.StatusBadRequest:            "invalid_request",
	http.StatusUnauthorized:          "unauthorized",
	http.StatusForbidden:             "forbidden",
	http.StatusNotFound:              "not_found",
	http.StatusMethodNotAllowed:      "method_not_allowed",
	http.StatusConflict:              "conflict",
	http.StatusRequestEntityTooLarge: "too_large",
	http.StatusUnsupportedMediaType:  "unsupported_media_type",
	http.StatusTooManyRequests:       "too_many_requests",
}

// ErrorHandler แปลง error เป็น JSON และไม่ส่งรายละเอียดภายในออกไป
func ErrorHandler(c *echo.Context, err error) {
	if resp, uErr := echo.UnwrapResponse(c.Response()); uErr == nil && resp.Committed {
		return
	}
	status := http.StatusInternalServerError
	body := ErrorBody{Error: "internal"}
	var he *echo.HTTPError
	var sc echo.HTTPStatusCoder
	switch {
	case errors.As(err, &he):
		status = he.Code
		body.Message = he.Message
	case errors.As(err, &sc):
		status = sc.StatusCode()
	}
	if code, ok := codeByStatus[status]; ok {
		body.Error = code
	}
	if status >= 500 {
		body.Message = ""
		slog.ErrorContext(c.Request().Context(), "request failed", "method", c.Request().Method, "path", c.Path(), "err", err)
	}
	if c.Request().Method == http.MethodHead {
		_ = c.NoContent(status)
		return
	}
	_ = c.JSON(status, body)
}

// BadRequest คืน error 400 พร้อมข้อความ
func BadRequest(msg string) error {
	return echo.NewHTTPError(http.StatusBadRequest, msg)
}

// DecodeJSON อ่าน body แบบจำกัดขนาด MaxBodyBytes และไม่รับ field ที่ไม่รู้จัก
func DecodeJSON(c *echo.Context, v any) error {
	return DecodeJSONLimit(c, v, MaxBodyBytes)
}

// DecodeJSONLimit อ่าน body แบบจำกัดขนาดที่กำหนดเอง และไม่รับ field ที่ไม่รู้จัก
func DecodeJSONLimit(c *echo.Context, v any, maxBytes int64) error {
	r := c.Request()
	r.Body = http.MaxBytesReader(c.Response(), r.Body, maxBytes)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		var mbe *http.MaxBytesError
		if errors.As(err, &mbe) {
			return echo.ErrStatusRequestEntityTooLarge
		}
		return BadRequest("invalid JSON body")
	}
	return nil
}

// OriginGuard ตอบ 403 ถ้า request ที่เปลี่ยนข้อมูลไม่ได้มาจาก origin ที่อนุญาต (กัน CSRF)
// path ที่ขึ้นต้นด้วย exemptPrefixes ไม่ใช้ cookie และตรวจสิทธิ์ด้วยวิธีอื่น
func OriginGuard(allowedOrigin string, exemptPrefixes ...string) echo.MiddlewareFunc {
	allowed := strings.TrimRight(allowedOrigin, "/")
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c *echo.Context) error {
			r := c.Request()
			switch r.Method {
			case http.MethodGet, http.MethodHead, http.MethodOptions:
				return next(c)
			}
			for _, p := range exemptPrefixes {
				if strings.HasPrefix(r.URL.Path, p) {
					return next(c)
				}
			}
			origin := r.Header.Get("Origin")
			if origin == "" || !sameOrigin(origin, allowed) {
				return echo.ErrForbidden
			}
			return next(c)
		}
	}
}

func sameOrigin(a, b string) bool {
	ua, err1 := url.Parse(a)
	ub, err2 := url.Parse(b)
	if err1 != nil || err2 != nil {
		return false
	}
	return strings.EqualFold(ua.Scheme, ub.Scheme) && strings.EqualFold(ua.Host, ub.Host)
}

// SecurityHeaders ใส่ header ด้านความปลอดภัยให้ทุก response ของ API
func SecurityHeaders(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c *echo.Context) error {
		h := c.Response().Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Cache-Control", "no-store")
		return next(c)
	}
}

// NoRowsAs404 แปลง pgx.ErrNoRows เป็น 404 เหมือนไม่มีทรัพยากรนั้น (ไม่บอกว่าเป็นของผู้ใช้อื่น)
func NoRowsAs404(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return echo.ErrNotFound
	}
	return err
}

// TrimOptional ตัดช่องว่าง และคืน nil ถ้าว่าง
func TrimOptional(s *string) *string {
	if s == nil {
		return nil
	}
	v := strings.TrimSpace(*s)
	if v == "" {
		return nil
	}
	return &v
}

// ParseUUID แปลงข้อความเป็น UUID ถ้าไม่ถูกต้องให้ตอบ 404 เหมือนไม่มีทรัพยากร
func ParseUUID(s string) (pgtype.UUID, error) {
	var id pgtype.UUID
	if err := id.Scan(s); err != nil {
		return id, echo.ErrNotFound
	}
	return id, nil
}

// UUIDString แปลง UUID เป็นข้อความ
func UUIDString(id pgtype.UUID) string {
	if !id.Valid {
		return ""
	}
	v, _ := id.Value()
	s, _ := v.(string)
	return s
}
