---
name: review-fullstack-quality
description: Review ProcessMap frontend and backend changes for correctness, maintainability, security, accessibility, API compatibility, database safety, comments, and test coverage. Use before handoff, during code review, when diagnosing regressions, or when checking React/TypeScript, Java/Spring Boot, MyBatis, MariaDB, and SVG changes.
---

# Review Fullstack Quality

Review the actual diff and affected execution paths. Report concrete findings with file and line evidence, ordered by severity. Do not invent problems or request unrelated rewrites.

## Establish scope

1. Read `AGENTS.md` and every domain skill relevant to the changed files.
2. Inspect the diff, nearby code, tests, API contracts, and schema assumptions.
3. Trace inputs through UI, API, service, Mapper, SQL, and database when the change crosses layers.
4. Distinguish defects from optional improvements.

## Review frontend changes

- Confirm every function has an accurate block comment.
- Confirm line comments appear only for complex or non-obvious logic.
- Check render purity, immutable state updates, single sources of truth, and effect dependencies.
- Check loading, empty, validation, authorization, conflict, retry, and error states.
- Check keyboard access, focus management, accessible naming, contrast, and non-color status cues.
- Check domain/screen coordinate separation, stable IDs, drag/resize/link invariants, and large-map rendering cost.
- Check unsafe HTML/SVG injection, exposed secrets, stale requests, and untrusted URLs.

## Review backend changes

- Confirm every class and method has an accurate block/Javadoc comment.
- Confirm each method expresses its implementation plan with useful `//` pseudocode phase comments.
- Confirm every Mapper call has an immediately preceding line comment describing its purpose.
- Enforce `Controller → Service → ServiceImpl → Mapper → Mapper XML SQL`.
- Check validation, authorization, content type handling, transaction boundaries, rollback behavior, exception mapping, and HTTP status codes.
- Check logs for secrets or personal information and confirm failures preserve actionable context.
- Check pagination, batch behavior, concurrency conflicts, affected-row counts, and idempotency where relevant.

## Review Mapper and database changes

- Apply `../write-mariadb-mybatis-sql/SKILL.md`.
- Check XML namespace/statement IDs, typed parameters, result mappings, generated keys, dynamic SQL, and `${...}` usage.
- Check MariaDB compatibility, uppercase `SNAKE_CASE`, DDL comments, aliases, `WHERE 1 = 1`, and operation comments.
- Check migrations for safe ordering, constraints, indexes, rollback/forward strategy, and existing-data impact.

## Review contracts and tests

- Confirm request/response DTOs match frontend API types and documented error shapes.
- Confirm dates, nullability, enums, IDs, coordinate units, and version fields are consistent across layers.
- Require tests for changed business rules, geometry, state transitions, validation, SQL mapping, and regressions.
- Prefer behavior-focused tests over implementation-detail assertions.
- Run the smallest relevant checks first, then full lint/typecheck/test/build commands before handoff.

## Review security

- Treat every client value as untrusted and validate type, length, range, format, and allowed values.
- Enforce authorization on every protected resource, not only at the UI.
- Restrict accepted content types and HTTP methods.
- Avoid leaking stack traces or sensitive fields through errors.
- Use bound SQL parameters and reject unsafe dynamic identifiers unless strictly allowlisted.

## Deliver the review

- Lead with actionable defects, each with severity, impact, evidence, and a minimal fix direction.
- State when no actionable findings remain.
- List commands run and checks that could not run.
- Do not modify code during a review-only request unless the user asks for fixes.

