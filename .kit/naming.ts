// Vendored from koseito-kit@4c467d6 (tools/naming.ts). Change it there, where its tests are, not here.
/**
 * Ticket, branch and PR naming for koseito-kit. One source: the ticket ID and its title.
 *
 *   node naming.ts make CRE-93 "[DEV] fix(transactions): save the exchange rate"
 *   node naming.ts check --key CRE --branch fix/CRE-93-save-the-exchange-rate \
 *        --pr-title "[CRE-93] fix(transactions): save the exchange rate"
 *
 * The role tag belongs to the start of the ticket title only: `make` requires it and leaves it out of
 * the names, and neither `make` nor `check` accepts one inside the description.
 *
 * `check` exits 1 and says why. Run it in CI as a required check.
 * No imports outside Node: projects vendor this one file.
 */
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const TYPES = "feat|fix|chore|docs|refactor|test|ci|perf|style|build|revert";
const SUBJECT = new RegExp(`^(?<type>${TYPES})(\\((?<scope>[a-z0-9-]+)\\))?: (?<text>\\S.*[^.\\s])$`);
export const ROLES: readonly string[] = ["DEV", "DESIGN", "DS", "QA", "BUG", "INFRA", "DOC", "GATE", "EPIC"];
const TICKET_TITLE = new RegExp(`^\\[(?:${ROLES.join("|")})\\] (?<subject>.+)$`);
// Also the one-letter codes of the older pipelines: D design, Q QA, I infra, G and G0 gates.
const ROLE_IN_BRACKETS = new RegExp(`\\[(?:${ROLES.join("|")})(?:-[^\\]\\s]*)?\\]`, "i");
// Capitals only, so that `rates[i]` stays ordinary text.
const CODE_IN_BRACKETS = /\[(?:D|Q|I|G\d?)(?:-[^\]\s]*)?\]/;
const NUMBERED = new RegExp(`\\b(?:${ROLES.join("|")}|D|Q|I|G\\d?(?:-[A-Z])?)-\\d+\\b`, "i");
const SLUG_MAX = 40;
export const LONG_LIVED: readonly string[] = ["staging", "main"];

export function titleErrors(title: string): string[] {
  const errors: string[] = [];
  if (!SUBJECT.test(title)) {
    errors.push(`title must be 'type(scope): description' with no final period, got '${title}'`);
  }
  const bracketed = ROLE_IN_BRACKETS.exec(title) ?? CODE_IN_BRACKETS.exec(title);
  const numbered = NUMBERED.exec(title);
  if (bracketed) {
    errors.push(`title has a role tag (${bracketed[0]}); a tag goes once, at the start of the ticket title`);
  } else if (numbered) {
    errors.push(`title has a numbered tag (${numbered[0]}); the ticket ID already numbers it`);
  }
  return errors;
}

export function slug(text: string): string {
  // Accented letters keep their base letter; anything else outside ASCII is dropped, not turned into a dash.
  const ascii = text.normalize("NFKD").replace(/\P{ASCII}/gu, "");
  let out = "";
  for (const word of ascii.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    if (out && out.length + 1 + word.length > SLUG_MAX) break;
    out = out ? `${out}-${word}` : word.slice(0, SLUG_MAX);
  }
  return out;
}

export function make(ticket: string, title: string): { branch: string; prTitle: string } {
  const tagged = TICKET_TITLE.exec(title)?.groups?.subject;
  const text = tagged ?? title;
  const errors = titleErrors(text);
  if (tagged === undefined) errors.unshift(`ticket title must start with one of [${ROLES.join("] [")}], got '${title}'`);
  if (!/^[A-Z]+-\d+$/.test(ticket)) errors.push(`ticket ID must look like CRE-93, got '${ticket}'`);
  const subject = SUBJECT.exec(text)?.groups;
  const short = slug(subject?.text ?? "");
  if (subject && !short) errors.push("description has no letters or digits to build a branch name from");
  if (errors.length > 0 || !subject) throw new Error(errors.join("; "));
  return { branch: `${subject.type}/${ticket}-${short}`, prTitle: `[${ticket}] ${text}` };
}

/** Problems with the names; an empty list means they are right. */
export function check(key: string, branch: string, prTitle: string, longLived = LONG_LIVED): string[] {
  if (!/^[A-Z]+$/.test(key)) return [`ticket key must be capital letters, got '${key}'`];
  const pr = new RegExp(`^\\[(?<id>${key}-\\d+)\\] (?<title>.+)$`).exec(prTitle)?.groups;
  // A promotion PR carries many tickets, so it has no single ID.
  if (longLived.includes(branch)) return titleErrors(pr?.title ?? prTitle);

  const errors: string[] = [];
  const br = new RegExp(`^(?<type>${TYPES})/(?<id>${key}-\\d+)-[a-z0-9]+(-[a-z0-9]+)*$`).exec(branch)?.groups;
  if (!br) errors.push(`branch must be 'type/${key}-n-short-slug', got '${branch}'`);
  if (!pr) return [...errors, `PR title must start with '[${key}-n] ', got '${prTitle}'`];

  const title = pr.title ?? "";
  errors.push(...titleErrors(title));
  const type = SUBJECT.exec(title)?.groups?.type;
  if (br && br.id !== pr.id) errors.push(`branch says ${br.id} but PR title says ${pr.id}`);
  if (br && type && br.type !== type) errors.push(`branch type is ${br.type} but PR title type is ${type}`);
  return errors;
}

const USAGE = "usage: naming.ts make <TICKET> <title> | check --key K --branch B --pr-title T";

export function main(argv: string[]): { code: number; out: string } {
  const [command, ...rest] = argv;
  try {
    if (command === "make") {
      const [ticket, title, extra] = rest;
      if (ticket === undefined || title === undefined || extra !== undefined) return { code: 2, out: USAGE };
      const names = make(ticket, title);
      return { code: 0, out: `${names.branch}\n${names.prTitle}` };
    }
    if (command === "check") {
      const option = { type: "string" } as const;
      const { values } = parseArgs({ args: rest, options: { key: option, branch: option, "pr-title": option } });
      const { key, branch, "pr-title": prTitle } = values;
      if (key === undefined || branch === undefined || prTitle === undefined) return { code: 2, out: USAGE };
      const problems = check(key, branch, prTitle);
      return problems.length > 0 ? { code: 1, out: problems.join("\n") } : { code: 0, out: "names ok" };
    }
  } catch (error) {
    return { code: 1, out: (error as Error).message };
  }
  return { code: 2, out: USAGE };
}

// Stryker disable all: the entry point is covered by the test that runs this file as a process.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { code, out } = main(process.argv.slice(2));
  (code === 0 ? console.log : console.error)(out);
  process.exitCode = code;
}
