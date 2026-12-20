'use client';

// The rich text editor shared by lecture notes and the DSA notebook. Text is stored as Markdown.
import { useEffect, useState } from 'react';
import { EditorContent, useEditor, useEditorState, type AnyExtension, type Editor as Tiptap } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { Markdown } from '@tiptap/markdown';
import { Bold, CodeXml, Heading2, Italic, List, ListChecks, ListOrdered, Quote, type LucideIcon } from 'lucide-react';
import { IconButton } from './ui';

// `active` lights the button while the cursor is in that kind of text; `within` shows the tool only there (table tools inside a table).
export type Tool = { label: string; icon: LucideIcon; active?: string; within?: string; run: (editor: Tiptap) => void };
const basics: Tool[] = [
  { label: 'Bold', icon: Bold, active: 'bold', run: editor => editor.chain().focus().toggleBold().run() },
  { label: 'Italic', icon: Italic, active: 'italic', run: editor => editor.chain().focus().toggleItalic().run() },
  { label: 'Heading', icon: Heading2, active: 'heading', run: editor => editor.chain().focus().toggleHeading({ level: 2 }).run() },
  { label: 'List', icon: List, active: 'bulletList', run: editor => editor.chain().focus().toggleBulletList().run() },
  { label: 'Numbered list', icon: ListOrdered, active: 'orderedList', run: editor => editor.chain().focus().toggleOrderedList().run() },
  { label: 'Checklist', icon: ListChecks, active: 'taskList', run: editor => editor.chain().focus().toggleTaskList().run() },
  { label: 'Quote', icon: Quote, active: 'blockquote', run: editor => editor.chain().focus().toggleBlockquote().run() },
  { label: 'Code block', icon: CodeXml, active: 'codeBlock', run: editor => editor.chain().focus().toggleCodeBlock().run() },
];

// `extras` add abilities such as tables or highlighted code; with `ownCodeBlock` they replace the plain code block.
export function RichText({ value, onChange, docKey, label = 'Note text', extras = [], tools = [], ownCodeBlock = false }: {
  value: string; onChange: (markdown: string) => void; docKey: string; label?: string;
  extras?: AnyExtension[]; tools?: Tool[]; ownCodeBlock?: boolean;
}) {
  const [raw, setRaw] = useState(false);
  const all = [...basics, ...tools];
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({ link: { openOnClick: false }, ...(ownCodeBlock ? { codeBlock: false } : {}) }),
      TaskList, TaskItem.configure({ nested: true }), Markdown, ...extras],
    content: value, contentType: 'markdown',
    editorProps: { attributes: { 'aria-label': label, role: 'textbox', spellcheck: 'true' } },
    onUpdate: ({ editor: view }) => onChange(view.getMarkdown()),
  }, [docKey]);
  const state = useEditorState({ editor, selector: ctx => all.map(tool => ({
    on: !!tool.active && !!ctx.editor?.isActive(tool.active), shown: !tool.within || !!ctx.editor?.isActive(tool.within),
  })) });
  useEffect(() => {
    if (editor && !raw && editor.getMarkdown() !== value) editor.commands.setContent(value, { contentType: 'markdown', emitUpdate: false });
  }, [value, editor, raw]);
  return <>
    <div className="editor-tools">
      {editor && !raw && all.map((tool, i) => state?.[i]?.shown !== false && <IconButton key={tool.label} icon={tool.icon} label={tool.label}
        className={state?.[i]?.on ? 'active' : ''} onClick={() => tool.run(editor)} />)}
      <button type="button" className="icon-btn source-toggle" title="Toggle Markdown source" onClick={() => setRaw(!raw)}>{raw ? 'Rich text' : 'MD'}</button>
    </div>
    {raw ? <textarea className="mono" rows={12} aria-label="Markdown" value={value} maxLength={250000}
      onChange={e => onChange(e.target.value)} /> : <EditorContent editor={editor} />}
  </>;
}
