# Parser Safety Checklist

**Version:** 0.2
**Owner:** OverKill Hill P³ / Jamie Hill

Use this checklist when you change `app/src/lib/bpmn-parser.ts` or add a statement to the language. The parser reads
each line into tokens and reports what it can't read. It never throws and never skips a line in silence (DEC-028).

---

## Before you start

- [ ] Read sections 3 and 6 of [`bpmn-beta-standard.md`](./bpmn-beta-standard.md) and the [DSL specification](../docs/dsl-spec.md)
- [ ] A new statement or a new meaning has an entry in [`decisions.md`](../docs/decisions.md)
- [ ] Know the entry points: `parseSource` returns the model, issues, symbols and tokens. `parse` returns the model alone and throws the first error

---

## New element

- [ ] The keyword can't be mistaken for an id or for another keyword
- [ ] The id is claimed through `claim`, so a second use is reported as `DUPLICATE_ID`
- [ ] The model fields are in `bpmn-db.ts`, and rules about BPMN are in `bpmn-validate.ts`
- [ ] The size and place are in `bpmn-layout.ts`. The shape is in `bpmn-scene.ts`, once, with its classes in `PAINT`
- [ ] The text drawing in `bpmn-ascii.ts` and the phrase in `bpmn-steps.ts` cover it
- [ ] The editor facet in `bpmn-language.ts` completes the keyword
- [ ] The BPMN file exchange in `app/src/lib/exchange/` reads and writes it, or names it as left out

---

## New flow operator

- [ ] It can't be read as the start of `-->`, `==>`, `~~>`, `---` or `..>`
- [ ] It works in a chain, with a label after the colon, and with an arrow inside a quoted label
- [ ] Rules about where it may stand are reported, not ignored

---

## Block syntax

- [ ] An open block without `}` is reported as `UNCLOSED_BLOCK`, and a `}` without a block as `UNEXPECTED_CLOSE_BRACE`
- [ ] Nesting stops at `MAX_NESTING` with an error
- [ ] A mistake inside a block doesn't hide mistakes after it
- [ ] The scope of ids and lanes still holds in folded, focused and open sub-processes

---

## Messages

- [ ] Every issue has a code from `ParseErrorCode`, a line, and a span that covers the wrong words only
- [ ] The message says what to write instead. "Invalid syntax" isn't enough
- [ ] A line that can't be drawn is an error. A line that can be drawn but breaks a rule of BPMN is a warning
- [ ] The code is listed in section 9 of the DSL specification, and a common one also in [troubleshooting](../../docs/guide/troubleshooting.md)

Good: `Line 3: "taks" is not a process-map keyword. Did you mean task?`

---

## Untrusted text

- [ ] Patterns can't backtrack without limit. Try an empty line, a line of 100,000 characters, only spaces, and an unclosed quote
- [ ] Ids and labels work in any script, and with combining marks
- [ ] A link address goes through the same check as `click ... href`
- [ ] Label text reaches the page through the host's SVG writer or React, never as markup

---

## Before you commit

- [ ] Parser, language, corpus and layout tests pass, with new tests for the new line and for its mistakes
- [ ] `app/examples/` has the construct, and `app/docs/dsl-spec.md`, the guide and the skill's syntax reference describe it
- [ ] `pnpm run regen:generated` was run, because the skill's exchange script contains this parser
- [ ] `pnpm run typecheck`, the application tests and `pnpm run check:generated` pass
