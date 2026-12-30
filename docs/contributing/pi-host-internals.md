# Pi host internals

Reference notes for agents changing Pi extension hooks, prompt projection, or
the extension/session runtime lifecycle.

- Start with Pi's host extension docs at
  `node_modules/@earendil-works/pi-coding-agent/docs/extensions.md`, then
  inspect only targeted host sources such as `dist/core/extensions/runner.js`
  and `dist/core/system-prompt.js`.
- Skip `dist/bundle/chunks/` (minified) and `*.map` files (generated source
  maps): both produce unusable search output.
- For implementation notes on the extension adapter and forced-prompt
  projection, see [`agent-notes.md`](agent-notes.md).
