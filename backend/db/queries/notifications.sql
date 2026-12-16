-- name: SkipStalePendingNotifications :execrows
UPDATE notifications
SET send_status = 'skipped'
WHERE send_status = 'pending'
  AND due_date < sqlc.arg(today)::date;

-- name: InsertDeadlineNotifications :execrows
INSERT INTO notifications (application_id, kind, due_date)
SELECT a.id, 'deadline', sqlc.arg(today)::date
FROM applications a
JOIN users u ON u.id = a.user_id
WHERE u.email_notifications_enabled = true
  AND a.status = 'interested'
  AND a.deadline_date IN (sqlc.arg(in_1_day)::date, sqlc.arg(in_3_days)::date)
ON CONFLICT (application_id, kind, due_date) DO NOTHING;

-- name: InsertFollowUpNotifications :execrows
INSERT INTO notifications (application_id, kind, due_date)
SELECT a.id, 'follow_up', sqlc.arg(today)::date
FROM applications a
JOIN users u ON u.id = a.user_id
WHERE u.email_notifications_enabled = true
  AND a.status = 'waiting'
  AND a.follow_up_date = sqlc.arg(today)::date
ON CONFLICT (application_id, kind, due_date) DO NOTHING;

-- name: InsertInterviewNotifications :execrows
INSERT INTO notifications (application_id, kind, due_date)
SELECT DISTINCT a.id, 'interview', sqlc.arg(today)::date
FROM interviews i
JOIN applications a ON a.id = i.application_id
JOIN users u ON u.id = a.user_id
WHERE u.email_notifications_enabled = true
  AND a.status NOT IN ('rejected', 'declined', 'withdrawn')
  AND (i.starts_at AT TIME ZONE 'Asia/Bangkok')::date = sqlc.arg(tomorrow)::date
ON CONFLICT (application_id, kind, due_date) DO NOTHING;

-- name: ListUsersWithPendingNotificationsForDate :many
SELECT DISTINCT a.user_id
FROM notifications n
JOIN applications a ON a.id = n.application_id
WHERE n.send_status = 'pending'
  AND n.due_date = sqlc.arg(today)::date
ORDER BY a.user_id;

-- name: LockPendingNotificationsForUser :many
SELECT
  n.id,
  n.application_id,
  n.kind,
  n.due_date,
  a.status,
  a.position,
  a.deadline_date,
  a.follow_up_date,
  c.name AS company_name,
  u.email,
  u.name AS user_name,
  u.locale,
  u.email_notifications_enabled
FROM notifications n
JOIN applications a ON a.id = n.application_id
JOIN companies c ON c.id = a.company_id
JOIN users u ON u.id = a.user_id
WHERE n.send_status = 'pending'
  AND n.due_date = sqlc.arg(today)::date
  AND a.user_id = $1
ORDER BY n.kind ASC, a.updated_at DESC
FOR UPDATE OF n SKIP LOCKED;

-- name: HasInterviewOnDate :one
SELECT EXISTS (
  SELECT 1 FROM interviews i
  WHERE i.application_id = $1
    AND (i.starts_at AT TIME ZONE 'Asia/Bangkok')::date = sqlc.arg(target_date)::date
) AS has_interview;

-- name: MarkNotificationStatus :exec
UPDATE notifications
SET send_status = $2,
    sent_at = CASE WHEN $2 = 'sent' THEN now() ELSE sent_at END
WHERE id = $1;

-- name: DisableUserEmailNotifications :execrows
UPDATE users
SET email_notifications_enabled = false,
    updated_at = now()
WHERE id = $1;
