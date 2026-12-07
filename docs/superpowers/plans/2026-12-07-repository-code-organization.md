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
large modules and a limited set of ownership groups, not the whole codebase.
This audit enumerates tracked code-bearing files by runtime/package and records
keep/extract dispositions below. It is a structural organization audit, not a
line-by-line behavioral review of every implementation and test.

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
| Bot Wednesday image post     | Extract lifecycle         | The Wednesday recurrence, logging, and announcement callback now have a focused listener owner; shared ready-scheduler tracking still owns cancellation. |
| API AI chat prompts          | Extract by feature owner  | Classification, response, agent, thread, persona, and emoji-reaction prompts have separate owners. Literal prompt text was preserved; typecheck/lint and 138 focused tests pass. |
| API MatchRoom tests          | Split test suites         | The mixed integration suite now groups room lifecycle, board/card games, and word games, with common server setup/cleanup; 59 focused tests pass. |
| Deploy Postgres backups      | Extract shared operation  | Both scripts use one helper for custom dump, non-empty check, pg_restore listing, and partial-file cleanup while retaining caller-specific errors; bash syntax and diff checks pass. |
| Activity Wordle board state  | Partial extraction        | Draft persistence, retries, revision conflicts, and inbound results share timing-sensitive lifecycle and remain together. The pure achievement reducer has its own owner and state tests. |
| Bot leaderboard renderer      | Keep cohesive             | The podium is currently a private part of the single leaderboard image renderer and shares its local styles, avatar layout, and `CanvasNode` helpers. Moving it would require exposing renderer internals without a second caller.                                  |
| Package Wordle schema         | Keep cohesive for now      | The FK graph spans global and community projections and the schema index is consumed by Drizzle, DB typing, and ETL discovery. Split only when independent ownership pain justifies the new import surface and after checking migration/discovery behavior.           |
| Package Pong engine           | Keep lifecycle owner      | Simulation phases mutate one state and rulesets already have a separate owner; no narrow mechanic boundary was found without exposing broad mutable state.                                                                                                        |

## Repository inventory and disposition

Counts below come from git ls-files on the audited branch. Tracked totals include
assets, prose, and configuration; source counts are TS/TSX unless stated.
Colocated tests are included in source-tree counts and separately listed. Raw
file counts do not imply equal-depth semantic review.

| Area | Tracked files | Source TS/TSX | Explicit tests | Audit disposition |
| --- | ---: | ---: | ---: | --- |
| apps/activity | 498 | 336 in src + 115 achievement-art | 80 colocated | Enumerated app/features, shared/platform, i18n, registry, all game groups, tests, achievement blueprints/rendering, and public assets. Keep feature/game boundaries and lazy entry points; keep small views cohesive; retain achievement banner as complex UI example. Extract cards view-state and Wordle achievement reducer. |
| apps/api | 525 | 494 TS/TSX | 231 | Enumerated Nest source/modules, tests, scripts, common/config/database/integrations/jobs, realtime, startup, and tooling. Preserve framework/DI/transaction ownership; extract prompt catalogue, HTML parser, maze projection, deep research frontier, and wordlist controller; keep MatchRoom, Wordle facade, Last.fm, and transactional lifecycles cohesive. |

| apps/bot | 247 | 200 TS/TSX | 50 | Enumerated commands, listeners, services, UI/Termo, formatters, preconditions, config, utilities, generator script, and tests. Extract admin Termo handlers and Wednesday announcement lifecycle; keep ready order, leaderboard rendering, and win-delivery recovery with their owners. denseRanks is private to the admin command after current-consumer audit. |
| packages/contracts + packages/api-client | 57 | 51 in src | 4 | Enumerated HTTP and Activity contracts plus client surface. Split Wordle HTTP contracts by feature while preserving schemas, operation IDs, metadata, and package boundaries; keep canonical schemas/types authoritative. |
| packages/database | 80 | 18 in src | 3 | Enumerated DB package source, schema, ETL and 37 migrations. Keep Wordle relational graph, Drizzle discovery, and one-off import transaction together; no migration or public DB boundary change. |
| packages/domain | 120 | 114 in src | 25 | Enumerated domain game groups and tests. Preserve feature ownership and runtime independence; retain Pong's one-state engine and cohesive rule lifecycles, with no extraction found that beat its interface cost. |
| apps/docs | 19 | 2 in src | 0 | Enumerated handwritten docs routes/pages, navigation, and verification inputs. Preserve docs ownership; update relevant feature guide when documented behavior or contract changes. |
| deploy, dev, .github | 21 | 4 TS/TSX + shell/config | 3 dev tests | Enumerated deployment scripts, local tooling, and CI workflows. Extract duplicated verified Postgres dump operation; leave deploy orchestration and environment ownership in their scripts/config. |

Counts do not claim every test body, translation string, generated asset, SQL
statement, or workflow line received semantic review. The audit enumerated the
files and inspected ownership/grouping; deeper behavior review was concentrated
on extraction candidates and their callers. No route, command registration,
environment variable, migration, or public contract was intentionally changed
by the latest structural steps.


### Activity

- Preserve `app`, `platform`, `shared`, `i18n`, `features`, and per-game ownership;
  continue enforcing allowed dependency direction with `src/architecture.test.ts`.
- Keep game entry points and small feature views cohesive. Existing Wordle state,
  audio, API, and component folders already describe meaningful owners.
- Keep `PongBoard` as its current session/canvas lifecycle owner: it already
  delegates netcode, input attachment, and rendering scene ownership, while one
  session-scoped effect coordinates ordering-sensitive cleanup. Another hook
  would add a wide interface without a separate caller or resource owner.
- The cards table protocol/view transition now has a focused hook/reducer owner
  with direct coverage for retaining valid selection and clearing invalid
  selection. Keep draft synchronization and achievement state with the Wordle
  board lifecycle where ordering requires it; the pure achievement reducer is
  independently owned.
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

- Preserve commands/listeners and Discord/API adapters as runtime seams.
- Keep denseRanks private to the admin command: the current-consumer search
  found only that caller, so a shared domain helper would add a dependency edge.
  This corrects the earlier unsupported claim that the leaderboard screen used it.
- Keep the Termo leaderboard as one image renderer, including its private
  podium helpers; keep win-delivery recovery sequencing with its owner.
- Give admin Termo handlers their own module while retaining the metadata-aware
  admin router. Keep ready startup ordering in the listener, timer registration
  and cleanup in readySchedulers, and Wednesday post lifecycle in its listener.
- Enumerate command, listener, service, UI, formatter, precondition, and config
  groups without imposing browser/CSS structure on Bot code.

### Packages

- Preserve contract/schema ownership and package exports; derive types from the
  canonical schemas and update all consumers together when a contract module is
  split.
- Wordle HTTP contracts are split by feature; preserve route objects, schemas,
  OpenAPI metadata, examples, operation IDs, and generated reference behavior.
- Keep the Wordle database declarations together until global/community schema
  ownership can be split without creating reverse imports or breaking Drizzle
  and ETL discovery. Keep Pong's mutable match engine and the one-off SQLite
  import pipeline cohesive; their phases share one state/transaction owner.
- Assess each package source group and retain runtime independence.

## Planned implementation waves

1. **Pilot and smallest shared owner — complete:** extract the API frontier
   policy and wordlist review controller. Keep denseRanks private to its only
   consumer in the admin command; the reopened audit corrected the unsupported
   claim of a second consumer. API/Bot focused checks passed.
2. **Activity state ownership — complete:** extract cards protocol-to-view
   transitions with direct coverage for selected-card retention and clearing.
   Keep PongBoard as its session/canvas lifecycle owner. Activity architecture,
   test suite (352 pass, 10 optional WebSocket skips), typecheck, and build
   passed. Lint reported three existing synchronous-effect warnings.
3. **Wordle HTTP contract ownership — complete:** split the 1,840-line contract
   source into feature modules and shared metadata; update consumers and guide.
   Preserve OpenAPI operation IDs. Contract/API typechecks and lint, API tests
   (1,820), Contracts tests (20), Bot tests (273), Activity tests (352 plus 10
   optional skips), and docs generation/link checks passed. Existing docs build
   warnings: chunk size, empty i18n/404 entry, and missing sitemap site.
4. **Inventory audit — reconciled:** tracked code-bearing areas and grouped
   ownership dispositions are listed above. Three independent readers mapped
   Activity, API/contracts/client, and Bot/domain/database/docs/tooling; findings
   were reconciled against git ls-files. This is an architecture inventory,
   not line-by-line semantic review.
5. **Completion audit — complete:** final API, Bot, Activity, and docs production
   builds passed; docs link validation passed. Docs emitted the previously known
   chunk-size, empty i18n/404, and sitemap-site warnings. Focused tests for
   prompt ownership, MatchRoom grouping, Activity achievement state, ready
   shutdown, and earlier structural pilots passed as recorded above. Shell
   syntax and full-diff whitespace checks passed.

## Progress ledger

- [x] Clean branch and approved specification confirmed (`81f5fdb6`).
- [x] Rebuild tracked-file counts and reconcile every assigned runtime/package
      group against git ls-files; document the coverage boundary explicitly.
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
- [x] Reconcile keep/extract decisions for every area in the tracked inventory.
- [x] Extract `/admin termo` handlers from the metadata-aware router; Bot
      typecheck, lint, and formatting passed.
- [x] Recheck the denseRanks consumer graph and remove the unsupported shared
      ownership claim; keep the function local to its sole admin caller.
- [x] Split MatchRoom tests into lifecycle, board/card-game, and word-game
      suites with one shared server lifecycle helper; 59 focused cases passed.
- [x] Move shared verified Postgres dump mechanics to deploy/lib; bash -n
      and git diff --check passed.
- [x] Final API, Bot, Activity, and docs production builds passed; docs internal
      link validation passed with existing warnings recorded above.
- [x] Final diff inspection and git diff --check passed; no generated docs/build
      output remained in the working tree.
