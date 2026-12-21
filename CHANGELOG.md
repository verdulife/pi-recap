# Changelog

## [0.4.9]

- Straight corners everywhere except the bottom-right one, which stays rounded.

## [0.4.8]

- Rounded corners for the recap box.

## [0.4.7]

- Revert the bottom-right corner to the straight box corner `┘` (no diagonal
  glyph connects centered borders).

## [0.4.6]

- Use the box-drawing diagonal `╱` for the folded bottom-right corner so it
  connects the bottom and right borders.

## [0.4.5]

- Fix the bottom border width with the folded corner triangle.

## [0.4.4]

- Replace the bottom-right corner with a bright folded-paper triangle (`◢`).

## [0.4.3]

- Square corners for the recap box.

## [0.4.2]

- Use a solid line for the recap box borders instead of dashes.

## [0.4.1]

- Indent wrapped recap lines under the `↳` arrow so they line up.

## [0.4.0]

- Draw the recap inside a rounded dashed box (label `Recap` in the top border,
  `↳` before the text) with exact width math so the right border aligns.
- Fall back to a plain `↳` line on very narrow widths.

## [0.3.1]

- Use the theme's `dim` color for the recap row (same gray as the run summary)
  instead of `accent`. Override with `PI_RECAP_COLOR=dim|muted|accent|text`.

## [0.3.0]

- Render the recap inline in the chat transcript (custom entry + entry
  renderer, accent color, full transcript width) instead of a widget below the
  editor.
- Recaps persist with the session and never enter the model context.

## [0.2.1]

- Fix: pass the session id to `stream()` so providers that require a session
  header (e.g. opencode-go's `x-opencode-session`) accept the recap request.

## [0.2.0]

- Add `/recap`: generate a recap of the current session now, bypassing the
  trigger rules.
- Add optional debug log behind `PI_RECAP_DEBUG=1`
  (`$TMPDIR/pi-recap-debug.log`).

## [0.1.0]

- Initial release: automatic 1-2 line session recap below the editor after each
  turn that did real work.
- Trigger line: skips greetings/acknowledgements, short answers with no tool
  calls, failed or aborted turns, and duplicate consecutive turns.
- Uses the session model (`ctx.model`), one call per qualifying turn, 200 max
  tokens, 20 second timeout, silent on failure.
- Keeps the last 4 recaps visible; no shortcuts, no slash commands, no
  configuration, no extra dependencies.
