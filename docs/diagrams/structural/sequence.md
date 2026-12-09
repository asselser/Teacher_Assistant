# Sequence Diagrams

Sequence diagrams show the order of messages between objects for one scenario. This document has five:

1. **SEQ-1: Teacher generates and saves a lesson plan** (`POST /api/lesson-plans/generate`), with validation and persistence.
2. **SEQ-2: Teacher logs in** (`POST /api/auth/login`), with lockout.
3. **SEQ-3: Teacher resets a forgotten password** (`POST /api/auth/password/forgot`, then `POST /api/auth/password/reset`). **Planned.**
4. **SEQ-4: Teacher lists, reads and deletes owned plans** (`GET /api/lesson-plans`, `GET /api/lesson-plans/{id}`, `DELETE /api/lesson-plans/{id}`).
5. **SEQ-5: Teacher edits a plan with the AI assistant** (`POST /api/lesson-plans/{id}/assistant`, undo with `PUT /api/lesson-plans/{id}`).

**Status:** SEQ-1, SEQ-2, SEQ-4 and SEQ-5 describe implemented API routes. SEQ-3 is Planned: password reset was removed from the implementation on 2026-12-08 and the diagram shows the target design. The frontend refreshes once on `401` and provides the saved-plan list, detail and confirmed-delete views. Endpoints and status codes match the SRS API table ([specifications.md §7.1](../../specifications.md#71-rest-api-surface-implemented-and-planned)) and the [activity diagram](../behavioral/activity.md).

## SEQ-1: Teacher generates and saves a lesson plan

Precondition: the teacher holds an access token and has selected a subject, grade and topic.

```mermaid
sequenceDiagram
    autonumber
    actor Teacher
    participant UI as React UI
    participant GW as API Gateway
    participant Auth as AuthMiddleware
    participant Svc as LessonPlanService
    participant SubjectSvc as SubjectService
    participant DB as PostgreSQL

    Teacher->>UI: Press "Generate lesson plan"
    activate UI
    UI->>UI: Validate subject, grade, topic and language
    UI-->>Teacher: Live region "Building your lesson plan..."
    UI->>GW: POST /api/lesson-plans/generate<br/>Authorization: Bearer access JWT<br/>{subject, grade, topic, language}
    activate GW
    GW->>Auth: handle(request)
    activate Auth
    Auth->>Auth: verify JWT signature and expiry (15 min)

    alt token missing, invalid or expired
        Auth-->>GW: reject
        GW-->>UI: 401 Unauthorized
        opt refresh token still valid (under 7 days)
            UI->>GW: POST /api/auth/refresh
            GW-->>UI: 200 OK {accessToken, refreshToken}
            UI->>GW: retry POST /api/lesson-plans/generate (once)
        end
        UI-->>Teacher: Live region "Your session has expired. Please log in." (if refresh failed)
    else token valid
        Auth-->>GW: AuthContext {userId, role}
        deactivate Auth
        GW->>Svc: validateLessonRequest(input)
        activate Svc

        alt invalid subject, grade, topic or language
            Svc-->>GW: fieldErrors
            GW-->>UI: 400 {error, fieldErrors}
            UI-->>Teacher: Show translated validation error
        else request valid
            Svc->>SubjectSvc: resolve subject
            SubjectSvc->>DB: Find or create subject
            Svc->>Svc: buildLessonModules (six fixed stages)
            Svc->>DB: BEGIN transaction
            Svc->>DB: INSERT lesson_plans (DRAFT)<br/>nested INSERT lesson_plan_modules (ordered)
            Svc->>DB: UPSERT teacher_subjects
            alt write fails
                DB-->>Svc: database error
                Svc->>DB: ROLLBACK plan, modules and teacher-subject link
                Svc-->>GW: error
                GW-->>UI: 500 serverError
            else commit succeeds
                DB-->>Svc: saved plan with modules
                Svc->>DB: COMMIT
                Svc-->>GW: lessonPlan + modules
                deactivate Svc
                GW-->>UI: 200 OK
                UI-->>Teacher: Render generated lesson plan
            end
        end
    end
    deactivate GW
    deactivate UI
```

### Branch summary

| Branch | HTTP status | Cause | Result |
| --- | --- | --- | --- |
| Token invalid | `401` | Missing or expired access token, and the refresh failed | Session expires; no plan is created |
| Validation | `400` | Invalid subject, grade, topic or language (FR-02, FR-03, FR-10) | `{ error, fieldErrors }`; no plan is created |
| Database error | `500` | Persistence transaction fails | The plan, modules and teacher-subject assignment roll back |
| Success | `200` | Valid request | One `DRAFT` plan and its ordered modules are returned |

## SEQ-2: Teacher logs in

```mermaid
sequenceDiagram
    autonumber
    actor Teacher
    participant UI as React UI
    participant GW as API Gateway
    participant AuthSvc as AuthService
    participant DB as PostgreSQL

    Teacher->>UI: Enter email and password, press "Log in"
    activate UI
    UI->>GW: POST /api/auth/login {email, password}
    activate GW
    GW->>AuthSvc: login(email, password)
    activate AuthSvc
    AuthSvc->>DB: SELECT user by email
    activate DB
    DB-->>AuthSvc: user row (or none)
    deactivate DB

    alt account locked (failed_attempts at least 5 within 15 min)
        AuthSvc-->>GW: LockedError
        GW-->>UI: 423 Locked
        UI-->>Teacher: Live region "Too many attempts. Try again in 15 minutes."
    else wrong email or password
        AuthSvc->>DB: UPDATE users SET failed_login_attempts += 1
        AuthSvc-->>GW: InvalidCredentials
        GW-->>UI: 401 Unauthorized
        UI-->>Teacher: Live region "Email or password is incorrect."
    else user inactive (is_active = false)
        AuthSvc-->>GW: Forbidden
        GW-->>UI: 403 Forbidden
        UI-->>Teacher: Live region "This account is disabled."
    else credentials valid
        AuthSvc->>AuthSvc: bcrypt.compare (cost 12)
        AuthSvc->>DB: reset failed_login_attempts, INSERT refresh token
        AuthSvc-->>GW: TokenPair
        deactivate AuthSvc
        GW-->>UI: 200 OK {accessToken (15 min), refreshToken (7 d)}
        UI-->>Teacher: Live region "Signed in." and show My plans
    end
    deactivate GW
    deactivate UI
```

## SEQ-3: Teacher resets a forgotten password (Planned)

```mermaid
sequenceDiagram
    autonumber
    actor Teacher
    participant UI as React UI
    participant GW as API Gateway
    participant ResetSvc as PasswordResetService
    participant Mail as Mailer (SMTP or console)
    participant DB as PostgreSQL

    Teacher->>UI: Press "Forgot your password?", enter email
    activate UI
    UI->>GW: POST /api/auth/password/forgot {email, language}
    activate GW
    GW->>ResetSvc: requestPasswordReset(email, language)
    activate ResetSvc
    ResetSvc->>DB: SELECT user by email
    opt active user and no link in the last 60 s
        ResetSvc->>DB: UPDATE older unused links SET used_at, INSERT password_reset_tokens (hash, expires +30 min)
        ResetSvc-)Mail: sendPasswordResetEmail(link = APP_URL/#reset=token)
    end
    ResetSvc-->>GW: done
    deactivate ResetSvc
    GW-->>UI: 202 Accepted (same for unknown emails)
    UI-->>Teacher: Live region "If <email> is registered, a link has been sent to it."
    deactivate GW
    deactivate UI

    Mail-->>Teacher: Email with the reset link
    Teacher->>UI: Open link, type new password twice
    activate UI
    UI->>GW: POST /api/auth/password/reset {token, password, confirmPassword}
    activate GW
    GW->>ResetSvc: resetPassword(token, password)
    activate ResetSvc
    ResetSvc->>DB: SELECT password_reset_tokens by token hash
    alt link unknown, used or expired
        ResetSvc-->>GW: ResetLinkInvalid
        GW-->>UI: 400 resetLinkInvalid
        UI-->>Teacher: Live region "This link is invalid, already used or expired." and "Request a new link"
    else link valid
        ResetSvc->>DB: BEGIN, mark link used, UPDATE users (password_hash, clear lockout), revoke refresh_tokens, COMMIT
        ResetSvc-->>GW: done
        deactivate ResetSvc
        GW-->>UI: 204 No Content (refresh cookie cleared)
        UI-->>Teacher: Sign-in form with "Your password has been updated."
    end
    deactivate GW
    deactivate UI
```

## SEQ-4: Teacher lists, reads and deletes owned plans

Precondition: the teacher is authenticated. Every query uses the caller's `authorId`; a different teacher's plan is indistinguishable from a missing plan.

```mermaid
sequenceDiagram
    autonumber
    actor Teacher
    participant Client as API Client
    participant GW as API Gateway
    participant Auth as AuthMiddleware
    participant Svc as LessonPlanService
    participant DB as PostgreSQL

    Teacher->>Client: List plans, open a plan, or delete a draft
    Client->>GW: GET /api/lesson-plans<br/>or GET /api/lesson-plans/{id}<br/>or DELETE /api/lesson-plans/{id}<br/>Authorization: Bearer access JWT
    GW->>Auth: verify access token
    alt token invalid or expired
        Auth-->>GW: reject
        GW-->>Client: 401 Unauthorized
    else token valid
        Auth-->>GW: caller userId
        GW->>Svc: listMine(caller) / findMine(caller, id) / deleteMine(caller, id)
        alt GET /api/lesson-plans
            Svc->>DB: SELECT lesson_plans WHERE author_id = caller ORDER BY created_at DESC
            DB-->>Svc: caller's plans with ordered modules
            Svc-->>GW: lessonPlans[]
            GW-->>Client: 200 OK
        else GET /api/lesson-plans/{id}
            Svc->>DB: SELECT WHERE id = requested id AND author_id = caller
            alt no row (missing or another author)
                DB-->>Svc: no row
                Svc-->>GW: notFound
                GW-->>Client: 404 Not Found
            else owned row exists
                DB-->>Svc: plan with subject and ordered modules
                Svc-->>GW: lessonPlan
                GW-->>Client: 200 OK
            end
        else DELETE /api/lesson-plans/{id}
            Svc->>DB: SELECT status, class_lessons WHERE id = requested id AND author_id = caller
            alt no row (missing or another author)
                DB-->>Svc: no row
                Svc-->>GW: notFound
                GW-->>Client: 404 Not Found
            else not a DRAFT or already scheduled
                Svc-->>GW: lessonPlanNotDeletable
                GW-->>Client: 409 Conflict
            else eligible draft
                Svc->>DB: DELETE WHERE id = requested id AND author_id = caller
                DB-->>Svc: deleted
                Svc-->>GW: done
                GW-->>Client: 204 No Content
            end
        end
    end
```

## SEQ-5: Teacher edits a plan with the AI assistant

Precondition: the teacher is authenticated and the plan is the caller's `DRAFT`. **Undo** uses `PUT /api/lesson-plans/{id}` with the previous content and follows the same validate → save path without Claude.

```mermaid
sequenceDiagram
    autonumber
    actor Teacher
    participant Client as API Client
    participant GW as API Gateway
    participant Auth as AuthMiddleware
    participant Svc as LessonPlanService
    participant AI as AssistantService
    participant Claude as Claude API
    participant DB as PostgreSQL

    Teacher->>Client: Describe a change, press Apply change
    Client->>Client: validate instruction (1–1000 characters)
    Client->>GW: POST /api/lesson-plans/{id}/assistant<br/>{ instruction, language }
    GW->>Auth: verify access token
    Auth-->>GW: caller userId
    GW->>GW: per-teacher limit (10 per minute), else 429
    GW->>Svc: findMine(caller, id)
    Svc->>DB: SELECT WHERE id = requested id AND author_id = caller
    alt no row or not a DRAFT
        Svc-->>GW: notFound / lessonPlanNotEditable
        GW-->>Client: 404 / 409
    else owned draft
        DB-->>Svc: plan with ordered modules
        GW->>AI: edit(plan content, instruction, language)
        AI->>Claude: messages (plan JSON + instruction, JSON schema output)
        alt refusal, rate limit, no key or API error
            Claude-->>AI: refusal / error
            AI-->>GW: assistantRefused / assistantBusy / assistantUnavailable / assistantFailed
            GW-->>Client: 422 / 429 / 503 / 502
        else edited plan
            Claude-->>AI: { reply, plan }
            AI->>AI: validateLessonPlanContent(plan), else 502
            AI-->>GW: reply, validated content
            GW->>Svc: updateContent(caller, id, content)
            Svc->>DB: UPDATE lesson_plans + DELETE and INSERT lesson_plan_modules (one nested write)
            DB-->>Svc: updated plan
            Svc-->>GW: lessonPlan
            GW-->>Client: 200 OK { lessonPlan, reply }
            Client-->>Teacher: updated plan, reply in the log, "plan saved"
        end
    end
```

## Notes / Traceability

| Message / branch | FR / NFR | Status |
| --- | --- | --- |
| Client-side topic check (SEQ-1 step 2) | FR-02, FR-03 | Implemented (in the generator form today) |
| `POST /api/lesson-plans/generate` → `200` with saved plan and modules | FR-04, FR-10, UC-07 | Implemented |
| `GET /api/lesson-plans` → `200` (own plans, newest first) | FR-13, UC-10 | Implemented (API and UI) |
| `GET /api/lesson-plans/{id}` → `200` / `404` | FR-13, UC-10 | Implemented (author-scoped API and UI) |
| `DELETE /api/lesson-plans/{id}` → `204` / `404` / `409` | FR-19, UC-17 | Implemented (author-scoped API and confirmed UI) |
| SEQ-5 `POST /api/lesson-plans/{id}/assistant` → `200` / `400` / `404` / `409` / `422` / `429` / `502` / `503`; `PUT /api/lesson-plans/{id}` → `200` | FR-25, UC-21 | Implemented |
| Live-region updates in every branch | FR-05, FR-06, NFR-AC1 | Implemented (generation and saved-plan UI) |
| `401` + `opt` refresh | FR-09, NFR-S2, UC-05/UC-06 | Implemented (`frontend/apiClient.js`) |
| `400` shared request / UUID validation | FR-02, FR-03, FR-10, FR-13 | Implemented |
| `409` for non-draft or scheduled deletion | FR-19 | Implemented |
| SEQ-2 `POST /api/auth/login`, `423` lockout | FR-08, NFR-S1, NFR-S5, UC-05 | Implemented (v0.3 migration `20261126000000_auth_sessions`) |
| SEQ-3 `POST /api/auth/password/forgot` → `202`, `POST /api/auth/password/reset` → `204` / `400` | FR-23, FR-24, NFR-S1, UC-19, UC-20 | Planned (removed from the implementation; its table was dropped by `20261208130000_drop_password_reset_tokens`) |

- Participants match the [class diagram](./class-diagram.md): `AuthMiddleware`, `AuthService` and `LessonPlanService` are the same classes. The API Gateway is the HTTP layer that hosts `AuthMiddleware`. `LessonPlanRepository` is folded into the `LessonPlanService` → PostgreSQL messages to keep the diagrams readable.
- PostgreSQL error codes: `23514` check_violation, `23505` unique_violation, `23503` foreign_key_violation (the last one is used by delete, FR-19).
