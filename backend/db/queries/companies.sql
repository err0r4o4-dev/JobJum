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
