import { mock } from 'bun:test';

/**
 * Registers a module mock whose exports resolve through `stub` on every call.
 *
 * bun's `mock.module` snapshots a factory's exports when the module is first
 * imported, so this factory returns stable wrapper functions instead of the
 * stub's functions themselves. Tests can therefore replace stub members (or
 * `spyOn` them) after the mock is registered and the mocked module sees the
 * change. The mock exports exactly the stub's own keys.
 *
 * @param path - Module specifier as importers write it; bun matches mocks by
 *   specifier, so alias and relative importers of the same file are not both
 *   covered by one registration.
 */
export function mockModuleWithStub(
  path: string,
  stub: Record<string, (...args: never[]) => unknown>,
): void {
  mock.module(path, () =>
    Object.fromEntries(
      Object.entries(stub).map(([name]) => [
        name,
        (...args: unknown[]) =>
          (stub[name] as (...a: unknown[]) => unknown)(...args),
      ]),
    ),
  );
}
