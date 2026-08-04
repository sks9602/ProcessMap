import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RichTextEditor } from './RichTextEditor';

describe('RichTextEditor', () => {
  it('emits supported formatting without pasted or injected markup', () => {
    const onChange = vi.fn();
    render(<RichTextEditor id="help-description" value="<p>Initial</p>" onChange={onChange} />);
    const editor = screen.getByRole('textbox', { name: 'Description rich text' });

    editor.innerHTML = '<p onclick="run()"><strong>Formatted</strong><img src=x onerror=run()></p>';
    fireEvent.input(editor);

    expect(onChange).toHaveBeenLastCalledWith('<p><strong>Formatted</strong></p>');
    expect(editor).toHaveAttribute('contenteditable', 'true');
    expect(screen.getByRole('toolbar', { name: 'Description formatting' })).toBeInTheDocument();
  });
});
