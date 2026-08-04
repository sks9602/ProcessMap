import React, { useEffect, useRef } from 'react';
import { Bold, Italic, List, ListOrdered, RemoveFormatting, Underline } from 'lucide-react';
import { sanitizeRichText } from '../utils/richText';

interface RichTextEditorProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  ariaLabel?: string;
  toolbarAriaLabel?: string;
  editorClassName?: string;
}

const FORMAT_ACTIONS = [
  { command: 'bold', label: 'Bold', icon: Bold },
  { command: 'italic', label: 'Italic', icon: Italic },
  { command: 'underline', label: 'Underline', icon: Underline },
  { command: 'insertUnorderedList', label: 'Bulleted list', icon: List },
  { command: 'insertOrderedList', label: 'Numbered list', icon: ListOrdered },
  { command: 'removeFormat', label: 'Clear formatting', icon: RemoveFormatting },
] as const;

/** Edits a safe subset of formatted HTML for object names and descriptions. */
export function RichTextEditor({
  id,
  value,
  onChange,
  readOnly = false,
  ariaLabel = 'Description rich text',
  toolbarAriaLabel = 'Description formatting',
  editorClassName = 'min-h-28 max-h-56',
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const editor = editorRef.current;
    const sanitizedValue = sanitizeRichText(value);
    if (editor && editor.innerHTML !== sanitizedValue) editor.innerHTML = sanitizedValue;
  }, [value]);

  /** Emits the editor's current HTML after removing unsupported markup. */
  const emitChange = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const sanitizedValue = sanitizeRichText(editor.innerHTML);
    if (editor.innerHTML !== sanitizedValue) editor.innerHTML = sanitizedValue;
    onChange(sanitizedValue);
  };

  /** Applies one browser editing command while preserving the current text selection. */
  const applyFormat = (command: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false);
    emitChange();
  };

  /** Inserts pasted content as plain text so external markup cannot enter the editor. */
  const handlePaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    event.preventDefault();
    document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
    emitChange();
  };

  return (
    <div className="overflow-hidden rounded border border-gray-300 bg-white focus-within:ring-2 focus-within:ring-blue-500">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-gray-200 bg-gray-50 p-1" role="toolbar" aria-label={toolbarAriaLabel}>
        {FORMAT_ACTIONS.map(({ command, label, icon: Icon }) => (
          <button
            key={command}
            type="button"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-gray-600 hover:bg-white hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            aria-label={label}
            title={label}
            disabled={readOnly}
            onMouseDown={event => event.preventDefault()}
            onClick={() => applyFormat(command)}
          >
            <Icon size={15} />
          </button>
        ))}
      </div>
      <div
        ref={editorRef}
        id={id}
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        contentEditable={!readOnly}
        aria-readonly={readOnly}
        suppressContentEditableWarning
        className={`${editorClassName} overflow-y-auto px-2 py-2 text-sm leading-5 outline-none [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5`}
        onInput={emitChange}
        onBlur={emitChange}
        onPaste={handlePaste}
      />
    </div>
  );
}
