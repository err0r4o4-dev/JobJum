package notifications

import (
	"fmt"
	"html"
	"strings"
)

// DigestItem คือหนึ่งรายการที่จะแสดงในอีเมลสรุปประจำวัน
type DigestItem struct {
	ApplicationID string
	Kind          string // deadline, follow_up, interview
	CompanyName   string
	Position      string
	DetailDate    string // YYYY-MM-DD
}

// RenderedEmail คืออีเมลที่พร้อมส่ง
type RenderedEmail struct {
	Subject string
	Preview string
	HTML    string
	Text    string
}

// RenderDigest สร้างอีเมลสรุปรายวันตามภาษาของผู้ใช้ (th/en)
// หัวข้อและข้อความตัวอย่างต้องเป็นกลาง ไม่มีชื่อบริษัทหรือคำว่าสมัครงาน (DESIGN.md › B8, A13)
func RenderDigest(locale, baseURL, unsubscribeURL string, items []DigestItem) RenderedEmail {
	base := strings.TrimRight(baseURL, "/")
	if locale == "en" {
		return renderEnglish(base, unsubscribeURL, items)
	}
	return renderThai(base, unsubscribeURL, items)
}

func renderThai(base, unsubURL string, items []DigestItem) RenderedEmail {
	subject := "สรุปรายการประจำวัน"
	preview := "คุณมีรายการที่ต้องติดตามวันนี้"

	var htmlBuf strings.Builder
	var textBuf strings.Builder

	fmt.Fprintf(&htmlBuf,
		`<!doctype html><html lang="th"><body style="font-family:sans-serif;color:#0F172A;background:#F5F7FB;padding:24px;">`+
			`<span style="display:none;max-height:0;overflow:hidden;">%s</span>`+
			`<div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E7F0;border-radius:12px;padding:24px;">`+
			`<h1 style="font-size:18px;margin:0 0 12px;">%s</h1>`+
			`<p style="font-size:14px;color:#5A6A82;margin:0 0 16px;">รายการที่ถึงกำหนดหรือใกล้ถึงกำหนดวันนี้ กดเปิดเพื่อดูรายละเอียดหรืออัปเดตสถานะบนเว็บ</p>`+
			`<ul style="padding-left:18px;margin:0 0 20px;">`,
		html.EscapeString(preview), html.EscapeString(subject),
	)
	textBuf.WriteString(subject + "\n\n")

	for _, it := range items {
		kindLabel := thaiKindLabel(it.Kind)
		appURL := base + "/app/applications/" + it.ApplicationID
		fmt.Fprintf(&htmlBuf,
			`<li style="margin-bottom:10px;font-size:14px;"><strong>%s</strong> — %s (%s) · %s · <a href="%s" style="color:#1F66E5;">เปิดดูรายการ</a></li>`,
			html.EscapeString(kindLabel),
			html.EscapeString(it.CompanyName),
			html.EscapeString(it.Position),
			html.EscapeString(it.DetailDate),
			html.EscapeString(appURL),
		)
		fmt.Fprintf(&textBuf, "- [%s] %s (%s) %s: %s\n", kindLabel, it.CompanyName, it.Position, it.DetailDate, appURL)
	}

	fmt.Fprintf(&htmlBuf,
		`</ul>`+
			`<hr style="border:none;border-top:1px solid #E2E7F0;margin:20px 0;">`+
			`<p style="font-size:12px;color:#5A6A82;margin:0;">หากไม่ต้องการรับอีเมลสรุปประจำวันอีก <a href="%s" style="color:#1F66E5;">ปิดการแจ้งเตือนทางอีเมล</a></p>`+
			`</div></body></html>`,
		html.EscapeString(unsubURL),
	)
	fmt.Fprintf(&textBuf, "\nปิดการแจ้งเตือนทางอีเมล: %s\n", unsubURL)

	return RenderedEmail{Subject: subject, Preview: preview, HTML: htmlBuf.String(), Text: textBuf.String()}
}

func renderEnglish(base, unsubURL string, items []DigestItem) RenderedEmail {
	subject := "Your daily summary"
	preview := "You have items to review today"

	var htmlBuf strings.Builder
	var textBuf strings.Builder

	fmt.Fprintf(&htmlBuf,
		`<!doctype html><html lang="en"><body style="font-family:sans-serif;color:#0F172A;background:#F5F7FB;padding:24px;">`+
			`<span style="display:none;max-height:0;overflow:hidden;">%s</span>`+
			`<div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E7F0;border-radius:12px;padding:24px;">`+
			`<h1 style="font-size:18px;margin:0 0 12px;">%s</h1>`+
			`<p style="font-size:14px;color:#5A6A82;margin:0 0 16px;">Here are your items due or coming up today. Open any item on JobJum to review or update its status.</p>`+
			`<ul style="padding-left:18px;margin:0 0 20px;">`,
		html.EscapeString(preview), html.EscapeString(subject),
	)
	textBuf.WriteString(subject + "\n\n")

	for _, it := range items {
		kindLabel := englishKindLabel(it.Kind)
		appURL := base + "/app/applications/" + it.ApplicationID
		fmt.Fprintf(&htmlBuf,
			`<li style="margin-bottom:10px;font-size:14px;"><strong>%s</strong> — %s (%s) · %s · <a href="%s" style="color:#1F66E5;">Open item</a></li>`,
			html.EscapeString(kindLabel),
			html.EscapeString(it.CompanyName),
			html.EscapeString(it.Position),
			html.EscapeString(it.DetailDate),
			html.EscapeString(appURL),
		)
		fmt.Fprintf(&textBuf, "- [%s] %s (%s) %s: %s\n", kindLabel, it.CompanyName, it.Position, it.DetailDate, appURL)
	}

	fmt.Fprintf(&htmlBuf,
		`</ul>`+
			`<hr style="border:none;border-top:1px solid #E2E7F0;margin:20px 0;">`+
			`<p style="font-size:12px;color:#5A6A82;margin:0;">Don't want daily summary emails? <a href="%s" style="color:#1F66E5;">Turn off email notifications</a></p>`+
			`</div></body></html>`,
		html.EscapeString(unsubURL),
	)
	fmt.Fprintf(&textBuf, "\nTurn off email notifications: %s\n", unsubURL)

	return RenderedEmail{Subject: subject, Preview: preview, HTML: htmlBuf.String(), Text: textBuf.String()}
}

func thaiKindLabel(kind string) string {
	switch kind {
	case "deadline":
		return "ใกล้ปิดรับ"
	case "follow_up":
		return "ถึงวันติดตามผล"
	case "interview":
		return "นัดพรุ่งนี้"
	default:
		return kind
	}
}

func englishKindLabel(kind string) string {
	switch kind {
	case "deadline":
		return "Upcoming deadline"
	case "follow_up":
		return "Follow-up due"
	case "interview":
		return "Tomorrow's session"
	default:
		return kind
	}
}
