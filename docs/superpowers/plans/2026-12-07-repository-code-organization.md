# Repository code organization rollout

## Objective

Apply `../specs/2026-12-07-code-organization.md` across the handwritten code in
`apps/activity`, `apps/api`, `apps/bot`, and `packages`, preserving behavior and
runtime ownership. This is a repository-wide assessment followed by bounded,
reviewable refactors where extraction has a stated maintenance benefit. It is
not a request to split every long file or to add a standard set of folders to
every feature.

## Inventory baseline

The initial source inventory and closeout were incomplete and are withdrawn.
The user review correctly identified that the prior pass examined selected
large modules and a limited set of ownership groups, not the whole codebase. A
new tracked-file inventory and area-by-area coverage audit is in progress;
reconciled counts and dispositions will replace this section after verification.

## Pilot findings

| Runtime / module              | Decision                  | Reason and verification                                                                                                                                                                                                                                             |
| ----------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Activity hub `GameCard`       | Keep cohesive             | The card has one view responsibility and composes preview, translated copy, and play link through small child interfaces. Splitting local markup/types would add navigation.                                                                                        |
| Activity achievement banners  | Existing complex UI pilot | Queue, pause lifecycle, timers, animation, types, constants, and substantial styles already have separate owners. Preserve this as a worked example, not a template.                                                                                                |
| Activity cards table          | Extract                   | Protocol-to-view transitions now have a reducer/hook owner; direct tests cover legal selection retention and clearing invalid selections.                                                                                                                          |
| API deep research `Frontier`  | Extract                   | Query sanitization/deduplication/depth policy and queue ordering form a pure domain operation with a stable seam; it can be maintained and tested independently of model/network orchestration.                                                                     |
| API HTML page parsing         | Extract                   | Title, same-host links, and HTML-to-Markdown conversion now live in `html-parser.ts`; fetch, redirects, URL safety, body bounds, and PDF handling remain with the fetcher. Existing integration tests (24) pass.                                                     |
| API maze projection           | Extract                   | Pure fog visibility and viewport construction now live in `maze-viewport.ts`; database locking and move transactions remain in `MazeService`. Typecheck/lint pass; no focused viewport test existed.                                                                  |
| API `MatchRoom`               | Keep lifecycle owner      | Auth, Colyseus callbacks, membership, host/queue transitions, and game switching share ordering and per-room state. No smaller independent interface was established in this pass.                                                                                    |
| API Last.fm service           | Keep cohesive for now      | Queue retry, user/session state, and signed transport share credentials and durable row transitions; extracting it would create a service dependency without an independently owned queue boundary today. Revisit if queue operations gain another caller or separate lifecycle. |
| Bot `/admin termo`            | Extract                   | The subgroup's command handling now has its own module; `/admin` remains the metadata-aware router for status, Termo, and wordlist groups. Bot typecheck/lint pass.                                                                                                  |
| Bot `ready` schedulers        | Extract ownership         | Timeout/interval tracking and idempotent cleanup now have a dedicated lifecycle owner; scheduling order remains coordinated by `ReadyListener`. Focused shutdown test passes.                                                                                       |
| Bot leaderboard renderer      | Keep cohesive             | The podium is currently a private part of the single leaderboard image renderer and shares its local styles, avatar layout, and `CanvasNode` helpers. Moving it would require exposing renderer internals without a second caller.                                  |
| Package Wordle schema         | Keep cohesive for now      | The FK graph spans global and community projections and the schema index is consumed by Drizzle, DB typing, and ETL discovery. Split only when independent ownership pain justifies the new import surface and after checking migration/discovery behavior.           |
| Package Pong engine           | Keep lifecycle owner      | Simulation phases mutate one state and rulesets already have a separate owner; no narrow mechanic boundary was found without exposing broad mutable state.                                                                                                        |

## Repository inventory and disposition

### Activity

- Preserve `app`, `platform`, `shared`, `i18n`, `features`, and per-game ownership;
  continue enforcing allowed dependency direction with `src/architecture.test.ts`.
- Keep game entry points and small feature views cohesive. Existing Wordle state,
  audio, API, and component folders already describe meaningful owners.
- Keep `PongBoard` as its current session/canvas lifecycle owner: it already
  delegates netcode, input attachment, and rendering scene ownership, while one
  session-scoped effect coordinates ordering-sensitive cleanup. Another hook
  would add a wide interface without a separate caller or resource owner.
- Continue assessing the cards table protocol/view state. It is a candidate for
  a focused owner if extraction can reduce the table's message/state surface and
  make the selected-card broadcast invariant directly testable.
- Assess every top-level feature/game group; do not move game internals across
  the enforced layer or game entry-point seams just to normalize folder layout.

### API

- Preserve Nest feature modules, controller decorators, DI/provider registration,
  auth, transactions, and source contracts.
- Extract the pure deep-research frontier policy; move Wordle wordlist review
  endpoints into a dedicated controller while preserving `/wordle` routes,
  decorators, guards, and contract bindings.
- Keep `MatchRoom` as lifecycle/state owner and `WordleService` as app-facing
  facade; their internal service families already have separate owners.
- Keep transactionally coupled gamification and session state transitions with
  their service/room owners. The maze viewport projection and HTML parser were
  extracted because each has a pure, bounded input/output contract.
- Keep the Last.fm integration grouped until its durable queue gains an
  independent lifecycle/caller; its current retry path shares session state,
  credentials, and transport behavior with the service.

### Bot

- Preserve commands/listeners and the Discord/API adapters as runtime seams.
- Move `denseRanks` to a focused domain helper because it is used by both the
  leaderboard screen and admin command; avoid coupling admin ranking behavior
  to the canvas renderer.
- Keep the Termo leaderboard as one image renderer, including its private
  podium composition helpers; the pieces share local canvas styles and have no
  independent caller. Keep win-delivery recovery sequencing with its owner.
- Give `/admin termo` its own handler module while retaining `/admin` as the
  Sapphire metadata/router boundary. Keep ready startup ordering in the
  listener, with timer registration and cleanup owned by `readySchedulers`.
- Assess command, listener, service, and UI groups without imposing browser/CSS
  structure on Bot code.

### Packages

- Preserve contract/schema ownership and package exports; derive types from the
  canonical schemas and update all consumers together when a contract module is
  split.
- Assess the Wordle HTTP contract grouping as a candidate because its routes map
  to distinct controllers/features; preserve route objects, schemas, OpenAPI
  metadata, examples, and generated reference behavior.
- Keep the Wordle database declarations together until global/community schema
  ownership can be split without creating reverse imports or breaking Drizzle
  and ETL discovery. Keep Pong's mutable match engine and the one-off SQLite
  import pipeline cohesive; their phases share one state/transaction owner.
- Assess each package source group and retain runtime independence.

## Planned implementation waves

1. **Pilot and smallest shared owner — complete (`TBD`):** extract the API
   frontier policy, move the wordlist review routes into their owning controller,
   and move Bot dense ranking out of the canvas/UI layer; record Activity's
   simple-view and Pong lifecycle keep decisions. API research/contract/parity
   tests (59 + 23), Bot tests (273), API/Bot typechecks and lint, docs generation,
   and formatting passed. Docs build reports existing chunk-size, empty i18n,
   missing 404 entry, and missing sitemap `site` warnings.
2. **Activity state ownership — complete in this commit:** extract cards
   protocol-to-view transitions into `useCardTableView` with direct coverage for
   the selected-card invariant. Keep `PongBoard` as its session/canvas lifecycle
   owner after confirming its netcode, input, and scene already have separate
   owners and another hook would expose a wide interface. Activity architecture,
   full test suite (352 pass, 10 optional WebSocket skips), typecheck, and build
   passed. Lint reports the same three existing synchronous-effect warnings in
   achievement queue/hold and Wordle board files.
3. **Wordle HTTP contract ownership — complete in this commit:** split the
   1,840-line contract source into schemas, shared documentation metadata, and
   progression, community, notification, gameplay, admin, and delivery modules.
   Updated every runtime/test caller and the current feature guide. The OpenAPI
   scanner now finds nested modules while preserving existing operation IDs.
   Contract and API typechecks/lint passed; full API tests (1,820), Contracts
   tests (20), Bot tests (273), Activity tests (352 + 10 optional skips), and
   docs generation/link checks passed. Generated OpenAPI retains the prior
   `wordle_<contract>` operation IDs. Existing docs warnings are listed above.
4. **Inventory audit — reopened:** three independent readers are mapping every
   tracked code-bearing area, including small modules, tests, scripts, and
   configuration. The prior size scan is not sufficient evidence for
   repository-wide coverage.
5. **Completion audit — pending:** reconcile exact tracked-file counts and
   ownership dispositions, inspect the final diff, and run checks for the full
   set of adopted areas. Do not describe prior selective checks as repository-
   wide verification.

## Progress ledger

- [x] Clean branch and approved specification confirmed (`81f5fdb6`).
- [ ] Rebuild exact tracked-file counts and audit all assigned areas. The
      previous completion statement is withdrawn after the user's review.
- [x] Cross-runtime pilot decisions recorded above.
- [x] First API/Bot pilot wave and per-area checks.
- [x] Activity state-owner assessment and justified cards extraction.
- [x] Split Wordle HTTP contract ownership and update all consumers.
- [x] Extract HTML document parsing from API page fetching; preserve the
      integrated fetcher behavior (24 focused tests passed).
- [x] Isolate ready-listener timer ownership and idempotent shutdown cleanup
      (`readyShutdown.spec.ts` passed).
- [x] Extract the pure maze viewport projection from the API DB/session owner;
      typecheck, lint, and formatting passed. No focused viewport test existed.
- [ ] Reconcile keep/extract decisions for every area in the tracked inventory.
- [x] Extract `/admin termo` handlers from the metadata-aware router; Bot
      typecheck, lint, and formatting passed.
- [ ] Finish a repository-wide inventory and reconcile every area's coverage.
- [ ] Run final scoped checks for all adopted changes. Prior builds/typechecks
      are evidence only for the changes they covered.
