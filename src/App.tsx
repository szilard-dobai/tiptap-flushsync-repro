import { useEffect, useState } from "react";
import { Node, mergeAttributes } from "@tiptap/core";
import { Fragment } from "@tiptap/pm/model";
import StarterKit from "@tiptap/starter-kit";
import {
  EditorContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  useEditor,
} from "@tiptap/react";

// Mirrors the shape of a real-world NodeView (eg. an equation that lazily
// loads an editor library): the mount fires a setState in a useEffect.
// Without that per-component "pending work", React's nested-update counter
// drains and the flushSync cascade never trips its 50-deep limit.
const AtomView = () => {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);
  return (
    <NodeViewWrapper
      as="span"
      style={{
        background: ready ? "#cef" : "#eee",
        padding: "0 4px",
        margin: "0 2px",
      }}
    >
      ⚛
    </NodeViewWrapper>
  );
};

const Atom = Node.create({
  name: "atom",
  group: "inline",
  inline: true,
  atom: true,
  parseHTML: () => [{ tag: "atom" }],
  renderHTML: ({ HTMLAttributes }) => ["atom", mergeAttributes(HTMLAttributes)],
  addNodeView() {
    return ReactNodeViewRenderer(AtomView);
  },
});

const buildHtml = (n: number) => "<p>" + "<atom></atom>".repeat(n) + "</p>";

export default function App() {
  const editor = useEditor({
    extensions: [StarterKit, Atom],
    content: "<p>Open the console, then click a button below.</p>",
    immediatelyRender: false,
    onUpdate: ({ editor }) => console.log(editor.getJSON()),
  });

  // 1. Direct dispatch from a React event handler. Inside React's event
  //    scope; auto-batching may suppress the cascade.
  const insertViaDispatch = (n: number) => {
    if (!editor) return;
    const atomType = editor.schema.nodes.atom;
    const atoms = Array.from({ length: n }, () => atomType.create());
    const tr = editor.state.tr.insert(
      editor.state.selection.from,
      Fragment.fromArray(atoms)
    );
    editor.view.dispatch(tr);
  };

  // 2. Same dispatch but escaped from React's event scope via setTimeout.
  const insertViaTimeout = (n: number) => {
    setTimeout(() => insertViaDispatch(n), 0);
  };

  // 3. Real paste path: synthesize a ClipboardEvent on the editor DOM. This
  //    matches the original report exactly — `doPaste` in the stack trace.
  const insertViaPaste = (n: number) => {
    if (!editor) return;
    const dt = new DataTransfer();
    dt.setData("text/html", buildHtml(n));
    const event = new ClipboardEvent("paste", {
      bubbles: true,
      cancelable: true,
      clipboardData: dt,
    });
    editor.view.focus();
    editor.view.dom.dispatchEvent(event);
  };

  return (
    <div style={{ padding: 20, fontFamily: "sans-serif" }}>
      <p>
        Each button inserts N React-backed NodeView atoms in a single
        transaction. Threshold for the React update-depth bailout is 50.
      </p>

      <fieldset style={{ marginBottom: 12 }}>
        <legend>1. view.dispatch inside React event handler</legend>
        <button onClick={() => insertViaDispatch(40)}>40</button>{" "}
        <button onClick={() => insertViaDispatch(100)}>100</button>{" "}
        <button onClick={() => insertViaDispatch(200)}>200</button>
      </fieldset>

      <fieldset style={{ marginBottom: 12 }}>
        <legend>2. view.dispatch via setTimeout (outside React scope)</legend>
        <button onClick={() => insertViaTimeout(40)}>40</button>{" "}
        <button onClick={() => insertViaTimeout(100)}>100</button>{" "}
        <button onClick={() => insertViaTimeout(200)}>200</button>
      </fieldset>

      <fieldset style={{ marginBottom: 12 }}>
        <legend>
          3. Synthetic paste event (matches the original stack trace)
        </legend>
        <button onClick={() => insertViaPaste(40)}>40</button>{" "}
        <button onClick={() => insertViaPaste(100)}>100</button>{" "}
        <button onClick={() => insertViaPaste(200)}>200</button>
      </fieldset>

      <div
        style={{
          border: "1px solid #ccc",
          padding: 8,
          minHeight: 80,
          lineHeight: "2em",
        }}
      >
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
