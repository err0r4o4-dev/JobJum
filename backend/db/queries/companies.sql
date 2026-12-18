-- name: CreateCompany :one
INSERT INTO companies (user_id, name, normalized_name, domain)
VALUES (@user_id, @name, @normalized_name, sqlc.narg('domain'))
RETURNING *;

-- name: GetCompany :one
SELECT * FROM companies WHERE id = @id AND user_id = @user_id;

-- name: FindCompanyByDomain :one
SELECT * FROM companies WHERE user_id = @user_id AND domain = @domain;

-- name: FindCompaniesByExactName :many
SELECT c.* FROM companies c
WHERE c.user_id = @user_id
  AND (c.normalized_name = @normalized_name
       OR EXISTS (SELECT 1 FROM company_aliases a WHERE a.company_id = c.id AND a.normalized_alias = @normalized_name))
ORDER BY c.created_at;

-- name: FindSimilarCompanies :many
SELECT c.id, c.name,
       greatest(similarity(c.normalized_name, @normalized_name),
                coalesce((SELECT max(similarity(a.normalized_alias, @normalized_name)) FROM company_aliases a WHERE a.company_id = c.id), 0))::real AS score
FROM companies c
WHERE c.user_id = @user_id
  AND greatest(similarity(c.normalized_name, @normalized_name),
               coalesce((SELECT max(similarity(a.normalized_alias, @normalized_name)) FROM company_aliases a WHERE a.company_id = c.id), 0)) >= @threshold::real
ORDER BY score DESC, c.name
LIMIT 5;

-- name: SetCompanyDomainIfEmpty :exec
UPDATE companies AS c SET domain = @domain
WHERE c.id = @id AND c.user_id = @user_id AND c.domain IS NULL
  AND NOT EXISTS (SELECT 1 FROM companies o WHERE o.user_id = @user_id AND o.domain = @domain);

-- name: CreateCompanyAlias :one
INSERT INTO company_aliases (company_id, alias, normalized_alias)
SELECT c.id, @alias, @normalized_alias FROM companies c WHERE c.id = @company_id AND c.user_id = @user_id
ON CONFLICT (company_id, normalized_alias) DO UPDATE SET alias = company_aliases.alias
RETURNING *;

-- name: GetCompanySummary :one
SELECT c.id, c.name, c.domain, cl.updated_at AS logo_updated_at
FROM companies c
LEFT JOIN company_logos cl ON cl.company_id = c.id
WHERE c.id = @id AND c.user_id = @user_id;

-- name: UpdateCompanyDomain :one
UPDATE companies
SET domain = sqlc.narg('domain')
WHERE id = @id AND user_id = @user_id
RETURNING id, name, domain;

-- name: GetCompanyLogo :one
SELECT cl.mime_type, cl.data, cl.updated_at
FROM company_logos cl
JOIN companies c ON c.id = cl.company_id
WHERE cl.company_id = @company_id AND c.user_id = @user_id;

-- name: UpsertCompanyLogo :one
INSERT INTO company_logos (company_id, mime_type, data, updated_at)
SELECT c.id, @mime_type, @data, now()
FROM companies c
WHERE c.id = @company_id AND c.user_id = @user_id
ON CONFLICT (company_id) DO UPDATE
SET mime_type = EXCLUDED.mime_type,
    data = EXCLUDED.data,
    updated_at = now()
RETURNING company_id, mime_type, updated_at;

-- name: DeleteCompanyLogo :exec
DELETE FROM company_logos cl
USING companies c
WHERE cl.company_id = c.id AND c.id = @company_id AND c.user_id = @user_id;
