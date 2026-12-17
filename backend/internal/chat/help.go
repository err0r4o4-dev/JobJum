package chat

import "strings"

// HelpTopic คือหัวข้อวิธีใช้ JobJum สำหรับ tool search_help (Open question ข้อ 16: ไฟล์คงที่ใน backend)
type HelpTopic struct {
	ID       string   `json:"id"`
	TitleTh  string   `json:"titleTh"`
	TitleEn  string   `json:"titleEn"`
	BodyTh   string   `json:"bodyTh"`
	BodyEn   string   `json:"bodyEn"`
	Keywords []string `json:"-"`
}

var helpTopics = []HelpTopic{
	{
		ID:      "duplicate_check",
		TitleTh: "การเช็กก่อนยื่น (กันยื่นซ้ำ)",
		TitleEn: "Duplicate Check Before Applying",
		BodyTh:  "กดปุ่ม '+ เพิ่มงาน' แล้ววางลิงก์ประกาศหรือพิมพ์ชื่อบริษัท ระบบจะเช็กตามลำดับ: URL (หลังตัด tracking parameter), โดเมนบริษัท (ไม่นับเว็บหางานกลาง), และชื่อบริษัทหรือชื่อเรียกอื่นที่คล้ายกัน หากไม่พบจะแสดง 'ไม่พบในรายการที่คุณบันทึกไว้' และระบบไม่บล็อกการบันทึก",
		BodyEn:  "Click '+ Add job' and paste the posting URL or company name. JobJum checks normalized URL (tracking params stripped), company domain (excluding shared job boards), and similar company names or aliases. If nothing matches it states it was not found in your saved list, and saving is never blocked.",
		Keywords: []string{
			"เช็กซ้ำ", "เช็กก่อนยื่น", "ยื่นซ้ำ", "ซ้ำ", "ลิงก์", "url", "โดเมน", "ชื่อเรียกอื่น", "alias", "duplicate", "check", "similar",
		},
	},
	{
		ID:      "statuses",
		TitleTh: "สถานะใบสมัครและการเปลี่ยนสถานะ",
		TitleEn: "Application Statuses",
		BodyTh:  "มี 8 สถานะ: แค่สนใจ (interested), รอผล (waiting), สัมภาษณ์ (interview), ได้รับข้อเสนอ (offer), ตอบรับแล้ว (accepted), ไม่ผ่าน (rejected), ปฏิเสธข้อเสนอ (declined), ถอนใบสมัคร (withdrawn) โดย 'แค่สนใจ' ไม่ถูกนับว่ายื่นแล้ว ทุกการเปลี่ยนสถานะจะบันทึกใน Timeline และเปลี่ยนได้จากหน้ารายละเอียดใบสมัคร",
		BodyEn:  "JobJum has 8 statuses: interested, waiting, interview, offer, accepted, rejected, declined, and withdrawn. 'interested' does not count as applied. Every status change is recorded in the application timeline.",
		Keywords: []string{
			"สถานะ", "status", "interested", "waiting", "interview", "offer", "accepted", "rejected", "declined", "withdrawn", "timeline", "ยื่นแล้ว", "แค่สนใจ",
		},
	},
	{
		ID:      "silent_status",
		TitleTh: "รายการ 'ยังเงียบ'",
		TitleEn: "Silent Applications",
		BodyTh:  "'ยังเงียบ' ไม่ใช่สถานะ แต่คำนวณอัตโนมัติจากใบสมัครที่อยู่ในสถานะ 'รอผล' (waiting) และเลยวันติดตามผล (follow_up_date) ตามเวลา Asia/Bangkok แล้ว สามารถดูได้ในหน้า '/app' (วันนี้ต้องทำอะไร) หรือตัวกรองในหน้า '/app/applications'",
		BodyEn:  "'Silent' is not a status; it is automatically computed for 'waiting' applications whose follow-up date has passed in Asia/Bangkok time. View them on Today (/app) or via the silent filter on Applications.",
		Keywords: []string{
			"ยังเงียบ", "เงียบ", "silent", "follow up", "follow-up", "ติดตามผล", "14 วัน", "รอผล",
		},
	},
	{
		ID:      "today_and_calendar",
		TitleTh: "หน้าวันนี้ต้องทำอะไร และ ปฏิทิน",
		TitleEn: "Today Page and Calendar",
		BodyTh:  "หน้า '/app' แสดงสรุปใบสมัคร สิ่งที่ต้องทำวันนี้ (ติดตามผล นัดสัมภาษณ์ Checklist) งานใกล้ปิดรับภายใน 7 วัน และรายการที่ยังเงียบ โดยคำนวณ 'วันนี้' ตามเวลา Asia/Bangkok หน้า '/app/calendar' แสดงวันปิดรับ วันติดตามผล และนัดสัมภาษณ์ในมุมมองปฏิทิน",
		BodyEn:  "The Today page (/app) summarizes your counts, today's follow-ups, interviews, pending checklist items, deadlines within 7 days, and silent applications using Asia/Bangkok dates. Calendar (/app/calendar) shows deadlines, follow-ups, and interviews.",
		Keywords: []string{
			"วันนี้", "today", "ปฏิทิน", "calendar", "นัดสัมภาษณ์", "วันปิดรับ", "deadline", "bangkok",
		},
	},
	{
		ID:      "checklist",
		TitleTh: "Checklist ตามประเภทงาน",
		TitleEn: "Job-Type Checklists",
		BodyTh:  "เมื่อสร้างใบสมัคร ระบบจะสร้าง Checklist เริ่มต้นให้ตามประเภทงาน (ฝึกงาน, งานประจำ, พาร์ทไทม์, สัญญาจ้าง) คุณสามารถติ๊กทำเสร็จ เพิ่มรายการใหม่ หรือลบรายการได้ในหน้ารายละเอียดใบสมัคร",
		BodyEn:  "New applications automatically receive default checklist items tailored to their job type (internship, full-time, part-time, contract). You can toggle, add, or delete items on the application detail page.",
		Keywords: []string{
			"checklist", "เช็กลิสต์", "เช็คลิสต์", "รายการเตรียมตัว", "ฝึกงาน", "หนังสือจากมหาวิทยาลัย", "internship",
		},
	},
	{
		ID:      "email_notifications",
		TitleTh: "การแจ้งเตือนทางอีเมลและการปิดแจ้งเตือน",
		TitleEn: "Email Notifications and Unsubscribe",
		BodyTh:  "JobJum ส่งอีเมลสรุปวันละ 1 ฉบับเวลา 09:00 ตามเวลาไทย (เฉพาะงานใกล้ปิดรับ วันติดตามผล และนัดสัมภาษณ์พรุ่งนี้) เปิด/ปิดได้ด้วยสวิตช์เดียวในหน้า '/app/settings' หรือจากลิงก์ปิดแจ้งเตือนท้ายอีเมล เมื่อปิดแจ้งเตือนหน้า '/app' ยังแสดงรายการตามปกติ และเมื่อเปิดใหม่จะไม่ส่งเรื่องเก่าย้อนหลัง",
		BodyEn:  "JobJum sends one daily summary email at 09:00 Asia/Bangkok covering upcoming deadlines, follow-ups, and next-day interviews. Toggle notifications in /app/settings or via the unsubscribe link in any email. Disabling emails never hides tasks on /app, and re-enabling does not resend past items.",
		Keywords: []string{
			"อีเมล", "แจ้งเตือน", "email", "notification", "digest", "unsubscribe", "ปิดแจ้งเตือน", "ตั้งค่า", "settings", "line", "sms",
		},
	},
	{
		ID:      "chat_assistant",
		TitleTh: "วิธีใช้แชทผู้ช่วยและการยืนยันการแก้ไข",
		TitleEn: "Using the Chat Assistant and Edit Confirmations",
		BodyTh:  "แชทผู้ช่วยตอบคำถามจากข้อมูลใบสมัครของคุณ ร่างอีเมล แนะนำการเตรียมตัว และเตรียมรายการแก้ไขข้อมูล (เช่น เปลี่ยนสถานะ เพิ่มนัดสัมภาษณ์ หรือเพิ่ม Checklist) โดยระบบจะแสดงการ์ดให้คุณกดยืนยันก่อนบันทึกจริงเสมอ แชทไม่สามารถลบใบสมัครหรือส่งอีเมลแทนคุณได้",
		BodyEn:  "The chat assistant answers questions from your saved applications, drafts emails, gives general job-search advice, and prepares edit proposals (status change, application update, interview, or checklist item) that only save after you click Confirm. It can never delete applications or send emails.",
		Keywords: []string{
			"แชท", "ผู้ช่วย", "chat", "assistant", "ai", "ยืนยัน", "แก้ข้อมูล", "ร่างอีเมล", "confirm", "privacy", "ความเป็นส่วนตัว",
		},
	},
}

// SearchHelp ค้นหัวข้อวิธีใช้ที่เกี่ยวข้องด้วยคำสำคัญ (ไม่ใช้ embeddings)
func SearchHelp(query string) []HelpTopic {
	q := strings.ToLower(strings.TrimSpace(query))
	if q == "" {
		return nil
	}
	tokens := strings.Fields(q)
	type scored struct {
		topic HelpTopic
		score int
	}
	var matches []scored
	for _, topic := range helpTopics {
		haystack := strings.ToLower(topic.TitleTh + " " + topic.TitleEn + " " + topic.BodyTh + " " + topic.BodyEn)
		s := 0
		for _, kw := range topic.Keywords {
			if strings.Contains(q, kw) {
				s += 3
			}
			for _, tok := range tokens {
				if len([]rune(tok)) >= 2 && (strings.Contains(kw, tok) || strings.Contains(tok, kw)) {
					s += 2
				}
			}
		}
		for _, tok := range tokens {
			if len([]rune(tok)) >= 2 && strings.Contains(haystack, tok) {
				s++
			}
		}
		if s > 0 {
			matches = append(matches, scored{topic: topic, score: s})
		}
	}
	// เรียงคะแนนจากมากไปน้อยแบบง่าย (รายการมีน้อย)
	for i := 0; i < len(matches); i++ {
		for j := i + 1; j < len(matches); j++ {
			if matches[j].score > matches[i].score {
				matches[i], matches[j] = matches[j], matches[i]
			}
		}
	}
	if len(matches) > 4 {
		matches = matches[:4]
	}
	out := make([]HelpTopic, 0, len(matches))
	for _, m := range matches {
		out = append(out, m.topic)
	}
	return out
}
