# Teacher Assistant: Software Requirements Specification

## 1. Document Control

- **Project:** Teacher Assistant
- **Team:** Shattyk Rahmetolla, Assel Sergazy
- **Document version:** 0.5.0. Supersedes v0.3.0 (Deliverable 3: System Analysis and UML). v0.5 narrows the scope to the short-term lesson plan (ҚМЖ) only: quizzes, flashcards, games, presentations, worksheets and student accounts are removed (FR-16, FR-17 and FR-20 withdrawn).
- **Current scope:** Lesson-plan generator prototype with teacher accounts (v0.3 auth) and a Kazakh / Russian / English interface
- **Status:** Prototype. The frontend and a Node.js API on PostgreSQL (Prisma) exist. Implemented API parts: authentication (FR-07 to FR-09), the teacher's subject, lesson-plan generation and persistence (FR-04, FR-10, FR-22), author-scoped listing and retrieval (FR-13), deletion of eligible drafts (FR-19), and editing a draft ҚМЖ with the AI assistant before printing or downloading it (FR-25). Password reset (FR-23, FR-24), editing, publishing, objectives linking and scheduling remain planned.
- **Primary artifact:** React web interface for generating lesson plans in three languages
- **Related documents:** [database-schema.md](./database-schema.md) (ERD and schema), [diagrams/](./diagrams/) (UML), [../development.md](../development.md) (developer guide)

### 1.1 Status vocabulary

Every requirement, use case and diagram element carries one of two statuses:

| Status | Meaning |
| --- | --- |
| **Implemented** | Works in the current repository (`frontend/app.jsx`, `server/`, `shared/`) or exists as a verified artifact (`prisma/` migration). It can be demonstrated or tested today. |
| **Planned (v0.3+)** | Designed in this document but not built. This covers the remaining plan editing and lifecycle features, class scheduling and admin review. |

---

## 2. Problem Space

*This section describes the world as it is today. It contains no solution.*

### 2.1 The problem

Teachers in Kazakhstan's general-education schools must write a **short-term lesson plan (қысқа мерзімді жоспар, ҚМЖ)** for every lesson they teach. Each plan follows a fixed structure: curriculum learning objectives with their codes (e.g. `5.1.2.1`), lesson stages with timings, activities, descriptors and assessment. Teachers also prepare differentiated worksheets and review quizzes by hand.

| Observation | Consequence |
| --- | --- |
| A teacher with 4 to 5 lessons a day writes 18 to 25 plans a week, often typing the same structure again in Word. | Many hours of evening and weekend work, and burnout. |
| Curriculum objective codes and wording are copied by hand from PDF programmes. | Wrong or outdated codes. Methodologists send plans back for correction. |
| Plans live in personal files on one laptop or USB stick. | Plans are lost, cannot be reused across classes or years, and colleagues cannot easily share them. |
| Methodologists review plans on paper or in chat messages. | Slow feedback, and no record of which plans were reviewed. |

### 2.2 Who is affected

Subject teachers (the main sufferers), school methodologists who check plans, and students, who get less teacher attention when preparation consumes the teacher's time. See the personas in Section 4.

### 2.3 Constraints from the environment

- School computers are often old, and teachers frequently prepare on phones. Mobile 4G is common.
- Plans must use the state curriculum's objective codes, and lessons last 40 to 45 minutes.
- Content is bilingual (Kazakh and Russian, with English as a subject). The prototype UI is English only.

---

## 3. Solution Space

*This section describes what Teacher Assistant does about the problem.*

### 3.1 Product vision

Teacher Assistant is a web application where a teacher picks a subject and topic, gets a structured lesson-plan draft, links it to curriculum objectives, and schedules it for a class. All of this is stored in one account, so plans can be reused.

### 3.2 Capabilities

| Capability | Requirements | Status |
| --- | --- | --- |
| Generate lesson-plan modules from subject + topic | FR-01 to FR-06 | **Implemented** (template content in Kazakh, Russian or English, not curriculum content) |
| Accounts and sessions | FR-07 to FR-09 | **Implemented** (Node.js API, PostgreSQL through Prisma, JWT + rotating refresh tokens) |
| Password reset by email link | FR-23, FR-24 | Planned (removed from the v0.3 implementation) |
| Save generated plans, list/read a teacher's plans, and delete eligible drafts | FR-10, FR-13, FR-19 | **Implemented** (API and frontend) |
| Edit a saved ҚМЖ with the AI assistant (Claude) and undo the change | FR-25 | **Implemented** (needs `ANTHROPIC_API_KEY` on the API server) |
| Edit, publish, archive and schedule lesson plans | FR-11, FR-12, FR-15 | Planned (v0.3+) |
| Link plans to curriculum objectives, schedule them for classes | FR-14, FR-15 | Planned (v0.3+) |
| Methodologist (ADMIN) review | FR-18 | Planned (v0.3+) |
| Relational data model for all of the above | DM-01 to DM-06 | **Implemented** (`prisma/`, verified on PostgreSQL engine; v0.3 auth migration applied on PostgreSQL 19) |

### 3.3 Out of scope

These items are explicitly **not** part of the product up to v0.4:

- AI-generated curriculum-accurate content. The external content service is a placeholder until an AI provider is chosen.
- Presentations and worksheets. The project scope is the ҚМЖ only.
- Quizzes, flashcards and other classroom games (FR-16, FR-17 and FR-20 were withdrawn in v0.5, and their five tables were dropped by migration `20261209000000_remove_quizzes_flashcards`).
- Student accounts, student logins and grades.
- Storage of review comments. ADMIN review is limited to listing and archiving (FR-18), because the schema has no review table.
- Integration with Kundelik.kz or other school information systems.
- Offline mode, native mobile apps, and multi-school tenancy.
- Payments and subscriptions.

---

## 4. User Personas

| | **P1: Aigerim, subject teacher (primary)** | **P2: Gulnara, school methodologist (ADMIN)** |
| --- | --- | --- |
| Role in system | `users.role = 'TEACHER'` | `users.role = 'ADMIN'` |
| Profile | 31, teaches Kazakh language and literature to grades 5 to 7, 22 lessons a week | 48, deputy director for teaching methods, checks 30+ plans a week |
| Goals | Produce a correct ҚМЖ in under 10 minutes and reuse plans next year | See which plans are published, spot plans with wrong objectives, and archive non-compliant ones |
| Pain points | Retypes the same structure every evening, copies objective codes from PDFs, and has lost plans on a broken laptop | Paper plans, no overview of who has published what, feedback by chat |
| Tech skill | Medium: Word, WhatsApp, Kundelik | Medium-low: prefers simple lists and filters |
| Devices | School PC (Windows, 1366×768), Android phone at home | Office PC with a large monitor (1920×1080) |
| Key FRs | FR-01 to FR-15, FR-19, FR-21 to FR-24 | FR-08, FR-09, FR-18, FR-23, FR-24 |

---

## 5. Functional Requirements

Priority uses MoSCoW: **M**ust, **S**hould, **C**ould, **W**on't (this release). Every requirement is a single, testable behaviour. "Teacher" means an authenticated user with `role = 'TEACHER'`, and "ADMIN" means `role = 'ADMIN'`.

| ID | Requirement | Priority | Status | Acceptance criteria |
| --- | --- | --- | --- | --- |
| FR-01 | The system shall display a lesson-plan generator containing a subject selector, a topic field, a submit control, a status region and a generated-module area. | M | **Implemented** | After sign-in, the planner page shows all five elements plus a grade selector (grades 1–11), with the submit control below the fields. The teacher does not type the curriculum learning objectives; they are generated with the plan (FR-04). Each form control has a visible associated `<label>`. The subject list offers five default subjects plus "Other", which reveals a free-text field. |
| FR-02 | The system shall reject a blank or whitespace-only topic before any network request is sent. | M | **Implemented** | Submitting `""` or `"   "` sends 0 requests, a field-level error appears under the topic field, the status region shows "Enter a topic before generating a lesson plan." (in the selected language), and focus returns to the topic field. |
| FR-03 | The system shall limit the topic to at most 80 characters. | M | **Implemented** | The topic input has `maxLength=80`, so typing an 81st character has no effect. The generate endpoint rejects a longer topic with `400` before creating a plan. DB: `lesson_plans.topic VARCHAR(80)`. |
| FR-04 | The system shall generate a short-term lesson plan (ҚМЖ) for a valid topic: a details table, a lesson-flow table of stages, and homework. | M | **Implemented** | `POST /api/lesson-plans/generate` returns 7 stages grouped as beginning (organisation; homework check and review), middle (new material; group work; movement break; individual A/B/C work) and end (reflection and assessment), 45 minutes in total, and persists the plan with its lesson goal and homework. The page shows the ҚМЖ layout: a details table (unit, teacher name, date, subject, class, present/absent counts, topic, curriculum objectives, lesson goal, values), a five-column lesson-flow table (stage/time with Bloom level and stage goal, teacher actions, student actions, assessment, resources) with a row per lesson phase, and a homework row. The "curriculum learning objectives" row is always filled with text generated from the subject, grade and topic (for example «6-сынып «Информатика» оқу бағдарламасы бойынша «…» тақырыбына қатысты білім мен дағдыларды меңгеру.»), in the interface language. Unit and present/absent counts stay blank for the teacher to fill in by hand; a Print button prints only the plan. Content is filled from fixed templates in `shared/lessonTemplates.js`, not from an AI model. |
| FR-05 | The system shall announce loading and successful generation and saving through accessible live feedback. | M | **Implemented** | During the request the region reads "Building your lesson plan...". After the API saves the plan and modules, it confirms that the plan was saved. Progress and success use `role="status"` and `aria-live="polite"`. |
| FR-06 | The system shall clear previously generated modules and announce an error when generation or saving fails. | M | **Implemented** | With the API unreachable or a non-2xx response, no unsaved plan is presented as saved and the live region reports the save failure in the selected language with `role="alert"`. |
| FR-21 | The system shall let the user switch the interface between Kazakh, Russian and English at any time. | S | **Implemented** | The header shows Қазақ тілі, Русский язык and English buttons; the active one has `aria-pressed="true"`, a filled style and an underline. Choosing one immediately translates all labels, options, field errors, status messages and the page title, sets `<html lang>`, and is kept in `localStorage` after reload. Without a saved choice, a supported browser language is used, otherwise Kazakh. |
| FR-22 | The system shall generate the lesson plan in the selected interface language. | S | **Implemented** | The generate request includes `language` (`kk`, `ru` or `en`); every stage's title, thinking level, goal, teacher and student actions, assessment and resources, the lesson goal, homework, subject name, grade label and duration are in that language, while the teacher's topic and custom subject stay as typed. Switching the language while a plan is shown rebuilds it in the new language. |
| FR-07 | The system shall register a new account from a unique email, first name, last name and a password of at least 8 characters, assigning role `TEACHER`. | M | **Implemented** | `POST /api/auth/register` returns `201`. A duplicate email returns `409`. The stored `password_hash` is bcrypt (cost ≥ 12), and no plain password is stored. Passwords longer than 72 bytes (bcrypt's input limit) are rejected with `400`. |
| FR-08 | The system shall authenticate an active user by email and password and issue a 15-minute access token and a 7-day refresh token. | M | **Implemented** | `POST /api/auth/login` returns `200` with both tokens: the access token in the JSON body and the refresh token in an HttpOnly, `SameSite=Strict` cookie scoped to `/api/auth` (so page scripts cannot read it). Wrong credentials return `401`, and the sign-in form shows "The email or password is incorrect." (in the selected language) as an alert (`role="alert"`, red box) and as a field-level error under the password field, which receives focus. A user with `is_active = false` gets `403`. After 5 failures in 15 minutes the account is locked and `423` is returned (NFR-S5). |
| FR-09 | The system shall end a session on logout and require re-authentication when the refresh token has expired or been revoked. | M | **Implemented** | `POST /api/auth/logout` returns `204` and revokes the refresh token. `POST /api/auth/refresh` with a revoked or 7-day-old token returns `401`, and the UI shows the login form. |
| FR-23 | The system shall email a one-time password reset link, valid for 30 minutes, to a registered active account on request, without revealing whether the email is registered. | S | Planned | The sign-in form has a "Forgot your password?" link to a form with one email field. `POST /api/auth/password/forgot` with `{ email, language }` returns `202` for registered and unknown emails alike (an invalid email format returns `400`). For an active account, a random 32-byte token is created, only its SHA-256 hash is stored in a reset-token table (a new migration is needed), older unused links of that user stop working, and an email in the selected language contains `<APP_URL>/#reset=<token>`. A second request within 60 seconds sends no new email. Without `SMTP_HOST` the email is printed in the API console instead of being sent. |
| FR-24 | The system shall let the holder of a valid reset link set a new password, then end all of that account's sessions. | S | Planned | Opening the link shows a form with the new password and its repetition (same rules as FR-07; a mismatch gives a field-level error before any request). `POST /api/auth/password/reset` with `{ token, password, confirmPassword }` returns `204`, stores the new bcrypt hash, clears the login lockout, marks the link used and revokes every refresh token of the user. An unknown, used or expired link returns `400` (`resetLinkInvalid`), and the UI offers to request a new one. After success the UI shows the sign-in form with "Your password has been updated." The old password then returns `401`. |
| FR-10 | The system shall save a generated lesson plan for the authenticated teacher as a `DRAFT` with at least one module. | M | **Implemented** | `POST /api/lesson-plans/generate` returns `200` with the generated modules and saved plan. A nested Prisma create writes `lesson_plans` (status `DRAFT`) and ordered `lesson_plan_modules` together; each module stores its phase, thinking level, goal, teacher and student actions, assessment and resources, and the plan stores its generated curriculum objectives, lesson goal and homework. Invalid topic, subject, grade or language returns `400` with `{ error, fieldErrors }`. |
| FR-25 | The system shall let the author change a `DRAFT` ҚМЖ with an AI assistant before printing or downloading it, by describing the change in their own words, and undo the last change. | S | **Implemented** | Below every generated or opened plan, an **AI assistant** panel has a labelled instruction field (1–1000 characters, field-level error when empty), three example requests, a conversation log (`role="log"`) and a live status line. Sending calls `POST /api/lesson-plans/{id}/assistant` with `{ instruction, language }`; the server sends the plan and the instruction to Claude (`claude-opus-5-5`, structured JSON output), validates the returned plan with the same rules as `PUT` (1–12 stages in START → MIDDLE → END order, 1–90 minutes each, 10–180 minutes in total, non-empty goal and teacher actions, column length limits), saves it in one nested write and returns `200` with `{ lessonPlan, reply }`. The plan on screen is replaced and the reply appears in the log in the interface language. **Undo** sends the previous version with `PUT /api/lesson-plans/{id}` (`{ content }`) and returns `200`. Errors: invalid instruction or content `400`, missing or another teacher's plan `404`, non-draft `409`, Claude refusal `422`, more than 10 assistant requests per minute per teacher or Claude rate limit `429`, an invalid Claude answer or API failure `502`, no `ANTHROPIC_API_KEY` `503`; the plan stays unchanged and the error is announced. Print still prints only the plan. |
| FR-11 | The system shall let the author edit the topic, grade, duration and modules of a `DRAFT` lesson plan. | S | Planned (v0.3+) | `PATCH /api/lesson-plans/{id}` returns `200` and updates `updated_at`. Editing a `PUBLISHED` or `ARCHIVED` plan returns `409`, and a non-author gets `403`. |
| FR-12 | The system shall change a lesson plan's status only along the transitions of the LessonPlan state machine (publish, unpublish, archive, restore). | S | Planned (v0.3+) | `POST /api/lesson-plans/{id}/publish` succeeds only when the plan has ≥ 1 module and ≥ 1 objective. `/unpublish` and `/restore` require 0 `class_lessons`. Any other transition returns `409`. The stored status is always one of `DRAFT`, `PUBLISHED` or `ARCHIVED` (`lesson_plans_status_chk`). |
| FR-13 | The system shall list the authenticated teacher's lesson plans newest first and allow retrieval of an individual plan. | M | **Implemented** | The **My plans** view shows loading, empty, error, and list states. It opens a selected plan with `GET /api/lesson-plans/{id}`. The API returns only the caller's plans in `created_at DESC` order; missing or another teacher's plan returns `404`, and invalid UUIDs return `400`. |
| FR-14 | The system shall link a lesson plan to one or more curriculum learning objectives of the plan's subject. | S | Planned (v0.3+) | `PUT /api/lesson-plans/{id}/objectives` with objective IDs returns `200` and replaces the rows in `lesson_plan_objectives`. An objective from another subject returns `422`. |
| FR-15 | The system shall schedule a `PUBLISHED` lesson plan for one of the teacher's class groups on a date. | S | Planned (v0.3+) | `POST /api/class-groups/{id}/lessons` returns `201` and inserts into `class_lessons`. Booking the same plan for the same class on the same date returns `409`, and a non-`PUBLISHED` plan returns `409`. |
| FR-18 | The system shall let an ADMIN list `PUBLISHED` lesson plans of all teachers by subject and grade, and archive a non-compliant plan. | C | Planned (v0.3+) | `GET /api/admin/lesson-plans?subjectId=&gradeLevel=` returns `200` for an ADMIN and `403` for a TEACHER. `POST /api/lesson-plans/{id}/archive` by an ADMIN sets status `ARCHIVED`. Review comments are out of scope. |
| FR-19 | The system shall delete a `DRAFT` lesson plan that has never been scheduled, together with its modules and objective links. | S | **Implemented** | The frontend requires confirmation before calling `DELETE /api/lesson-plans/{id}`. The API returns `204` only for the authenticated author of an unscheduled `DRAFT`; a missing or another teacher's plan returns `404`, and a non-draft or scheduled plan returns `409`. Modules and objective links cascade, and related quizzes and decks have `lesson_plan_id` set to `NULL`. |

**Won't:** presentations, worksheets, quizzes, flashcards and games (FR-16, FR-17 and FR-20 are withdrawn; their numbers are not reused), student accounts, review comments (see 3.3).

**Schema note:** FR-07 to FR-09 use the v0.3 migration `20261126000000_auth_sessions`: a `refresh_tokens` table plus `failed_login_attempts`, `last_failed_login_at` and `locked_until` on `users` (see [database-schema.md](./database-schema.md), 3.1 and 3.10). FR-23 and FR-24 have no table: `password_reset_tokens` was added by `20261130000000_password_reset` and dropped by `20261208130000_drop_password_reset_tokens` when the feature was removed, so implementing them again needs a new migration. All other FRs map onto existing tables (see Section 8).

### 5.1 Data Model Requirements (Deliverable 2)

| ID | Requirement | Status | Acceptance criteria |
| --- | --- | --- | --- |
| DM-01 | Provide a Crow's Foot ERD. | **Implemented** | `docs/erd.pdf` and `docs/erd.png` show every table with PK/FK badges and labeled cardinalities. |
| DM-02 | Specify every column. | **Implemented** | `docs/database-schema.md` lists the SQL type, constraints and description of every column. |
| DM-03 | Normalize to 3NF. | **Implemented** | N:M relationships use the junctions `teacher_subjects`, `lesson_plan_objectives` and `class_lessons`, and the 3NF check is documented. |
| DM-04 | Enforce integrity in the database. | **Implemented** | FKs declare ON DELETE CASCADE / RESTRICT / SET NULL as documented, and CHECK constraints guard enumerations, ranges and blank text. |
| DM-05 | Keep the lesson-plan topic rule consistent. | **Implemented** | `lesson_plans.topic` is `VARCHAR(80)` with a not-blank CHECK, matching FR-02 and FR-03. |
| DM-06 | Index foreign keys. | **Implemented** | Every FK column is the leading column of a B-Tree index. |

---

## 6. Non-Functional Requirements

| ID | Category | Requirement | Metric | Verification | Status |
| --- | --- | --- | --- | --- | --- |
| NFR-P1 | Performance | CRUD API endpoints respond quickly under normal load. | p95 latency < 500 ms at 50 concurrent users | k6 load test against staging, 10 min run | Planned (v0.3+) |
| NFR-P2 | Performance | Lesson-plan generation completes quickly. | Generation (`POST /api/lesson-plans/generate`) p95 < 5 s, timeout at 10 s → `503` | k6 + server timing logs | Planned (v0.3+) |
| NFR-P3 | Performance | The page loads fast on mobile networks. | First Contentful Paint < 2 s on "Fast 4G" with a mid-tier mobile profile, JS bundle < 250 kB raw | Lighthouse CI. The current production build is 302 kB JS (291 kB before the AI assistant), verified with `npm run build`. | Planned (v0.3+) (bundle budget currently exceeded) |
| NFR-A1 | Availability | The service is available during the school year. | ≥ 99.5 % monthly uptime (≤ 3 h 39 min downtime) | Uptime monitor on `GET /api/health` every 1 min | Planned (v0.3+) |
| NFR-A2 | Availability | Data can be recovered after failure. | RPO ≤ 24 h (nightly `pg_dump`), RTO ≤ 4 h | Quarterly restore drill into an empty database | Planned (v0.3+) |
| NFR-S1 | Security | Passwords are stored irreversibly. | bcrypt with cost ≥ 12, no plaintext in DB or logs | Unit test on the hash prefix `$2b$12$`, plus log review | **Implemented** (`bcryptjs`, cost 12) |
| NFR-S2 | Security | Sessions are short-lived. | JWT access token TTL = 15 min. Refresh token TTL = 7 days, rotated on every use and revocable | Integration test with a clock skewed past expiry gets `401` | **Implemented** (HS256 JWT; refresh tokens stored as SHA-256 hashes, rotated on use; reusing a rotated token revokes all of the user's tokens) |
| NFR-S3 | Security | Traffic is encrypted. | HTTPS only, TLS 1.2+, HSTS max-age ≥ 6 months | SSL Labs grade ≥ A | Planned (v0.3+) |
| NFR-S4 | Security | Common web vulnerabilities are mitigated. | 0 high or critical findings for OWASP Top 10 (2021) categories. Parameterised queries only (Prisma). Authorisation checked on every `/api/*` route. | OWASP ZAP baseline scan in CI, plus `npm audit --audit-level=high` | Planned (v0.3+) |
| NFR-S5 | Security | Brute-force login is throttled. | 5 failed logins per account in 15 min → locked for 15 min (`423`). ≤ 100 requests/min per IP on `/api/auth/*`. | Integration test: 6th attempt returns `423` | **Implemented** (lockout in `users`; rate limit kept in API memory per process) |
| NFR-AC1 | Accessibility | The UI uses accessible semantics. | Native controls with associated labels, visible `:focus-visible` styles, polite `role="status"` progress/success regions, `role="alert"` for errors, and status never conveyed by colour alone | Manual keyboard pass (development.md §5) | **Implemented** |
| NFR-AC2 | Accessibility | The UI conforms to WCAG 2.1 AA. | 0 serious or critical axe-core violations, contrast ≥ 4.5:1 for body text | axe DevTools / `@axe-core/cli` on every page | Planned (v0.3+) |
| NFR-U1 | Usability / responsive | Layout works from phone to desktop. | No horizontal scroll from 320 px to 1920 px width. Form fields stack below 560 px. | Manual check at 320, 375, 1280 and 1920 px | **Implemented** (generator page) |
| NFR-U2 | Usability | A first-time teacher can save a plan without help. | ≥ 4 of 5 test teachers save a plan in < 10 min | Moderated usability test with persona P1 | Planned (v0.3+) |
| NFR-M1 | Maintainability | Code stays simple and conventional. | React UI in components, CSS only in `styles.css`, no inline styles. Conventional Commits. Each service class has one responsibility (see CRC cards). | Code review checklist, `npm run build` passes | **Implemented** (frontend), Planned (v0.3+) (services) |
| NFR-M2 | Maintainability | Schema changes are versioned. | Every change ships as a Prisma migration in Git. `docs/database-schema.md` and the diagrams are updated in the same commit. | PR review, `npm run db:validate` | **Implemented** |
| NFR-D1 | Data integrity | The database rejects invalid data even if the API has a bug. | 26 CHECK constraints (e.g. `lesson_plans_status_chk`, `lesson_plan_modules_phase_chk`, `lesson_plans_curriculum_objectives_not_blank_chk`, `lesson_plans_topic_not_blank_chk`, `class_groups_academic_year_chk`), UNIQUE keys and FK RESTRICT/CASCADE/SET NULL as listed in database-schema.md §4 | Constraint test suite run on the PostgreSQL engine (database-schema.md §6.2) | **Implemented** (schema) |
| NFR-D2 | Data integrity | Related writes are atomic. | Saving a generated plan, its modules and the teacher-subject assignment uses one Prisma transaction; module objective text is stored in each module row. A failed write rolls back the plan and its modules. | Prisma nested-write behavior; database integration verification remains pending | **Implemented** (API; live DB verification pending) |

---

## 7. Core Workflow (current prototype)

1. The user opens the app and can switch the language (Қазақ тілі, Русский язык, English) at any time.
2. A signed-out teacher sees only the account page and registers (first name, last name, email, password) or signs in.
3. After sign-in, the planner page opens. The teacher picks a subject (a default one, or "Other" with free text), a grade (1–11) and a topic. A default subject is saved to the account as soon as it is chosen.
4. The teacher submits the form and sees loading feedback.
5. The API validates the request, generates seven ҚМЖ stages, and saves the `DRAFT` plan, modules and teacher-subject assignment in one transaction.
6. The interface shows the modules as one continuous lesson plan and announces success or a request error.

The implemented end-to-end workflow is generate → save. Publishing and scheduling are planned and modelled in [diagrams/behavioral/activity.md](./diagrams/behavioral/activity.md).

### 7.1 REST API surface (implemented and planned)

These endpoints are used consistently by the activity diagram, the sequence diagrams and this SRS. The last column shows which ones exist today.

| Method and path | FR | Success | Status |
| --- | --- | --- | --- |
| `POST /api/auth/register` | FR-07 | `201` | **Implemented** |
| `POST /api/auth/login` | FR-08 | `200` | **Implemented** |
| `POST /api/auth/refresh` | FR-09 | `200` | **Implemented** |
| `POST /api/auth/logout` | FR-09 | `204` | **Implemented** |
| `POST /api/auth/password/forgot` | FR-23 | `202` | Planned |
| `POST /api/auth/password/reset` | FR-24 | `204` | Planned |
| `POST /api/lesson-plans/generate` | FR-04, FR-10, FR-22 | `200` | **Implemented** (generates and saves a draft) |
| `GET /api/lesson-plans` | FR-13 | `200` | **Implemented** (caller-owned plans, newest first) |
| `GET /api/lesson-plans/{id}` | FR-13 | `200`, `400`, `404` | **Implemented** (author-scoped) |
| `PUT /api/lesson-plans/{id}` | FR-25 | `200`, `400`, `404`, `409` | **Implemented** (replaces a draft's texts and stages; used by **Undo**) |
| `POST /api/lesson-plans/{id}/assistant` | FR-25 | `200`, `400`, `404`, `409`, `422`, `429`, `502`, `503` | **Implemented** (Claude edits and saves the draft) |
| `PATCH /api/lesson-plans/{id}` | FR-11 | `200` | Planned |
| `POST /api/lesson-plans/{id}/publish`, `/unpublish`, `/archive`, `/restore` | FR-12, FR-18 | `200` | Planned |
| `DELETE /api/lesson-plans/{id}` | FR-19 | `204`, `400`, `404`, `409` | **Implemented** (author-scoped eligible drafts) |
| `PUT /api/lesson-plans/{id}/objectives` | FR-14 | `200` | Planned |
| `POST /api/class-groups/{id}/lessons` | FR-15 | `201` | Planned |
| `GET /api/admin/lesson-plans` | FR-18 | `200` | Planned |

### 7.2 Supporting endpoints (implemented)

Not part of the planned surface above, but needed by the current UI. All require `Authorization: Bearer <access token>`. Errors from every endpoint return `{ error, fieldErrors }` with codes that the frontend translates.

| Method and path | Purpose | Success |
| --- | --- | --- |
| `GET /api/me` | Current teacher, including the subject from the latest `teacher_subjects` link | `200` |
| `GET /api/subjects` | Curriculum subjects from the `subjects` table (custom `CUSTOM_*` rows excluded) | `200` |
| `PUT /api/me/subject` | Pick a subject `{ id }` or type one `{ name }`; links it through `teacher_subjects` | `200` |

---

## 8. Traceability Matrix

UC IDs refer to [diagrams/behavioral/use-case.md](./diagrams/behavioral/use-case.md). Diagram abbreviations: **UC** use case, **ACT** activity, **SM-LP** LessonPlan state machine, **SM-S** session state machine, **CRC** CRC cards, **CD** class diagram, **SEQ-1** save-plan sequence, **SEQ-2** login sequence, **SEQ-3** password reset sequence, **SEQ-4** owned-plan sequence, **SEQ-5** AI-assistant edit sequence.

| FR | Use case(s) | Diagram(s) | Table(s) | Status |
| --- | --- | --- | --- | --- |
| FR-01 | UC-01 | UC, ACT | none (UI only) | Implemented |
| FR-02 | UC-02 | UC, ACT, SEQ-1 | `lesson_plans` (`topic_not_blank_chk`) | Implemented |
| FR-03 | UC-02 | UC, ACT, SEQ-1 | `lesson_plans` (`topic VARCHAR(80)`) | Implemented |
| FR-04 | UC-01 | UC, ACT, CRC, CD | `lesson_plans`, `lesson_plan_modules` | Implemented |
| FR-05 | UC-01 | UC, ACT, SEQ-1 | none | Implemented |
| FR-06 | UC-03 | UC, ACT | none | Implemented |
| FR-07 | UC-04 | UC, SM-S, CRC, CD | `users` | Implemented |
| FR-08 | UC-05 | UC, SM-S, SEQ-2, CRC, CD | `users`, `refresh_tokens` | Implemented |
| FR-09 | UC-06 | UC, SM-S, SEQ-1 (401 branch) | `users`, `refresh_tokens` | Implemented |
| FR-10 | UC-07 | UC, ACT, SM-LP, SEQ-1, CRC, CD | `lesson_plans`, `lesson_plan_modules` | Implemented |
| FR-11 | UC-08 | UC, SM-LP, CD | `lesson_plans`, `lesson_plan_modules` | Planned (v0.3+) |
| FR-12 | UC-09 | UC, SM-LP, CD | `lesson_plans`, `lesson_plan_objectives`, `class_lessons` | Planned (v0.3+) |
| FR-13 | UC-10 | UC, CRC, CD | `lesson_plans`, `lesson_plan_modules` | Implemented |
| FR-14 | UC-11 | UC, CD | `lesson_plan_objectives`, `learning_objectives` | Planned (v0.3+) |
| FR-15 | UC-12 | UC, SM-LP, CD | `class_lessons`, `class_groups` | Planned (v0.3+) |
| FR-18 | UC-16 | UC, SM-LP, CD | `lesson_plans`, `users` | Planned (v0.3+) |
| FR-19 | UC-17 | UC, SM-LP, CD | `lesson_plans` (+ CASCADE / SET NULL children) | Implemented |
| FR-25 | UC-21 | UC, SEQ-5, CRC | `lesson_plans`, `lesson_plan_modules` | Implemented |
| FR-21 | not modelled yet | not modelled yet | none (browser `localStorage`) | Implemented |
| FR-22 | not modelled yet | not modelled yet | none (generated per request) | Implemented |
| FR-23 | UC-19 | UC, SM-S, SEQ-3, CRC | `users` (reset-token table not created yet) | Planned |
| FR-24 | UC-20 | UC, SM-S, SEQ-3, CRC | `users`, `refresh_tokens` (reset-token table not created yet) | Planned |

---

## 9. Current State and Data Limitations

- The frontend tracks the language, signed-in teacher, subject, grade, topic, field errors, generated modules, saved-plan view state, loading state and status feedback in React state. Status messages are stored as keys so they re-render in a newly chosen language.
- Module text comes from fixed templates in three languages (`shared/lessonTemplates.js`). It is a structured starting point, not verified curriculum content. Only the AI assistant (FR-25) uses an AI model, and only to edit a saved plan on the teacher's request; its output is checked for structure and length, not for factual or curriculum accuracy, so the teacher reviews it before printing.
- The AI assistant needs `ANTHROPIC_API_KEY` on the API server (each request is a paid Claude API call) and answers `503` without it. Its conversation and undo history live in React state and reset when another plan is opened or the page reloads. After an assistant change, switching the site language no longer rebuilds the shown plan from the template.
- The generated preview is held in React state and resets on page refresh. Generated plans and their modules are saved in PostgreSQL; the **My plans** view lists, retrieves and deletes eligible drafts through author-scoped API routes.
- The API (`server/`) uses Prisma with the schema in `prisma/schema.prisma`. It reads and writes `users`, `refresh_tokens`, `subjects`, `teacher_subjects`, `lesson_plans` and `lesson_plan_modules`; other planned tables are not used yet.
- The subject list comes from the `subjects` table (the 10 seed subjects), with names translated by `subjects.code` in `shared/lessonTemplates.js`. A subject typed under "Other" is stored as a new `subjects` row with a `CUSTOM_` code and linked through `teacher_subjects`.
- Password reset (FR-23, FR-24) is not implemented: a teacher who forgets the password cannot recover the account. There is no email verification or account deletion yet. The auth rate limit is kept in memory per API process, and behind the Vite proxy every browser shares the proxy's address.
- The persistent data model is specified in [database-schema.md](./database-schema.md) and implemented in `prisma/schema.prisma` for PostgreSQL 16. It has 10 tables (9 from v0.2.0 plus `refresh_tokens` from v0.3; the five quiz and flashcard tables were dropped in v0.5) covering users, sessions, subjects, class groups, curriculum objectives, lesson plans and their modules, and scheduled class lessons. `prisma/seed.sql` loads fictional sample data; its password hashes are placeholders, so seed users cannot sign in.

---

## 10. Acceptance Checklist

Prototype (Implemented scope):

- [ ] The app builds with `npm run build`.
- [ ] An empty or whitespace-only topic is rejected before the request.
- [ ] Signed-out visitors see only the account page; registration does not ask for a subject.
- [ ] A chosen subject (default or custom) is still selected after reload or a new sign-in.
- [ ] Grades 1 to 11 are offered, and a missing grade or subject is rejected with a field-level error.
- [ ] Switching between Қазақ тілі, Русский язык and English translates the interface and the generated plan immediately and is kept after reload.
- [ ] A valid subject, grade and topic generate a ҚМЖ with seven stages in beginning, middle and end phases while the API is running.
- [ ] Successful generation announces that the plan was saved; a failed request announces a save error.
- [ ] **My plans** shows loading, an empty state, a retryable error state, and the teacher's plans newest first.
- [ ] A saved plan opens with its saved modules; deleting requires confirmation, and cancel leaves it unchanged.
- [ ] Saved-plan navigation, loading, empty, error and delete-confirmation text are translated in all three languages.
- [ ] Sign-in, refresh, logout, lockout (`423` on the 6th attempt) and `403` for inactive users behave as in FR-07 to FR-09 and NFR-S5.
- [ ] The AI assistant rejects an empty instruction with a field-level error, applies a request to the shown plan and saves it, shows its reply, and **Undo** restores the previous version (FR-25).
- [ ] Generated modules show all required fields.
- [ ] Request failure clears modules and displays an accessible error status.
- [ ] The page has no horizontal overflow at 1280px and 375px viewport widths.

Deliverable 3 documentation:

- [ ] Every FR appears in at least one use case, and every use case appears in the traceability matrix.
- [ ] Class-diagram attributes and cardinalities match `prisma/schema.prisma`.
- [ ] LessonPlan states match `lesson_plans_status_chk`.
- [ ] REST endpoints are identical in Section 7.1, the activity diagram and the sequence diagrams.
- [ ] All Mermaid blocks render on GitHub.
