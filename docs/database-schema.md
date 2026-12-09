# Teacher Assistant: Database Schema and Design Justification

**Deliverable 2 (v0.2.0).** ERD, relational schema and architectural justification
**Team:** Shattyk Rahmetolla, Assel Sergazy
**DBMS:** PostgreSQL 16 · **ORM:** Prisma 6 · **Notation:** Crow's Foot

| Artifact | Location |
| --- | --- |
| Visual ERD (vector) | [`docs/erd.pdf`](./erd.pdf) |
| Visual ERD (raster / source) | [`docs/erd.png`](./erd.png), [`docs/erd.svg`](./erd.svg) |
| Executable ORM schema | [`prisma/schema.prisma`](../prisma/schema.prisma) |
| SQL migrations (tables, indexes, FKs, CHECKs and follow-up changes) | [`prisma/migrations/`](../prisma/migrations/) |
| Sample data | [`prisma/seed.sql`](../prisma/seed.sql) |
| Previous design (v0.1, kept for the normalization narrative) | [`docs/legacy/erd-v0.1.jpg`](./legacy/erd-v0.1.jpg) |

---

## 1. Domain Scope

Teacher Assistant reduces teacher workload. A teacher creates **short-term lesson plans (ҚМЖ)**
linked to the state curriculum's learning objectives and schedules them for **class groups**.
The project scope is the ҚМЖ only.

The schema covers these domain areas:

| Area | Tables |
| --- | --- |
| Identity and reference data | `users`, `subjects`, `teacher_subjects`, `class_groups`, `learning_objectives` |
| Lesson planning | `lesson_plans`, `lesson_plan_objectives`, `lesson_plan_modules`, `class_lessons` |
| Accounts and sessions (v0.3) | `refresh_tokens` |

**Out of scope:** presentations, worksheets, quizzes, flashcards and other games, and student
accounts. The v0.2.0 design had five assessment tables (`quizzes`, `quiz_questions`,
`question_options`, `flashcard_decks`, `flashcards`). The application never used them, and the
project scope was narrowed to the ҚМЖ, so migration `20261209000000_remove_quizzes_flashcards`
drops them (v0.5, see 6.2.8). The schema now has 10 tables.

### Conventions

- Table and column names are `snake_case`. Prisma models map to them with `@@map` / `@map`.
- Surrogate primary keys are `UUID` (`gen_random_uuid()`). `subjects` is a small, stable lookup
  table and uses `SERIAL` (`INTEGER`), which keeps its foreign keys narrow.
- Every column is `NOT NULL` unless the table marks it `NULL`.
- Timestamps are `TIMESTAMPTZ(6)`. `created_at` defaults to `now()`. Prisma `@updatedAt` sets
  `updated_at` on every write.
- Enumerated values are stored as `VARCHAR` with a `CHECK` list, not as PostgreSQL `ENUM`
  types, so new values can be added without an `ALTER TYPE` migration.
- Prisma cannot express `CHECK` constraints. They are added by hand at the end of the init
  migration, and every one is listed in Section 3.

---

## 2. Entity-Relationship Diagram

![Teacher Assistant ERD](./erd.png)

> **v0.5.0:** all three artefacts (`erd.svg`, `erd.png`, `erd.pdf`) show the current schema: 10
> tables, including the login-throttling columns on `users`, `refresh_tokens` (R19), the
> curriculum objectives, lesson goal and homework on `lesson_plans`, and the ҚМЖ columns on
> `lesson_plan_modules`
> (`20261208120000_lesson_plan_template_columns`). `password_reset_tokens` (R20) was dropped on
> 2026-12-08 and is no longer drawn. The quiz and flashcard tables (R12 to R18) were dropped in
> v0.5 and are no longer drawn.

How to read the diagram:

- **PK** = primary key (highlighted row), **FK** = foreign key, **UK** = unique,
  **CK** = column guarded by a `CHECK` constraint. `NULL` after a type marks a nullable column.
- Crow's Foot ends: `||` exactly one, `o|` zero or one, `o<` zero or many, `|<` one or many.
  Each end also carries a text label (`1`, `0..1`, `0..N`, `1..N`).
- Headers in a lighter colour with «junction» mark the tables that resolve many-to-many
  relationships.

---

## 3. Entity and Attribute Specification

### 3.1 `users`

A person who signs in. Teachers author all content. Admins manage reference data.

| Column | SQL type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | PK, default `gen_random_uuid()` | Surrogate identifier. |
| `email` | `VARCHAR(255)` | NOT NULL, UNIQUE, CHECK `users_email_format_chk` (`x@y.z` shape) | Login name. |
| `password_hash` | `VARCHAR(255)` | NOT NULL | bcrypt hash. Plain passwords are never stored. |
| `first_name` | `VARCHAR(80)` | NOT NULL, CHECK `users_names_not_blank_chk` | Given name. |
| `last_name` | `VARCHAR(80)` | NOT NULL, CHECK `users_names_not_blank_chk` | Family name. |
| `role` | `VARCHAR(20)` | NOT NULL, default `'TEACHER'`, CHECK `IN ('TEACHER','ADMIN')` | Authorization role. |
| `is_active` | `BOOLEAN` | NOT NULL, default `true` | Soft deactivation flag (see 5.3). |
| `created_at` | `TIMESTAMPTZ(6)` | NOT NULL, default `now()` | Registration time. |
| `updated_at` | `TIMESTAMPTZ(6)` | NOT NULL | Last profile change. |
| `failed_login_attempts` | `SMALLINT` | NOT NULL, default `0`, CHECK `users_failed_login_attempts_chk` (0–1000) | v0.3. Failed sign-ins in the current 15-minute window (NFR-S5). |
| `last_failed_login_at` | `TIMESTAMPTZ(6)` | NULL | v0.3. Time of the last failed sign-in; starts a new window when older than 15 minutes. |
| `locked_until` | `TIMESTAMPTZ(6)` | NULL | v0.3. Set to now + 15 min on the fifth failure; sign-in returns `423` until then. |

### 3.2 `subjects`

Lookup table of school subjects.

| Column | SQL type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `SERIAL` (`INTEGER`) | PK | Surrogate identifier. |
| `code` | `VARCHAR(20)` | NOT NULL, UNIQUE, CHECK `^[A-Z0-9_]{2,20}$` | Stable machine code, e.g. `MATH`. |
| `name` | `VARCHAR(80)` | NOT NULL, UNIQUE | Display name, e.g. `Mathematics`. |

Since v0.3 the API also stores subjects a teacher types under "Other". They get a generated
code `CUSTOM_` + 8 hex characters, are reused when the same name (case-insensitive) is typed
again, and are not listed by `GET /api/subjects`, which returns only curriculum subjects.

### 3.3 `teacher_subjects` (junction, N:M `users` ↔ `subjects`)

| Column | SQL type | Constraints | Description |
| --- | --- | --- | --- |
| `user_id` | `UUID` | PK (part 1), FK → `users.id` ON DELETE CASCADE | The teacher. |
| `subject_id` | `INTEGER` | PK (part 2), FK → `subjects.id` ON DELETE RESTRICT | The taught subject. |
| `assigned_at` | `TIMESTAMPTZ(6)` | NOT NULL, default `now()` | When the subject was added to the profile. |

Since v0.3 the API refreshes `assigned_at` whenever a teacher picks or generates with a
subject; the link with the latest `assigned_at` is the subject the planner preselects.

### 3.4 `class_groups`

A class that a teacher works with in one academic year, e.g. *7A, 2026-2027*.

| Column | SQL type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | Surrogate identifier. |
| `teacher_id` | `UUID` | NOT NULL, FK → `users.id` ON DELETE CASCADE | Owning teacher. |
| `name` | `VARCHAR(10)` | NOT NULL | Class label, e.g. `7A`. |
| `grade_level` | `SMALLINT` | NOT NULL, CHECK `BETWEEN 0 AND 12` | School grade (0 = pre-school class). |
| `academic_year` | `VARCHAR(9)` | NOT NULL, CHECK `YYYY-YYYY` with consecutive years | e.g. `2026-2027`. |
| `student_count` | `SMALLINT` | NOT NULL, default `0`, CHECK `BETWEEN 0 AND 60` | Used to size printed materials. |
| `created_at` | `TIMESTAMPTZ(6)` | NOT NULL, default `now()` | Creation time. |
| | | UNIQUE (`teacher_id`, `name`, `academic_year`) | One "7A" per teacher per year. |

### 3.5 `learning_objectives`

Curriculum learning objectives (оқу мақсаттары) that lesson plans target.

| Column | SQL type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | Surrogate identifier. |
| `subject_id` | `INTEGER` | NOT NULL, FK → `subjects.id` ON DELETE RESTRICT | Owning subject. |
| `code` | `VARCHAR(20)` | NOT NULL | Curriculum code, e.g. `5.1.2.1`. |
| `grade_level` | `SMALLINT` | NOT NULL, CHECK `BETWEEN 0 AND 12` | Grade the objective belongs to. |
| `description` | `TEXT` | NOT NULL | Objective wording. |
| | | UNIQUE (`subject_id`, `code`) | Codes repeat across subjects, so they are unique only within a subject. |

### 3.6 `lesson_plans`

A short-term lesson plan (ҚМЖ), produced by the lesson-plan generator.

| Column | SQL type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | Surrogate identifier. |
| `author_id` | `UUID` | NOT NULL, FK → `users.id` ON DELETE RESTRICT | Teacher who created the plan. |
| `subject_id` | `INTEGER` | NOT NULL, FK → `subjects.id` ON DELETE RESTRICT | Subject of the plan. |
| `topic` | `VARCHAR(80)` | NOT NULL, CHECK `btrim(topic) <> ''` | Lesson topic. The 80-char limit matches the frontend rule FR-03. |
| `grade_level` | `SMALLINT` | NOT NULL, CHECK `BETWEEN 0 AND 12` | Grade the plan is written for. |
| `duration_minutes` | `SMALLINT` | NOT NULL, default `45`, CHECK `BETWEEN 10 AND 180` | Planned lesson length. |
| `lesson_goal` | `TEXT` | NULL | "Сабақтың мақсаты" row of the ҚМЖ header, in the generation language. NULL for plans saved before 2026-12-08. |
| `homework` | `TEXT` | NULL | "Үй тапсырмасы" row of the ҚМЖ. NULL for plans saved before 2026-12-08. |
| `curriculum_objectives` | `VARCHAR(300)` | NULL, CHECK `lesson_plans_curriculum_objectives_not_blank_chk` (`IS NULL OR btrim(...) <> ''`) | "Оқу бағдарламасына сәйкес оқыту мақсаттары" generated from the ҚМЖ template (subject, grade, topic) when the plan is created; never typed by the teacher. NULL only for plans saved before 2026-12-08. |
| `status` | `VARCHAR(12)` | NOT NULL, default `'DRAFT'`, CHECK `IN ('DRAFT','PUBLISHED','ARCHIVED')` | Lifecycle state. |
| `created_at` | `TIMESTAMPTZ(6)` | NOT NULL, default `now()` | Creation time (dashboard sort key). |
| `updated_at` | `TIMESTAMPTZ(6)` | NOT NULL | Last edit. |

### 3.7 `lesson_plan_objectives` (junction, N:M `lesson_plans` ↔ `learning_objectives`)

| Column | SQL type | Constraints | Description |
| --- | --- | --- | --- |
| `lesson_plan_id` | `UUID` | PK (part 1), FK → `lesson_plans.id` ON DELETE CASCADE | The plan. |
| `objective_id` | `UUID` | PK (part 2), FK → `learning_objectives.id` ON DELETE RESTRICT | Targeted objective. |

### 3.8 `lesson_plan_modules`

Ordered stages of a lesson plan. Each row is one row of the ҚМЖ "Сабақтың барысы" table:
stage and time, teacher actions, student actions, assessment and resources.

| Column | SQL type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | Surrogate identifier. |
| `lesson_plan_id` | `UUID` | NOT NULL, FK → `lesson_plans.id` ON DELETE CASCADE | Parent plan. |
| `position` | `SMALLINT` | NOT NULL, CHECK `>= 1` | Order inside the plan. |
| `title` | `VARCHAR(120)` | NOT NULL | Stage title. |
| `phase` | `VARCHAR(6)` | NULL, CHECK `IN ('START','MIDDLE','END')` (`lesson_plan_modules_phase_chk`) | Lesson part: beginning, middle or end. NULL for older plans. |
| `thinking_level` | `VARCHAR(30)` | NULL | Bloom level of the stage (e.g. Білу, Түсіну, Қолдану). |
| `objectives` | `TEXT` | NULL | Learning objective text for this generated stage. |
| `activity` | `TEXT` | NOT NULL | Teacher actions in this stage. |
| `student_activity` | `TEXT` | NULL | Student actions. |
| `assessment` | `TEXT` | NULL | Assessment method, descriptors and points. |
| `resources` | `TEXT` | NULL | Materials used in the stage. |
| `duration_minutes` | `SMALLINT` | NOT NULL, CHECK `BETWEEN 1 AND 180` | Stage length. |
| | | UNIQUE (`lesson_plan_id`, `position`) | No two stages share a slot. |

### 3.9 `class_lessons` (junction with payload, N:M `lesson_plans` ↔ `class_groups`)

A dated delivery of a plan to a class. This replaces the v0.1 `tblDate` table.

| Column | SQL type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | PK | Surrogate identifier. Notes and future attendance can refer to it. |
| `lesson_plan_id` | `UUID` | NOT NULL, FK → `lesson_plans.id` ON DELETE RESTRICT | Plan being taught. |
| `class_group_id` | `UUID` | NOT NULL, FK → `class_groups.id` ON DELETE CASCADE | Class receiving the lesson. |
| `scheduled_on` | `DATE` | NOT NULL | Lesson date. |
| `notes` | `TEXT` | NULL | Teacher's notes for this delivery. |
| `created_at` | `TIMESTAMPTZ(6)` | NOT NULL, default `now()` | Creation time. |
| | | UNIQUE (`class_group_id`, `scheduled_on`, `lesson_plan_id`) | The same plan cannot be booked twice for one class on one day. |

### 3.10 `refresh_tokens` (v0.3)

One row per issued refresh token (FR-08, FR-09, NFR-S2). Only a hash of the token is stored.

| Column | SQL type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `UUID` | PK, default `gen_random_uuid()` | Surrogate identifier. |
| `user_id` | `UUID` | NOT NULL, FK → `users.id` ON DELETE CASCADE, B-Tree index | Token owner. |
| `token_hash` | `CHAR(64)` | NOT NULL, UNIQUE, CHECK `refresh_tokens_token_hash_format_chk` (64 lowercase hex) | SHA-256 of the random token sent in the HttpOnly cookie. |
| `expires_at` | `TIMESTAMPTZ(6)` | NOT NULL, CHECK `refresh_tokens_expiry_after_creation_chk` (`> created_at`) | Issue time + 7 days. |
| `revoked_at` | `TIMESTAMPTZ(6)` | NULL | Set on rotation, logout or reuse detection. |
| `replaced_by_id` | `UUID` | NULL | The token issued when this one was rotated (audit trail; not a FK). |
| `created_at` | `TIMESTAMPTZ(6)` | NOT NULL, default `now()` | Issue time. |

### 3.11 `password_reset_tokens` (removed)

This table held one hashed, 30-minute reset link per request for password reset (FR-23, FR-24).
It was created by `20261130000000_password_reset` and dropped by
`20261208130000_drop_password_reset_tokens` when the feature was removed from the
implementation. FR-23 and FR-24 are Planned again; implementing them needs a new migration.

---

## 4. Relationships, Cardinality and Referential Integrity

### 4.1 Relationship catalogue

All foreign keys use `ON UPDATE CASCADE` (the Prisma default). Primary keys are immutable
surrogates, so this rule has no practical effect. The `ON DELETE` column is the one that
matters.

| # | Parent (1 side) | Child (N side) | Cardinality | FK column | ON DELETE | Rule in plain words |
| --- | --- | --- | --- | --- | --- | --- |
| R1 | `users` | `teacher_subjects` | 1 : 0..N | `user_id` | CASCADE | A teacher's subject list belongs to the teacher. |
| R2 | `subjects` | `teacher_subjects` | 1 : 0..N | `subject_id` | RESTRICT | A subject someone teaches cannot be deleted. |
| R3 | `users` | `class_groups` | 1 : 0..N | `teacher_id` | CASCADE | Classes are private to their teacher. |
| R4 | `subjects` | `learning_objectives` | 1 : 0..N | `subject_id` | RESTRICT | Curriculum reference data is protected. |
| R5 | `users` | `lesson_plans` | 1 : 0..N | `author_id` | RESTRICT | Authored plans block account deletion. |
| R6 | `subjects` | `lesson_plans` | 1 : 0..N | `subject_id` | RESTRICT | A subject in use cannot be deleted. |
| R7 | `lesson_plans` | `lesson_plan_objectives` | 1 : 0..N | `lesson_plan_id` | CASCADE | Links disappear with the plan. |
| R8 | `learning_objectives` | `lesson_plan_objectives` | 1 : 0..N | `objective_id` | RESTRICT | A targeted objective cannot be deleted. |
| R9 | `lesson_plans` | `lesson_plan_modules` | 1 : 1..N | `lesson_plan_id` | CASCADE | Stages are part of the plan (composition). |
| R10 | `lesson_plans` | `class_lessons` | 1 : 0..N | `lesson_plan_id` | RESTRICT | A plan that has been taught is history. Archive it instead. |
| R11 | `class_groups` | `class_lessons` | 1 : 0..N | `class_group_id` | CASCADE | Removing a class removes its timetable. |
| R19 | `users` | `refresh_tokens` | 1 : 0..N | `user_id` | CASCADE | Sessions belong to the user (v0.3). |

### 4.2 Many-to-many relationships and their junction entities

| N:M relationship | Junction table | Primary key | Extra attributes |
| --- | --- | --- | --- |
| Teacher teaches Subject | `teacher_subjects` | (`user_id`, `subject_id`) | `assigned_at` |
| Lesson plan targets Learning objective | `lesson_plan_objectives` | (`lesson_plan_id`, `objective_id`) | none |
| Lesson plan is taught to Class group (on a date) | `class_lessons` | surrogate `id` + UNIQUE (`class_group_id`, `scheduled_on`, `lesson_plan_id`) | `scheduled_on`, `notes` |

`class_lessons` uses a surrogate key because the same plan can be taught to the same class on
several dates. Later features, such as attendance and a lesson reflection log, will need to
reference a single delivery with one column.

### 4.3 Business rules enforced by the application layer

Some minimum cardinalities and cross-table rules cannot be expressed with a declarative
`FOREIGN KEY` or `CHECK` constraint. The service layer enforces these inside the same
transaction that writes the rows:

1. A `PUBLISHED` lesson plan has at least one module (R9 is `1..N`). The generator inserts the
   plan and its modules in one transaction.
2. Objectives linked to a plan must belong to the plan's `subject_id`.
3. Scheduling a plan for a class whose `grade_level` differs from the plan's `grade_level` shows
   a warning but is allowed, because teachers adapt plans across grades.
4. Users with authored content are deactivated (`is_active = false`) rather than deleted (see 5.3).

---

## 5. Architectural Justification

### 5.1 Domain query alignment

Teachers write a lesson plan once and then read it many times: they open it in class, reuse it
and reuse it for another class. The schema is tuned for those reads, while
keeping the generator's write path to a single short transaction.

| Workload | Type / frequency | How the structure serves it |
| --- | --- | --- |
| **W1. List a teacher's plans** | Read, every login | `lesson_plans` holds only plan-level columns, so a list page reads narrow rows. The composite B-Tree (`author_id`, `created_at DESC`) returns one teacher's plans newest first without a sort step (verified with `EXPLAIN`, see 6.2). The current API does not paginate yet. |
| **W2. Generate and save a plan** | Write, the core feature | One transaction inserts 1 row into `lesson_plans` (with lesson goal and homework) and 7 rows into `lesson_plan_modules`, including generated objective, student-action, assessment and resource text. Narrow child tables keep the insert cheap. `UNIQUE (lesson_plan_id, position)` rejects duplicate stage slots if the generator retries. Curriculum links in `lesson_plan_objectives` remain a separate planned feature. |
| **W3. Open a plan in class / render cards** | Read, very frequent | Fetching a plan by its PK, then `SELECT … FROM lesson_plan_modules WHERE lesson_plan_id = $1 ORDER BY position` uses the unique index (`lesson_plan_id`, `position`). The index already returns rows in order. |
| **W4. Class timetable for a week** | Read, daily | `WHERE class_group_id = $1 AND scheduled_on BETWEEN $2 AND $3` is a range scan on the leading two columns of the `class_lessons` unique index. |
| **W5. Objective picker in the generator form** | Read, every generation | `learning_objectives (subject_id, grade_level)` index matches the form's two filters exactly. |
| **W6. Curriculum coverage analytics** ("Which objectives has 7A covered this term?") | Read, weekly reports | `class_lessons` → `lesson_plan_objectives` → `learning_objectives`. Every join edge is indexed. The analysis is only possible because objectives are rows, not free text inside the plan. |

### 5.2 Third Normal Form (3NF) validation

#### Starting point: the v0.1 design

The first prototype ([`docs/legacy/erd-v0.1.jpg`](./legacy/erd-v0.1.jpg)) had three tables:

```
tblUser (UserID PK, FName, LName, Subject)
tblDate (UserID PK/FK, Year, Month, Day)
tblClass(UserID PK/FK, ClassID, ClassName)
```

It had four defects:

| Defect | Normal form violated | Normalization step taken |
| --- | --- | --- |
| `tblClass` is keyed by `UserID`, but `ClassName` is determined by `ClassID`: `UserID → ClassID → ClassName` is a **transitive dependency**. A teacher could also have only one class. | 3NF | Classes became an entity of their own, `class_groups (id PK, teacher_id FK, name, grade_level, academic_year)`. Every non-key attribute now depends only on `class_groups.id`. |
| `tblUser.Subject` is a single text value. A teacher with two subjects needs either duplicated user rows (update anomaly) or a comma list (repeating group). | 1NF / 3NF | Subjects were extracted to `subjects`. The relationship was resolved with the junction `teacher_subjects (user_id, subject_id)`. |
| `tblDate (Year, Month, Day)` is keyed by `UserID`, so a date describes a *teacher*, which is meaningless, and only one date per teacher is possible. The three integer columns also allow invalid dates such as 31 February. | Wrong dependency / domain integrity | The date belongs to the *delivery of a lesson*. It became `class_lessons.scheduled_on DATE` on the dated junction between `lesson_plans` and `class_groups`. |
| No foreign keys were declared in the diagram, and the relationship ends had no cardinality. | Referential integrity | All 12 relationships now have explicit FKs, `ON DELETE` rules and Crow's Foot cardinalities. |

#### Eliminating partial dependencies (2NF)

2NF is only at risk in tables with a composite key: the two junctions with a composite PK and
the unique keys of child tables.

- In `teacher_subjects (user_id, subject_id)`, a subject's `name` depends only on `subject_id`,
  and a teacher's `email` depends only on `user_id`. Storing either column in the junction would
  create a **partial dependency**. Both stay in their parent tables, and the junction holds only
  the fact that depends on the whole key (`assigned_at`).
- In `lesson_plan_objectives (lesson_plan_id, objective_id)`, the objective's `code` and
  `description` depend only on `objective_id`, so they stay in `learning_objectives`.
- In `class_lessons`, the topic would depend only on `lesson_plan_id` and the class name only
  on `class_group_id`. Neither is copied into the junction.

#### Eliminating transitive dependencies (3NF)

- `lesson_plan_modules` has **no** `subject_id` or `topic`. They would depend on
  `lesson_plan_id`, which is not a key of the module table
  (`module.id → lesson_plan_id → subject_id`).
- **Two independent facts, not redundancy:** `lesson_plans.grade_level` is the grade a plan is
  *written for*, and `class_groups.grade_level` is the grade a class *is in*. A plan can exist
  without being scheduled, and it can be taught to several classes. Neither value is derivable
  from the other, so both are legitimate attributes of their own entity.

#### Per-table check

| Table | Key(s) | Non-trivial FDs | 3NF? |
| --- | --- | --- | --- |
| `users` | `id`, `email` | `id → all`, `email → all` (both candidate keys) | ✓ |
| `subjects` | `id`, `code`, `name` | candidate keys only | ✓ |
| `teacher_subjects` | (`user_id`, `subject_id`) | key → `assigned_at` | ✓ |
| `refresh_tokens` (v0.3) | `id`, `token_hash` | `id → all`, `token_hash → all` (both candidate keys) | ✓ |
| `class_groups` | `id`, (`teacher_id`, `name`, `academic_year`) | key → `grade_level`, `student_count`, `created_at` | ✓ |
| `learning_objectives` | `id`, (`subject_id`, `code`) | key → `grade_level`, `description` | ✓ |
| `lesson_plans` | `id` | `id → author_id, subject_id, topic, grade_level, …` | ✓ |
| `lesson_plan_objectives` | (`lesson_plan_id`, `objective_id`) | none besides the key | ✓ |
| `lesson_plan_modules` | `id`, (`lesson_plan_id`, `position`) | key → `title`, `phase`, `thinking_level`, `objectives`, `activity`, `student_activity`, `assessment`, `resources`, `duration_minutes` | ✓ |
| `class_lessons` | `id`, (`class_group_id`, `scheduled_on`, `lesson_plan_id`) | key → `notes`, `created_at` | ✓ |

### 5.3 Referential integrity and cascade rules

We grouped the `ON DELETE` decisions by the kind of relationship, so the same reasoning gives the
same rule everywhere.

**1. Composition: `ON DELETE CASCADE`.** A child row that has no meaning without its parent is
deleted with it:

- `lesson_plan_modules`, `lesson_plan_objectives` → deleting a plan removes its stages and
  objective links.
- `class_groups`, `teacher_subjects` → a teacher's private class list and subject list.
- `class_lessons.class_group_id` → if a teacher deletes a class created by mistake, its
  timetable entries go with it. Classes from past years are kept, not deleted, because
  `academic_year` already separates them.

Without cascades the application would need several ordered `DELETE` statements per action. If
any one of them were forgotten, orphan rows would remain.

**2. Authored and historical content: `ON DELETE RESTRICT`.**

- `lesson_plans.author_id` → users. Teachers
  share plans with colleagues and reuse them across years. Deleting an account must never
  silently destroy that work. The database refuses the delete, and the application deactivates
  the account (`is_active = false`). Plans keep a valid author. This is the
  "deleting a User preserves historical content" rule.
- `class_lessons.lesson_plan_id` → a plan that has been **taught** is part of the class record,
  so it cannot be deleted. The teacher sets `status = 'ARCHIVED'` instead. Untaught drafts can
  still be deleted freely.
- `subjects` and `learning_objectives` are curriculum reference data. A subject or objective that
  any plan, objective link or teacher uses cannot be removed by accident.

**3. Optional association: `ON DELETE SET NULL`.** Since v0.5 no relationship uses it. It
was used by the optional links from quizzes and flashcard decks to their source plan, which were
dropped with those tables.

Every rule above was exercised against PostgreSQL. The results are in 6.2.

### 5.4 Indexing and performance strategy

PostgreSQL automatically creates B-Tree indexes for `PRIMARY KEY` and `UNIQUE` constraints, but
**not for foreign-key columns**. An unindexed FK causes two problems:

1. Joins and "children of X" lookups scan the child table.
2. Every `DELETE`/`UPDATE` on the parent scans the child table to check RESTRICT/CASCADE.

Every FK in this schema is therefore covered by a B-Tree index, either a dedicated one or the
**leading column** of a composite PK/UNIQUE index. We avoided duplicate indexes on purpose.

| Index (B-Tree) | Columns | Covers FK | Query it serves |
| --- | --- | --- | --- |
| `lesson_plans_author_id_created_at_idx` | (`author_id`, `created_at DESC`) | `author_id` | W1 dashboard: newest plans for one teacher, `ORDER BY created_at DESC LIMIT 20`, no sort node. |
| `lesson_plans_subject_id_grade_level_idx` | (`subject_id`, `grade_level`) | `subject_id` | Browse/share plans by subject and grade, and the RESTRICT check on `subjects`. |
| `lesson_plan_modules_lesson_plan_id_position_key` (unique) | (`lesson_plan_id`, `position`) | `lesson_plan_id` | W3 ordered card rendering, and the CASCADE on plan delete. |
| `lesson_plan_objectives_pkey` | (`lesson_plan_id`, `objective_id`) | `lesson_plan_id` | Objectives of one plan. |
| `lesson_plan_objectives_objective_id_idx` | (`objective_id`) | `objective_id` | W6 analytics ("plans that cover objective X") and the RESTRICT check. |
| `class_lessons_class_group_id_scheduled_on_lesson_plan_id_key` (unique) | (`class_group_id`, `scheduled_on`, `lesson_plan_id`) | `class_group_id` | W4 weekly timetable range scan, and duplicate-booking prevention. |
| `class_lessons_lesson_plan_id_idx` | (`lesson_plan_id`) | `lesson_plan_id` | "Where has this plan been taught?", which makes the RESTRICT check on plan delete instant. |
| `class_groups_teacher_id_name_academic_year_key` (unique) | (`teacher_id`, `name`, `academic_year`) | `teacher_id` | A teacher's class list. |
| `teacher_subjects_pkey` | (`user_id`, `subject_id`) | `user_id` | A teacher's subjects. |
| `teacher_subjects_subject_id_idx` | (`subject_id`) | `subject_id` | "Teachers of subject X" (admin) and the RESTRICT check. |
| `learning_objectives_subject_id_code_key` (unique) | (`subject_id`, `code`) | `subject_id` | Lookup by curriculum code when importing objectives. |
| `learning_objectives_subject_id_grade_level_idx` | (`subject_id`, `grade_level`) | `subject_id` | W5 objective picker. |
| `users_email_key`, `subjects_code_key`, `subjects_name_key` (unique) | single column | n/a | Login lookup, and reference-data lookups. |
| `refresh_tokens_user_id_idx` (v0.3) | (`user_id`) | `user_id` | Revoking all sessions of a user (reuse detection) and the CASCADE on user delete. |
| `refresh_tokens_token_hash_key` (unique, v0.3) | single column | n/a | Looking up a presented token by its hash. |

**Deliberately not indexed:**

- `lesson_plans.status`: it has only three values, so the planner would not use an index. Status
  is always filtered together with `author_id`, which W1's index already narrows.
- `users.is_active`: it is low-cardinality and only used in admin screens.
- Text columns (`topic`): full-text search is a future feature. When it arrives it
  will use a GIN index, not a B-Tree.

**Write cost.** Saving a generated plan (W2) maintains 3 indexes on `lesson_plans` and 2 on
each child table. That costs microseconds per row at our volume (tens of plans per teacher per
term). In exchange, every read path above is index-driven.

### 5.5 SQL vs NoSQL for Teacher Assistant

| Concern | Relational (PostgreSQL), chosen | Document store (e.g. MongoDB) |
| --- | --- | --- |
| Shape of a lesson plan | Plan + modules are two tables. W3 needs one extra indexed query. | A natural single document with embedded modules. |
| Shared reference data (subjects, curriculum objectives) | Stored once and referenced by FK. Fixing a typo in an objective fixes it everywhere. | Usually embedded/copied into each plan, so copies drift apart. |
| Coverage analytics (W6) | Plain joins across `class_lessons → lesson_plan_objectives → learning_objectives`. | Needs `$lookup` pipelines or pre-computed copies. |
| Integrity rules (5.3) | Declarative RESTRICT/CASCADE/SET NULL and CHECK, guaranteed by the database. | Must be re-implemented in application code. |
| Generator write (W2) | One ACID transaction across three tables. | One document write (simpler), but references to objectives are unchecked. |
| Schema evolution | Explicit Prisma migrations. Reviewed in Git. | Flexible but implicit. |

Our data is highly relational: teachers, subjects, objectives, plans and classes all
reference each other. The planned analytics run across those references, and the integrity
rules matter to teachers, because a lost plan means lost work. A relational database is the
better fit. The one advantage of a document store, flexible AI-generated content, can be added
later without leaving PostgreSQL: a `JSONB` column on `lesson_plans` could hold the raw
generator output next to the normalized modules.

---

## 6. Implementation and Verification

### 6.1 How to run

See [README.md](../README.md#database-setup). In short:

```sh
cp .env.example .env        # set DATABASE_URL to a PostgreSQL 16 database
npm install
npm run db:validate         # prisma validate
npm run db:migrate          # prisma migrate deploy (tables, indexes, FKs, CHECKs)
npm run db:seed             # loads prisma/seed.sql
```

### 6.2 Verification performed (2026-11-06)

- `prisma validate`: the schema is valid. `prisma migrate diff --from-empty` generated the
  table/index/FK part of the migration. The CHECK block was appended by hand.
- The migration and seed were executed against an in-process PostgreSQL engine (PGlite). The
  seed loads 10 teachers, 10 subjects, 11 teacher-subject links, 10 classes, 11 objectives,
  10 plans, 30 modules, 10 class lessons, 2 quizzes, 3 questions, 7 options, 2 decks and
  5 flashcards (the quiz and flashcard rows were removed from the seed in v0.5). Running the seed
  a second time changes nothing.
- Constraint tests, all of which behaved as documented:
  - a blank `topic`, an invalid `status`, the academic year `2026-2028` and a malformed email
    are rejected by their CHECK constraints;
  - a duplicate module position and a duplicate objective code within a subject are rejected
    by UNIQUE constraints;
  - deleting a user with plans, a subject in use, or a plan that has been taught is rejected
    (RESTRICT);
  - deleting a quiz removes its questions and options (two-level CASCADE);
  - deleting an untaught draft plan removes its modules and objective links (CASCADE) and sets
    `quizzes.lesson_plan_id` to `NULL` (SET NULL);
  - deleting a class group removes its class lessons (CASCADE).
- `EXPLAIN` of the W1 author-scoped query was checked against the initial sample database;
  planner choices depend on table size, and the current API does not add a `LIMIT`.

### 6.2.1 Verification of the v0.3 migration (2026-11-26)

- `prisma migrate diff` between the v0.2.0 and v0.3 schemas generated the table/index/FK part
  of `20261126000000_auth_sessions`; the CHECK block was appended by hand.
- Both migrations and the seed were applied with `npm run db:migrate` and `npm run db:seed` to
  PostgreSQL 19 (Postgres.app). The database has 15 tables; the three new CHECK constraints
  exist.
- API integration checks (43, all passing) exercised the new columns and table: bcrypt
  `$2b$12$` hashes, the fifth failure setting `locked_until` and the sixth attempt returning
  `423`, the counter resetting after the lock, refresh-token rotation and reuse detection
  (`revoked_at`, `replaced_by_id`), logout revocation, and a 7-day-old token returning `401`.

### 6.2.2 Verification of the password reset migration (2026-11-30)

- `prisma migrate diff` from the live v0.3 database to the updated schema generated the
  table/index/FK part of `20261130000000_password_reset`; the three CHECK constraints were
  appended by hand. `npm run db:migrate` applied it to PostgreSQL 19 (16 tables).
- API checks: `202` for registered, unknown and repeated (< 60 s, no second email) requests;
  `400` for a bad email, a password mismatch, an unknown token, a used token and an expired
  token; `204` for a valid link, after which the old password returns `401`, the new one `200`,
  and the earlier refresh cookie `401`.

Password reset was later removed; see 6.2.5.

### 6.2.3 Lesson-module objective migration (2026-12-08)

- Migration `20261208000000_lesson_module_objectives` adds the non-null `objectives` text column
  to `lesson_plan_modules`. It uses a temporary empty-string default so existing rows remain
  valid, then removes that default for new writes.
- `npm run db:validate` and `npm run db:generate` pass against the updated Prisma schema. Applying
  the migration to a configured PostgreSQL database requires `npm run db:migrate`.

### 6.2.4 ҚМЖ layout migration (2026-12-08)

- Migration `20261208120000_lesson_plan_template_columns` adds nullable `lesson_goal` and
  `homework` to `lesson_plans`, and `phase`, `thinking_level`, `student_activity`, `assessment`
  and `resources` to `lesson_plan_modules`, plus `lesson_plan_modules_phase_chk`. All columns are
  nullable so plans saved earlier stay valid and render without the new columns.
- Applied with `npm run db:migrate` to the local PostgreSQL database; `npm run db:validate`
  passes. A generated plan was saved and reopened through the API with all new columns filled.

### 6.2.5 Password reset removal (2026-12-08)

- Migration `20261208130000_drop_password_reset_tokens` drops `password_reset_tokens` with its
  index, foreign key and CHECK constraints. Applied with `npm run db:migrate`; afterwards
  `prisma migrate diff` from the database to `prisma/schema.prisma` reports no difference.

### 6.2.6 Curriculum subjects as reference data (2026-12-08)

- Migration `20261208140000_curriculum_subjects` inserts the ten curriculum subjects with
  `ON CONFLICT ("code") DO NOTHING`, so production databases (where the seed is not run) offer
  them too. Checked on a fresh scratch database: after `npm run db:migrate` the subjects have ids
  1 to 10, and running `prisma/seed.sql` afterwards succeeds without changes to them. On an existing
  database the migration changes nothing.

### 6.2.7 Curriculum objectives on lesson plans (2026-12-08)

- Migration `20261208150000_lesson_plan_curriculum_objectives` adds `curriculum_objectives
  VARCHAR(300)` and `lesson_plans_curriculum_objectives_not_blank_chk` to `lesson_plans`. Applied
  with `npm run db:migrate`; `prisma migrate diff` reports no difference afterwards.
- The value is written by `POST /api/lesson-plans/generate` from `buildLessonPlan()` in
  `shared/lessonTemplates.js`; the planner form has no field for it.

### 6.2.8 Removal of quiz and flashcard tables (2026-12-09, v0.5)

- Migration `20261209000000_remove_quizzes_flashcards` drops `question_options`,
  `quiz_questions`, `quizzes`, `flashcards` and `flashcard_decks`, children before parents.
  Their indexes, foreign keys and CHECK constraints are dropped with the tables.
- Upgrade path: all earlier migrations and the old seed (with quiz and flashcard rows) were
  applied to an empty PostgreSQL 16 database, then the new migration. It applied without errors
  and left 10 tables.
- Fresh install: all migrations and the updated `prisma/seed.sql` applied without errors.
- `prisma migrate diff` from the migrations to `prisma/schema.prisma` reports no difference, and
  `npm run db:validate` passes.

### 6.3 Known limitations

- The API reads and writes `users`, `refresh_tokens`, `subjects` and
  `teacher_subjects`, and saves generated lesson plans and their modules in `lesson_plans` and
  `lesson_plan_modules`. The plan list, detail and delete API endpoints are scoped to the author.
- Business rules 1–3 in 4.3 concern plans and objectives and are not implemented yet.
  For rule 4, the API refuses sign-in, token refresh and authenticated requests when
  `is_active = false`; there is no deactivation endpoint yet.
- Password reset (FR-23, FR-24) is not implemented; there is no table for reset links.
- The seed's `password_hash` values are placeholders and cannot be used to sign in.
- Presentations, worksheets, quizzes, flashcards and student accounts are out of the project
  scope and are not modelled (see Section 1).
