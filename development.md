# Development Guide

## 1. Local Setup

The frontend uses React and Vite. The API is a Node.js server (Node.js 22.9 or newer for `--env-file-if-exists`; tested with Node.js 26) that talks to PostgreSQL through Prisma.

1. Start PostgreSQL 16 or newer. On macOS, [Postgres.app](https://postgresapp.com/) works without configuration (tested with PostgreSQL 19); on first connection, allow the terminal in the Postgres.app permission dialog. Docker also works (see `README.md`).
2. Create the database, for example `createdb teacher_assistant` (Postgres.app puts `createdb` in `/Applications/Postgres.app/Contents/Versions/latest/bin`).
3. Copy `.env.example` to `.env`, set `DATABASE_URL` (with Postgres.app: `postgresql://<your macOS user>@localhost:5432/teacher_assistant?schema=public`) and set `JWT_SECRET` to at least 32 random characters. For the AI assistant, also set `ANTHROPIC_API_KEY` (a Claude API key from the Claude Console); without it the rest of the app works and the assistant reports that it is not set up.
4. Install dependencies, apply migrations and seed data, then start both servers:

```sh
npm install
npm run db:generate   # Prisma client (also needed after every schema change)
npm run db:migrate    # applies prisma/migrations, including auth and the ҚМЖ lesson-plan columns
npm run db:seed       # optional fictional sample data
npm run dev:api       # terminal 1: API on http://127.0.0.1:3001 (reads .env)
npm run dev           # terminal 2: frontend on http://localhost:5173
```

Open the local URL printed by Vite. Vite forwards `/api/*` requests to the API server (see `vite.config.js`). Set `API_PORT` to move the API, and `COOKIE_SECURE=true` when serving over HTTPS. Create a production build with `npm run build`, or serve the build locally with `npm run preview`. The seed users have placeholder password hashes, so create a new account to sign in.

## 2. Development Principles

- Use React components for interface structure and state, CSS for presentation, and HTML for the mount document.
- Prefer native HTML semantics over custom interaction patterns.
- Validate user input before modifying application state.
- Keep state changes in small, named functions.
- Render the generated lesson plan from React state rather than manually patching the DOM.
- Preserve keyboard access, visible focus, and live feedback with every UI change.
- Use ASCII by default and keep comments limited to non-obvious state or DOM interactions.

## 3. Implementation Map

### `vite.config.js`

Sets `frontend/` as the Vite root and proxies `/api/*` to the local API server. The key is `/api/` with a trailing slash so frontend files such as `/apiClient.js` are not proxied.

### `shared/validation.js`

Grade list, custom-subject rules, subject input (`{ id }` or `{ name }`), lesson-plan UUIDs, and registration/sign-in/lesson-request validation used by both the frontend and the server. Validators return error codes, not text. Passwords are limited to 72 bytes because bcrypt ignores the rest.

### `shared/lessonTemplates.js`

Supported languages (`kk`, `ru`, `en`), translated names for the seed subjects keyed by `subjects.code`, and the ҚМЖ templates used to build a plan: the lesson goal, homework, and seven stages (phase, Bloom level, goal, teacher and student actions, assessment, resources). `buildLessonPlan` returns the whole plan; `buildLessonModules` returns only the stages.

### `server/` (API, split along the CRC cards)

| File | Role |
| --- | --- |
| `index.js` | API gateway: routes, `requireUser` (AuthMiddleware: Bearer JWT → active user), the auth rate limit, and error responses `{ error, fieldErrors }` with codes. |
| `authService.js` | AuthService: register (bcrypt cost 12), login with lockout (5 failures in 15 min → `423` for 15 min), `403` for inactive users, refresh, logout. |
| `tokenService.js` | TokenService: HS256 access JWT (15 min) signed with `JWT_SECRET`; refresh tokens (7 days) stored as SHA-256 hashes in `refresh_tokens`, rotated on every use; reusing a rotated token revokes all of the user's tokens. |
| `lessonPlanService.js` | Creates saved plans and ordered modules, lists and reads plans for their author, replaces a draft's texts and stages (`updateLessonPlanContent`, one nested write), and deletes eligible drafts. |
| `assistantService.js` | AssistantService: sends a saved plan and the teacher's instruction to Claude (`claude-opus-5-5` through `@anthropic-ai/sdk`, JSON-schema output, server-side refusal fallback) and validates the returned plan with `validateLessonPlanContent` before it is saved. Needs `ANTHROPIC_API_KEY`; without it the route answers `503 assistantUnavailable`. |
| `subjectService.js` | Curriculum subject list, custom subjects (`CUSTOM_` codes), and the teacher's current subject (latest `teacher_subjects.assigned_at`). |
| `rateLimiter.js` | In-memory fixed window: 100 requests per minute per client address on `/api/auth/*` (`429`). |
| `http.js`, `prisma.js` | JSON/cookie helpers and the shared Prisma client. |

#### API routes

| Method and path | Success | Authentication and behavior |
| --- | --- | --- |
| `POST /api/auth/register` | `201` | Public; creates a teacher account and session. |
| `POST /api/auth/login` | `200` | Public; signs in and starts a session. |
| `POST /api/auth/refresh` | `200` | Uses the HttpOnly refresh-token cookie. |
| `POST /api/auth/logout` | `204` | Revokes the refresh-token cookie session. |
| `GET /api/me` | `200` | Bearer access token; returns the current teacher. |
| `GET /api/subjects` | `200` | Bearer access token; lists curriculum subjects. |
| `PUT /api/me/subject` | `200` | Bearer access token; saves the teacher's selected subject. |
| `POST /api/lesson-plans/generate` | `200` | Bearer access token; generates and saves a `DRAFT` plan and its modules. |
| `GET /api/lesson-plans` | `200` | Bearer access token; lists the teacher's plans newest first. |
| `GET /api/lesson-plans/:id` | `200` | Bearer access token; reads only the teacher's own plan. |
| `PUT /api/lesson-plans/:id` | `200` | Bearer access token; replaces the author's draft texts and stages with `{ content }` (used by the assistant's **Undo**). Body limit 60 000 characters. |
| `POST /api/lesson-plans/:id/assistant` | `200` | Bearer access token; `{ instruction, language }`. Claude edits the author's draft, which is validated and saved; returns `{ lessonPlan, reply }`. At most 10 requests per minute per teacher. Errors: `400`, `404`, `409`, `422` (refusal), `429`, `502` (invalid answer or API error), `503` (no API key). |
| `DELETE /api/lesson-plans/:id` | `204` | Bearer access token; deletes only the author's unscheduled draft. |

Protected routes use `Authorization: Bearer <access-token>`. Plan IDs must be UUIDs; malformed IDs return `400`, missing or other-owner plans return `404`, and plans that cannot be deleted return `409`. API errors use `{ error, fieldErrors }`. The refresh token is only ever in an HttpOnly, `SameSite=Strict` cookie with `Path=/api/auth`; the access token is returned in the JSON body.

### `frontend/index.html`

Defines the page metadata and the React mount point; it loads the JSX entry through Vite.

### `frontend/styles.css`

Defines design tokens, typography, educational color contrast, the single lesson-plan document layout, form states, focus states, and the mobile breakpoint at 560px.

### `frontend/app.jsx`

Mounts the React application. `App` owns the language (shared through `LanguageContext`), restores the session with `POST /api/auth/refresh`, and shows either `AuthPage` (create account / sign in) or `PlannerPage`. `LanguageSwitcher` in the header changes the language. `SubjectPicker` offers the subjects from `GET /api/subjects` plus "Other", which reveals a text field. The planner saves default subjects immediately, validates subject, grade, and topic, saves generated plans through the API, and rebuilds the preview when the language changes. Its **My plans** view loads, opens and confirms deletion of saved drafts. `PlanAssistant` sits under the generated plan and under an opened saved plan: the teacher types a change (or picks an example), the panel calls the assistant route, replaces the shown plan with the saved result, lists the exchange in a `role="log"` conversation, and keeps earlier versions so **Undo last change** can restore them with `PUT`. After an assistant change the generated preview is no longer rebuilt when the language changes. Status messages are stored as `{ key, params }` so they re-render in the current language.

### `frontend/apiClient.js`

ApiClient: keeps the access token in memory only, attaches it as `Authorization: Bearer`, and on a `401` runs one shared refresh and retries the request once. If the refresh fails, it reports an expired session and the app returns to the sign-in page.

### `frontend/translations.js`

All interface text in Kazakh, Russian, and English, including field-error text for each error code. Every language must have the same keys.

### `prisma/schema.prisma` and `prisma/migrations/`

The executable PostgreSQL 16 schema. The init migration was generated with `prisma migrate diff --from-empty`, and the CHECK constraints were appended by hand because Prisma cannot express them. If you change the schema, create a new migration and add any new CHECK constraints to it manually. Keep `docs/database-schema.md` and the ERD in sync.

### `prisma/seed.sql`

Fictional sample data for every table. The ten teachers, classes and dates are carried over from the v0.1 SQLite seed; their password hashes are placeholders, so they cannot sign in. Run it with `npm run db:seed` after `npm run db:migrate`. It is safe to run more than once (`ON CONFLICT DO NOTHING`).

### `docs/`

`database-schema.md` is the Deliverable 2 report. `erd.svg` is the diagram source (v0.5.0), and `erd.png` and `erd.pdf` are exports of it made with headless Chrome: open the SVG in a page sized 1810×1050 px, then take a screenshot for the PNG and print to PDF with zero margins.

`specifications.md` is the software requirements specification (Deliverable 3). `diagrams/behavioral/` and `diagrams/structural/` hold the UML diagrams as Mermaid code blocks inside Markdown, which GitHub renders directly. To check that every diagram parses locally, run the Mermaid CLI on a file. It needs a Chromium-based browser and is not a project dependency:

```sh
npx -y @mermaid-js/mermaid-cli -i docs/diagrams/structural/sequence.md -o out/sequence.md
```

## 4. Verification Commands

Build the frontend after changes:

```sh
npm run build
```

Run the automated unit tests:

```sh
npm test
```

The Node.js test runner covers shared validation, lesson-plan ID validation and ownership-scoped service operations, rate limiting, access-token logic, frontend API error handling, and translation-key parity. It does not need a database.

Start both servers for interactive browser checks:

```sh
npm run dev:api
npm run dev
```

Validate the database schema (no database connection needed):

```sh
npm run db:validate
```

Apply the schema and sample data to a PostgreSQL 16 database configured in `.env` (see README, "Database setup"):

```sh
npm run db:migrate
npm run db:seed
```

## 5. Manual Test Pass

1. Load the page at a desktop width while signed out and confirm only the account page appears.
2. Switch between Қазақ тілі, Русский язык, and English and confirm all text changes immediately.
3. Submit the empty registration form and confirm every field shows an error in the current language and focus moves to the first one. Confirm there is no subject field.
4. Create an account and confirm the planner opens with "Select subject". Pick a default subject and reload: it should stay selected. Choose "Other", type a subject, generate a plan, and reload: the custom subject should be kept.
5. Sign out, try a wrong password and confirm a red alert and an error under the password field say the email or password is incorrect; then sign in and confirm the saved subject is still selected.
6. Submit with an empty topic and confirm the helpful message appears and focus returns to the topic input.
7. Enter a topic without choosing a grade, submit, and confirm the grade error appears under the grade selector and focus moves to it.
8. Select a grade, enter a topic and generate the lesson plan with the button below the fields. Confirm the ҚМЖ "Оқу бағдарламасына сәйкес оқыту мақсаттары" row is filled automatically (the form has no field for it).
9. Confirm the live status says the plan was saved, then open **My plans** and confirm the new plan appears.
10. Open a saved plan and confirm the ҚМЖ details table, the lesson-flow table with seven stages in three phases, and the homework row appear; at 375px the flow table scrolls inside its own region.
11. Request deletion, cancel once, then confirm deletion and verify the plan disappears.
12. Confirm loading, empty-list and API-error feedback in **My plans**.
13. Switch the language and confirm all navigation, status, list and confirmation text changes.
14. Repeat the pass at wide and narrow mobile widths, and navigate with the keyboard to confirm visible focus.

## 6. Change Workflow

Before editing:

1. Read `my_project.cursorrules` and the relevant source file.
2. State the behavior being changed and the smallest affected surface.
3. Update the relevant documentation if behavior or acceptance criteria change.

After editing:

1. Run the narrowest relevant check first.
2. Re-test the changed workflow at wide and narrow widths when layout or interaction changed.
3. Review the diff for unrelated changes.
4. Record any known limitation in the relevant documentation.

## 7. Known Limitations

- Generated plans and their modules are saved by the API in `lesson_plans` and `lesson_plan_modules`. The current generator preview is React state and clears on page refresh; saved plans can be reopened from **My plans**.
- Password reset (FR-23, FR-24) is not implemented: it was removed on 2026-12-08 and its `password_reset_tokens` table was dropped by migration `20261208130000_drop_password_reset_tokens`. Email verification and account deletion are not implemented either.
- A custom subject typed in the planner is saved only when a lesson plan is generated; leaving the page before that keeps the previous subject. Custom subjects become rows in the shared `subjects` table.
- The auth rate limit is kept in memory, so it resets on restart and is not shared between API processes. Behind the Vite proxy every browser has the proxy's address, so the limit is effectively global in development.
- Production runs on Render from `render.yaml`: one Node process serves `frontend/dist` and the API over HTTPS with `COOKIE_SECURE=true`, and `npm run db:migrate` runs on every start. The build installs devDependencies explicitly (`npm install --include=dev`) because `NODE_ENV=production` would otherwise skip `vite`. `prisma/seed.sql` is not run there; curriculum subjects come from migration `20261208140000_curriculum_subjects`. Proxy headers are not trusted, so the sign-in rate limit sees Render's proxy address and is shared by all users.
- Lesson plans are generated from fixed templates; only the topic, subject, and grade change between plans. The AI assistant (FR-25) is the only part that uses an AI model: it needs `ANTHROPIC_API_KEY`, every request is a paid Claude API call (a plan edit typically takes several seconds), and its output is checked for structure and length only, so the teacher must review it. Its conversation and undo history are React state and reset on reload or when another plan is opened. The per-teacher limit of 10 requests per minute is kept in memory.
- Errors for malformed API requests (`invalidJson`, `notFound`, and similar) fall back to a generic translated message.
- The API uses `users`, `refresh_tokens`, `subjects`, `teacher_subjects`, `lesson_plans` and `lesson_plan_modules`. Objectives linked through `lesson_plan_objectives` and the remaining scheduling, editing and publishing workflows are not implemented yet.
- The ҚМЖ fields the system does not know (unit, present/absent counts) are blank cells to fill in by hand after printing. Curriculum learning objectives are generated from the subject, grade and topic by a fixed template; they are not the official objective codes (e.g. `6.3.2.1`) from the state curriculum. Plans saved before the ҚМЖ migration show only stage titles, goals and teacher actions.
- `npm test` currently runs 41 Node.js tests: shared validation, the AI assistant (with a fake Claude client; no real API call) and plan-content updates, the ҚМЖ template, the in-memory rate limiter, access-token logic, lesson-plan service writes/ownership, HTTP route behaviour of `createApiServer()` up to the first database query (`tests/apiRoutes.test.js`), mocked frontend API-client behavior (including a non-JSON reply), and translation-key parity. It does not cover a live PostgreSQL database or browser automation. `npm run build` verifies bundling, not runtime integration.

## 8. Extension Guidance

Future features should introduce only the smallest abstraction needed. For future persisted features, define the data contract and failure behavior first, then test loading, saving, and invalid-data cases. If the project gains dependencies or a build step, update `README.md`, this guide, and the agent instructions together.
