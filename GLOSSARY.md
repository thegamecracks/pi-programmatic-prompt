# Programmatic prompt

Vocabulary for the extension that lets `<agent-dir>/programmatic-prompt.ts`
author Pi's system prompt, plus its offline preview tooling.

## Language

**Prompt spec**: A module at `<agent-dir>/programmatic-prompt.ts` whose default
export receives a **prompt snapshot** and returns an **authored prompt** or
passes through the **base prompt**. _Avoid_: template, config

**Prompt snapshot**: The deep-frozen, JSON-serializable input passed to a
**prompt spec**, containing the **base prompt**, Pi's normalized prompt options,
and the agent directory. _Avoid_: context, payload

**Base prompt**: The chained system prompt Pi renders at the start of an
extension runtime, before a **prompt spec** authors a replacement. _Avoid_:
default prompt, original prompt

**Authored prompt**: The string returned by a **prompt spec** to replace the
**base prompt**. _Avoid_: custom prompt, output

**Session prompt**: The prompt fixed on the first resolution of one extension
runtime and reused for its remaining turns: the **authored prompt**, or the
fallback **base prompt** when the spec fails. It is refreshed only when reload
or session replacement creates a new extension runtime. _Avoid_: cached prompt,
final prompt

**Prompt resolution**: The result of resolving a **prompt spec** on the first
turn of an extension runtime: an optional **session prompt** override, absent
when the extension should pass through the **base prompt**. It also carries a
failure diagnostic, delivered only on that first resolution.

**Prompt preview**: A fresh resolution of the latest **prompt spec** file used
by `/programmatic-prompt check`, `/programmatic-prompt echo`, and the CLI. A
preview does not change the **session prompt**; `/reload` applies it.
