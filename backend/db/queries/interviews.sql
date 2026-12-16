-- name: ListInterviewsByApplication :many
SELECT i.id, i.application_id, i.round, i.starts_at, i.location_or_link, i.created_at, i.updated_at
FROM interviews i
JOIN applications a ON a.id = i.application_id
WHERE i.application_id = $1 AND a.user_id = $2
ORDER BY i.starts_at ASC, i.created_at ASC;

-- name: CreateInterview :one
INSERT INTO interviews (application_id, round, starts_at, location_or_link)
SELECT a.id, $3, $4, $5
FROM applications a
WHERE a.id = $1 AND a.user_id = $2
RETURNING id, application_id, round, starts_at, location_or_link, created_at, updated_at;

-- name: UpdateInterview :one
UPDATE interviews i
SET round = $3, starts_at = $4, location_or_link = $5, updated_at = now()
FROM applications a
WHERE i.id = $1 AND i.application_id = a.id AND a.user_id = $2
RETURNING i.id, i.application_id, i.round, i.starts_at, i.location_or_link, i.created_at, i.updated_at;

-- name: DeleteInterview :execrows
DELETE FROM interviews i
USING applications a
WHERE i.id = $1 AND i.application_id = a.id AND a.user_id = $2;

-- name: GetInterview :one
SELECT i.id, i.application_id, i.round, i.starts_at, i.location_or_link, i.created_at, i.updated_at
FROM interviews i
JOIN applications a ON a.id = i.application_id
WHERE i.id = $1 AND a.user_id = $2;
