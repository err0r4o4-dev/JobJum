-- name: UpsertUserByGoogleSub :one
INSERT INTO users (google_sub, name, email, picture_url)
VALUES (@google_sub, @name, @email, @picture_url)
ON CONFLICT (google_sub) DO UPDATE
SET name = EXCLUDED.name,
    email = EXCLUDED.email,
    picture_url = EXCLUDED.picture_url,
    updated_at = now()
RETURNING *;

-- name: CreateEmailUser :one
INSERT INTO users (name, email, password_hash)
VALUES (@name, @email, @password_hash)
RETURNING *;

-- name: GetUserByEmail :one
SELECT * FROM users WHERE lower(email) = lower(@email);

-- name: GetUser :one
SELECT * FROM users WHERE id = @id;

-- name: UpdateUserPassword :exec
UPDATE users
SET password_hash = @password_hash,
    updated_at = now()
WHERE id = @id;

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

-- name: DeleteSessionsByUserID :exec
DELETE FROM sessions WHERE user_id = @user_id;

-- name: DeleteExpiredSessions :exec
DELETE FROM sessions WHERE expires_at <= now();

-- name: CreatePasswordResetToken :exec
INSERT INTO password_reset_tokens (token_hash, user_id, expires_at)
VALUES (@token_hash, @user_id, @expires_at);

-- name: DeletePasswordResetTokensByUserID :exec
DELETE FROM password_reset_tokens WHERE user_id = @user_id;

-- name: TakePasswordResetToken :one
DELETE FROM password_reset_tokens
WHERE token_hash = @token_hash
RETURNING user_id, expires_at;

-- name: DeleteExpiredPasswordResetTokens :exec
DELETE FROM password_reset_tokens WHERE expires_at <= now();

-- name: CreateOAuthFlow :exec
INSERT INTO oauth_flows (state_hash, nonce, code_verifier, expires_at)
VALUES (@state_hash, @nonce, @code_verifier, @expires_at);

-- name: TakeOAuthFlow :one
DELETE FROM oauth_flows
WHERE state_hash = @state_hash
RETURNING nonce, code_verifier, expires_at;

-- name: DeleteExpiredOAuthFlows :exec
DELETE FROM oauth_flows WHERE expires_at <= now();
