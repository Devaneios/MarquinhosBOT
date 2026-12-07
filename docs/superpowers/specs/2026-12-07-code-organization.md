# Code organization across MarquinhosBOT

Revised: 2026-12-07. Status: implementation-ready specification.

## Purpose and scope

Organize code around cohesive features with clear ownership, small interfaces,
and a reasonable cost to understand and change them. Separate responsibilities
when extraction provides a concrete benefit; keep tightly related implementation
close together when splitting it would mainly add navigation and imports.

This specification governs new handwritten modules and structural refactors in
`apps/activity`, `apps/api`, `apps/bot`, and `packages`. Existing code adopts it in
scoped changes. It defines required architectural constraints and local project
conventions, not a universal industry-standard directory layout.

The [achievement banner module](../../../apps/activity/src/shared/achievements)
is a worked example for complex interactive presentation: queue ownership,
pausing, timers, canvas effects, and styles have distinct responsibilities.
Its exact file count and layout are not a template every feature must reproduce.
Existing files do not need to be merged or split merely to resemble this example.

## Maintainer stories

1. As a maintainer, I want related behavior and its settings close together so
   that I can understand and change a feature without visiting unrelated files.
2. As a contributor, I want complex behavior to have clear ownership so that
   its dependencies and cleanup obligations are easy to find.
3. As a player, I want reorganization to preserve the current game and appearance
   so that maintenance does not change the experience unexpectedly.
4. As a backend maintainer, I want conventions adapted to server code so that
   consistency does not introduce browser concepts into server modules.
5. As a reviewer, I want an extraction to explain its benefit and show that
   behavior stayed intact so that I can judge the resulting design.

## Required architectural constraints

These apply regardless of file layout:

- **Feature ownership:** related behavior stays in its owning feature. Promote
  code to a shared module when actual independent consumers need the same
  behavior and invariants. Similar names or file shapes alone do not establish
  shared ownership.
- **One authoritative definition:** contracts, schemas, domain rules, settings,
  and shared values have one owning source. Derive types from schemas and
  contracts instead of maintaining parallel handwritten copies.
- **Dependency direction:** preserve package and runtime boundaries and keep
  runtime dependencies acyclic. In Activity,
  [the architecture checks](../../../apps/activity/src/architecture.test.ts)
  continue to govern layers, game entry points, and allowed barrels.
- **Small interfaces:** callers learn only what they need. Keep implementation
  details internal, use type-only imports where appropriate, and document
  caller-visible invariants, side effects, cleanup, authorization, and failures
  in TSDoc as required by [AGENTS.md](../../../AGENTS.md).
- **Behavior preservation:** structural changes preserve contracts, game rules,
  appearance, timing, accessibility behavior, error handling, resource cleanup,
  and persisted data unless a separate behavioral change is explicitly scoped.

TypeScript configuration, framework metadata, and transport declarations remain
constraints, not preferences. For example, Activity's `erasableSyntaxOnly`
setting constrains state identifier syntax; Nest decorators and DI tokens must
retain their runtime behavior. Moving a declaration must not change its runtime
availability, initialization order, or wire representation.

## Decide whether extraction earns its cost

Before splitting code, identify a coherent responsibility and at least one
concrete benefit:

- It hides substantial complexity behind a simpler interface.
- Existing independent callers can reuse the same behavior or invariant.
- It isolates behavior that changes independently, such as a rendering algorithm
  or a resource lifecycle, without forcing callers to understand its internals.
- It makes a difficult view or operation meaningfully easier to read and review.

Then account for the cost: additional imports, exposed declarations, navigation,
dependency edges, and the information a maintainer must reconstruct across files.
Prefer the arrangement that makes the expected maintenance task easier overall.
A shorter source file alone is insufficient evidence of improvement. Smallness
alone is also insufficient reason to reject a useful abstraction, such as a
consumer hook that gives a context a clear, stable interface.

If the benefit cannot be stated concretely, keep the implementation together.
There is no minimum file count, maximum line count, or requirement to create
`types.ts`, `constants.ts`, `contexts.ts`, a styles file, or `hooks/` for every
feature. Locality and clear ownership take precedence over structural symmetry.

## Project conventions

These are the repository's preferred arrangements when the extraction decision
supports them. They are not claims that React, TypeScript, or the industry
requires these particular filenames. Keep an existing equivalent convention
when it provides the same ownership and clarity.

### Constants and configuration

Use feature-local `constants.ts`, a cohesive `*.constants.ts`, or an existing
palette/theme file for settings and named values shared by related operations
or maintained independently. Examples include shared timeouts, limits,
breakpoints, state identifiers, and presentation tokens.

Private algorithm constants may stay beside the algorithm when that is their
only meaningful owner. Computed per-call values stay with their computation.
Name domain-significant values and preserve units such as `*_MS` or `*_PX`;
ordinary syntax literals do not all require extraction.

Keep derived values derived from their source. Mutable caches and contexts are
runtime state. Environment settings remain in the app's configuration schema
and examples; translated copy remains in locale resources. Wire-format tables
remain with their owning contract or codec.

### Types and interfaces

Keep component-specific props, private hook options, helper types, and inferred
results beside their owner when they are used only there and aid understanding.
Use local `types.ts` or a cohesive `*.types.ts` for types shared across feature
files, domain vocabulary, or a substantial interface that benefits from separate
maintenance. Avoid a feature-wide type collection that mixes unrelated owners.

Dedicated type files remain type-only. Use existing schema/contract types and
standard type queries to derive local shapes. Runtime schemas and their inferred
types may stay together in `packages/contracts`; database declarations and
framework-owned metadata retain their source ownership too. Physical separation
must not create a second definition of the same contract.

### Hooks and contexts

Extract custom hooks around concrete behavior, such as a connection, queue,
phase timer, or animation controller. Reuse is one justification; clarifying
substantial behavior for a single caller is another. A generic lifecycle wrapper
or a hook for every individual effect is not the target.

For independently maintained custom hooks, prefer one named hook per file in
local `hooks/use<Name>.ts`, using `.tsx` only when it contains JSX. Small private
hooks may remain beside the owning hook or view if splitting them fails the
extraction decision. Built-in React hooks remain where their state/effects are
owned; pure helpers remain ordinary functions.

Use local `contexts.ts` when providers and consumer hooks need a separate shared
owner. A context may stay with its provider when separating it provides no
benefit and remains compatible with the tooling. Keep component-only files
compatible with Fast Refresh; consumer hooks can expose contexts without routing
imports through component implementations.

Extraction preserves hook call order, dependency arrays, stable callback/ref
identity, pause ownership, and cleanup. Evaluate whether an effect is needed
before abstracting it; moving an unnecessary effect into a hook does not improve
it. A behavior-preserving extraction may retain an existing effect, with any
known concern recorded for a separately scoped correction.

### Styles and presentation

Keep straightforward Tailwind utility classes and one-off dynamic style values
in JSX when they explain the element clearly. A lookup that only renames
`min-w-0` is not a meaningful abstraction by itself.

Extract substantial or reused style variants, palettes, calculations, and CSS
variable mappings into a local presentation file such as `bannerStyles.ts` when
that makes them easier to maintain. These builders remain pure. Share named
style shapes through `types.ts` only when the types need an independent owner;
use properly typed CSS custom properties rather than assertions hiding errors.

Place substantial feature CSS, animations, media queries, and pseudo-elements
in a locally named stylesheet using the app's existing styling mechanism.
Global CSS owns application-wide fonts, tokens, resets, and utilities. Preserve
stylesheet loading, cascade, responsive behavior, and reduced-motion behavior
when extracting styles.

RAF, canvas, observers, and animation handles are behavior with a resource
lifecycle. Keep their implementations and cleanup ownership explicit rather than
hiding them in a style map. Bot renderers use their existing theme/palette and
rendering mechanisms; they do not need CSS or React-style folders.

### Behavior and imports

Separate business rules, rendering algorithms, and infrastructure operations
when the extraction decision supports a clear interface. Small views and simple
operations may keep their local helpers together. Keep networking, persistence,
and authorization owned by the established adapters/services rather than
spreading them across presentation helpers.

Within a feature, prefer direct relative imports from the owning file; retain
established aliases and package exports for external callers. Existing supported
entry points may encapsulate internal files. Internal direct imports do not
justify reaching past a package's public interface. Add no barrel or forwarding
wrapper solely to make a file move appear compatible.

## Adapt the structure to its runtime and size

| Area            | Preserve                                                                     | Apply separation where it helps                                                 |
| --------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Activity        | Layer checks, game entry points, locale resources, client contracts          | Complex view behavior, resource-owning hooks, shared types, substantial styles  |
| API             | Nest modules/decorators/DI, guards, transactions, HTTP contracts             | Domain operations, infrastructure responsibilities, cohesive types and settings |
| Bot             | Commands/listeners, registration, API contracts, resources, Discord adapters | Delivery orchestration, rendering algorithms, themes and shared options         |
| Shared packages | Package exports, contract/schema ownership, runtime independence             | Cohesive domain concepts and reusable algorithms/types                          |

A small component may need only its component and test. A complex presentation
module may justify separate hooks, styles, constants, and types. A server feature
retains its framework's controller/service/module structure. These outcomes can
all conform to this specification.

## Adoption and verification

1. **Select one bounded module.** Inspect callers, dependency direction, current
   dirty files, and actual maintenance pain. State the extraction benefit and
   proposed owners. Completion: the scope and benefit are concrete; fewer lines
   per file is not the sole justification.
2. **Establish the relevant baseline.** Run existing behavior tests and capture
   visual or deterministic output when rendering is at risk. Identify preexisting
   failures or warnings. Completion: there is evidence against which to compare
   the behavior being moved.
3. **Move and update callers.** Preserve expressions, runtime order, contracts,
   and resource ownership. Update static/dynamic imports, mocks, and required
   exports, and remove superseded implementations. Completion: one owner per
   moved responsibility and all callers resolve.
4. **Verify and assess the result.** Run affected behavior/architecture checks,
   package typecheck, lint, and production build. Check actual desktop/mobile,
   focus, and motion states when relevant; declaration/output comparison can
   verify pure moves. Completion: no new failures or unexplained differences,
   and the resulting interface is simpler to use or maintain for the stated
   task. Passing tests alone does not prove the design improved.
5. **Commit a reviewable step.** Record what moved, why it helps, validation,
   existing limitations, and remaining scope. Completion: the migration is
   independently reviewable without implying repository-wide conformance.

Before broad adoption, evaluate a small pilot across modules with different
sizes and runtimes, including a simple view and a server/domain operation. The
banner work supplies one complex UI example. Use the pilot to check navigation
cost, interface clarity, change locality, and dependency direction. Adjust the
conventions if they force fragmentation; a pilot may conclude that a module
should stay together. Expand only after this review.

Prioritize subsequent modules by maintenance risk and change frequency. Routine
fixes may leave unrelated legacy organization untouched. New or structurally
refactored code applies this specification's decision criteria, not a mandatory
file template. An inventory must precede any claim of repository-wide adoption.

## Acceptance criteria

- Every extraction states a concrete benefit and has a cohesive owner; shared
  declarations retain one authoritative source.
- Existing interfaces, dependency direction, runtime behavior, and persisted
  data remain intact except for separately scoped changes.
- Relevant tests exercise public behavior rather than mirror the file layout.
  Update moved imports/mocks; add a new regression test only for a real uncovered
  risk. The banner frame fixture is an example of preserving rendering output.
- Affected architecture checks, typecheck, lint, and builds pass without new
  warnings or suppressed checks. Identify preexisting warnings separately.
- The diff records the evidence for both behavior preservation and the claimed
  maintenance benefit, including any check that could not run and why.
- `pnpm --filter @marquinhos/docs build` and `git diff --check` pass.

Security, accessibility, performance, concurrency, and operational reliability
need their own evidence when a change affects them. Folder organization and
passing build/tests do not certify those qualities. Apply the relevant existing
checks to the risk being changed; this spec does not require an unrelated full
system audit for a file move.

## Supporting guidance

These sources support the principles and trade-offs, not one mandatory layout:

- [React: reusing logic with custom hooks](https://react.dev/learn/reusing-logic-with-custom-hooks#keep-your-custom-hooks-focused-on-concrete-high-level-use-cases)
  emphasizes concrete hook purposes rather than generic lifecycle wrappers.
- [Tailwind: styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes)
  supports utility classes in markup, dynamic inline styles, and extraction for
  reusable presentation.
- [Angular: project organization](https://angular.dev/style-guide#organize-your-project-by-feature-areas)
  illustrates feature ownership and colocation. Angular-specific conventions are
  not requirements for this React/Nest repository.

## Out of scope

This specification authorizes no blanket rewrite, feature redesign, dependency
addition, new lint infrastructure, package-level public exports, contract/schema
changes, live data migration, deployment, or generated code/asset reorganization.
The present revision changes guidance only; it does not undo the banner refactor.
Module-specific choices satisfying the decision criteria are conforming choices,
not exceptions that require another policy or routine permission request.
