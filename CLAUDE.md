@AGENTS.md

# Claude Code Project Instructions

Line 1 imports `AGENTS.md` because Claude Code does not read `AGENTS.md` automatically when `CLAUDE.md` is present. Do not remove line 1, and do not copy content from `AGENTS.md` into this file.

- Do not use symlinks in place of `CLAUDE.md` or `AGENTS.md` because this repository runs on Windows.
- Use PowerShell 7 as the primary shell; use the Bash tool only when POSIX syntax is required.
- Track tasks in [PLANS.md](PLANS.md); do not create separate todo files.
- In Claude Code, do not spawn subagents, workflows, or parallel agents unless the project owner authorizes them for the current task. In Kilo Code, follow `Delegation and Review` in the global Kilo `AGENTS.md` instead.
- Do not install skills, plugins, or MCP servers unless approved by the project owner.
- Place project skills at `.claude/skills/<skill-name>/SKILL.md` and register them in [AGENTS.md (Skill Selection)](AGENTS.md#skill-selection).
- State the skill name and reason before invoking a skill, and never claim to have used a skill that was not invoked.
- Do not edit `.claude/settings.json` or `.claude/settings.local.json` unless instructed.
- Do not edit files outside this project directory.
