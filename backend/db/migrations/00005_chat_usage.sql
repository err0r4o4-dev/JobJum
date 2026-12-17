-- +goose Up
-- ตารางนับจำนวนคำถามแชทต่อผู้ใช้ต่อวันตามปฏิทิน Asia/Bangkok (DESIGN.md › B4, B9)

CREATE TABLE chat_usage (
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    usage_date date NOT NULL,
    count int NOT NULL DEFAULT 0 CHECK (count >= 0),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, usage_date)
);

-- +goose Down
DROP TABLE chat_usage;
