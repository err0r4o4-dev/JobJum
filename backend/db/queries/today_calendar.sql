-- name: ListFollowUpsDueToday :many
SELECT a.id, a.company_id, c.name AS company_name, c.domain AS company_domain, cl.updated_at AS company_logo_updated_at, a.position, a.job_type, a.status, a.follow_up_date
FROM applications a
JOIN companies c ON c.id = a.company_id
LEFT JOIN company_logos cl ON cl.company_id = c.id
WHERE a.user_id = $1
  AND a.status = 'waiting'
  AND a.follow_up_date = sqlc.arg(today)::date
ORDER BY a.updated_at DESC;

-- name: ListSilentApplications :many
SELECT a.id, a.company_id, c.name AS company_name, c.domain AS company_domain, cl.updated_at AS company_logo_updated_at, a.position, a.job_type, a.status, a.applied_date, a.follow_up_date
FROM applications a
JOIN companies c ON c.id = a.company_id
LEFT JOIN company_logos cl ON cl.company_id = c.id
WHERE a.user_id = $1
  AND a.status = 'waiting'
  AND a.follow_up_date IS NOT NULL
  AND a.follow_up_date < sqlc.arg(today)::date
ORDER BY a.follow_up_date ASC, a.updated_at DESC;

-- name: ListUpcomingDeadlines :many
SELECT a.id, a.company_id, c.name AS company_name, c.domain AS company_domain, cl.updated_at AS company_logo_updated_at, a.position, a.job_type, a.status, a.deadline_date
FROM applications a
JOIN companies c ON c.id = a.company_id
LEFT JOIN company_logos cl ON cl.company_id = c.id
WHERE a.user_id = $1
  AND a.status = 'interested'
  AND a.deadline_date IS NOT NULL
  AND a.deadline_date >= sqlc.arg(today)::date
  AND a.deadline_date <= sqlc.arg(until_date)::date
ORDER BY a.deadline_date ASC, a.updated_at DESC;

-- name: ListInterviewsInRange :many
SELECT
  i.id,
  i.application_id,
  a.company_id,
  i.round,
  i.starts_at,
  i.location_or_link,
  c.name AS company_name,
  c.domain AS company_domain,
  cl.updated_at AS company_logo_updated_at,
  a.position,
  a.status
FROM interviews i
JOIN applications a ON a.id = i.application_id
JOIN companies c ON c.id = a.company_id
LEFT JOIN company_logos cl ON cl.company_id = c.id
WHERE a.user_id = $1
  AND (i.starts_at AT TIME ZONE 'Asia/Bangkok')::date >= sqlc.arg(from_date)::date
  AND (i.starts_at AT TIME ZONE 'Asia/Bangkok')::date <= sqlc.arg(to_date)::date
ORDER BY i.starts_at ASC, i.created_at ASC;

-- name: ListPendingChecklistForActiveApps :many
SELECT
  ci.id,
  ci.application_id,
  a.company_id,
  ci.label,
  ci.is_done,
  ci.position,
  c.name AS company_name,
  c.domain AS company_domain,
  cl.updated_at AS company_logo_updated_at,
  a.position AS app_position,
  a.status
FROM checklist_items ci
JOIN applications a ON a.id = ci.application_id
JOIN companies c ON c.id = a.company_id
LEFT JOIN company_logos cl ON cl.company_id = c.id
WHERE a.user_id = $1
  AND ci.is_done = false
  AND a.status NOT IN ('accepted', 'rejected', 'declined', 'withdrawn')
ORDER BY a.updated_at DESC, ci.position ASC, ci.created_at ASC
LIMIT 20;

-- name: ListRecentApplications :many
SELECT
  a.id, a.user_id, a.company_id, c.name AS company_name, c.domain AS company_domain, cl.updated_at AS company_logo_updated_at, a.position, a.job_type,
  a.url, a.normalized_url, a.channel, a.location, a.salary_min, a.salary_max,
  a.status, a.deadline_date, a.applied_date, a.follow_up_date, a.notes,
  a.status_updated_at, a.created_at, a.updated_at
FROM applications a
JOIN companies c ON c.id = a.company_id
LEFT JOIN company_logos cl ON cl.company_id = c.id
WHERE a.user_id = $1
ORDER BY a.updated_at DESC
LIMIT 5;

-- name: ListCalendarDeadlines :many
SELECT a.id AS application_id, a.company_id, c.name AS company_name, c.domain AS company_domain, cl.updated_at AS company_logo_updated_at, a.position, a.status, a.deadline_date
FROM applications a
JOIN companies c ON c.id = a.company_id
LEFT JOIN company_logos cl ON cl.company_id = c.id
WHERE a.user_id = $1
  AND a.deadline_date IS NOT NULL
  AND a.deadline_date >= sqlc.arg(from_date)::date
  AND a.deadline_date <= sqlc.arg(to_date)::date
ORDER BY a.deadline_date ASC;

-- name: ListCalendarFollowUps :many
SELECT a.id AS application_id, a.company_id, c.name AS company_name, c.domain AS company_domain, cl.updated_at AS company_logo_updated_at, a.position, a.status, a.follow_up_date
FROM applications a
JOIN companies c ON c.id = a.company_id
LEFT JOIN company_logos cl ON cl.company_id = c.id
WHERE a.user_id = $1
  AND a.follow_up_date IS NOT NULL
  AND a.follow_up_date >= sqlc.arg(from_date)::date
  AND a.follow_up_date <= sqlc.arg(to_date)::date
ORDER BY a.follow_up_date ASC;
