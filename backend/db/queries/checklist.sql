-- name: ListChecklistItemsByApplication :many
SELECT ci.id, ci.application_id, ci.label, ci.is_done, ci.position, ci.created_at
FROM checklist_items ci
JOIN applications a ON a.id = ci.application_id
WHERE ci.application_id = $1 AND a.user_id = $2
ORDER BY ci.position ASC, ci.created_at ASC;

-- name: CreateChecklistItem :one
INSERT INTO checklist_items (application_id, label, position)
SELECT a.id, $3, COALESCE((SELECT MAX(c2.position) + 1 FROM checklist_items c2 WHERE c2.application_id = a.id), 0)
FROM applications a
WHERE a.id = $1 AND a.user_id = $2
RETURNING id, application_id, label, is_done, position, created_at;

-- name: CreateChecklistItemWithPosition :one
INSERT INTO checklist_items (application_id, label, position)
VALUES ($1, $2, $3)
RETURNING id, application_id, label, is_done, position, created_at;

-- name: GetChecklistItem :one
SELECT ci.id, ci.application_id, ci.label, ci.is_done, ci.position, ci.created_at
FROM checklist_items ci
JOIN applications a ON a.id = ci.application_id
WHERE ci.id = $1 AND a.user_id = $2;

-- name: UpdateChecklistItem :one
UPDATE checklist_items ci
SET label = $3, is_done = $4
FROM applications a
WHERE ci.id = $1 AND ci.application_id = a.id AND a.user_id = $2
RETURNING ci.id, ci.application_id, ci.label, ci.is_done, ci.position, ci.created_at;

-- name: DeleteChecklistItem :execrows
DELETE FROM checklist_items ci
USING applications a
WHERE ci.id = $1 AND ci.application_id = a.id AND a.user_id = $2;
