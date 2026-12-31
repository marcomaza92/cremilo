# Code rules

The rules that a tool enforces, so that breaking one fails `pnpm lint`, which runs ESLint, Stylelint and then `tsc`.
`tests/rules/register.test.ts` fails when a row names an option or a lint rule that is not on, when
`pnpm lint` does not run its checker, or when a source file is left out.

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
