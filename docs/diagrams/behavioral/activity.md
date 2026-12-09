# Activity Diagram: Generate and Save a Lesson Plan

This diagram follows one teacher action from start to finish: generate modules for a topic, review them, and save the plan as a `DRAFT`. It has three swimlanes:

- **Client UI:** the React app in the browser.
- **API Gateway:** the Node.js HTTP routes and JWT checks.
- **Backend Service & Database:** lesson-plan service functions, shared templates and PostgreSQL.

**Implemented vs planned.** Green nodes work today in the frontend and API. `POST /api/lesson-plans/generate` validates, builds modules from local templates, and saves the draft and modules in one nested Prisma write. The author-scoped list, detail and delete endpoints are also implemented. Dashed nodes are **Planned (v0.3+)**.

## Diagram

```mermaid
flowchart TB
    subgraph GW["API Gateway"]
        G1{"Access token valid?<br/>signature ok, age under 15 min"}
        G2["Route to<br/>validate, generate and save"]
        G3["401 Unauthorized"]
        G4["Route list/detail/delete<br/>with caller identity"]
    end

    subgraph BE["Backend Service and Database"]
        B1["Validate subject, grade,<br/>topic and language"]
        B2{"Request valid?"}
        B3["Build six modules<br/>from shared templates"]
        B4["Nested Prisma create:<br/>DRAFT plan + ordered modules<br/>including objective text"]
        B5{"Write succeeded?"}
        B6["400 Bad Request<br/>{error, fieldErrors}"]
        B7["200 OK + saved plan<br/>and generated modules"]
        B8{"List, detail or delete?"}
        B9["List WHERE authorId<br/>ORDER BY createdAt DESC"]
        B10["SELECT plan by id + authorId"]
        B11{"Owned plan exists?"}
        B12["Return plan detail"]
        B13{"Draft and unscheduled?"}
        B14["DELETE by id + authorId"]
        B15["204 No Content"]
        B16["404 Not Found"]
        B17["409 Conflict"]
    end

    subgraph UI["Client UI (React)"]
        Start(("Start"))
        U1["Teacher selects subject<br/>and types topic"]
        U2{"Topic valid?<br/>trimmed, 1 to 80 chars"}
        U3["Live region: 'Enter a topic before<br/>generating a lesson plan.'<br/>focus topic field"]
        U4["Live region: 'Building lesson plan<br/>modules...' and disable button"]
        U5["POST /api/lesson-plans/generate<br/>Authorization: Bearer JWT"]
        U6["Render saved plan<br/>with up to 6 stages"]
        U7["Future UI uses:<br/>GET /api/lesson-plans<br/>GET /api/lesson-plans/{id}<br/>DELETE /api/lesson-plans/{id}"]
        U8["Show own plans or<br/>delete eligible draft"]
        UE1["Live region: 'Your session has<br/>expired. Please log in.'<br/>show login form"]
        UE2["Show field-level validation<br/>or server error"]
        UE3["Show not found or<br/>cannot-delete response"]
        Stop(("End"))
    end

    Start --> U1 --> U2
    U2 -- "no" --> U3 --> U1
    U2 -- "yes" --> U4 --> U5 --> G1
    G1 -- "no" --> G3 --> UE1 --> Stop
    G1 -- "yes" --> G2 --> B1 --> B2
    B2 -- "no" --> B6 --> UE2
    B2 -- "yes" --> B3 --> B4 --> B5
    B5 -- "no" --> UE2
    B5 -- "yes" --> B7 --> U6 --> Stop
    U6 -. "future plan manager" .-> U7 --> G4 --> B8
    B8 -- "list" --> B9 --> U8 --> Stop
    B8 -- "detail or delete" --> B10 --> B11
    B11 -- "no" --> B16 --> UE3
    B11 -- "yes: GET" --> B12 --> U8 --> Stop
    B11 -- "yes: DELETE" --> B13
    B13 -- "no" --> B17 --> UE3
    B13 -- "yes" --> B14 --> B15 --> U8 --> Stop

    classDef implemented fill:#dcfce7,stroke:#15803d,stroke-width:2px,color:#14532d
    classDef planned fill:#ffffff,stroke:#64748b,stroke-width:1.5px,stroke-dasharray:6 4,color:#1e293b
    classDef error fill:#fee2e2,stroke:#b91c1c,stroke-width:1.5px,stroke-dasharray:6 4,color:#7f1d1d
    classDef errorImplemented fill:#fee2e2,stroke:#b91c1c,stroke-width:2px,color:#7f1d1d
    classDef bar fill:#111827,stroke:#111827,color:#ffffff
    classDef terminal fill:#111827,stroke:#111827,color:#ffffff
    class U1,U2,U3,U4,U5,U6,G1,G2,G4,B1,B2,B3,B4,B5,B6,B7,B8,B9,B10,B11,B12,B13,B14,B15,B16,B17 implemented
    class U7,U8 planned
    class UE2,UE3 errorImplemented
    class UE1,G3 error
    class Start,Stop terminal
```

**Legend.** Each subgraph is one swimlane. Green = Implemented. Dashed white = Planned (v0.3+). Red = error branch (solid border Implemented, dashed Planned). Black circles = start / end.

## How the prototype differs today

| Step in diagram | Current behaviour |
| --- | --- |
| U5 → G1 → G2 | The authenticated browser calls the API generation route. A `401` triggers the existing one-time refresh/retry behavior. |
| B1 → B7 | The API applies shared validation, builds six translated stages and returns them with the saved `DRAFT` plan. |
| U7 → B9/B10 | The **My plans** view shows loading, empty, error and list states, and opens an owned plan. The API filters list/detail/delete routes by the authenticated author. Missing or other teachers' plans return `404`; deleting a non-draft or scheduled plan returns `409`. |

## Notes / Traceability

| Diagram element | FR / NFR | Status |
| --- | --- | --- |
| U1 to U3 (topic validation, focus, live region) | FR-01, FR-02, FR-03, NFR-AC1 | Implemented |
| U4, U6 (loading and success announcements) | FR-04, FR-05 | Implemented |
| B1/B2/B6 (shared request validation) | FR-02, FR-03, FR-10 | Implemented |
| G1/G3 (token check, `401`, re-login) | FR-08, FR-09, NFR-S2 | Implemented (`frontend/apiClient.js` refreshes once on `401`, then shows the sign-in page) |
| B3/B4/B5/B7 (template generation and atomic plan/module create) | FR-04, FR-10 | Implemented |
| U7/B8/B9/B10 (author-scoped list and detail) | FR-13 | Implemented (API and UI) |
| B11/B12/B13/B14/B15 (author-scoped eligible delete) | FR-19 | Implemented (API and UI confirmation) |
| External AI, publishing and objective linking | NFR-P2, FR-11, FR-12, FR-14 | Planned (v0.3+) |

- Plan endpoints `POST /api/lesson-plans/generate`, `GET /api/lesson-plans`, `GET /api/lesson-plans/{id}` and `DELETE /api/lesson-plans/{id}` match the SRS API table. The AI-assistant edit (`POST /api/lesson-plans/{id}/assistant`, `PUT /api/lesson-plans/{id}`) is a separate flow shown in SEQ-5 and is consistent with the same table (specifications.md §7.1) and the [sequence diagrams](../structural/sequence.md).
- Progress and success use a polite `role="status"` region; generation and saved-plan errors use `role="alert"` so screen-reader users hear the outcome (NFR-AC1).
- Related use cases: UC-01, UC-02, UC-03, UC-05, UC-07, UC-11 ([use-case.md](./use-case.md)).
