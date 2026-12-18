package chat

import (
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"strings"
)

const (
	MaxImages        = 3
	MaxImageBytes    = 2 << 20
	MaxChatBodyBytes = 6 << 20
)

type ImageInput struct {
	MimeType   string `json:"mimeType"`
	DataBase64 string `json:"dataBase64"`
}

func isAllowedImageMime(mime string) bool {
	switch mime {
	case "image/jpeg", "image/png", "image/webp":
		return true
	default:
		return false
	}
}

func ValidateImages(in []ImageInput) ([]ImageInput, error) {
	if len(in) == 0 {
		return nil, nil
	}
	if len(in) > MaxImages {
		return nil, fmt.Errorf("at most %d images are allowed per message", MaxImages)
	}
	out := make([]ImageInput, 0, len(in))
	for i, img := range in {
		declared := strings.ToLower(strings.TrimSpace(img.MimeType))
		if !isAllowedImageMime(declared) {
			return nil, fmt.Errorf("image %d: unsupported mimeType (allowed: image/jpeg, image/png, image/webp)", i+1)
		}
		b64 := strings.TrimSpace(img.DataBase64)
		if b64 == "" {
			return nil, fmt.Errorf("image %d: empty image data", i+1)
		}
		if idx := strings.Index(b64, ";base64,"); idx != -1 && strings.HasPrefix(b64, "data:") {
			b64 = b64[idx+len(";base64,"):]
		}
		if base64.StdEncoding.DecodedLen(len(b64)) > MaxImageBytes+3 {
			return nil, fmt.Errorf("image %d: exceeds maximum size of 2 MB", i+1)
		}
		decoded, err := base64.StdEncoding.DecodeString(b64)
		if err != nil {
			return nil, fmt.Errorf("image %d: invalid base64 encoding", i+1)
		}
		if len(decoded) == 0 {
			return nil, fmt.Errorf("image %d: empty image data", i+1)
		}
		if len(decoded) > MaxImageBytes {
			return nil, fmt.Errorf("image %d: exceeds maximum size of 2 MB", i+1)
		}
		detected := http.DetectContentType(decoded)
		if !isAllowedImageMime(detected) || detected != declared {
			return nil, errors.New("image content does not match an allowed image format")
		}
		out = append(out, ImageInput{
			MimeType:   detected,
			DataBase64: base64.StdEncoding.EncodeToString(decoded),
		})
	}
	return out, nil
}
