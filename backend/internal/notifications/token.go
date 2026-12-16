// Package notifications จัดการการสร้างรายการแจ้งเตือน การส่งอีเมลสรุปรายวัน และลิงก์ปิดการแจ้งเตือน (DESIGN.md › B8)
package notifications

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"strings"

	"github.com/jackc/pgx/v5/pgtype"

	"jobjum/backend/internal/platform/httpx"
)

const tokenPurpose = "jobjum:unsubscribe:v1:"

// SignUnsubscribeToken สร้าง token สำหรับปิดการแจ้งเตือนที่ผูกกับ userID ด้วย HMAC-SHA256
func SignUnsubscribeToken(secret string, userID pgtype.UUID) (string, error) {
	if secret == "" || !userID.Valid {
		return "", errors.New("missing secret or userID")
	}
	uid := httpx.UUIDString(userID)
	sig := computeMAC(secret, uid)
	return uid + "." + base64.RawURLEncoding.EncodeToString(sig), nil
}

// VerifyUnsubscribeToken ตรวจลายเซ็นของ token แบบ constant-time แล้วคืน userID
func VerifyUnsubscribeToken(secret, token string) (pgtype.UUID, error) {
	if secret == "" || token == "" {
		return pgtype.UUID{}, errors.New("invalid token")
	}
	parts := strings.Split(token, ".")
	if len(parts) != 2 {
		return pgtype.UUID{}, errors.New("invalid token format")
	}
	uidStr, sigB64 := parts[0], parts[1]
	sig, err := base64.RawURLEncoding.DecodeString(sigB64)
	if err != nil {
		return pgtype.UUID{}, errors.New("invalid token signature")
	}
	want := computeMAC(secret, uidStr)
	if !hmac.Equal(sig, want) {
		return pgtype.UUID{}, errors.New("invalid token signature")
	}
	uid, err := httpx.ParseUUID(uidStr)
	if err != nil {
		return pgtype.UUID{}, errors.New("invalid user id in token")
	}
	return uid, nil
}

func computeMAC(secret, uid string) []byte {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(tokenPurpose))
	mac.Write([]byte(uid))
	return mac.Sum(nil)
}
