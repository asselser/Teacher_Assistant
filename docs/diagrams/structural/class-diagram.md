# Class Diagram

The class model has two views:

1. **Domain model:** one class per Prisma model (11) and two enumerations. Attribute names are the Prisma field names, with the database column in `snake_case` (see [database-schema.md](../../database-schema.md)). Types map as follows: `String @db.Uuid` → `UUID`, `Int` / `SmallInt` → `int`, `DateTime` (`@db.Timestamptz` / `@db.Date`) → `DateTime`, `Boolean` → `Boolean`, `String` / `Text` / `VarChar` → `String`. A trailing `?` marks an optional (nullable) attribute.
2. **Services and dependencies:** the service, repository and client classes from the [CRC cards](./crc-cards.md) and how they depend on the domain.

Visibility: `-` private, `+` public, `#` protected. Attributes are private and exposed through methods. Value objects (`AuthContext`, `TokenPair`) have public read-only fields.

**Status.** All domain **attributes** are Implemented as the Prisma schema. View 2 is a conceptual service model; plan generation and author-scoped create/list/read/delete operations are implemented in `server/index.js` and `server/lessonPlanService.js`. Plan editing, lifecycle transitions, objective linking and the separate repository abstraction remain Planned (v0.3+).

## View 1: Domain model

```mermaid
classDiagram
    direction TB

    class UserRole {
        <<enumeration>>
        TEACHER
        ADMIN
    }
    class LessonPlanStatus {
        <<enumeration>>
        DRAFT
        PUBLISHED
        ARCHIVED
    }

    class User {
        -UUID id
        -String email
        -String passwordHash
        -String firstName
        -String lastName
        -UserRole role
        -Boolean isActive
        -DateTime createdAt
        -DateTime updatedAt
        -int failedLoginAttempts
        -DateTime lastFailedLoginAt
        -DateTime lockedUntil
        +fullName() String
        +isAdmin() Boolean
        +deactivate() void
    }
    class RefreshToken {
        -UUID id
        -UUID userId
        -String tokenHash
        -DateTime expiresAt
        -DateTime revokedAt
        -UUID replacedById
        -DateTime createdAt
    }
    class PasswordResetToken {
        -UUID id
        -UUID userId
        -String tokenHash
        -DateTime expiresAt
        -DateTime usedAt
        -DateTime createdAt
    }
    class Subject {
        -int id
        -String code
        -String name
        +getCode() String
    }
    class TeacherSubject {
        -UUID userId
        -int subjectId
        -DateTime assignedAt
    }
    class ClassGroup {
        -UUID id
        -UUID teacherId
        -String name
        -int gradeLevel
        -String academicYear
        -int studentCount
        -DateTime createdAt
        +schedule(plan: LessonPlan, scheduledOn: DateTime) ClassLesson
    }
    class LearningObjective {
        -UUID id
        -int subjectId
        -String code
        -int gradeLevel
        -String description
        +belongsTo(subjectId: int) Boolean
    }
    class LessonPlan {
        -UUID id
        -UUID authorId
        -int subjectId
        -String topic
        -int gradeLevel
        -int durationMinutes
        -LessonPlanStatus status
        -DateTime createdAt
        -DateTime updatedAt
        +addModule(module: LessonPlanModule) void
        +linkObjectives(objectives: List~LearningObjective~) void
        +canPublish() Boolean
        +isTaught() Boolean
        +publish() void
        +unpublish() void
        +archive(actor: User) void
        +restore() void
    }
    class LessonPlanObjective {
        -UUID lessonPlanId
        -UUID objectiveId
    }
    class LessonPlanModule {
        -UUID id
        -UUID lessonPlanId
        -int position
        -String title
        -String objectives
        -String activity
        -int durationMinutes
    }
    class ClassLesson {
        -UUID id
        -UUID lessonPlanId
        -UUID classGroupId
        -DateTime scheduledOn
        -String? notes
        -DateTime createdAt
    }

    User "1" *-- "0..*" RefreshToken : signs in with
    User "1" *-- "0..*" PasswordResetToken : recovers with
    User "1" *-- "0..*" TeacherSubject : teaches
    Subject "1" --> "0..*" TeacherSubject : taught by
    User "1" *-- "0..*" ClassGroup : owns
    Subject "1" --> "0..*" LearningObjective : defines
    User "1" --> "0..*" LessonPlan : authors
    Subject "1" --> "0..*" LessonPlan : classifies
    LessonPlan "1" *-- "1..*" LessonPlanModule : consists of
    LessonPlan "1" *-- "0..*" LessonPlanObjective : targets
    LearningObjective "1" --> "0..*" LessonPlanObjective : targeted by
    LessonPlan "1" --> "0..*" ClassLesson : taught as
    ClassGroup "1" *-- "0..*" ClassLesson : hosts

    User ..> UserRole
    LessonPlan ..> LessonPlanStatus
```

## View 2: Services and dependencies

```mermaid
classDiagram
    direction LR

    class ApiClient {
        <<frontend>>
        -String baseUrl
        -TokenStore tokenStore
        +get(path: String, query: Object) Promise~Response~
        +post(path: String, body: Object) Promise~Response~
        +patch(path: String, body: Object) Promise~Response~
        +delete(path: String) Promise~Response~
        -refreshAndRetry(request: Request) Promise~Response~
    }
    class AuthMiddleware {
        <<gateway>>
        -TokenService tokenService
        +handle(request: Request, next: Handler) void
        +requireRole(role: UserRole) Handler
    }
    class AuthService {
        <<service>>
        -UserRepository userRepository
        -PasswordHasher passwordHasher
        -TokenService tokenService
        +register(email: String, password: String, firstName: String, lastName: String) User
        +login(email: String, password: String) TokenPair
        +logout(refreshToken: String) void
        -recordFailedAttempt(user: User) void
    }
    class TokenService {
        <<service>>
        -String signingKey
        -int accessTtlSeconds
        -int refreshTtlSeconds
        +issue(user: User) TokenPair
        +verifyAccess(accessToken: String) AuthContext
        +rotate(refreshToken: String) TokenPair
        +revoke(refreshToken: String) void
    }
    class AuthContext {
        <<value object>>
        +UUID userId
        +UserRole role
    }
    class TokenPair {
        <<value object>>
        +String accessToken
        +String refreshToken
        +DateTime accessExpiresAt
    }
    class PasswordResetService {
        <<service>>
        -int linkLifetimeMs
        -int resendIntervalMs
        +requestPasswordReset(email: String, language: String) void
        +resetPassword(token: String, password: String) void
    }
    class Mailer {
        <<client>>
        +sendPasswordResetEmail(to: String, firstName: String, link: String, language: String) void
    }
    class LessonPlanService {
        <<service>>
        +createGenerated(authorId: UUID, input: CreateLessonPlanInput) LessonPlan
        +listMine(authorId: UUID) List~LessonPlan~
        +findMine(authorId: UUID, planId: UUID) LessonPlan
        +deleteMine(authorId: UUID, planId: UUID) void
        +update(context: AuthContext, planId: UUID, input: UpdateLessonPlanInput) LessonPlan
        +changeStatus(context: AuthContext, planId: UUID, event: String) LessonPlan
        +linkObjectives(context: AuthContext, planId: UUID, objectiveIds: List~UUID~) void
    }
    class LessonPlanGenerator {
        <<service>>
        -ContentServiceClient contentClient
        -int maxModules
        +generate(subjectName: String, topic: String) List~LessonPlanModule~
        -toModule(item: ContentItem, index: int) LessonPlanModule
    }
    class ContentServiceClient {
        <<client>>
        -String endpoint
        -int timeoutMs
        +fetchContent(subjectName: String, topic: String) List~ContentItem~
    }
    class LessonPlanRepository {
        <<repository>>
        -PrismaClient prisma
        +findById(id: UUID) LessonPlan
        +findByAuthor(authorId: UUID, page: int) List~LessonPlan~
        +saveWithModules(plan: LessonPlan) LessonPlan
        +updateStatus(id: UUID, status: LessonPlanStatus) void
        +delete(id: UUID) void
        #mapDbError(error: Error) DomainError
    }
    class LessonPlan {
        <<entity>>
    }
    class LessonPlanModule {
        <<entity>>
    }
    class User {
        <<entity>>
    }

    ApiClient ..> AuthMiddleware : HTTPS /api/*
    AuthMiddleware ..> TokenService : verifies with
    AuthMiddleware ..> AuthContext : creates
    AuthService ..> TokenService : issues via
    AuthService ..> User : loads
    TokenService ..> TokenPair : creates
    PasswordResetService ..> Mailer : emails link via
    PasswordResetService ..> User : sets password of
    PasswordResetService ..> TokenService : revokes sessions like
    LessonPlanService ..> LessonPlanGenerator : delegates generation
    LessonPlanService ..> LessonPlanRepository : persists via
    LessonPlanService ..> AuthContext : authorises with
    LessonPlanService ..> LessonPlan : applies transitions
    LessonPlanGenerator ..> ContentServiceClient : fetches via
    LessonPlanGenerator ..> LessonPlanModule : creates
    LessonPlanRepository ..> LessonPlan : loads and saves
```

## Notes / Traceability

### Why composition, aggregation or association

The relationship kind follows the foreign key's `ON DELETE` rule in the migration, so the diagram and the database cannot disagree.

| Kind | Mermaid | Used for | FK rule | Reason |
| --- | --- | --- | --- | --- |
| **Composition** (filled diamond) | `*--` | LessonPlan → LessonPlanModule, LessonPlan → LessonPlanObjective, ClassGroup → ClassLesson, User → ClassGroup, User → TeacherSubject, User → RefreshToken, User → PasswordResetToken | `ON DELETE CASCADE` | The part cannot exist without the whole and is deleted with it. |
| **Association** (arrow) | `-->` | User → LessonPlan, Subject → LessonPlan / LearningObjective / TeacherSubject, LearningObjective → LessonPlanObjective, LessonPlan → ClassLesson | `ON DELETE RESTRICT` | Independent lifecycles: the referenced object must not be deleted while it is in use. |
| **Dependency** (dashed) | `..>` | Entities → enums, and every service arrow in View 2 | none | Uses the type, but does not own a reference to it. |

### Cardinalities vs Prisma

| Association | Cardinality | Prisma evidence |
| --- | --- | --- |
| User → LessonPlan | `1` to `0..*` | `LessonPlan.authorId String` (required) + `User.lessonPlans LessonPlan[]` |
| User → RefreshToken | `1` to `0..*` | `RefreshToken.userId String` (required) + `User.refreshTokens RefreshToken[]` |
| User → PasswordResetToken | `1` to `0..*` | `PasswordResetToken.userId String` (required) + `User.passwordResetTokens PasswordResetToken[]` |
| LessonPlan → LessonPlanModule | `1` to `1..*` | required `lessonPlanId`. The minimum of 1 is a business rule (FR-10, state-machine guard T1). |
| LessonPlan ↔ LearningObjective | N:M through `LessonPlanObjective` | `@@id([lessonPlanId, objectiveId])` |
| LessonPlan ↔ ClassGroup | N:M through `ClassLesson` | `@@unique([classGroupId, scheduledOn, lessonPlanId])` |
| User ↔ Subject | N:M through `TeacherSubject` | `@@id([userId, subjectId])` |

### Other notes

- **Enums.** `UserRole` and `LessonPlanStatus` are stored as `VARCHAR` with CHECK constraints (`users_role_chk`, `lesson_plans_status_chk`), not as PostgreSQL enums. Their values are identical to the enum literals here.
- **State machine.** `LessonPlan.publish()`, `unpublish()`, `archive(actor)` and `restore()` implement transitions T4, T6, T7 and T8 from the [state machine](../behavioral/state-machine.md). `canPublish()` is the T4 guard.
- **Supporting types.** View 2 names some types without drawing them: `Request`, `Response`, `Handler`, `TokenStore`, `PrismaClient`, `ContentItem`, `CreateLessonPlanInput`, `UpdateLessonPlanInput`, `DomainError`, `UserRepository` and `PasswordHasher`. They are framework or DTO types, left out to keep the diagram readable.
- **v0.3 additions.** View 1 includes the session fields on `User` and the `RefreshToken` class from migration `20261126000000_auth_sessions`, and the `PasswordResetToken` class from migration `20261130000000_password_reset` (FR-23, FR-24). Both are composed into `User` because their rows are deleted with the user (`ON DELETE CASCADE`).
- **v0.5 scope.** The quiz and flashcard classes (`Quiz`, `QuizQuestion`, `QuestionOption`, `FlashcardDeck`, `Flashcard`), the `QuestionType` enumeration and the aggregation relationships to them were removed together with their tables (migration `20261209000000_remove_quizzes_flashcards`). No relationship uses aggregation any more.
- Traceability: View 1 implements DM-01 to DM-04 in UML form. View 2 covers FR-01 to FR-19, FR-23 and FR-24 through the use cases listed in [crc-cards.md](./crc-cards.md#notes--traceability).
