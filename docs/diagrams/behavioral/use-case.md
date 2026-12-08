# Use Case Diagram and Specifications

This document shows who uses Teacher Assistant and for what. There are four actors and 20 use cases. Each use case is specified as a table after the diagrams. Requirement IDs (FR-xx) refer to [../../specifications.md](../../specifications.md).

Mermaid has no native use-case diagram type, so the diagrams are drawn as flowcharts:

- Actors are rectangles outside the `Teacher Assistant` subgraph (the system boundary).
- Use cases are stadium (ellipse-like) nodes inside it.
- Solid lines connect actors to the use cases they take part in.
- Dashed arrows labelled «include» / «extend» follow UML direction: an include arrow points from the base use case to the included one, and an extend arrow points from the extension to the base use case.
- Green use cases are **Implemented**. Dashed-border use cases are **Planned (v0.3+)**.

One diagram with all 20 use cases did not lay out legibly in Mermaid, so the model is shown as **four views of the same system**. A use case that appears in two views (UC-05, UC-13) is the same use case.

## Diagram A: Generate and save a lesson plan

```mermaid
flowchart TB
    Teacher["👤 Teacher<br/>(role TEACHER)"]
    External["⚙️ External content / AI service<br/>(not connected yet; plans use local templates)"]

    subgraph SYS["Teacher Assistant (system boundary)"]
        UC01(["UC-01 Generate Lesson Plan"])
        UC02(["UC-02 Validate Topic"])
        UC03(["UC-03 Handle Generation Error"])
        UC07(["UC-07 Generate and Save Lesson Plan"])
        UC05(["UC-05 Authenticate (Log In)"])
        UC11(["UC-11 Link Curriculum Objectives"])
        UC14(["UC-14 Attach Quiz to Plan"])
        UC13(["UC-13 Create Quiz"])
    end

    Teacher --- UC01
    Teacher --- UC07
    UC01 --- External

    UC01 -.->|"#lt;#lt;include#gt;#gt;"| UC02
    UC01 -.->|"#lt;#lt;include#gt;#gt;"| UC07
    UC07 -.->|"#lt;#lt;include#gt;#gt;"| UC05
    UC14 -.->|"#lt;#lt;include#gt;#gt;"| UC13
    UC03 -.->|"#lt;#lt;extend#gt;#gt;"| UC01
    UC14 -.->|"#lt;#lt;extend#gt;#gt;"| UC07
    UC11 -.->|"#lt;#lt;extend#gt;#gt;"| UC07

    classDef implemented fill:#dcfce7,stroke:#15803d,stroke-width:2px,color:#14532d
    classDef planned fill:#ffffff,stroke:#64748b,stroke-width:1.5px,stroke-dasharray:6 4,color:#1e293b
    classDef actor fill:#e0e7ff,stroke:#3730a3,color:#1e1b4b
    class UC01,UC02,UC03 implemented
    class UC05,UC11,UC13,UC14 planned
    class UC07 implemented
    class Teacher,External actor
```

## Diagram B: Manage lesson plans

```mermaid
flowchart TB
    Teacher["👤 Teacher<br/>(role TEACHER, author)"]

    subgraph SYS["Teacher Assistant (system boundary)"]
        UC10(["UC-10 Browse My Plans"])
        UC08(["UC-08 Edit Draft Plan"])
        UC09(["UC-09 Change Plan Status<br/>publish / unpublish / archive / restore"])
        UC12(["UC-12 Schedule Lesson for Class"])
        UC17(["UC-17 Delete Draft Plan"])
    end

    Teacher --- UC10
    Teacher --- UC08
    Teacher --- UC09
    Teacher --- UC12
    Teacher --- UC17

    classDef implemented fill:#dcfce7,stroke:#15803d,stroke-width:2px,color:#14532d
    classDef planned fill:#ffffff,stroke:#64748b,stroke-width:1.5px,stroke-dasharray:6 4,color:#1e293b
    classDef actor fill:#e0e7ff,stroke:#3730a3,color:#1e1b4b
    class UC08,UC09,UC12 planned
    class UC10,UC17 implemented
    class Teacher actor
```

## Diagram C: Accounts and methodologist review

```mermaid
flowchart TB
    Teacher["👤 Teacher<br/>(role TEACHER)"]
    Admin["👤 Admin / Methodologist<br/>(role ADMIN)"]

    subgraph SYS["Teacher Assistant (system boundary)"]
        UC04(["UC-04 Register Account"])
        UC05(["UC-05 Authenticate (Log In)"])
        UC06(["UC-06 Log Out"])
        UC19(["UC-19 Request Password Reset"])
        UC20(["UC-20 Set New Password"])
        UC16(["UC-16 Review Published Plans"])
    end
    Mail["✉️ Email service (SMTP)<br/>(planned)"]

    Teacher --- UC04
    Teacher --- UC05
    Teacher --- UC06
    Teacher --- UC19
    Teacher --- UC20
    UC05 --- Admin
    UC06 --- Admin
    UC19 --- Admin
    UC20 --- Admin
    UC16 --- Admin
    UC19 --- Mail

    UC16 -.->|"#lt;#lt;include#gt;#gt;"| UC05
    UC20 -.->|"#lt;#lt;extend#gt;#gt;"| UC19

    classDef implemented fill:#dcfce7,stroke:#15803d,stroke-width:2px,color:#14532d
    classDef planned fill:#ffffff,stroke:#64748b,stroke-width:1.5px,stroke-dasharray:6 4,color:#1e293b
    classDef actor fill:#e0e7ff,stroke:#3730a3,color:#1e1b4b
    class UC04,UC05,UC06 implemented
    class UC16,UC19,UC20 planned
    class Teacher,Admin,Mail actor
```

## Diagram D: Assessment and edu-games

```mermaid
flowchart TB
    Teacher["👤 Teacher<br/>(role TEACHER)"]
    Student["👤 Student<br/>(future, no account)"]

    subgraph SYS["Teacher Assistant (system boundary)"]
        UC13(["UC-13 Create Quiz"])
        UC15(["UC-15 Create Flashcard Deck"])
        UC18(["UC-18 Play Quiz in Class Mode"])
    end

    Teacher --- UC13
    Teacher --- UC15
    Teacher --- UC18
    UC18 --- Student

    classDef planned fill:#ffffff,stroke:#64748b,stroke-width:1.5px,stroke-dasharray:6 4,color:#1e293b
    classDef actor fill:#e0e7ff,stroke:#3730a3,color:#1e1b4b
    class UC13,UC15,UC18 planned
    class Teacher,Student actor
```

**Reading notes**

- Totals across the four views: 4 actors, 18 use cases, 4 «include» relationships (UC-01→UC-02, UC-07→UC-05, UC-16→UC-05, UC-14→UC-13) and 3 «extend» relationships (UC-03→UC-01, UC-14→UC-07, UC-11→UC-07).
- Every planned Teacher and Admin use case has the precondition "actor is authenticated". The «include» to UC-05 is drawn only for UC-07 and UC-16, so the views stay readable. The tables below state the precondition for every use case.
- The External service is a secondary actor: the system calls it, it never starts a use case.

## Use Case Specifications

### UC-01 Generate Lesson Plan: Implemented

| Field | Value |
| --- | --- |
| Actor(s) | Teacher (primary), External content / AI service (secondary) |
| Preconditions | The generator page is loaded (FR-01). Today no login is needed. From v0.3, the server-side version requires an authenticated session. |
| Trigger | Teacher presses **Generate Lesson Plan** |
| Main flow | 1. Teacher selects a subject. 2. Teacher types a topic. 3. Teacher submits the form. 4. The system validates the topic (includes UC-02). 5. The system shows "Building lesson plan modules..." in the live region and disables the button. 6. The system requests content from the external service. 7. The system maps up to six results to modules with title, subject, target grade, objectives, duration and activities. 8. The system renders the modules as one continuous lesson plan and announces "Generated N lesson plan modules for <topic>." |
| Alternative / exception flows | 4a. Topic invalid: see UC-02, and generation stops. 6a. Service fails or returns non-2xx: extended by UC-03. 3a. A request is already running: the submit is ignored. |
| Postconditions | Success: one lesson plan with 1 to 6 stages is visible, and the module count is updated. Nothing is persisted (in-memory only). |
| Includes / Extends | Includes UC-02. Extended by UC-03. |
| Related FRs | FR-01, FR-04, FR-05 |

### UC-02 Validate Topic: Implemented

| Field | Value |
| --- | --- |
| Actor(s) | none directly (included by UC-01). Server-side check in UC-07 is Planned. |
| Preconditions | The form has been submitted. |
| Trigger | Included by UC-01 step 4 |
| Main flow | 1. The system trims the topic. 2. The system checks the length is between 1 and 80 characters. 3. Validation passes and control returns to UC-01. |
| Alternative / exception flows | 2a. The topic is empty: the browser's native `required` message blocks submission. 2b. The topic is whitespace-only: the live region says "Enter a topic before generating a lesson plan.", focus moves to the topic field, and no request is sent. 2c. More than 80 characters cannot be typed (`maxLength=80`). The planned API returns `400`. |
| Postconditions | Either a valid trimmed topic, or no request sent and an error announced. |
| Includes / Extends | Included by UC-01 |
| Related FRs | FR-02, FR-03 |

### UC-03 Handle Generation Error: Implemented

| Field | Value |
| --- | --- |
| Actor(s) | Teacher (receives feedback), External service (fails) |
| Preconditions | UC-01 reached step 6. |
| Trigger | The network fails, or the service returns a non-2xx status. |
| Main flow | 1. The system catches the error. 2. The system clears the previously generated modules. 3. The system announces "Unable to generate the lesson plan. <reason>" in the live region. 4. The system re-enables the button. |
| Alternative / exception flows | none |
| Postconditions | No lesson plan is visible. The teacher can retry. |
| Includes / Extends | Extends UC-01 at the extension point "content request failed" |
| Related FRs | FR-06 |

### UC-04 Register Account: Implemented

| Field | Value |
| --- | --- |
| Actor(s) | Teacher (not yet registered) |
| Preconditions | The visitor is anonymous. |
| Trigger | Visitor opens **Sign up** |
| Main flow | 1. Visitor enters email, first name, last name and password. 2. The system validates the fields (email format, password ≥ 8 characters, names not blank). 3. The system sends `POST /api/auth/register`. 4. The server stores a bcrypt hash (cost ≥ 12) with role `TEACHER`. 5. The server returns `201`, and the UI announces "Account created. Please log in." |
| Alternative / exception flows | 2a. Invalid field: a field-level error is shown and nothing is sent. 4a. The email already exists: `409`, and the UI says "This email is already registered." |
| Postconditions | A new row in `users` with `role = 'TEACHER'` and `is_active = true` |
| Includes / Extends | none |
| Related FRs | FR-07 |

### UC-05 Authenticate (Log In): Implemented

| Field | Value |
| --- | --- |
| Actor(s) | Teacher, Admin |
| Preconditions | The user has an account. The session is Anonymous (see the session state machine). |
| Trigger | The user submits the login form, or an included use case needs a session. |
| Main flow | 1. The user enters email and password. 2. The UI sends `POST /api/auth/login`. 3. The server verifies the bcrypt hash and `is_active`. 4. The server returns `200` with a 15-minute access JWT and a 7-day refresh token. 5. The UI stores the session and continues the original use case. |
| Alternative / exception flows | 3a. Wrong credentials: `401`, and the failed-attempt counter increases. 3b. 5th failure within 15 minutes: `423 Locked` for 15 minutes. 3c. Inactive user: `403`. |
| Postconditions | The session state is Authenticated. |
| Includes / Extends | Included by UC-07 and UC-16 (and, by precondition, every planned teacher and admin use case) |
| Related FRs | FR-08 |

### UC-06 Log Out: Implemented

| Field | Value |
| --- | --- |
| Actor(s) | Teacher, Admin |
| Preconditions | The session is Authenticated. |
| Trigger | The user presses **Log out**, or the refresh token has expired. |
| Main flow | 1. The UI sends `POST /api/auth/logout` with the refresh token. 2. The server revokes the token and returns `204`. 3. The UI clears tokens and shows the login page. |
| Alternative / exception flows | 1a. Refresh token expired or revoked: `POST /api/auth/refresh` returns `401`, and the UI goes straight to step 3 with the message "Your session has expired." |
| Postconditions | The session state is LoggedOut, and the refresh token is unusable. |
| Includes / Extends | none |
| Related FRs | FR-09 |

### UC-07 Generate and Save Lesson Plan: Implemented (API)

| Field | Value |
| --- | --- |
| Actor(s) | Teacher |
| Preconditions | The teacher is authenticated and has selected a valid subject, grade and topic. |
| Trigger | Teacher presses **Generate lesson plan** |
| Main flow | 1. The UI validates the form and sends `POST /api/lesson-plans/generate` with a Bearer token. 2. The server validates the request and builds the translated modules. 3. The server uses one nested Prisma create to insert a `DRAFT` row in `lesson_plans` and its ordered `lesson_plan_modules`, including generated objective text. 4. The server returns `200` with the saved plan and generated modules. 5. The UI renders the plan. |
| Alternative / exception flows | 1a. Token missing or expired: `401`, the UI refreshes once and otherwise asks for login. 2a. Invalid topic, subject, grade or language: `400` with `{ error, fieldErrors }`. 3a. Database error: `500`; no partial plan or modules are persisted by the nested create. |
| Postconditions | One `DRAFT` plan with its generated modules is persisted, or nothing is persisted. |
| Includes / Extends | Includes UC-05. Extended by UC-11 and UC-14. |
| Related FRs | FR-10 |

### UC-08 Edit Draft Plan: Planned (v0.3+)

| Field | Value |
| --- | --- |
| Actor(s) | Teacher (author) |
| Preconditions | Authenticated. The plan exists with status `DRAFT`, and the caller is its author. |
| Trigger | Teacher opens a draft and presses **Save changes** |
| Main flow | 1. Teacher changes the topic, grade, duration or modules. 2. The UI validates the fields. 3. The UI sends `PATCH /api/lesson-plans/{id}`. 4. The server updates the rows and `updated_at`, then returns `200`. 5. The UI announces "Changes saved." |
| Alternative / exception flows | 4a. The plan is not `DRAFT`: `409` "Unpublish the plan before editing." 4b. The caller is not the author: `403`. |
| Postconditions | The draft is updated. |
| Includes / Extends | none |
| Related FRs | FR-11 |

### UC-09 Change Plan Status: Planned (v0.3+)

| Field | Value |
| --- | --- |
| Actor(s) | Teacher (author) |
| Preconditions | Authenticated author of the plan |
| Trigger | Teacher presses **Publish**, **Unpublish**, **Archive** or **Restore** |
| Main flow | 1. The UI sends `POST /api/lesson-plans/{id}/{publish\|unpublish\|archive\|restore}`. 2. The server checks the transition guard from the LessonPlan state machine. 3. The server updates `status` and `updated_at`, then returns `200`. 4. The UI shows the new status as text and a badge. |
| Alternative / exception flows | 2a. Guard fails (e.g. publish with 0 objectives, or unpublish a taught plan): `409` with the reason in the live region. |
| Postconditions | `status` is one of `DRAFT`, `PUBLISHED` or `ARCHIVED`. |
| Includes / Extends | none |
| Related FRs | FR-12 |

### UC-10 Browse My Plans: Implemented

| Field | Value |
| --- | --- |
| Actor(s) | Teacher |
| Preconditions | Authenticated |
| Trigger | Teacher opens **My plans** |
| Main flow | 1. The UI shows loading feedback and sends `GET /api/lesson-plans`. 2. The server returns the caller's plans newest first. 3. The UI shows the list; selecting **Open plan** sends `GET /api/lesson-plans/{id}` and displays the saved modules. |
| Alternative / exception flows | 1a. The request fails: an error and retry control are shown. 2a. No plans: the UI shows "No plans yet." 3a. A missing or other teacher's plan returns `404`. |
| Postconditions | The selected saved plan is displayed, or the teacher sees the empty or error state. |
| Includes / Extends | none |
| Related FRs | FR-13 |

### UC-11 Link Curriculum Objectives: Planned (v0.3+)

| Field | Value |
| --- | --- |
| Actor(s) | Teacher |
| Preconditions | Authenticated. The plan is being saved or is a `DRAFT`. |
| Trigger | Teacher ticks objectives in the objective picker |
| Main flow | 1. The UI loads the objectives for the plan's subject and grade. 2. Teacher selects one or more. 3. The UI sends `PUT /api/lesson-plans/{id}/objectives` (or includes `objectiveIds` in UC-07). 4. The server replaces the `lesson_plan_objectives` rows and returns `200`. |
| Alternative / exception flows | 4a. An objective belongs to another subject: `422`. |
| Postconditions | The plan is linked to ≥ 1 objective (needed to publish). |
| Includes / Extends | Extends UC-07 at "plan saved" |
| Related FRs | FR-14 |

### UC-12 Schedule Lesson for Class: Planned (v0.3+)

| Field | Value |
| --- | --- |
| Actor(s) | Teacher |
| Preconditions | Authenticated. The plan is `PUBLISHED`, and the teacher owns the class group. |
| Trigger | Teacher picks a class and date and presses **Schedule** |
| Main flow | 1. The UI sends `POST /api/class-groups/{id}/lessons` with `lessonPlanId` and `scheduledOn`. 2. The server inserts a `class_lessons` row and returns `201`. 3. The UI announces "Scheduled for 7A on 2026-09-03." |
| Alternative / exception flows | 2a. Same plan, class and date already booked: `409`. 2b. Plan not `PUBLISHED`: `409`. 2c. The class grade differs from the plan grade: a warning, but the lesson is still scheduled. |
| Postconditions | The plan has ≥ 1 `class_lessons` row, so it can no longer be unpublished or deleted. |
| Includes / Extends | none |
| Related FRs | FR-15 |

### UC-13 Create Quiz: Planned (v0.3+)

| Field | Value |
| --- | --- |
| Actor(s) | Teacher |
| Preconditions | Authenticated |
| Trigger | Teacher presses **New quiz** |
| Main flow | 1. Teacher enters a title and an optional time limit (30 to 7200 s). 2. Teacher adds questions with type, points and options. 3. The UI checks each question has ≥ 2 options and ≥ 1 correct option. 4. The UI sends `POST /api/quizzes`. 5. The server inserts the quiz, questions and options in one transaction and returns `201`. |
| Alternative / exception flows | 3a or 5a. Rule broken: `400` with the question number in the message. |
| Postconditions | The quiz is persisted, with `lesson_plan_id` null or set. |
| Includes / Extends | Included by UC-14 |
| Related FRs | FR-16 |

### UC-14 Attach Quiz to Plan: Planned (v0.3+)

| Field | Value |
| --- | --- |
| Actor(s) | Teacher |
| Preconditions | UC-07 completed (the plan has an id). |
| Trigger | After saving, the teacher chooses **Create a quiz from this plan** |
| Main flow | 1. The system pre-fills the quiz title from the plan topic. 2. Create the quiz (includes UC-13) with `lessonPlanId` set. |
| Alternative / exception flows | If the plan is later deleted, `quizzes.lesson_plan_id` becomes `NULL` (SET NULL) and the quiz survives. |
| Postconditions | The quiz is linked to the plan. |
| Includes / Extends | Extends UC-07. Includes UC-13. |
| Related FRs | FR-16 |

### UC-15 Create Flashcard Deck: Planned (v0.3+)

| Field | Value |
| --- | --- |
| Actor(s) | Teacher |
| Preconditions | Authenticated |
| Trigger | Teacher presses **New deck** |
| Main flow | 1. Teacher enters a title and optionally picks a plan. 2. Teacher adds cards (front and back). 3. The UI sends `POST /api/flashcard-decks`. 4. The server returns `201`. |
| Alternative / exception flows | 3a. A blank side: `400`. |
| Postconditions | The deck and its cards are persisted. |
| Includes / Extends | none |
| Related FRs | FR-17 |

### UC-16 Review Published Plans: Planned (v0.3+)

| Field | Value |
| --- | --- |
| Actor(s) | Admin / Methodologist |
| Preconditions | Authenticated with `role = 'ADMIN'` (includes UC-05) |
| Trigger | Admin opens **Review** |
| Main flow | 1. The UI sends `GET /api/admin/lesson-plans?subjectId=&gradeLevel=`. 2. The server returns `PUBLISHED` plans of all teachers. 3. Admin opens a plan and checks its objectives. 4. If it is non-compliant, Admin presses **Archive**, which sends `POST /api/lesson-plans/{id}/archive`. 5. The status becomes `ARCHIVED`. |
| Alternative / exception flows | 1a. The caller is a TEACHER: `403`. |
| Postconditions | The reviewed plan stays `PUBLISHED` or becomes `ARCHIVED`. Review comments are not stored (out of scope). |
| Includes / Extends | Includes UC-05 |
| Related FRs | FR-18 |

### UC-17 Delete Draft Plan: Implemented

| Field | Value |
| --- | --- |
| Actor(s) | Teacher (author) |
| Preconditions | Authenticated author. The plan is `DRAFT` and has never been scheduled. |
| Trigger | Teacher presses **Delete** and confirms the on-page prompt |
| Main flow | 1. The UI asks the teacher to confirm. 2. On confirmation, the UI sends `DELETE /api/lesson-plans/{id}`. 3. The server deletes the plan. Modules and objective links CASCADE, and quizzes and decks are SET NULL. 4. The server returns `204`, and the UI removes the plan and announces success. |
| Alternative / exception flows | 1a. The teacher cancels, and the plan remains. 3a. A missing or other teacher's plan returns `404`. 3b. A non-draft or scheduled plan returns `409`, and an error is announced. |
| Postconditions | The plan and its parts are gone. Linked quizzes and decks remain as standalone. |
| Includes / Extends | none |
| Related FRs | FR-19 |

### UC-18 Play Quiz in Class Mode: Planned (v0.4+)

| Field | Value |
| --- | --- |
| Actor(s) | Teacher (operates), Student (views and answers aloud) |
| Preconditions | Authenticated teacher with at least one quiz. The projector shows the teacher's screen. |
| Trigger | Teacher presses **Play in class** |
| Main flow | 1. The system shows question 1 full-screen. 2. Students answer aloud or on paper. 3. Teacher presses **Reveal**, and correct options are marked with ✓ and text. 4. Teacher presses **Next**, repeating until the last question. |
| Alternative / exception flows | 1a. The quiz has no questions: "This quiz is empty." |
| Postconditions | Nothing is stored (no attempts, out of scope). |
| Includes / Extends | none |
| Related FRs | FR-20 |

### UC-19 Request Password Reset: Planned

The feature was implemented on 2026-11-30 and removed on 2026-12-08; the flow below is the target behaviour for a future version.

| Field | Value |
| --- | --- |
| Actor(s) | Teacher, Admin; Email service (secondary) |
| Preconditions | The session is Anonymous. |
| Trigger | The user presses **Forgot your password?** on the sign-in form. |
| Main flow | 1. The UI shows a form with one email field (pre-filled from the sign-in form). 2. The user submits it, and the UI validates the email format. 3. The UI sends `POST /api/auth/password/forgot` with `{ email, language }`. 4. For a registered active account, the server stores the SHA-256 hash of a new random token (valid 30 minutes) in `password_reset_tokens` and marks the user's older unused links as used. 5. The server sends an email in the chosen language with the link `<APP_URL>/#reset=<token>`. 6. The server returns `202`, and the UI says "If <email> is registered, a link has been sent to it." |
| Alternative / exception flows | 2a. Invalid email format: field-level error, no request. 4a. Unknown or inactive email: nothing is stored or sent, but the response is the same `202`. 4b. A link was sent less than 60 seconds ago: no new link, same `202`. 5a. `SMTP_HOST` is not set: the email is printed in the API console instead. 3a. More than 100 requests/min from one address: `429`. |
| Postconditions | At most one unused, unexpired reset link exists for the account. |
| Includes / Extends | Extended by UC-20 |
| Related FRs | FR-23 |

### UC-20 Set New Password: Planned

| Field | Value |
| --- | --- |
| Actor(s) | Teacher, Admin |
| Preconditions | The user opened a reset link from UC-19. |
| Trigger | The page loads with `#reset=<token>` in the address. |
| Main flow | 1. The UI shows the new-password form (new password and its repetition). 2. The user submits it, and the UI checks the password rule (FR-07) and that both fields match. 3. The UI sends `POST /api/auth/password/reset` with `{ token, password, confirmPassword }`. 4. In one transaction the server marks the link used, stores the new bcrypt hash, clears the login lockout and revokes all refresh tokens of the user. 5. The server returns `204`. 6. The UI removes the token from the address and shows the sign-in form with "Your password has been updated." |
| Alternative / exception flows | 2a. Invalid or mismatched password: field-level error, no request. 4a. Unknown, used or expired link: `400 resetLinkInvalid`; the UI disables the form and offers **Request a new link** (UC-19). |
| Postconditions | The old password and every earlier session no longer work. The session state is LoggedOut. |
| Includes / Extends | Extends UC-19 |
| Related FRs | FR-24 |

## Notes / Traceability

| Use case | FRs | Status | Other diagrams |
| --- | --- | --- | --- |
| UC-01 | FR-01, FR-04, FR-05 | Implemented | [activity](./activity.md) |
| UC-02 | FR-02, FR-03 | Implemented | [activity](./activity.md), [sequence](../structural/sequence.md) (400 branch) |
| UC-03 | FR-06 | Implemented | [activity](./activity.md) |
| UC-04 | FR-07 | Implemented | [state-machine](./state-machine.md) (session) |
| UC-05 | FR-08 | Implemented | [state-machine](./state-machine.md), [sequence](../structural/sequence.md) (login) |
| UC-06 | FR-09 | Implemented | [state-machine](./state-machine.md) |
| UC-07 | FR-10 | Implemented (API) | [activity](./activity.md), [sequence](../structural/sequence.md), [state-machine](./state-machine.md) |
| UC-08 | FR-11 | Planned (v0.3+) | [state-machine](./state-machine.md) |
| UC-09 | FR-12 | Planned (v0.3+) | [state-machine](./state-machine.md) |
| UC-10 | FR-13 | Implemented | [class-diagram](../structural/class-diagram.md) |
| UC-11 | FR-14 | Planned (v0.3+) | [class-diagram](../structural/class-diagram.md) |
| UC-12 | FR-15 | Planned (v0.3+) | [state-machine](./state-machine.md) |
| UC-13, UC-14 | FR-16 | Planned (v0.3+) | [class-diagram](../structural/class-diagram.md) |
| UC-15 | FR-17 | Planned (v0.3+) | [class-diagram](../structural/class-diagram.md) |
| UC-16 | FR-18 | Planned (v0.3+) | [state-machine](./state-machine.md) |
| UC-17 | FR-19 | Implemented | [state-machine](./state-machine.md) |
| UC-18 | FR-20 | Planned (v0.4+) | [class-diagram](../structural/class-diagram.md) |
| UC-19 | FR-23 | Planned | [state-machine](./state-machine.md) (session), [sequence](../structural/sequence.md) (password reset) |
| UC-20 | FR-24 | Planned | [state-machine](./state-machine.md) (session), [sequence](../structural/sequence.md) (password reset) |

Coverage check: FR-01 to FR-20, FR-23 and FR-24 each appear in at least one use case, and all 20 use cases appear in the SRS traceability matrix (specifications.md §8).
