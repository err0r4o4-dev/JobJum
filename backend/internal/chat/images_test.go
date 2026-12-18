package chat_test

import (
	"bytes"
	"encoding/base64"
	"image"
	"image/jpeg"
	"image/png"
	"testing"

	"jobjum/backend/internal/chat"
)

func makePNGBase64(t *testing.T) string {
	t.Helper()
	var buf bytes.Buffer
	if err := png.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 2, 2))); err != nil {
		t.Fatalf("encode png: %v", err)
	}
	return base64.StdEncoding.EncodeToString(buf.Bytes())
}

func makeJPEGBase64(t *testing.T) string {
	t.Helper()
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, image.NewRGBA(image.Rect(0, 0, 2, 2)), nil); err != nil {
		t.Fatalf("encode jpeg: %v", err)
	}
	return base64.StdEncoding.EncodeToString(buf.Bytes())
}

func makeWebPBase64() string {
	// Minimal RIFF....WEBP header recognized by http.DetectContentType
	raw := []byte("RIFF\x14\x00\x00\x00WEBPVP8 \x08\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00")
	return base64.StdEncoding.EncodeToString(raw)
}

func TestValidateImagesAcceptsValidPNGJPEGWebP(t *testing.T) {
	in := []chat.ImageInput{
		{MimeType: "image/png", DataBase64: makePNGBase64(t)},
		{MimeType: "image/jpeg", DataBase64: makeJPEGBase64(t)},
		{MimeType: "image/webp", DataBase64: makeWebPBase64()},
	}
	got, err := chat.ValidateImages(in)
	if err != nil {
		t.Fatalf("ValidateImages failed: %v", err)
	}
	if len(got) != 3 {
		t.Fatalf("len = %d, want 3", len(got))
	}
	if got[0].MimeType != "image/png" || got[1].MimeType != "image/jpeg" || got[2].MimeType != "image/webp" {
		t.Fatalf("unexpected mime types: %+v", got)
	}
}

func TestValidateImagesRejectsTooManyImages(t *testing.T) {
	p := makePNGBase64(t)
	in := []chat.ImageInput{
		{MimeType: "image/png", DataBase64: p},
		{MimeType: "image/png", DataBase64: p},
		{MimeType: "image/png", DataBase64: p},
		{MimeType: "image/png", DataBase64: p},
	}
	if _, err := chat.ValidateImages(in); err == nil {
		t.Fatal("expected error for >3 images")
	}
}

func TestValidateImagesRejectsSpoofedSVGOrHTML(t *testing.T) {
	svg := base64.StdEncoding.EncodeToString([]byte(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`))
	if _, err := chat.ValidateImages([]chat.ImageInput{{MimeType: "image/png", DataBase64: svg}}); err == nil {
		t.Fatal("expected error when SVG is spoofed as image/png")
	}
	if _, err := chat.ValidateImages([]chat.ImageInput{{MimeType: "image/svg+xml", DataBase64: svg}}); err == nil {
		t.Fatal("expected error for image/svg+xml")
	}
}

func TestValidateImagesRejectsMimeMismatch(t *testing.T) {
	if _, err := chat.ValidateImages([]chat.ImageInput{{MimeType: "image/jpeg", DataBase64: makePNGBase64(t)}}); err == nil {
		t.Fatal("expected error when PNG bytes are declared as image/jpeg")
	}
}

func TestValidateImagesRejectsOversizedImage(t *testing.T) {
	// Exceed 2 MiB decoded limit
	big := make([]byte, chat.MaxImageBytes+16)
	copy(big, []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'})
	encoded := base64.StdEncoding.EncodeToString(big)
	if _, err := chat.ValidateImages([]chat.ImageInput{{MimeType: "image/png", DataBase64: encoded}}); err == nil {
		t.Fatal("expected error for image larger than MaxImageBytes")
	}
}

func TestValidateImagesRejectsInvalidBase64(t *testing.T) {
	if _, err := chat.ValidateImages([]chat.ImageInput{{MimeType: "image/png", DataBase64: "!!!not-base64!!!"}}); err == nil {
		t.Fatal("expected error for invalid base64")
	}
}
