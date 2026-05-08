# tiptap flushSync repro

Minimal reproduction for: "Maximum update depth exceeded when many React-backed
NodeViews mount in a single transaction".

## Run locally

```sh
npm install
npm run dev
```

1. Open the page, open DevTools console.
2. Click **Insert 100** — the editor throws "Maximum update depth exceeded".
3. Click **Insert 40** — works fine. The threshold is React's
   `NESTED_UPDATE_LIMIT = 50`.

## Open in CodeSandbox

Drag this folder into <https://codesandbox.io/s/vanilla>, or push it to a public
GitHub repo and open via `https://codesandbox.io/s/github/<user>/<repo>`.

## What the bug looks like in the stack

```
forceStoreRerender (useSyncExternalStore subscriber)
  ← setRenderer  (EditorContent.tsx:65)
  ← ReactRenderer.render  (ReactRenderer.tsx:204)
  ← flushSync  (ReactRenderer.tsx:188)
  ← new ReactRenderer  (constructor)
  ← ReactNodeView.mount
  ← NodeViewDesc.create
  ... iterDeco / updateChildren ...
  ← EditorView.updateStateInner
  ← Editor.dispatchTransaction
  ← view.dispatch(tr)   ← single transaction inserts 100 atoms
```

For each NodeView mounted, `ReactRenderer`'s constructor calls
`flushSync(() => this.render())`. `render()` synchronously fires the
`Portals` `useSyncExternalStore` subscribers via `setRenderer`, scheduling a
re-render under the same React root. After 50 of these in one update cycle,
React's `getRootForUpdatedFiber` throws.

## Workaround used in our codebase

In `editorProps.handlePaste` (or any other place we know a bulk insert is
about to happen), drop `editor.isEditorContentInitialized` to `false` before
the transaction dispatches and restore it in a microtask. That forces
`ReactRenderer` down its `else` branch (`queueMicrotask` instead of
`flushSync`) so subscriber notifications batch into a single Portals render.

This works because `isEditorContentInitialized` is the same flag tiptap
itself uses to choose between sync and async rendering, but it's an
internal property — hence this issue asking for a public alternative.

## Versions

- `@tiptap/react` 3.22.3 (also reproduces in 3.23.1, the latest at time of
  writing)
- `react` / `react-dom` 19
- Browser: Chromium-based
```
