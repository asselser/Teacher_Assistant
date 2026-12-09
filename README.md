Name_project: Teacher_Assistant(working title)
Student: Shattyk Rahmetolla, Assel Sergazy
# 👩‍🏫 Teacher Assistant

**Teacher Assistant** is a web application for teacher accounts and multilingual short-term lesson planning (ҚМЖ). The implemented product covers account access, template-based plan generation, and saved-plan management.

### Implemented features
- **Teacher accounts:** Registration, sign-in, sign-out, and session refresh.
- **Lesson-plan generator:** Builds a short-term lesson plan (ҚМЖ) in Kazakh, Russian, or English from the selected subject, grade, and topic: a details table, a five-column lesson-flow table (stage/time, teacher actions, student actions, assessment, resources) over seven stages, and homework. The plan can be printed.
- **Saved plans:** Saves generated plans to PostgreSQL; teachers can list, open, and delete eligible drafts in **My plans**.
- **Responsive interface:** React + Vite frontend with subject preferences and translated validation/status messages.

### 📍 Жобаның қазіргі күйі (v0.5.0)

| Кезең | Күйі |
| --- | --- |
| Deliverable 1: React + Vite frontend (аккаунттар, ҚМЖ генераторы және сақталған жоспарлар) | ✅ Дайын |
| Deliverable 2: ERD, реляциялық схема және архитектуралық негіздеме (v0.2.0) | ✅ Дайын |
| Deliverable 3: SRS and UML (v0.3.0): талаптар, персоналар, use case, activity, state machine, CRC, class, sequence диаграммалары | ✅ Дайын |
| Backend API (Node.js, PostgreSQL + Prisma) және JWT аутентификациясы (FR-07…FR-09) | ✅ Дайын |
| Құпиясөзді email сілтемесі арқылы қалпына келтіру (FR-23, FR-24) | ⏳ Жоспарланған (v0.3-тен алынып тасталды) |
| ҚМЖ-ны жасау кезінде сақтау, тізімдеу, көру және өшіру (FR-10, FR-13, FR-19) | ✅ API және интерфейс дайын |
| **ЖИ көмекші (FR-25)**: жүктеп алмас бұрын дайын ҚМЖ-ға мұғалімнің сұрауы бойынша Claude арқылы өзгеріс енгізу және соңғы өзгерісті болдырмау | ✅ **Дайын** (`ANTHROPIC_API_KEY` қажет) |
| **Жоба аясын тек ҚМЖ-мен шектеу (v0.5.0)**: викторина мен флэш-карта кестелері алынды, құжаттар мен диаграммалар жаңартылды | ✅ **Дайын, осы нұсқа** |
| Презентация, жұмыс парағы, викторина/ойындар және оқушы аккаунттары | ❌ Жоба аясына кірмейді |

**v0.5.0 нұсқасында не жасалды:**
- Жоба тек ҚМЖ-ға арналды. Ешқашан қолданылмаған 5 кесте (`quizzes`, `quiz_questions`, `question_options`, `flashcard_decks`, `flashcards`) `20261209000000_remove_quizzes_flashcards` миграциясымен өшірілді. Енді схемада 10 кесте бар.
- ERD (v0.5.0, `docs/erd.svg`, `.png`, `.pdf`), [docs/database-schema.md](./docs/database-schema.md), SRS және UML диаграммалары жаңартылды. FR-16, FR-17, FR-20 талаптары, UC-13, UC-14, UC-15, UC-18 use case-тері, Student актері және P3 персонасы алынып тасталды.

**v0.3.0 нұсқасында не жасалды:**
- [docs/specifications.md](./docs/specifications.md): мәселе мен шешім кеңістігі, персоналар, MoSCoW басымдығы мен статусы бар FR-01…FR-24, сандық NFR-лар, трассалау матрицасы.
- [docs/diagrams/](./docs/diagrams/): Mermaid форматындағы UML диаграммалары (GitHub-та тікелей көрсетіледі). Әр элемент "Implemented" немесе "Planned (v0.3+)" деп белгіленген.
- PostgreSQL/Prisma негізіндегі Node.js API: тіркелу, кіру, шығу, 15 минуттық access token және HttpOnly cookie ішіндегі 7 күндік ауыспалы refresh token, 5 сәтсіз әрекеттен кейін аккаунтты бұғаттау.
- Сабақ жоспары генерациямен бірге `lesson_plans` және `lesson_plan_modules` кестелеріне сақталады; тізім, мәлімет және өшіру маршруттары тек авторға қолжетімді.
- Мұғалімнің пәні `subjects` және `teacher_subjects` кестелерінде сақталады.

**v0.2.0 нұсқасында не жасалды:**
- 14 кестеден тұратын PostgreSQL 16 схемасы: мұғалімдер, пәндер, сыныптар, оқу мақсаттары, ҚМЖ және оның кезеңдері, сабақ кестесі, викториналар, флэш-карталар ([prisma/schema.prisma](./prisma/schema.prisma)). Викторина мен флэш-карта кестелері v0.5.0-де алынды.
- Crow's Foot нотациясындағы ERD: [docs/erd.pdf](./docs/erd.pdf).
- Әр бағанның типі мен шектеулері, байланыстар, 3NF, CASCADE/RESTRICT/SET NULL ережелері, индекстер және SQL пен NoSQL салыстыруы: [docs/database-schema.md](./docs/database-schema.md).
- CHECK шектеулері бар SQL миграциясы және сынақ деректері (`prisma/migrations/`, `prisma/seed.sql`).
- Алғашқы 3 кестелік ERD нормализацияланып, жаңа схемаға ауыстырылды. Ескі нұсқа [docs/legacy/](./docs/legacy/) папкасында сақталған.

**Қолданба шегі:** генерацияланған жоспардың ағымдағы көрінісі браузер жаңартылғанда тазарады, бірақ сақталған нұсқасын «Менің жоспарларым» бөлімінен қайта ашуға болады.

### Frontend development

The current app has teacher accounts (sign up, sign in, saved subject), a lesson-plan generator, and a Kazakh / Russian / English interface that also sets the language of the generated plan. The frontend uses React and Vite; the API is a Node.js server (22.9+) on PostgreSQL through Prisma, with JWT access tokens and rotating refresh tokens. Set up the database first (see [Database setup](#database-setup)), then from the project root:

```sh
npm install
npm run db:generate
npm run dev:api   # terminal 1: API (reads .env)
npm run dev       # terminal 2: frontend at http://localhost:5173
```

Create a production build with `npm run build`. See [development.md](./development.md) for the project structure and verification steps.

### Testing

Run the built-in Node.js test runner from the project root:

```sh
npm test
```

Latest test run: **41 tests passed, 0 failed**. The suite covers shared input validation, the ҚМЖ template, lesson-plan ID validation and ownership-scoped plan operations, the AI assistant with a fake Claude client and plan-content validation, the in-memory API rate limiter, access-token issue/verification, HTTP route behaviour of the real API server (401 without a token, 400 field errors, 415/400 for bad bodies, 404 for unknown routes), mocked frontend API requests, and matching Kazakh/Russian/English translation keys. None of the tests needs a database.

### Database setup

The relational design (Deliverable 2, release `v0.2.0`) targets **PostgreSQL 16** through the **Prisma** ORM. The ERD, entity tables, cardinality rules and design justification are in [docs/database-schema.md](./docs/database-schema.md).

1. Install and start PostgreSQL 16 or newer, then create a database. On macOS, [Postgres.app](https://postgresapp.com/) is the simplest option (`createdb teacher_assistant`). With Docker:

   ```sh
   docker run --name teacher-assistant-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=teacher_assistant -p 5432:5432 -d postgres:16
   ```

2. Copy `.env.example` to `.env`, adjust `DATABASE_URL`, and set `JWT_SECRET` to at least 32 random characters. Set `ANTHROPIC_API_KEY` to enable the AI assistant.
3. Install dependencies and apply the schema:

   ```sh
   npm install
   npm run db:validate   # check prisma/schema.prisma
   npm run db:migrate    # create tables, indexes, foreign keys, CHECK constraints and follow-up migrations
   npm run db:seed       # load fictional sample data from prisma/seed.sql
   ```

The API stores accounts, refresh tokens, each teacher's subjects, and generated lesson plans with their ordered modules in this database. The planner's **My plans** view lists, opens, and deletes eligible saved drafts. Under every generated or opened plan, the **AI assistant** panel lets the teacher describe a change in their own words; Claude edits the plan, the API validates and saves it, and **Undo last change** restores the previous version. The seed users cannot sign in because their password hashes are placeholders; create a new account instead.

### Known limitations

- The authentication rate limiter is in memory: it resets when the API restarts and is not shared across API processes. Behind the Vite proxy, development requests share the proxy's client address.
- Lesson plans are generated from fixed templates; generated content is not verified against curriculum standards. The AI assistant uses Claude only to edit a saved plan: it needs `ANTHROPIC_API_KEY`, each request is a paid API call, and its changes are checked for structure, not accuracy, so review them before printing.
- The production deployment targets Render (`render.yaml`). The API binds to `0.0.0.0` only when Render sets the `PORT` variable; locally it stays on `127.0.0.1`. On Render every request arrives through Render's proxy, so the in-memory sign-in rate limit is shared by all users.
- How AI assistants were used, and how their output was checked and corrected, is recorded in [docs/ai-usage.md](./docs/ai-usage.md).
- `npm test` runs 41 Node.js tests: unit tests plus HTTP route tests that answer before the database is queried. It does not include automated browser tests or live PostgreSQL integration tests. `npm run build` checks the Vite production bundle.
- The generated preview is held in browser memory and clears on refresh; reopen its persisted copy from **My plans**.

### Repository map

| Path | Purpose |
| --- | --- |
| `frontend/` | React + Vite lesson-plan generator (`app.jsx`, `apiClient.js`, `index.html`, `styles.css`, `translations.js` for Kazakh/Russian/English text) |
| `server/` | Node.js API: routes and auth middleware (`index.js`), `authService.js`, `tokenService.js`, `lessonPlanService.js`, `assistantService.js` (AI assistant), `subjectService.js`, `rateLimiter.js` |
| `shared/` | Validation rules and lesson-plan templates used by both the frontend and the API |
| `vite.config.js` | Vite root and `/api` proxy to the local API server |
| `docs/erd.pdf`, `docs/erd.png`, `docs/erd.svg` | Crow's Foot ERD |
| `docs/database-schema.md` | Entity tables, relationships, 3NF and indexing justification |
| `docs/legacy/erd-v0.1.jpg` | First ERD draft, kept for the normalization write-up |
| `prisma/schema.prisma` | Executable Prisma schema |
| `prisma/migrations/` | SQL migrations including CHECK constraints, authentication, lesson-module objective text, the ҚМЖ columns, and the removal of the password reset, quiz and flashcard tables |
| `prisma/seed.sql` | Fictional sample data |
| `docs/specifications.md` | Software requirements specification: problem/solution space, personas, FRs, NFRs, traceability |
| `docs/ai-usage.md` | How AI assistants were used, how their output was checked, and the errors that were corrected |
| `tests/` | `node --test` suites: shared validation, ҚМЖ template and lesson-plan service, rate limiter, tokens, HTTP routes (`apiRoutes.test.js`), API client and translations |
| `docs/diagrams/behavioral/` | Use case (`use-case.md`), activity (`activity.md`) and state machine (`state-machine.md`) diagrams |
| `docs/diagrams/structural/` | CRC cards (`crc-cards.md`), class diagram (`class-diagram.md`) and sequence diagrams (`sequence.md`) |
| `development.md` | Developer guide |
