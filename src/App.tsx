import { Node, mergeAttributes } from "@tiptap/core";
import { Fragment } from "@tiptap/pm/model";
import StarterKit from "@tiptap/starter-kit";
import {
  EditorContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  useEditor,
} from "@tiptap/react";

const Atom = Node.create({
  name: "atom",
  group: "inline",
  inline: true,
  atom: true,
  parseHTML: () => [{ tag: "atom" }],
  renderHTML: ({ HTMLAttributes }) => ["atom", mergeAttributes(HTMLAttributes)],
  addNodeView() {
    return ReactNodeViewRenderer(() => (
      <NodeViewWrapper
        as="span"
        style={{ background: "#eef", padding: "0 4px", margin: "0 2px" }}
      >
        ⚛
      </NodeViewWrapper>
    ));
  },
});

export default function App() {
  const editor = useEditor({
    extensions: [StarterKit, Atom],
    content: "<p>Click the button. Open the console first.</p>",
    immediatelyRender: false,
  });

  const insertMany = (n: number) => {
    if (!editor) return;
    const atomType = editor.schema.nodes.atom;
    const atoms = Array.from({ length: n }, () => atomType.create());
    const tr = editor.state.tr.insert(
      editor.state.selection.from,
      Fragment.fromArray(atoms),
    );
    editor.view.dispatch(tr);
  };

  return (
    <div style={{ padding: 20, fontFamily: "sans-serif" }}>
      <p>
        Each button inserts N React-backed NodeView atoms in a single
        ProseMirror transaction.
      </p>
      <button onClick={() => insertMany(40)}>Insert 40 (works)</button>{" "}
      <button onClick={() => insertMany(100)}>
        Insert 100 (Maximum update depth exceeded)
      </button>
      <hr />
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
