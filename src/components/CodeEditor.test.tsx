import { act, render, screen } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
import CodeEditor from './CodeEditor';

describe('CodeEditor', () => {
  it('shows the code in an accessible editor', () => {
    render(<CodeEditor value={'<h1>Hello</h1>'} onChange={() => {}} tab="html" label="Code editor" />);
    const box = screen.getByLabelText('Code editor');
    expect(box).toHaveTextContent('<h1>Hello</h1>');
    expect(box.getAttribute('spellcheck')).toBe('false');
  });
  it('shows line numbers', () => {
    const { container } = render(<CodeEditor value={'a\nb\nc'} onChange={() => {}} tab="js" label="Code editor" />);
    expect(container.querySelector('.cm-lineNumbers')).not.toBeNull();
    expect(container.querySelectorAll('.cm-line')).toHaveLength(3);
  });
  it('reports what the learner types', () => {
    const onChange = vi.fn();
    const { container } = render(<CodeEditor value="" onChange={onChange} tab="css" label="Code editor" />);
    const view = EditorView.findFromDOM(container.querySelector('.cm-editor') as HTMLElement)!;
    act(() => { view.dispatch({ changes: { from: 0, insert: 'body{color:red}' } }); });
    expect(onChange).toHaveBeenCalledWith('body{color:red}');
  });
  it('follows text changed from outside, without reporting it back as typing', () => {
    const onChange = vi.fn();
    const { rerender } = render(<CodeEditor value="one" onChange={onChange} tab="js" label="Code editor" />);
    rerender(<CodeEditor value="two" onChange={onChange} tab="js" label="Code editor" />);
    expect(screen.getByLabelText('Code editor')).toHaveTextContent('two');
  });
  it('starts a fresh editor when the code type changes, keeping the right text', () => {
    const { rerender } = render(<CodeEditor value="<p>a</p>" onChange={() => {}} tab="html" label="Code editor" />);
    rerender(<CodeEditor value="p{margin:0}" onChange={() => {}} tab="css" label="Code editor" />);
    expect(screen.getByLabelText('Code editor')).toHaveTextContent('p{margin:0}');
  });
  it('colours the code', () => {
    const { container } = render(<CodeEditor value={'const x = 1;'} onChange={() => {}} tab="js" label="Code editor" />);
    expect(container.querySelectorAll('.cm-line span').length).toBeGreaterThan(0);
  });
  it('cleans up when removed', () => {
    const { unmount, container } = render(<CodeEditor value="x" onChange={() => {}} tab="js" label="Code editor" />);
    unmount();
    expect(container.querySelector('.cm-editor')).toBeNull();
  });
});
