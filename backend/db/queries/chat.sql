-- name: GetChatUsage :one
SELECT count
FROM chat_usage
WHERE user_id = @user_id AND usage_date = @usage_date::date;

-- name: IncrementChatUsage :one
INSERT INTO chat_usage (user_id, usage_date, count)
VALUES (@user_id, @usage_date::date, 1)
ON CONFLICT (user_id, usage_date)
DO UPDATE SET count = chat_usage.count + 1, updated_at = now()
RETURNING count;

-- name: IncrementChatUsageIfUnderLimit :one
INSERT INTO chat_usage (user_id, usage_date, count)
VALUES (@user_id, @usage_date::date, 1)
ON CONFLICT (user_id, usage_date)
DO UPDATE SET count = chat_usage.count + 1, updated_at = now()
WHERE chat_usage.count < @daily_limit::int
RETURNING count;

-- name: CountDistinctCompanies :one
SELECT count(DISTINCT company_id)::int AS total
FROM applications
WHERE user_id = @user_id;

-- name: CountDistinctAppliedCompanies :one
SELECT count(DISTINCT company_id)::int AS total
FROM applications
WHERE user_id = @user_id AND status <> 'interested';

-- name: CountApplicationsByJobType :many
SELECT job_type, count(*)::int AS total
FROM applications
WHERE user_id = @user_id
GROUP BY job_type
ORDER BY total DESC, job_type ASC;

-- name: CountApplicationsByChannel :many
SELECT COALESCE(NULLIF(trim(channel), ''), 'unspecified')::text AS channel, count(*)::int AS total
FROM applications
WHERE user_id = @user_id
GROUP BY 1
ORDER BY total DESC, 1 ASC;

-- name: CountApplicationsWithInterview :one
SELECT count(DISTINCT a.id)::int AS total
FROM applications a
WHERE a.user_id = @user_id
  AND (
    a.status IN ('interview', 'offer', 'accepted', 'declined')
    OR EXISTS (SELECT 1 FROM interviews i WHERE i.application_id = a.id)
    OR EXISTS (SELECT 1 FROM application_events e WHERE e.application_id = a.id AND e.to_status = 'interview')
  );

-- name: CountApplicationsWithOffer :one
SELECT count(DISTINCT a.id)::int AS total
FROM applications a
WHERE a.user_id = @user_id
  AND (
    a.status IN ('offer', 'accepted', 'declined')
    OR EXISTS (SELECT 1 FROM application_events e WHERE e.application_id = a.id AND e.to_status = 'offer')
  );
