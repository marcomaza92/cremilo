#!/usr/bin/env python3
"""Ticket, branch and PR naming for koseito-kit. One source: the ticket ID and its title.

  naming.py make  CRE-93 "fix(transactions): save the exchange rate"
  naming.py check --key CRE --branch fix/CRE-93-save-the-exchange-rate \
                  --pr-title "[CRE-93] fix(transactions): save the exchange rate"

`check` exits 1 and says why. Run it in CI as a required check.
"""
import argparse, re, sys, unicodedata

TYPES = "feat|fix|chore|docs|refactor|test|ci|perf|style|build|revert"
SUBJECT = rf"(?P<type>{TYPES})(\((?P<scope>[a-z0-9-]+)\))?: (?P<text>\S.*[^.\s])"
TAG = re.compile(r"\b(DEV|DS|D|Q|G|I|BUG|DOC)-\d+\b", re.I)
SLUG_MAX = 40


def title_errors(title):
    errors = []
    if not re.fullmatch(SUBJECT, title):
        errors.append(f"title must be 'type(scope): description' with no final period, got {title!r}")
    if TAG.search(title):
        errors.append(f"title has a pipeline tag ({TAG.search(title).group()}); use a label")
    return errors


def slug(text):
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    out = ""
    for word in re.findall(r"[a-z0-9]+", ascii_text.lower()):
        if out and len(out) + 1 + len(word) > SLUG_MAX:
            break
        out = f"{out}-{word}" if out else word[:SLUG_MAX]
    return out


def make(ticket, title):
    errors = title_errors(title)
    if not re.fullmatch(r"[A-Z]+-[0-9]+", ticket):
        errors.append(f"ticket ID must look like CRE-93, got {ticket!r}")
    m = re.fullmatch(SUBJECT, title)
    if m and not slug(m["text"]):
        errors.append("description has no letters or digits to build a branch name from")
    if errors:
        raise ValueError("; ".join(errors))
    return f"{m['type']}/{ticket}-{slug(m['text'])}", f"[{ticket}] {title}"


def check(key, branch, pr_title, long_lived=("staging", "main")):
    """Return a list of problems; empty means the names are right."""
    pr = re.fullmatch(rf"\[(?P<id>{re.escape(key)}-[0-9]+)\] (?P<title>.+)", pr_title)
    if branch in long_lived:  # promotion PR: many tickets, so no single ID
        return title_errors(pr["title"] if pr else pr_title)
    errors = []
    br = re.fullmatch(rf"(?P<type>{TYPES})/(?P<id>{re.escape(key)}-[0-9]+)-[a-z0-9]+(-[a-z0-9]+)*", branch)
    if not br:
        errors.append(f"branch must be 'type/{key}-n-short-slug', got {branch!r}")
    if not pr:
        return errors + [f"PR title must start with '[{key}-n] ', got {pr_title!r}"]
    errors += title_errors(pr["title"])
    subject = re.fullmatch(SUBJECT, pr["title"])
    if br and br["id"] != pr["id"]:
        errors.append(f"branch says {br['id']} but PR title says {pr['id']}")
    if br and subject and br["type"] != subject["type"]:
        errors.append(f"branch type is {br['type']} but PR title type is {subject['type']}")
    return errors


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    m = sub.add_parser("make")
    m.add_argument("ticket")
    m.add_argument("title")
    c = sub.add_parser("check")
    c.add_argument("--key", required=True)
    c.add_argument("--branch", required=True)
    c.add_argument("--pr-title", required=True)
    a = ap.parse_args()
    if a.cmd == "make":
        try:
            print(*make(a.ticket, a.title), sep="\n")
        except ValueError as e:
            sys.exit(str(e))
    else:
        problems = check(a.key, a.branch, a.pr_title)
        if problems:
            sys.exit("\n".join(problems))
        print("names ok")


if __name__ == "__main__":
    main()
