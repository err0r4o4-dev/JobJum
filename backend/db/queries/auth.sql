-- name: UpsertUserByGoogleSub :one
INSERT INTO users (google_sub, name, email, picture_url)
VALUES (@google_sub, @name, @email, @picture_url)
ON CONFLICT (google_sub) DO UPDATE
SET name = EXCLUDED.name,
    email = EXCLUDED.email,
    picture_url = EXCLUDED.picture_url,
    updated_at = now()
RETURNING *;

-- name: GetUser :one
SELECT * FROM users WHERE id = @id;

-- name: UpdateUserSettings :one
UPDATE users
SET default_job_types = coalesce(sqlc.narg('default_job_types')::text[], default_job_types),
    locale = coalesce(sqlc.narg('locale')::text, locale),
    email_notifications_enabled = coalesce(sqlc.narg('email_notifications_enabled')::boolean, email_notifications_enabled),
    onboarded = coalesce(sqlc.narg('onboarded')::boolean, onboarded),
    updated_at = now()
WHERE id = @id
RETURNING *;

-- name: CreateSession :exec
INSERT INTO sessions (user_id, token_hash, expires_at)
VALUES (@user_id, @token_hash, @expires_at);

-- name: GetSessionUserID :one
SELECT user_id FROM sessions
WHERE token_hash = @token_hash AND expires_at > now();

-- name: DeleteSession :exec
DELETE FROM sessions WHERE token_hash = @token_hash;

-- name: DeleteExpiredSessions :exec
DELETE FROM sessions WHERE expires_at <= now();

-- name: CreateOAuthFlow :exec
INSERT INTO oauth_flows (state_hash, nonce, code_verifier, expires_at)
VALUES (@state_hash, @nonce, @code_verifier, @expires_at);

-- name: TakeOAuthFlow :one
DELETE FROM oauth_flows
WHERE state_hash = @state_hash
RETURNING nonce, code_verifier, expires_at;

-- name: DeleteExpiredOAuthFlows :exec
DELETE FROM oauth_flows WHERE expires_at <= now();
