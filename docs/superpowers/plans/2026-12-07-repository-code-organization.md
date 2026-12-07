# Repository code organization rollout

## Objective

Apply `../specs/2026-12-07-code-organization.md` across the handwritten code in
`apps/activity`, `apps/api`, `apps/bot`, and `packages`, preserving behavior and
runtime ownership. This is a repository-wide assessment followed by bounded,
reviewable refactors where extraction has a stated maintenance benefit. It is
not a request to split every long file or to add a standard set of folders to
every feature.

## Inventory baseline

The initial source inventory found 254 Activity files, 242 API files, 146 Bot
files, and 144 package files (786 total TypeScript/TSX implementation files;
test/spec files excluded from these counts). The repository already organizes code by
Activity layer and game, Nest feature modules, Bot commands/listeners/UI, and
package/domain ownership. Activity also has an architecture test that enforces
layer direction and its small allowed set of barrels.

The size scan surfaced 74 non-test source files at 300+ lines. File size is a
review signal only, not an extraction criterion. Contracts, generated-like
declarations, schema groups, renderers, realtime lifecycle owners, and facades
were inspected by responsibility and callers before selecting candidates.

## Pilot findings

| Runtime / module             | Decision                  | Reason and verification                                                                                                                                                                         |
| ---------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Activity hub `GameCard`      | Keep cohesive             | The card has one view responsibility and composes preview, translated copy, and play link through small child interfaces. Splitting local markup/types would add navigation.                    |
| Activity achievement banners | Existing complex UI pilot | Queue, pause lifecycle, timers, animation, types, constants, and substantial styles already have separate owners. Preserve this as a worked example, not a template.                            |
| API deep research `Frontier` | Extract                   | Query sanitization/deduplication/depth policy and queue ordering form a pure domain operation with a stable seam; it can be maintained and tested independently of model/network orchestration. |
| API `MatchRoom`              | Keep lifecycle owner      | Auth, Colyseus callbacks, membership, host/queue transitions, and game switching share ordering and per-room state. No smaller independent interface was established in this pass.              |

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
- Assess each Nest module and realtime/game session group for independent policy
  or resource ownership before changing it.

### Bot

- Preserve commands/listeners and the Discord/API adapters as runtime seams.
- Move `denseRanks` to a focused domain helper because it is used by both the
  leaderboard screen and admin command; avoid coupling admin ranking behavior
  to the canvas renderer.
- Keep the Termo leaderboard drawing helpers and win-delivery recovery lifecycle
  together; their layout/error sequencing is one responsibility.
- Assess command, listener, service, and UI groups without imposing browser/CSS
  structure on Bot code.

### Packages

- Preserve contract/schema ownership and package exports; derive types from the
  canonical schemas and update all consumers together when a contract module is
  split.
- Assess the Wordle HTTP contract grouping as a candidate because its routes map
  to distinct controllers/features; preserve route objects, schemas, OpenAPI
  metadata, examples, and generated reference behavior.
- Keep database table declarations grouped when they share relation/ownership
  context; keep domain engines cohesive unless a pure algorithm has real callers
  and a smaller useful interface.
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
4. **Remaining inventory:** evaluate the other API integration/game modules,
   Bot startup/commands/UI, and database/domain packages. Implement further
   extractions only when an independent responsibility gains a clear owner;
   record explicit keep-together decisions for high-size or high-risk modules.
5. **Completion audit:** reconcile every inventory area, inspect the final diff,
   run scoped and repository-level checks that the changes require, and report
   any area not migrated or evidence that could not be gathered. Do not claim
   broad conformance from a subset of checks.

## Progress ledger

- [x] Clean branch and approved specification confirmed (`81f5fdb6`).
- [x] Counted source implementation files by runtime/package and inspected the
      largest implementation candidates.
- [x] Read-only audits completed for Activity, API, Bot, and packages.
- [x] Cross-runtime pilot decisions recorded above.
- [x] First API/Bot pilot wave and per-area checks.
- [x] Activity state-owner assessment and justified cards extraction.
- [x] Split Wordle HTTP contract ownership and update all consumers.
- [ ] Remaining API/Bot/package module inventory decisions.
- [ ] Repository-wide completion audit and final commit(s).
