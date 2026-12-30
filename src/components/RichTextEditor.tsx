"use client";

import { useEffect } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  List,
  ListOrdered,
  Quote,
  Undo2,
  Redo2,
  Lock,
} from "lucide-react";

interface RichTextEditorProps {
  contentHtml: string;
  externalVersion: number;
  canEdit: boolean;
  onChangeHtml: (html: string) => void;
  wordCount: number;
}

export function RichTextEditor({
  contentHtml,
  externalVersion,
  canEdit,
  onChangeHtml,
  wordCount,
}: RichTextEditorProps) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      Placeholder.configure({
        placeholder:
          "Start writing your document, or import content from .txt, .md, or .docx...",
      }),
    ],
    content: contentHtml,
    editable: canEdit,
    editorProps: {
      attributes: {
        class: "ajaia-prose min-h-[540px] focus:outline-none",
      },
    },
    onUpdate: ({ editor: activeEditor }) => {
      onChangeHtml(activeEditor.getHTML());
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(canEdit);
  }, [editor, canEdit]);

  useEffect(() => {
    if (!editor) return;
    if (editor.getHTML() !== contentHtml) {
      editor.commands.setContent(contentHtml, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalVersion, editor]);

  const activeHeading = editor?.isActive("heading", { level: 1 })
    ? "h1"
    : editor?.isActive("heading", { level: 2 })
      ? "h2"
      : editor?.isActive("heading", { level: 3 })
        ? "h3"
        : "p";

  function applyHeading(value: string) {
    if (!editor || !canEdit) return;
    if (value === "p") {
      editor.chain().focus().setParagraph().run();
    } else if (value === "h1") {
      editor.chain().focus().toggleHeading({ level: 1 }).run();
    } else if (value === "h2") {
      editor.chain().focus().toggleHeading({ level: 2 }).run();
    } else if (value === "h3") {
      editor.chain().focus().toggleHeading({ level: 3 }).run();
    }
  }

  return (
    <div className="flex flex-col items-center">
      {/* Sticky Formatting Toolbar */}
      <div className="sticky top-[65px] z-20 w-full border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-4 py-2">
          <div className="flex flex-wrap items-center gap-1">
            <ToolbarButton
              label="Undo"
              disabled={!canEdit || !editor?.can().undo()}
              onClick={() => editor?.chain().focus().undo().run()}
            >
              <Undo2 className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Redo"
              disabled={!canEdit || !editor?.can().redo()}
              onClick={() => editor?.chain().focus().redo().run()}
            >
              <Redo2 className="h-4 w-4" />
            </ToolbarButton>

            <div className="mx-1 h-5 w-px bg-slate-200" />

            <select
              aria-label="Text style"
              value={activeHeading}
              disabled={!canEdit || !editor}
              onChange={(e) => applyHeading(e.target.value)}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="p">Normal text</option>
              <option value="h1">Heading 1</option>
              <option value="h2">Heading 2</option>
              <option value="h3">Heading 3</option>
            </select>

            <div className="mx-1 h-5 w-px bg-slate-200" />

            <ToolbarButton
              label="Bold (Ctrl+B)"
              active={editor?.isActive("bold")}
              disabled={!canEdit || !editor}
              onClick={() => editor?.chain().focus().toggleBold().run()}
            >
              <Bold className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Italic (Ctrl+I)"
              active={editor?.isActive("italic")}
              disabled={!canEdit || !editor}
              onClick={() => editor?.chain().focus().toggleItalic().run()}
            >
              <Italic className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Underline (Ctrl+U)"
              active={editor?.isActive("underline")}
              disabled={!canEdit || !editor}
              onClick={() => editor?.chain().focus().toggleUnderline().run()}
            >
              <UnderlineIcon className="h-4 w-4" />
            </ToolbarButton>

            <div className="mx-1 h-5 w-px bg-slate-200" />

            <ToolbarButton
              label="Bulleted list"
              active={editor?.isActive("bulletList")}
              disabled={!canEdit || !editor}
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
            >
              <List className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Numbered list"
              active={editor?.isActive("orderedList")}
              disabled={!canEdit || !editor}
              onClick={() => editor?.chain().focus().toggleOrderedList().run()}
            >
              <ListOrdered className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Quote block"
              active={editor?.isActive("blockquote")}
              disabled={!canEdit || !editor}
              onClick={() => editor?.chain().focus().toggleBlockquote().run()}
            >
              <Quote className="h-4 w-4" />
            </ToolbarButton>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500">
            {!canEdit && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
                <Lock className="h-3 w-3" />
                Read-only
              </span>
            )}
            <span className="tabular-nums">
              {wordCount} {wordCount === 1 ? "word" : "words"}
            </span>
          </div>
        </div>
      </div>

      {/* Paper Canvas */}
      <div className="w-full px-4 py-8">
        {!canEdit && (
          <div className="mx-auto mb-4 flex max-w-3xl items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            <Lock className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              You are viewing this document with <strong>Viewer (read-only)</strong>{" "}
              permissions. Switch to an Owner or Editor account in the top-right menu
              to make edits.
            </span>
          </div>
        )}

        <div className="mx-auto max-w-3xl rounded-xl border border-slate-200/90 bg-white px-8 py-10 shadow-paper sm:px-14 sm:py-12">
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  );
}

function ToolbarButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-md p-1.5 transition ${
        active
          ? "bg-indigo-100 text-indigo-700"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      } disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {children}
    </button>
  );
}
