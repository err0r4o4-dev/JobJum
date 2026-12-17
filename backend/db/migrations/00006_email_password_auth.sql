-- +goose Up
ALTER TABLE users
    ALTER COLUMN google_sub DROP NOT NULL,
    ADD COLUMN password_hash text;

ALTER TABLE users
    ADD CONSTRAINT users_auth_method_present CHECK (google_sub IS NOT NULL OR password_hash IS NOT NULL);

CREATE UNIQUE INDEX users_email_lower_idx ON users (lower(email));

CREATE TABLE password_reset_tokens (
    token_hash bytea PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX password_reset_tokens_user_id_idx ON password_reset_tokens (user_id);
CREATE INDEX password_reset_tokens_expires_at_idx ON password_reset_tokens (expires_at);

-- +goose Down
DROP TABLE password_reset_tokens;
DROP INDEX users_email_lower_idx;
ALTER TABLE users DROP CONSTRAINT users_auth_method_present;
ALTER TABLE users DROP COLUMN password_hash;
ALTER TABLE users ALTER COLUMN google_sub SET NOT NULL;
