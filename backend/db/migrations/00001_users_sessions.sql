-- +goose Up
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    google_sub text NOT NULL UNIQUE,
    name text NOT NULL DEFAULT '',
    email text NOT NULL,
    picture_url text NOT NULL DEFAULT '',
    default_job_types text[] NOT NULL DEFAULT '{}',
    onboarded boolean NOT NULL DEFAULT false,
    locale text NOT NULL DEFAULT 'th' CHECK (locale IN ('th', 'en')),
    email_notifications_enabled boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT users_default_job_types_valid CHECK (
        default_job_types <@ ARRAY['internship', 'full_time', 'part_time', 'contract']::text[]
    )
);

-- เก็บเฉพาะ hash ของ session token (DESIGN.md › B10)
CREATE TABLE sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token_hash bytea NOT NULL UNIQUE,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sessions_user_id_idx ON sessions (user_id);
CREATE INDEX sessions_expires_at_idx ON sessions (expires_at);

-- state, nonce และ PKCE verifier ของการ login หนึ่งครั้ง ใช้ได้ครั้งเดียว
CREATE TABLE oauth_flows (
    state_hash bytea PRIMARY KEY,
    nonce text NOT NULL,
    code_verifier text NOT NULL,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE oauth_flows;
DROP TABLE sessions;
DROP TABLE users;
