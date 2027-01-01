import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import stylelint from "stylelint";
import { describe, expect, it, vi } from "vitest";

const root = fileURLToPath(new URL("../../", import.meta.url));

// Loading ESLint or Stylelint for the first time takes far longer on a busy machine than a test does.
vi.setConfig({ testTimeout: 60_000 });

/** What the repository's config says about this style sheet text, were it in that file. */
async function complaints(code: string, file = "app/probe.module.css") {
  const { results } = await stylelint.lint({ code, codeFilename: join(root, file), cwd: root });
  return results.flatMap((result) => result.warnings.map((warning) => warning.text));
}

describe("colours", () => {
  it.each([
    "color: #fff",
    "color: #2D6A4F",
    "color: white",
    "border: 1px solid rebeccapurple",
    "background: rgba(0, 0, 0, 0.5)",
    "color: hsl(0 0% 0%)",
    "color: oklch(50% 0 0)",
    "color: var(--color-primary, #d62828)",
    "box-shadow: 4px 4px 0 black",
    "background: color-mix(in srgb, red 50%, transparent)",
    "--color-local: #123456",
    "color: Canvas",
    "color: CANVASTEXT",
    "background: ButtonFace",
    "border: 1px solid Highlight",
    "color: LinkText",
    "color: device-cmyk(0 0 0 1)",
  ])("refuses `%s`", async (declaration) => {
    expect(await complaints(`.probe { ${declaration}; }`)).toEqual([
      expect.stringContaining("Colour written by hand"),
    ]);
  });

  it.each([
    "color: var(--color-on-surface)",
    "color: transparent",
    "border-color: currentColor",
    "background: color-mix(in srgb, var(--color-brand-black) 55%, transparent)",
    "background: url('dots.svg#fff')",
    'content: "#fff red"',
    "animation: rowHighlight 1s ease-out",
    "transition: background 0.1s",
    "grid-area: menu",
    "animation-name: highlight",
    "composes: field",
    "composes: menu highlight",
    'composes: red snow from "./colors.module.css"',
  ])("allows `%s`", async (declaration) => {
    expect(await complaints(`.probe { ${declaration}; }`)).toEqual([]);
  });

  it.each([
    "@value probeRed: #ff0000;",
    "@value probeRed #ff0000;",
    "@value brand: rebeccapurple;",
    "@VALUE face: ButtonFace;",
    "@value edge: 1px solid rgba(0, 0, 0, 0.5);",
  ])("refuses one named with `%s`", async (definition) => {
    expect(await complaints(`${definition}\n.probe { display: block; }`)).toEqual([
      expect.stringContaining("Colour written by hand"),
    ]);
  });

  it.each([
    "@value brand: var(--color-brand-red);",
    "@value narrow: (max-width: 599px);",
    '@value red, white from "./colors.module.css";',
    "@value colors: './colors.module.css';",
  ])("allows `%s`", async (definition) => {
    expect(await complaints(`${definition}\n.probe { display: block; }`)).toEqual([]);
  });

  it("is not switched off by a comment", async () => {
    const code = "/* stylelint-disable */\n.probe { color: #fff; }";
    expect(await complaints(code)).toHaveLength(1);
  });
});

describe("corners", () => {
  it.each([
    "border-radius: 4px",
    "border-radius: 50%",
    "border-radius: 0 4px 0 0",
    "border-top-left-radius: 2px",
    "-webkit-border-radius: 2px",
    "--radius: 4px",
    "Border-Radius: 12px",
    "BORDER-TOP-LEFT-RADIUS: 8px",
    "border-TOP-left-radius: 2px",
    "-WEBKIT-border-radius: 2px",
    "clip-path: inset(0 round 8px)",
    "clip-path: circle(50%)",
    "clip-path: ellipse(40% 50%)",
    "-webkit-clip-path: inset(0 ROUND 8px)",
    "CLIP-PATH: Circle(40%)",
    "clip-path: path('M0 0 Q 50 50 100 0 Z')",
  ])("refuses `%s`", async (declaration) => {
    expect(await complaints(`.probe { ${declaration}; }`)).toEqual([
      expect.stringContaining("Corners are square"),
    ]);
  });

  it.each([
    "border-radius: 0",
    "border-radius: 0px 0 / 0",
    "border-radius: var(--radius)",
    "Border-Radius: 0PX",
    "clip-path: none",
    "clip-path: polygon(0 0, 100% 0, 50% 100%)",
    "clip-path: inset(0 round 0)",
    "clip-path: inset(2px round var(--radius))",
  ])("allows `%s`", async (declaration) => {
    expect(await complaints(`.probe { ${declaration}; }`)).toEqual([]);
  });
});

describe("tokens", () => {
  const tokens = (declaration: string) => complaints(`:root { ${declaration}; }`, "app/globals.css");

  it("are written out where DESIGN.md gives that value", async () => {
    expect(await tokens("--color-brand-red: #D62828")).toEqual([]);
  });

  it.each(["--color-brand-red: #000000", "--color-paid-green: #2d6a4f"])(
    "are not invented: `%s`",
    async (declaration) => {
      expect(await tokens(declaration)).toHaveLength(1);
    }
  );

  it("are defined in app/globals.css only", async () => {
    expect(await complaints(":root { --color-brand-red: #d62828; }")).toHaveLength(1);
  });

  it("are all in globals.css as DESIGN.md has them", async () => {
    const found = await complaints(readFileSync(join(root, "app/globals.css"), "utf8"), "app/globals.css");
    expect(found).toEqual([]);
  });
});

describe("the paid state", () => {
  const file = "app/components/DataTable/DataTable.module.css";
  const real = readFileSync(join(root, file), "utf8");

  it.each([
    "--color-success: #2d6a4f",
    "--color-on-success: #ffffff",
    "--color-success-container: #f0fff4",
  ])("has the token `%s`, as DESIGN.md gives it", async (declaration) => {
    expect(readFileSync(join(root, "app/globals.css"), "utf8").replace(/ +/g, " ")).toContain(`${declaration};`);
    expect(await complaints(`:root { ${declaration}; }`, "app/globals.css")).toEqual([]);
  });

  it("is drawn with tokens, with nothing excused", async () => {
    expect(await complaints(real, file)).toEqual([]);
  });

  it.each([
    ".table__row--pagado { background: #f0fff4 }",
    ".table__row--pagado { border-left: 4px solid #2d6a4f }",
    ".badge--pagado { background: #2d6a4f }",
    ".badge--pagado { border-color: #2d6a4f }",
  ])("refuses `%s` written by hand again", async (rule) => {
    expect(await complaints(`${real}\n${rule}`, file)).toEqual([
      expect.stringContaining("Colour written by hand"),
    ]);
  });
});

// The repository lists none. The plugin still takes a list, so what one excuses stays narrow.
describe("a declaration listed in awaitingOwner", () => {
  const file = "app/probe.module.css";
  const listed = ".probe { color: #fff }";
  const config = {
    plugins: [join(root, "tools/stylelint-design-tokens.mjs")],
    rules: { "cremilo/design-tokens": [true, { awaitingOwner: { [file]: [listed] } }] },
  };

  async function found(code: string) {
    const { results } = await stylelint.lint({ code, codeFilename: join(root, file), config });
    return results.flatMap((result) => result.warnings.map((warning) => warning.text));
  }

  it("is excused once, not again", async () => {
    expect(await found(listed)).toEqual([]);
    expect(await found(`${listed}\n${listed}`)).toEqual([expect.stringContaining("#fff")]);
  });

  it("does not excuse the same colour elsewhere", async () => {
    expect(await found(`${listed}\n.other { color: #fff }`)).toHaveLength(1);
  });

  it("is reported once it is gone, so the list only shrinks", async () => {
    expect(await found(".probe { display: block }")).toEqual([
      expect.stringContaining("take it off awaitingOwner"),
    ]);
  });
});
