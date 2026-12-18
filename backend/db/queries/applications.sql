-- name: CreateApplication :one
INSERT INTO applications (
    user_id, company_id, position, job_type, url, normalized_url, channel, location,
    salary_min, salary_max, status, deadline_date, applied_date, follow_up_date, notes
) VALUES (
    @user_id, @company_id, @position, @job_type, sqlc.narg('url'), sqlc.narg('normalized_url'), sqlc.narg('channel'), sqlc.narg('location'),
    sqlc.narg('salary_min'), sqlc.narg('salary_max'), @status, sqlc.narg('deadline_date'), sqlc.narg('applied_date'), sqlc.narg('follow_up_date'), @notes
)
RETURNING *;

-- name: CreateApplicationEvent :exec
INSERT INTO application_events (application_id, from_status, to_status)
VALUES (@application_id, sqlc.narg('from_status'), @to_status);

-- name: GetApplication :one
SELECT a.*, c.name AS company_name, c.domain AS company_domain, cl.updated_at AS company_logo_updated_at
FROM applications a
JOIN companies c ON c.id = a.company_id
LEFT JOIN company_logos cl ON cl.company_id = c.id
WHERE a.id = @id AND a.user_id = @user_id;

-- name: GetApplicationForUpdate :one
SELECT * FROM applications WHERE id = @id AND user_id = @user_id FOR UPDATE;

-- name: ListApplications :many
SELECT a.*, c.name AS company_name, c.domain AS company_domain, cl.updated_at AS company_logo_updated_at
FROM applications a
JOIN companies c ON c.id = a.company_id
LEFT JOIN company_logos cl ON cl.company_id = c.id
WHERE a.user_id = @user_id
  AND (sqlc.narg('status')::text IS NULL OR a.status = sqlc.narg('status')::text)
  AND (sqlc.narg('job_type')::text IS NULL OR a.job_type = sqlc.narg('job_type')::text)
  AND (NOT @silent_only::boolean OR (a.status = 'waiting' AND a.follow_up_date < @today::date))
  AND (sqlc.narg('pattern')::text IS NULL
       OR c.name ILIKE sqlc.narg('pattern')::text
       OR a.position ILIKE sqlc.narg('pattern')::text
       OR EXISTS (SELECT 1 FROM company_aliases ca WHERE ca.company_id = c.id AND ca.alias ILIKE sqlc.narg('pattern')::text))
ORDER BY
  CASE WHEN @sort_by::text = 'deadline' THEN a.deadline_date END ASC NULLS LAST,
  a.updated_at DESC,
  a.id
LIMIT 500;

-- name: CountApplicationsByStatus :many
SELECT status, count(*)::int AS total FROM applications WHERE user_id = @user_id GROUP BY status;

-- name: CountSilentApplications :one
SELECT count(*)::int FROM applications
WHERE user_id = @user_id AND status = 'waiting' AND follow_up_date < @today::date;

-- name: ListApplicationsByURL :many
SELECT a.*, c.name AS company_name, c.domain AS company_domain, cl.updated_at AS company_logo_updated_at
FROM applications a
JOIN companies c ON c.id = a.company_id
LEFT JOIN company_logos cl ON cl.company_id = c.id
WHERE a.user_id = @user_id AND a.normalized_url = @normalized_url
ORDER BY a.updated_at DESC;

-- name: ListApplicationsByCompany :many
SELECT a.*, c.name AS company_name, c.domain AS company_domain, cl.updated_at AS company_logo_updated_at
FROM applications a
JOIN companies c ON c.id = a.company_id
LEFT JOIN company_logos cl ON cl.company_id = c.id
WHERE a.user_id = @user_id AND a.company_id = @company_id
ORDER BY a.updated_at DESC;

-- name: UpdateApplication :one
UPDATE applications
SET company_id = @company_id,
    position = @position,
    job_type = @job_type,
    url = sqlc.narg('url'),
    normalized_url = sqlc.narg('normalized_url'),
    channel = sqlc.narg('channel'),
    location = sqlc.narg('location'),
    salary_min = sqlc.narg('salary_min'),
    salary_max = sqlc.narg('salary_max'),
    deadline_date = sqlc.narg('deadline_date'),
    applied_date = sqlc.narg('applied_date'),
    follow_up_date = sqlc.narg('follow_up_date'),
    notes = @notes,
    updated_at = now()
WHERE id = @id AND user_id = @user_id
RETURNING *;

-- name: UpdateApplicationStatus :one
UPDATE applications
SET status = @status,
    applied_date = sqlc.narg('applied_date'),
    follow_up_date = sqlc.narg('follow_up_date'),
    status_updated_at = now(),
    updated_at = now()
WHERE id = @id AND user_id = @user_id
RETURNING *;

-- name: DeleteApplication :execrows
DELETE FROM applications WHERE id = @id AND user_id = @user_id;

-- name: ListApplicationEvents :many
SELECT e.* FROM application_events e
JOIN applications a ON a.id = e.application_id
WHERE e.application_id = @application_id AND a.user_id = @user_id
ORDER BY e.created_at, e.id;
