-- +goose Up
-- ตารางบันทึกการแจ้งเตือนทางอีเมล พร้อม unique key กันส่งซ้ำเมื่อ job รันซ้ำ (DESIGN.md › B8)

CREATE TABLE notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id uuid NOT NULL REFERENCES applications (id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('deadline', 'follow_up', 'interview')),
    -- วันตามปฏิทิน Asia/Bangkok ที่ต้องส่งสรุป (3 วันและ 1 วันก่อนปิดรับจะมี due_date ต่างกัน จึงไม่ชน unique key)
    due_date date NOT NULL,
    send_status text NOT NULL DEFAULT 'pending' CHECK (send_status IN ('pending', 'sent', 'failed', 'skipped', 'unknown')),
    sent_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (application_id, kind, due_date)
);

CREATE INDEX notifications_status_due_idx ON notifications (send_status, due_date);
CREATE INDEX notifications_application_idx ON notifications (application_id);

-- +goose Down
DROP TABLE notifications;
