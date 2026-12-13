import { useEffect } from 'react';
import { Feedback, Field } from './ui.jsx';

export function Fields({ spec, draft, setDraft, error }) {
  return <div className="fields">{spec.map(item => <Field key={item.name} {...item}
    value={draft[item.name]}
    disabled={item.name === 'endDate' && draft.isCurrent}
    error={error?.fields?.some(({ path }) => path === item.name || path.endsWith('.' + item.name))}
    onChange={value => setDraft(old => ({ ...old, [item.name]: value }))} />)}</div>;
}

export function Editor({ task, onSave, dirty, label = 'Save changes', onCancel, onReload, children }) {
  useEffect(() => {
    if (!dirty) return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  return <form data-dirty={dirty || undefined} onSubmit={event => {
    event.preventDefault();
    const form = event.currentTarget;
    void task.run(onSave).then(() => requestAnimationFrame(() => form.querySelector('[aria-invalid="true"]')?.focus()));
  }}>
    <fieldset disabled={task.busy}>{children}</fieldset>
    <div className="actions form-actions">
      <button className="primary" disabled={task.busy || !dirty}>{label}</button>
      {onCancel && <button type="button" disabled={task.busy} onClick={onCancel}>Cancel</button>}
      {dirty && <span className="muted">Unsaved changes</span>}
    </div>
    <Feedback {...task} />
    {task.error?.status === 412 && onReload && <button type="button" onClick={onReload}>Reload saved data</button>}
  </form>;
}
