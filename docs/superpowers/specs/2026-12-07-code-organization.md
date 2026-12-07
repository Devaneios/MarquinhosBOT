# Code organization across MarquinhosBOT

Date: 2026-12-07. Status: implementation-ready specification.

## Purpose and scope

Apply the organization established by the achievement banners to the rest of
MarquinhosBOT: separate presentation, custom hooks, constants, types/interfaces,
styles, and behavior within the feature that owns them. Each responsibility has
one owning source; callers use it directly.

This specification governs new handwritten modules and structural refactors in
`apps/activity`, `apps/api`, `apps/bot`, and `packages`. Existing code adopts it in
scoped changes. Writing this specification does not mean that existing code has
already been migrated or authorize an immediate repository-wide rewrite.

The reference implementation is
[`apps/activity/src/shared/achievements`](../../../apps/activity/src/shared/achievements).
Its layout is the example; its achievement rules, colors, timings, and names are
specific to that feature.

## Maintainer stories

1. As a maintainer, I want to find a feature's behavior, appearance, and settings
   in predictable places so that I can change the right source directly.
2. As a contributor, I want each custom hook to have its own file so that I can
   understand its lifecycle and cleanup without searching a large view file.
3. As a player, I want code reorganization to preserve the current game and
   appearance so that maintenance does not change the experience unexpectedly.
4. As a backend maintainer, I want the same separation adapted to server code so
   that organization stays consistent without adding browser dependencies.
5. As a reviewer, I want a refactor to identify what moved and show that behavior
   stayed intact so that I can assess it without reconstructing the whole feature.

## Organization rules

### Feature ownership

Keep related files under their current owning feature or module. Split by
responsibility inside that location. Create only the files needed by that
feature; a server module has no React hooks or CSS folders.

Promote code to a shared module when independent consumers need the same
behavior and invariants. Similar file shapes alone do not establish shared
ownership. Generic root-level collections of unrelated constants, types, styles,
or helpers are outside this pattern.

Preserve existing architectural directions and runtime ownership. In Activity,
[`architecture.test.ts`](../../../apps/activity/src/architecture.test.ts) remains
an enforceable constraint, including its allowed module entry points. A file
move must not introduce a cross-game dependency, a shared-to-feature import,
or a browser/server dependency in a domain package.

### Constants

Put named fixed values in the owning feature's `constants.ts`, or an existing
clearly named equivalent such as `wordle.constants.ts`. This includes timings,
limits, breakpoints, state identifiers, and deterministic algorithm parameters.
A cohesive existing palette or theme file may remain a separate constants owner.

Keep derived values derived from their owning constant. Preserve units in names
when meaningful, such as `*_MS` or `*_PX`. Use runtime syntax compatible with the
owning package's TypeScript configuration; Activity state identifiers use literal
constant objects and derived union types rather than emitted enums.

Computed per-call values remain in the behavior that computes them. Mutable
caches and React contexts are runtime state, not constants to collect here.
Environment settings remain in their app's configuration schema and examples;
translated product copy remains in locale resources. Existing wire-format tables
stay with the contract or codec that owns their ordering and values.

### Types and interfaces

Put feature-owned named type aliases, interfaces, component props, hook options,
and style shapes in local `types.ts`, or a cohesive existing `*.types.ts` file.
Keep the file type-only: imports used solely for typing use `import type`.
Derive state unions from their constants and caller-facing shapes from existing
contracts or schemas. Avoid parallel handwritten copies of the same data shape.

Contract declarations are an explicit exception to physical separation: runtime
schemas and their inferred request/response types may stay together in
`packages/contracts`. Database declarations and framework-owned metadata retain
similar source ownership. Local `types.ts` may derive or import those types; it
must not become a second contract definition.

Use the existing signatures for straightforward local helpers. A small inferred
return value or an inline type query does not require a new named declaration.
Separate meaningful named types without inventing types just to populate a file.

### Hooks and contexts

Place each named custom React hook in `hooks/use<Name>.ts`, or `.tsx` if it
actually contains JSX. This includes hooks used by only one view and private
custom hooks extracted from a larger lifecycle hook. A composing hook may call
other hooks, while each hook owns its own effects, subscriptions, timers, or refs.
Built-in React hooks remain in the function that needs them. Pure helpers remain
ordinary functions, with no `use` prefix.

Keep shared context objects in local `contexts.ts`. Components define rendering
and providers; consumer hooks read those contexts from their own hook files.
Import hooks directly from their owners instead of reexporting them through
component files. This also keeps component files compatible with Fast Refresh.

Extraction preserves hook call order, dependency arrays, stable callback/ref
identity, pause ownership, and cleanup behavior. Introducing additional effects
or changing when effects run is a behavioral change requiring its own rationale
and verification.

### Styles and presentation

Keep feature CSS, animations, media queries, and pseudo-elements in a locally
named stylesheet such as `banners.css`. Global CSS owns application-wide tokens,
fonts, resets, and utilities, and imports feature styles where required by the
existing loading model. Preserve effective cascade and loading order during moves.

Keep dynamic style builders, CSS variable assignments, and substantial utility
class compositions in a local presentation file such as `bannerStyles.ts`.
Components select semantic class names or call those builders. Style builders
are pure; they do not acquire resources or mutate the DOM. Named style types
belong in `types.ts`. Use typed CSS custom properties instead of type assertions
that hide invalid style keys.

Keep rendering effects that require RAF, canvas, observers, or animation handles
in the effect/renderer implementation, with lifecycle ownership in its hook.
Moving a drawing algorithm into a styles file would conceal its behavior.
For bot image rendering, use the existing theme/palette source and separate
feature drawing parameters and style helpers where applicable; CSS is not needed.

Presentation files do not own game rules, networking, persistence, or user copy.
A component may compose semantic CSS classes in JSX; its file should not also
contain palette tables, animation definitions, or substantial style calculations.

### Behavior, imports, and interfaces

Components render and connect user actions to hooks or feature operations.
Pure algorithms, resource-backed renderers, and persistence/network adapters
remain named implementations in their owning modules. Extract an implementation
when it has a coherent responsibility; keep a small local helper local when it
exists only to explain that implementation.

Import from the actual owner. Within a feature, use direct relative imports;
retain established aliases for callers outside it. Keep runtime dependencies
acyclic, and use type-only imports where possible. Retain barrels only at
existing supported module/package entry points. Moving files does not justify a
new barrel, forwarding wrapper, exported helper, or generic abstraction.

Public interfaces stay small. Document caller-visible invariants, side effects,
cleanup obligations, authorization, and failures in TSDoc when applicable.
Source contracts continue to own transport validation and payload definitions,
as specified by [`AGENTS.md`](../../../AGENTS.md).

## Applying the pattern by runtime

| Area            | Expected application                                                                      | Existing ownership to preserve                                                      |
| --------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Activity        | Components, local hooks, types, constants, contexts, styles, pure behavior files          | Game entry points, platform/shared layers, locale resources and client contracts    |
| API             | Feature services/controllers, local constants/types and cohesive helpers                  | Nest modules, decorators, DI tokens, guards, transactions and route contracts       |
| Bot             | Commands/listeners, orchestration, local constants/types, rendering styles and algorithms | Command registration, API client contracts, resource packaging and Discord adapters |
| Shared packages | Domain behavior and local constants/types organized by feature                            | Package exports, schema/codec ownership, database schema and runtime independence   |

For example, a React feature may contain a view, `types.ts`, `constants.ts`,
`contexts.ts`, a stylesheet, a style builder, and `hooks/`. A Nest feature keeps
its controller/service/module filenames and adds local types/constants as needed.
These are responsibility maps, not mandatory empty directory templates.

## Migration procedure

1. **Choose one owning module.** Record the mixed responsibilities being split,
   its callers, applicable architecture rules, current dirty files, and the
   public behavior that must stay stable. Completion: the change has a bounded
   file set and a stated behavior-preservation check.
2. **Establish evidence before moving code.** Run the relevant existing tests
   and capture the current appearance or deterministic output when styles,
   animation, or rendering will move. Record preexisting failures separately.
   Completion: there is a usable baseline for the behavior at risk.
3. **Move responsibilities and update callers.** Preserve expressions and
   runtime order, update static/dynamic imports and mocks, retain required
   package exports, and remove superseded implementations. Completion: each
   moved declaration has one owner, every caller resolves, and no temporary
   compatibility layer remains solely to hide the move.
4. **Verify the resulting module.** Run affected behavioral tests, architecture
   checks, package typecheck/lint/build, and documentation checks required by
   the repository. For appearance changes, inspect desktop/mobile and relevant
   motion states; for pure moves, compare declarations and existing output
   baselines. Completion: no new failures, unresolved imports, or unaccounted
   visual/behavior differences.
5. **Commit a reviewable step.** Describe the responsibilities moved, any
   necessary exception, verification results, and remaining adoption scope.
   Completion: the module's migration is independently reviewable; incomplete
   repository adoption is not reported as complete.

For an existing-code rollout, first inventory mixed modules and prioritize them
by maintenance risk and change frequency. Migrate one cohesive feature at a time.
Routine fixes may leave unrelated legacy structure untouched; new code added
alongside it follows this pattern. Significant structural changes bring their
selected module into conformance. This specification does not prescribe an
unverified list of files needing migration.

## Verification and acceptance

An adopting change is complete when:

- Named constants, types/interfaces, custom hooks, and style definitions have
  the owners described above, with no duplicate old implementation.
- Components and services use the extracted files through direct imports;
  existing package/module entry points and architecture checks remain valid.
- Product behavior, contracts, visual output, effect timing, resource cleanup,
  error handling, and persisted data remain unchanged unless separately scoped.
- Tests still exercise the public behavior. Update moved imports and mocks;
  avoid tests that merely assert a filename or mirror every extracted helper.
- Typecheck and production build pass for affected packages. Lint introduces no
  new warnings; existing warnings are identified without disabling checks.
- Existing behavior/visual tests pass. A new regression test is added only for
  a real uncovered risk, using the highest useful existing seam. The banner
  particle frame fixture illustrates preserving rendering through extraction.
- `pnpm --filter @marquinhos/docs build` and `git diff --check` pass. The change
  records checks that could not run and their concrete limitation.

Repository-wide adoption is complete only after an inventory shows that all
selected handwritten modules conform or have an explicit, justified exception.
A passing banner test or a formatting-only change is not evidence of that state.

## Out of scope

This specification does not authorize feature redesign, new dependencies,
repository-wide automatic rewrites, new lint infrastructure, new package-level public exports,
changes to contracts or schemas, migrations of live data, deployment, or changes
to generated code/assets. Necessary exceptions are explained in the adopting
diff, with the owning source and reason; they do not require a parallel policy.
