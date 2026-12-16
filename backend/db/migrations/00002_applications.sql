-- +goose Up
-- รายชื่อบริษัทแยกของแต่ละผู้ใช้ใน MVP (DESIGN.md › B4)
CREATE TABLE companies (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
    normalized_name text NOT NULL,
    -- โดเมนหลักของบริษัท ไม่เก็บโดเมนกลาง
    domain text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX companies_user_id_idx ON companies (user_id);
CREATE UNIQUE INDEX companies_user_domain_key ON companies (user_id, domain) WHERE domain IS NOT NULL;
CREATE INDEX companies_normalized_name_trgm_idx ON companies USING gin (normalized_name gin_trgm_ops);

CREATE TABLE company_aliases (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id uuid NOT NULL REFERENCES companies (id) ON DELETE CASCADE,
    alias text NOT NULL CHECK (char_length(alias) BETWEEN 1 AND 200),
    normalized_alias text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (company_id, normalized_alias)
);

CREATE INDEX company_aliases_normalized_alias_trgm_idx ON company_aliases USING gin (normalized_alias gin_trgm_ops);

CREATE TABLE applications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    company_id uuid NOT NULL REFERENCES companies (id) ON DELETE RESTRICT,
    position text NOT NULL CHECK (char_length(position) BETWEEN 1 AND 200),
    job_type text NOT NULL CHECK (job_type IN ('internship', 'full_time', 'part_time', 'contract')),
    url text CHECK (char_length(url) <= 2000),
    normalized_url text,
    channel text CHECK (char_length(channel) <= 100),
    location text CHECK (char_length(location) <= 200),
    salary_min integer CHECK (salary_min >= 0),
    salary_max integer CHECK (salary_max >= 0),
    status text NOT NULL CHECK (status IN ('interested', 'waiting', 'interview', 'offer', 'accepted', 'rejected', 'declined', 'withdrawn')),
    -- วันที่ไม่มีเวลา หมายถึงวันตามปฏิทิน Asia/Bangkok
    deadline_date date,
    applied_date date,
    follow_up_date date,
    notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 5000),
    status_updated_at timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT applications_salary_range CHECK (salary_min IS NULL OR salary_max IS NULL OR salary_min <= salary_max)
);

CREATE INDEX applications_user_updated_idx ON applications (user_id, updated_at DESC);
CREATE INDEX applications_user_status_idx ON applications (user_id, status);
CREATE INDEX applications_user_normalized_url_idx ON applications (user_id, normalized_url) WHERE normalized_url IS NOT NULL;
CREATE INDEX applications_company_id_idx ON applications (company_id);

-- ทุกการเปลี่ยนสถานะต้องบันทึกที่นี่ (from_status เป็น NULL ตอนสร้างใบสมัคร)
CREATE TABLE application_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id uuid NOT NULL REFERENCES applications (id) ON DELETE CASCADE,
    from_status text,
    to_status text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX application_events_application_idx ON application_events (application_id, created_at);

-- +goose Down
DROP TABLE application_events;
DROP TABLE applications;
DROP TABLE company_aliases;
DROP TABLE companies;
