# pi-recap

<a href="https://github.com/Gentleman-Programming/gentle-ai">
  <img width="220" src="https://raw.githubusercontent.com/Gentleman-Programming/gentle-ai/main/docs/assets/brand/built-with-gentle-ai.png" alt="Built with Gentle-AI" />
</a>

Never scroll back to remember what you were doing.

An extension for the [pi coding agent](https://github.com/badlogic/pi-mono) that
writes a 1-2 line recap of the session after each turn that did real work, and
adds it to the chat transcript inside a bordered box (right below the run
summary line). You see what you asked and what pi did without scrolling back.

```
↳ Pediste revisar el paquete pi-recap. Lo revisé: conflicto de atajo y nombre
  de sesión; recomendé no instalarlo. Siguiente: crear el proyecto propio.
```

## Install

In Gentle Shell:

```bash
gentle-shell install git:github.com/verdulife/pi-recap@v0.4.9
```

Or with pi directly:

```bash
pi install git:github.com/verdulife/pi-recap@v0.4.9
```

From a local checkout:

```bash
gentle-shell install ./pi-recap
```

Restart pi (or run `/reload`). The recap row appears in the transcript after
the first turn that deserves a recap.

> The npm name `pi-recap` is already taken by another author's extension, so
> this package is distributed from git or a local path. Do not run
> `pi install npm:pi-recap` expecting this one.

## How it works

After every agent turn (`agent_end`), the extension reads the last user message,
the assistant's answer and the tool-call count from the session branch, and
decides whether the turn deserves a recap:

| Situation | Recap |
| --- | --- |
| Prompt is a greeting or acknowledgement (`hola`, `gracias`, `ok`, `vale`, `sí`…) | skipped |
| No tool calls and the answer is shorter than 200 characters | skipped |
| Turn failed or was aborted | skipped |
| Identical to the previous turn | skipped |
| Everything else | generated |

When it generates, it makes **one** call to the same model as the session
(`ctx.model`), with `maxTokens: 200`, `temperature: 0` and a 20 second timeout.
Failures are silent: nothing is shown and the turn is not retried.

The prompt asks for 1-2 plain sentences, under 40 words, no markdown: the
overall goal and current task first, then the one next action, in the language
of your latest message.

Each recap is appended to the session as a custom entry, so it stays in the
transcript and does not enter the model context.

## Commands

- `/recap` — generate a recap of the current session now, bypassing the trigger
  rules. Useful to check that the recap row works without waiting for a qualifying
  turn.

## Debugging

Set `PI_RECAP_DEBUG=1` before starting pi to log decisions and results to
`$TMPDIR/pi-recap-debug.log`.

## What it does not do

- No shortcuts, no session-name changes.
- No configuration files and no extra dependencies.
- No separate model: it uses the session model.
- Recaps are persisted as custom session entries: TUI-only, never sent to the model.

## Requirements

- pi coding agent with the extension API (`ctx.ui.setWidget`, `agent_end`).
- A configured model with valid credentials.

## Development

```bash
npm test        # node --test tests/
```

- `index.ts` — Pi wiring: events, session reading, model call, widget.
- `lib/decide.mjs` — pure trigger/prompt logic, unit-tested.
- `tests/decide.test.mjs` — tests for the trigger line and the prompt shaping.

## License

MIT
