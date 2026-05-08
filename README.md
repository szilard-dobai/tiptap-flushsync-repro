# tiptap flushSync repro

Minimal reproduction for **"Maximum update depth exceeded"** when a single
ProseMirror transaction mounts many React-backed NodeViews.

Filed upstream as <https://github.com/ueberdosis/tiptap/issues/7811>.

## Run locally

```sh
npm install
npm run dev
```

Open the page, open DevTools, then try the buttons. Each button row uses a
different trigger; all three reproduce identically once the threshold is hit.

| Button group | Trigger |
| --- | --- |
| 1 | `view.dispatch(tr)` from a React `onClick` |
| 2 | `view.dispatch(tr)` via `setTimeout` (escapes React's event scope) |
| 3 | Synthetic `ClipboardEvent` (the path the original report came in on) |

Threshold is React's `NESTED_UPDATE_LIMIT = 50`. **Insert 40** works in every
row; **Insert 100** throws.

### The bug is sticky

Once a single dispatch trips the limit, _every subsequent dispatch_ throws too
— even one inserting 40 atoms. Page reload required. React's
`nestedUpdateCount` only resets when a commit drains all pending work; the
editor's churn from `useSyncExternalStore` re-renders never lets that happen.

## Trigger conditions

Two ingredients are both required to reproduce:

1. **More than 50 React-backed NodeView instances are mounted in one
   transaction.** Realistic for paste / `setContent` / bulk programmatic
   insert.
2. **The NodeView's React component fires `setState` from a mount-time
   `useEffect`.** Anything that lazy-initialises a library, measures the DOM,
   hydrates state from a ref, etc. The `AtomView` in [`src/App.tsx`](./src/App.tsx)
   demonstrates this with a `useState` + `useEffect` pair — comment those two
   lines out and the editor handles 1000+ atoms without complaint.

Most non-trivial real-world NodeViews satisfy condition 2 (the original report
was an `equation` NodeView that lazy-loads a MathML editor).

## What the stack looks like

From the CodeSandbox (Vite minifies/hoists frames above `flushSync`):

```
at getRootForUpdatedFiber              (react-dom)
at enqueueConcurrentRenderForLane      (react-dom)
at forceStoreRerender                  (useSyncExternalStore subscriber)
at Set.forEach (subscribers)
at Object.setRenderer                  (EditorContent.tsx, line 65)
at ReactRenderer.render                (ReactRenderer.tsx, line 234)
at flushSync                           (ReactRenderer.tsx, line 188)
```

In a Next.js + React 19 dev build the same throw shows the rest of the chain:
`new ReactRenderer` → `ReactNodeView.mount` → `NodeViewDesc.create` →
`iterDeco` / `updateChildren` → `EditorView.updateStateInner` →
`Editor.dispatchTransaction`, with `doPaste` at the bottom when the trigger is
a real paste event.

## Why

For each NodeView mount, [`ReactRenderer`'s constructor](https://github.com/ueberdosis/tiptap/blob/v3.23.1/packages/react/src/ReactRenderer.tsx#L188)
calls `flushSync(() => this.render())` whenever
`editor.isEditorContentInitialized` is `true`. `render()` then calls
[`setRenderer`](https://github.com/ueberdosis/tiptap/blob/v3.23.1/packages/react/src/EditorContent.tsx#L65)
which synchronously notifies the `Portals` `useSyncExternalStore` subscriber,
scheduling another commit under the same React root. With per-NodeView
`setState` providing pending work after each commit, React's `nestedUpdateCount`
keeps incrementing instead of resetting, and after 50 it bails out.

Tiptap **already protects against this for initial page mount** —
[`EditorContent.tsx:123-125`](https://github.com/ueberdosis/tiptap/blob/v3.23.1/packages/react/src/EditorContent.tsx#L123-L125)
calls `createNodeViews()` _before_ setting `isEditorContentInitialized = true`,
so the initial population takes the `queueMicrotask` branch and never trips
the limit even with hundreds of NodeViews. The same protection just isn't
available for bulk dispatches that happen later.

## Workaround

From `editorProps.handlePaste` (or anywhere a bulk insert is about to
happen), drop `editor.isEditorContentInitialized = false` before the
transaction dispatches and restore it in a `queueMicrotask`. That forces
`ReactRenderer` down its `else` branch (`queueMicrotask` instead of
`flushSync`) so subscriber notifications batch into a single `Portals`
re-render.

It works because `isEditorContentInitialized` is the same flag tiptap itself
uses to choose between sync and async rendering — but the flag is internal,
hence the upstream issue asking for a public alternative.

## Versions

- `@tiptap/react` 3.22.3 (also reproduces in 3.23.1, the latest at time of
  writing)
- `react` / `react-dom` 19
- Browser: Chromium-based
