# Code rules

The rules that a tool enforces, so that breaking one fails `pnpm lint`, which runs ESLint, Stylelint and then `tsc`,
or, for a rule held by a test, `pnpm test`.
`tests/rules/register.test.ts` fails when a row names an option or a lint rule that is not on, when
`pnpm lint` or `pnpm test` does not run its checker, or when a source file is left out. A rule held by a test
has its own `describe("APP-n: ...")` block, named by its ID.

IDs: `TS-` and `WEB-` rules hold for any app on this stack; `APP-` rules hold only for this product.

| ID | Rule | Holds it | Where |
|---|---|---|---|
| TS-1 | A promise is awaited, handled, or explicitly marked `void` | lint | `@typescript-eslint/no-floating-promises` in `.eslintrc.json` |
| TS-2 | A promise is not passed where nothing will wait for it | lint | `@typescript-eslint/no-misused-promises` in `.eslintrc.json` |
| TS-3 | No `!` to claim that a value exists | lint | `@typescript-eslint/no-non-null-assertion` in `.eslintrc.json` |
| TS-4 | No explicit `any` | lint | `@typescript-eslint/no-explicit-any` in `.eslintrc.json` |
| TS-5 | A `switch` over a union handles every member or has a `default` | lint | `@typescript-eslint/switch-exhaustiveness-check` in `.eslintrc.json` |
| TS-6 | A value read by index or key may be missing | types | `noUncheckedIndexedAccess` in `tsconfig.json` |
| TS-7 | An optional property takes `undefined` only when its type says so | types | `exactOptionalPropertyTypes` in `tsconfig.json` |
| TS-8 | Every path of a function that returns a value returns one | types | `noImplicitReturns` in `tsconfig.json` |
| TS-9 | A `case` does not fall through into the next one | types | `noFallthroughCasesInSwitch` in `tsconfig.json` |
| WEB-1 | No inline `style` on a DOM element; use CSS Modules | lint | `react/forbid-dom-props` in `.eslintrc.json` |
| WEB-2 | Colours come from the design tokens and corners are square | lint | `cremilo/design-tokens` in `.stylelintrc.json` |
| APP-1 | `designs/` holds `README.md`, `*.pen`, `design-system/` and `flows/`; those two hold ticket folders of `<screen>.<state>.tsx` mockups (PascalCase allowed in `design-system/`) and `.module.css` | test | `tests/rules/designs-layout.test.ts` |
| APP-2 | Only a change inside the code folders (app code, its tests and the design mockups) may merge by rule, and not one that could weaken a check, guards sign-in or data, or edits the layout rules in `designs/README.md`; `.kit/merge.json` lists the folders (`open`) and what is held in them (`kept`) | test | `tests/rules/merge-settings.test.ts` |
| APP-3 | GitHub asks for the owner's approval on everything outside the code folders, and on what is held inside them | test | `tests/rules/codeowners.test.ts` |
| APP-4 | A declared screen change names a design mockup and a screen that `pnpm qa:compare` opens, in `tools/qa/changes.json`, which only the owner can approve (the comparison itself, which fails any other screen that differs from staging, is not run by CI yet) | test | `tests/rules/qa-changes.test.ts` |
