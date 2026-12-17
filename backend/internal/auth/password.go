package auth

import (
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"fmt"
	"net/mail"
	"strconv"
	"strings"
)

const (
	passwordScheme         = "pbkdf2-sha256"
	passwordSaltBytes      = 16
	passwordKeyBytes       = 32
	passwordHashIterations = 600_000
	minPasswordLength      = 8
	maxPasswordLength      = 128
	maxEmailLength         = 254
	maxNameLength          = 100
)

var dummyPasswordHash = mustDummyHash()

func mustDummyHash() string {
	salt := make([]byte, passwordSaltBytes)
	key, err := pbkdf2.Key(sha256.New, "dummy-password-for-timing", salt, passwordHashIterations, passwordKeyBytes)
	if err != nil {
		panic(err)
	}
	return formatPasswordHash(passwordHashIterations, salt, key)
}

func formatPasswordHash(iter int, salt, key []byte) string {
	return fmt.Sprintf("%s$%d$%s$%s",
		passwordScheme,
		iter,
		base64.RawStdEncoding.EncodeToString(salt),
		base64.RawStdEncoding.EncodeToString(key),
	)
}

func HashPassword(password string) (string, error) {
	salt := make([]byte, passwordSaltBytes)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	key, err := pbkdf2.Key(sha256.New, password, salt, passwordHashIterations, passwordKeyBytes)
	if err != nil {
		return "", err
	}
	return formatPasswordHash(passwordHashIterations, salt, key), nil
}

func VerifyPassword(password, encoded string) bool {
	parts := strings.Split(encoded, "$")
	if len(parts) != 4 || parts[0] != passwordScheme {
		return false
	}
	iter, err := strconv.Atoi(parts[1])
	if err != nil || iter < 10_000 || iter > 5_000_000 {
		return false
	}
	salt, err := base64.RawStdEncoding.DecodeString(parts[2])
	if err != nil || len(salt) == 0 {
		return false
	}
	want, err := base64.RawStdEncoding.DecodeString(parts[3])
	if err != nil || len(want) == 0 {
		return false
	}
	got, err := pbkdf2.Key(sha256.New, password, salt, iter, len(want))
	if err != nil {
		return false
	}
	return subtle.ConstantTimeCompare(got, want) == 1
}

func normalizeEmail(raw string) (string, bool) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || len(trimmed) > maxEmailLength {
		return "", false
	}
	addr, err := mail.ParseAddress(trimmed)
	if err != nil || !strings.EqualFold(addr.Address, trimmed) {
		return "", false
	}
	at := strings.LastIndex(trimmed, "@")
	if at <= 0 || at >= len(trimmed)-1 {
		return "", false
	}
	domain := trimmed[at+1:]
	if !strings.Contains(domain, ".") || strings.HasPrefix(domain, ".") || strings.HasSuffix(domain, ".") {
		return "", false
	}
	return strings.ToLower(trimmed), true
}

func validatePassword(raw string) bool {
	if len(raw) < minPasswordLength || len(raw) > maxPasswordLength {
		return false
	}
	return strings.TrimSpace(raw) != ""
}
