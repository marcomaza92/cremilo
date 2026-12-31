/**
 * Holds two rules of DESIGN.md on every style sheet, in declarations and in CSS Modules `@value`:
 * colours come from the design tokens, and corners are square. A colour may be written out in one place only, where app/globals.css defines
 * a token that DESIGN.md has, with that value.
 *
 * `awaitingOwner` lists, per file, the declarations that have no matching token yet. Each entry
 * excuses exactly one declaration, and one that no longer matches anything is reported.
 */
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { fileURLToPath } from "node:url";
import stylelint from "stylelint";

const ruleName = "cremilo/design-tokens";
const messages = stylelint.utils.ruleMessages(ruleName, {
  color: (found) => `Colour written by hand: ${found}. Use a token from app/globals.css`,
  corner: (found) => `Corners are square (DESIGN.md): ${found}. Use 0`,
  stale: (entry) => `No longer found, so take it off awaitingOwner: ${entry}`,
});

const ROOT = fileURLToPath(new URL("..", import.meta.url));

const NAMED = new Set(
  `aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet
  brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue
  darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange
  darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise
  darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia
  gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo
  ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan
  lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen
  lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta
  maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue
  mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin
  navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen
  paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red
  rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue
  slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white
  whitesmoke yellow yellowgreen`.split(/\s+/),
);

/** The colours of the visitor's system, the outdated names included: browsers still take them. */
const SYSTEM = new Set(
  `accentcolor accentcolortext activetext buttonborder buttonface buttontext canvas canvastext field
  fieldtext graytext highlight highlighttext linktext mark marktext selecteditem selecteditemtext
  visitedtext activeborder activecaption appworkspace background buttonhighlight buttonshadow
  captiontext inactiveborder inactivecaption inactivecaptiontext infobackground infotext menu
  menutext scrollbar threeddarkshadow threedface threedhighlight threedlightshadow threedshadow
  window windowframe windowtext`.split(/\s+/),
);

/** Properties whose words are names of things, where `background` or `menu` is not a colour. */
const NAMES_THINGS = /^(-\w+-)?(animation|transition|will-change|grid|container|counter|view-transition)/i;

/** The colours written in a value. Strings and addresses are left out: they paint nothing. */
function colours(value, prop = "") {
  // `composes` holds only names of classes, whatever they are called.
  if (prop.toLowerCase() === "composes") return [];
  const bare = value.replace(/url\([^)]*\)|"[^"]*"|'[^']*'/gi, " ");
  const written =
    bare.match(/#[0-9a-f]{3,8}\b|(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|device-cmyk)\(/gi) ?? [];
  const words = bare.match(/(?<![\w#.-])[a-z]+(?![\w(-])/gi) ?? [];
  const system = !NAMES_THINGS.test(prop);
  return [
    ...written,
    ...words.filter((word) => {
      const name = word.toLowerCase();
      return NAMED.has(name) || (system && SYSTEM.has(name));
    }),
  ];
}

// CSS takes a property name in any case; the name of a custom property only as written.
const isCorner = (prop) => /^(-\w+-)?border(-[a-z]+)*-radius$/i.test(prop) || prop.startsWith("--radius");

const isSquare = (value) =>
  value
    .replaceAll("var(--radius)", "0")
    .split(/[\s/]+/)
    .filter(Boolean)
    .every((part) => part === "0" || part.toLowerCase() === "0px");

/** True when a `clip-path` cuts a curve: a round shape, or `round` with a radius. */
function clipsRound(prop, value) {
  if (!/^(-\w+-)?clip-path$/i.test(prop)) return false;
  if (/(?<![\w-])(circle|ellipse|path|shape)\(/i.test(value)) return true;
  const radius = /\bround\b([^)]*)/i.exec(value.replaceAll("var(--radius)", "0"))?.[1];
  return radius !== undefined && !isSquare(radius);
}

/** What `@value name: value` names, or nothing when it imports names from another file. */
function namedValue(params) {
  if (/\sfrom\s+("[^"]*"|'[^']*'|[\w-]+)\s*$/i.test(params)) return "";
  return /^[\w-]+(?:\s*:|\s)\s*([\s\S]*)$/.exec(params.trim())?.[1] ?? "";
}

/** True for `--color-x: #value` in app/globals.css where DESIGN.md gives x that value. */
function definesDesignToken(decl, file) {
  if (file !== "app/globals.css" || decl.parent.selector !== ":root") return false;
  const name = /^--color-([a-z-]+)$/.exec(decl.prop)?.[1];
  if (!name) return false;
  const design = readFileSync(new URL("../DESIGN.md", import.meta.url), "utf8");
  const given = new RegExp(`^ {2}${name}: '(#[0-9a-fA-F]+)'$`, "m").exec(design)?.[1];
  return given?.toLowerCase() === decl.value.toLowerCase();
}

function rule(on, options) {
  return (root, result) => {
    if (!on) return;
    const file = relative(ROOT, root.source.input.file ?? "");
    const awaiting = [...(options?.awaitingOwner?.[file] ?? [])];
    const report = (node, message) => stylelint.utils.report({ ruleName, result, node, message });

    root.walkDecls((decl) => {
      if ((isCorner(decl.prop) && !isSquare(decl.value)) || clipsRound(decl.prop, decl.value)) {
        report(decl, messages.corner(`${decl.prop}: ${decl.value}`));
      }
      const found = colours(decl.value, decl.prop);
      if (found.length === 0 || definesDesignToken(decl, file)) return;
      const excused = awaiting.indexOf(`${decl.parent.selector} { ${decl.prop}: ${decl.value} }`);
      if (excused >= 0) {
        awaiting.splice(excused, 1);
        return;
      }
      report(decl, messages.color(`${decl.prop}: ${decl.value}`));
    });

    // CSS Modules writes the value in wherever the name is used, so the name is as good as the colour.
    root.walkAtRules(/^value$/i, (at) => {
      if (colours(namedValue(at.params)).length === 0) return;
      report(at, messages.color(`@value ${at.params}`));
    });

    for (const entry of awaiting) report(root, messages.stale(entry));
  };
}

rule.ruleName = ruleName;
rule.messages = messages;

export default stylelint.createPlugin(ruleName, rule);
