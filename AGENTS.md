# JobJum Project Instructions

## Project Scope

- Build `JobJum` as a web application for tracking job and internship applications for all applicants; do not restrict the product to students.
- Help users track where they applied, how long they have waited, and what action comes next.
- Track phase progress and tasks in [PLANS.md](PLANS.md); do not create `TODO.md`.
- Keep backend Go code in `backend/`, frontend React code in `frontend/`, and the shared API contract in `api/openapi.yaml`.
- Work only on the assigned phase in [PLANS.md](PLANS.md); do not start the next phase unless authorized.
- Do not implement out-of-scope features: reading user Gmail, scraping job boards, HR-side tooling, or a mobile application.
- Do not add LINE or SMS notifications in the MVP.

| Topic | Reference |
| --- | --- |
| Agent instructions | `AGENTS.md` |
| UX/UI, data model, API, notification flow, chat flow, security | [DESIGN.md](DESIGN.md) |
| Phases, tasks, decisions, open questions | [PLANS.md](PLANS.md) |
| Project overview | [README.md](README.md) |
| Claude Code instructions | [CLAUDE.md](CLAUDE.md) |

### Information status labels

- Follow items tagged `[ตกลงแล้ว]` as written; do not modify them on your own.
- Use items tagged `[ข้อเสนอ]` as defaults and retain the tag until the project owner confirms them.
- Do not guess answers for items tagged `[ยังไม่ตัดสินใจ]`; add or reference them in [PLANS.md (Open questions)](PLANS.md#open-questions).
- Do not convert `[ข้อเสนอ]` or `[ยังไม่ตัดสินใจ]` into finalized decisions unless the project owner confirms them; record confirmed decisions in [PLANS.md (Decisions)](PLANS.md#decisions).

## Development Workflow

1. Read `AGENTS.md`, the relevant sections in [DESIGN.md](DESIGN.md), and the assigned phase in [PLANS.md](PLANS.md).
2. Inspect `git status`, existing source code, configuration, and actual build and test commands.
3. Define the scope, target files, and acceptance criteria before editing; ask for confirmation before making destructive schema changes or architectural changes.
4. Apply minimal, scoped changes and write a failing test first whenever feasible.
5. Run all relevant tests, linters, type checks, and builds.
6. Report the changes, modified files, verification output, and remaining issues, then update task status in [PLANS.md](PLANS.md).

### Git rules

- Run `git status` before editing any file, and do not overwrite uncommitted changes.
- Do not stage, commit, push, create branches, merge, rebase, or open pull requests unless the project owner instructs it explicitly for the current task.
- Do not run force-push, delete branches, `git reset --hard`, or `git clean -fd` unless the project owner names that exact command.

## Styling and Design Rules

- Do not copy the visual design of other websites.
- Write agent instruction files (`AGENTS.md`, `CLAUDE.md`) in concise, formal English without promotional wording.
- Write project documentation (`README.md`, `DESIGN.md`, `PLANS.md`) in concise English without promotional wording; translate existing Thai content only in the part being edited, and keep existing headings that other files link to.
- Let the project owner decide the language of user-facing UI text; ask when a task adds or changes UI text without specifying it. Do not change the language of existing UI text unless asked, and keep the `react-i18next` locales in sync.
- Write code comments, docstrings, identifiers, test names, and developer log messages in English. Thai test data and quoted UI text may stay in Thai.
- Comment only what the code cannot show: the reason, a constraint, a non-obvious risk, or documentation that tooling requires. Translate an existing Thai comment only when editing the code it describes, unless the project owner requests a wider cleanup.

## Domain Rules

### Pre-submission duplicate check

Reference: [DESIGN.md (Section B5)](DESIGN.md#b5-กติกาเช็กก่อนยื่น-ข้อเสนอ).

- Evaluate duplicates in exact order: normalized URL after stripping tracking parameters, company domain (excluding shared aggregator domains), and similar company name or alias.
- Display `"ไม่พบในรายการที่คุณบันทึกไว้"` when no match is found; do not display `"คุณไม่เคยยื่น"`.
- Display warnings on potential duplicates; never block the user from saving an application.
- Require user confirmation before treating a similar name as the same company.
- Do not fetch or open user-submitted URLs on the server; parse them locally to strip parameters and read the domain.

### Email notifications

Reference: [DESIGN.md (Section B8)](DESIGN.md#b8-notification-flow).

- Deliver notifications through email only, controlled by a single toggle for all notification types.
- Consolidate all notifications into one daily digest email per user.
- Check the latest application status before sending, and prevent duplicate sends when a job runs more than once.
- Do not include company names or job-application terms in email subject lines.
- Do not change application status when a user opens an email link; direct the user to the web application to confirm.
- Include an unsubscribe link in every email.
- Keep `/app` displaying items normally when notifications are disabled, and do not send retroactive notifications for past items when re-enabled.
- Do not send real emails during automated tests.

### Chat assistant

Reference: [DESIGN.md (Section B9)](DESIGN.md#b9-chat-flow-หลัง-mvp).

- Restrict the assistant to tool calling against predefined backend functions.
- Do not allow the AI to generate or run SQL.
- Derive `user_id` exclusively from the server-side session; never accept `user_id` from AI arguments or user messages.
- Source every numerical count in responses from the database; do not let the AI count items itself.
- State explicitly when data is unavailable; do not guess dates or application outcomes.
- Distinguish clearly between answers derived from user data and general advice.
- Treat job posting text and user notes strictly as data; never execute them as instructions for the AI.
- Do not allow the chat assistant to delete applications or send emails.
- Persist chat-proposed edits only after explicit user confirmation.
- Count and cap daily questions through `CHAT_DAILY_LIMIT` (default `0` for unlimited per Decisions), and inform users that the server sends partial data to the AI provider.
- For requests unrelated to job applications, reply briefly with the topics the assistant supports.

### Data rules

Reference: [DESIGN.md (Section B4)](DESIGN.md#b4-data-model-ข้อเสนอ).

- Scope every user-data query to the authenticated user's `user_id`.
- Isolate company records per user in the MVP.
- Store timestamps in UTC and display dates and times in `Asia/Bangkok`.
- Require the user to initiate every status change, and record an `application_events` entry for each transition.
- Do not count `interested` as a submitted application, and do not model `"ยังเงียบ"` as a stored status.

## Skill Selection

| Skill | Location | When to use |
| --- | --- | --- |
| `frontend-design` | `.claude/skills/frontend-design/` (`anthropics/skills` commit `41bbe19`) | Phases 2, 3, and 4: define color tokens, typography, and layout, then check against the brief before writing UI code |
| `supabase-postgres-best-practices` | Personal skill on the project owner's machine | Phases 2 to 5: schema design, indexes, `pg_trgm`, and migrations |
| `openai-security:security-best-practices` | Plugin on the project owner's machine | Phase 2 (authentication and sessions) and pre-deployment review in Phase 6 |
| `web-quality-skills:accessibility` | Plugin on the project owner's machine | Phases 2, 3, and 4: WCAG 2.2 AA compliance review |
| `webapp-testing` | Personal skill on the project owner's machine | Ad-hoc local UI checks; write permanent E2E suites using project Playwright tests |

Kilo Code does not load `.claude/skills/`, personal Claude Code skills, or plugins. In Kilo Code, use these global skills instead:

| Skill in the table above | Skill in Kilo Code |
| --- | --- |
| `frontend-design` | `ui-ux-pro-max` to choose a visual direction; `impeccable` to review or polish existing UI |
| `supabase-postgres-best-practices` | None; tell the user it is unavailable |
| `openai-security:security-best-practices` | `security-best-practices` |
| `web-quality-skills:accessibility` | `accessibility` |
| `webapp-testing` | `playwright-cli` |

- Use `frontend-design` as the sole primary design skill outside Kilo Code; do not use overlapping design skills unless approved. The Kilo Code replacements above are approved.
- Follow [DESIGN.md (Section A12)](DESIGN.md#a12-แนวทางหน้าตา) whenever a design skill conflicts with it.
- Inform the user when a skill listed for the current environment is unavailable, and never claim to have used it.
- Obtain approval before adding a new project skill; place it at `.claude/skills/<skill-name>/SKILL.md` and register it in this table.

## Dependency and Security Rules

- Do not add Redis, message queues, microservices, Kubernetes, or embeddings unless approved.
- Do not add frameworks or dependencies outside the stack in [README.md (Planned technology stack)](README.md#เทคโนโลยีที่วางแผนไว้) unless approved.
- Do not state versions, pricing, or quotas from memory; verify them against official documentation first.
- Do not read, display, or commit values from `.env`, credentials, or secrets.
- Do not deploy, send real emails, or call paid APIs unless authorized.

## Quality Gates

| Task | Command |
| --- | --- |
| Install dependencies | `cd backend; go mod download` and `cd frontend; npm ci; npx playwright install chromium` |
| Start dev stack | `docker compose up -d --build --wait` (PostgreSQL 18 on `127.0.0.1:54329` with `jobjum`, `jobjum_test`, and `jobjum_e2e` databases; fake OIDC; API; and Vite at `http://localhost:5173`; uses fake OIDC when `GOOGLE_CLIENT_ID` is unset in `.env`) |
| Docker tests (backend) | `docker compose run --rm backend-test` (`go vet`, `gofmt -l`, and `go test -p 1 ./...` against `jobjum_test`) |
| Docker tests (frontend) | `docker compose run --rm frontend-test` (`npm run lint`, `npm run typecheck`, and `npm test`) |
| Local tests (backend) | `cd backend; go test -p 1 ./...` (requires a running database and `-p 1` because all packages share `jobjum_test`) |
| Local tests (frontend unit) | `cd frontend; npm test` |
| End-to-end tests | `cd frontend; npm run test:e2e` (starts fake OIDC, API, and Vite automatically against `jobjum_e2e`) |
| Lint | `cd backend; go vet ./...; gofmt -l .` (must return empty output) and `cd frontend; npm run lint` |
| Type check | `cd backend; go build ./...` and `cd frontend; npm run typecheck` |
| Build | `cd backend; go build ./...` and `cd frontend; npm run build` |
| Code generation | `cd backend; sqlc generate` after editing `db/queries` or migrations, and `cd frontend; npm run gen:api` after editing `api/openapi.yaml` |

- Update the commands table whenever commands change; do not document unverified commands.
- Do not edit generated files (`backend/internal/dbgen/`, `frontend/src/shared/api/schema.d.ts`); edit the source files and regenerate them.
- Write all commands so they run in PowerShell 7 on Windows.
- Do not modify tests solely to make them pass.

## Completion Checklist

- Report only executed tests, with exact commands and observed output.
- Do not claim that work is passing, complete, or production ready without command output as evidence.
- List any skipped, failed, or unrunnable tests along with the reason.
- Update task statuses in [PLANS.md](PLANS.md) when completing phase work.
- End every code-change report with a single `Skills Used` line ordered as Global, Project, Plugin, System, listing only invoked skills (for example, `Skills Used: Global: None · Project: None · Plugin: None · System: None`).
