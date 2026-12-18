package chat

// ToolDefinitions คืนคำนิยาม tool ทั้งหมดที่ให้ AI เรียกได้ (DESIGN.md › B9)
// ทุก tool ไม่มี user_id ใน parameters เพราะ server อ่านจาก session เท่านั้น
// ไม่มี tool สำหรับลบใบสมัคร ส่งอีเมล หรือแก้ข้อมูลในฐานข้อมูลโดยตรง
func ToolDefinitions() []ToolSpec {
	return []ToolSpec{
		{
			Name:        "count_applications",
			Description: "Count the logged-in user's applications by status, total applications, applied count (excluding interested), silent count, and distinct companies.",
			Parameters: map[string]any{
				"type":                 "object",
				"properties":           map[string]any{},
				"additionalProperties": false,
			},
		},
		{
			Name:        "list_applications",
			Description: "List the logged-in user's applications with optional filters for status, jobType, silentOnly, search query, sort order, and limit.",
			Parameters: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"status": map[string]any{
						"type": "string",
						"enum": []string{"interested", "waiting", "interview", "offer", "accepted", "rejected", "declined", "withdrawn"},
					},
					"jobType": map[string]any{
						"type": "string",
						"enum": []string{"internship", "full_time", "part_time", "contract"},
					},
					"silentOnly": map[string]any{"type": "boolean"},
					"query":      map[string]any{"type": "string", "maxLength": 200},
					"sort":       map[string]any{"type": "string", "enum": []string{"updated", "deadline"}},
					"limit":      map[string]any{"type": "integer", "minimum": 1, "maximum": 50},
				},
				"additionalProperties": false,
			},
		},
		{
			Name:        "get_application_detail",
			Description: "Get full details of one application belonging to the logged-in user, including notes, timeline events, interviews, and checklist items.",
			Parameters: map[string]any{
				"type":     "object",
				"required": []string{"applicationId"},
				"properties": map[string]any{
					"applicationId": map[string]any{"type": "string"},
				},
				"additionalProperties": false,
			},
		},
		{
			Name:        "check_duplicate",
			Description: "Run JobJum's duplicate-check rules (normalized URL, company domain excluding shared job boards, then company name/aliases) against the logged-in user's saved applications. Never fetches external URLs.",
			Parameters: map[string]any{
				"type":     "object",
				"required": []string{"query"},
				"properties": map[string]any{
					"query":       map[string]any{"type": "string", "maxLength": 2000},
					"companyName": map[string]any{"type": "string", "maxLength": 200},
				},
				"additionalProperties": false,
			},
		},
		{
			Name:        "get_upcoming_tasks",
			Description: "Get the logged-in user's upcoming tasks based on Asia/Bangkok today: follow-ups due today, silent applications, upcoming deadlines, upcoming interviews, and pending checklist items.",
			Parameters: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"days": map[string]any{"type": "integer", "minimum": 1, "maximum": 30},
				},
				"additionalProperties": false,
			},
		},
		{
			Name:        "get_statistics",
			Description: "Get database-computed statistics for the logged-in user: counts by status, job type, channel, applied total (excluding interested), interview rate, offer rate, and silent count.",
			Parameters: map[string]any{
				"type":                 "object",
				"properties":           map[string]any{},
				"additionalProperties": false,
			},
		},
		{
			Name:        "search_help",
			Description: "Search built-in JobJum usage documentation (Thai and English) for how features work.",
			Parameters: map[string]any{
				"type":     "object",
				"required": []string{"query"},
				"properties": map[string]any{
					"query": map[string]any{"type": "string", "maxLength": 200},
				},
				"additionalProperties": false,
			},
		},
		{
			Name:        "propose_change",
			Description: "Prepare an editable proposed edit card for an existing application for the user to review and confirm in the UI. Never writes to the database. Allowed actions: change_status, update_application, add_interview, update_interview, add_checklist_item. Deleting applications or sending emails is forbidden.",
			Parameters: map[string]any{
				"type":     "object",
				"required": []string{"action", "applicationId", "summary"},
				"properties": map[string]any{
					"action": map[string]any{
						"type": "string",
						"enum": []string{"change_status", "update_application", "add_interview", "update_interview", "add_checklist_item"},
					},
					"applicationId": map[string]any{"type": "string"},
					"interviewId":   map[string]any{"type": "string"},
					"summary":       map[string]any{"type": "string", "maxLength": 300},
					"status": map[string]any{
						"type": "string",
						"enum": []string{"interested", "waiting", "interview", "offer", "accepted", "rejected", "declined", "withdrawn"},
					},
					"appliedDate":    map[string]any{"type": "string"},
					"deadlineDate":   map[string]any{"type": "string"},
					"followUpDate":   map[string]any{"type": "string"},
					"notes":          map[string]any{"type": "string"},
					"location":       map[string]any{"type": "string"},
					"channel":        map[string]any{"type": "string"},
					"salaryMin":      map[string]any{"type": "integer"},
					"salaryMax":      map[string]any{"type": "integer"},
					"round":          map[string]any{"type": "string"},
					"startsAt":       map[string]any{"type": "string"},
					"locationOrLink": map[string]any{"type": "string"},
					"label":          map[string]any{"type": "string"},
				},
				"additionalProperties": false,
			},
		},
		{
			Name:        "propose_create_application",
			Description: "Prepare an editable card to create a new job application (optionally with an initial interview) for the user to review and confirm in the UI. Never writes to the database directly. Automatically runs duplicate check on the server and attaches any warning without blocking. Only call when companyName, position, and jobType are known; ask the user first if any required field is missing.",
			Parameters: map[string]any{
				"type":     "object",
				"required": []string{"companyName", "position", "jobType", "summary"},
				"properties": map[string]any{
					"companyName": map[string]any{"type": "string", "maxLength": 200},
					"position":    map[string]any{"type": "string", "maxLength": 200},
					"jobType": map[string]any{
						"type": "string",
						"enum": []string{"internship", "full_time", "part_time", "contract"},
					},
					"status": map[string]any{
						"type": "string",
						"enum": []string{"interested", "waiting"},
					},
					"summary":                 map[string]any{"type": "string", "maxLength": 300},
					"url":                     map[string]any{"type": "string", "maxLength": 2000},
					"channel":                 map[string]any{"type": "string", "maxLength": 100},
					"location":                map[string]any{"type": "string", "maxLength": 200},
					"salaryMin":               map[string]any{"type": "integer", "minimum": 0},
					"salaryMax":               map[string]any{"type": "integer", "minimum": 0},
					"deadlineDate":            map[string]any{"type": "string"},
					"appliedDate":             map[string]any{"type": "string"},
					"followUpDate":            map[string]any{"type": "string"},
					"notes":                   map[string]any{"type": "string", "maxLength": 5000},
					"interviewRound":          map[string]any{"type": "string", "maxLength": 100},
					"interviewStartsAt":       map[string]any{"type": "string"},
					"interviewLocationOrLink": map[string]any{"type": "string", "maxLength": 1000},
				},
				"additionalProperties": false,
			},
		},
	}
}
