-- +goose Up
CREATE TABLE company_logos (
    company_id uuid PRIMARY KEY REFERENCES companies (id) ON DELETE CASCADE,
    mime_type text NOT NULL CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp')),
    data bytea NOT NULL CHECK (octet_length(data) > 0 AND octet_length(data) <= 131072),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE IF EXISTS company_logos;
