-- +goose Up
-- ตารางนัดสัมภาษณ์และ Checklist ของแต่ละใบสมัคร (DESIGN.md › B4)
-- ทุก query ต้อง join กลับไปที่ applications.user_id

CREATE TABLE interviews (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id uuid NOT NULL REFERENCES applications (id) ON DELETE CASCADE,
    round text NOT NULL CHECK (char_length(round) BETWEEN 1 AND 100),
    -- เวลาที่มีชั่วโมงและนาทีเก็บเป็น UTC แล้วแสดงผลเป็น Asia/Bangkok
    starts_at timestamptz NOT NULL,
    location_or_link text NOT NULL DEFAULT '' CHECK (char_length(location_or_link) <= 1000),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX interviews_application_starts_idx ON interviews (application_id, starts_at);
CREATE INDEX interviews_starts_at_idx ON interviews (starts_at);

CREATE TABLE checklist_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id uuid NOT NULL REFERENCES applications (id) ON DELETE CASCADE,
    label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 200),
    is_done boolean NOT NULL DEFAULT false,
    position integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX checklist_items_application_pos_idx ON checklist_items (application_id, position, created_at);

-- +goose Down
DROP TABLE checklist_items;
DROP TABLE interviews;
