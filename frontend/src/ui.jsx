import { useEffect, useId, useRef, useState } from 'react';

export const pretty = key => key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase());
export const show = value => value == null || value === '' || (Array.isArray(value) && !value.length)
  ? 'Empty' : Array.isArray(value) ? value.join(', ') : String(value);

export function Feedback({ error, notice, busy }) {
  return <>
    {error && <div className="feedback error" role="alert">{error.message}
      {!!error.fields?.length && <ul>{error.fields.map(({ path }) => <li key={path}>Check {pretty(path)}.</li>)}</ul>}
    </div>}
    <div role="status" aria-live="polite">
      {busy && <p className="feedback">Working…</p>}
      {notice && <p className="feedback">{notice}</p>}
    </div>
  </>;
}

export function Section({ title, actions, children, id }) {
  const label = useId();
  return <section id={id} aria-labelledby={label} className="panel">
    <div className="section-heading"><h2 id={label}>{title}</h2>{actions}</div>
    {children}
  </section>;
}

export function Confirm({ title, children, action, onClose, onConfirm }) {
  const dialog = useRef(null);
  const label = useId();
  useEffect(() => {
    const node = dialog.current;
    const previous = document.activeElement;
    node.showModal();
    return () => { node.close(); previous?.focus(); };
  }, []);
  return <dialog ref={dialog} aria-labelledby={label} onCancel={event => { event.preventDefault(); onClose(); }}>
    <h2 id={label}>{title}</h2>
    <div className="dialog-content">{children}</div>
    <div className="actions"><button autoFocus onClick={onClose}>Cancel</button>
      <button className="danger" onClick={onConfirm}>{action}</button></div>
  </dialog>;
}

export function Field({ name, label, type = 'text', value, onChange, choices, required, wide, maxLength, min, max, disabled, error }) {
  const id = useId();
  const attrs = { id, name, required, disabled, 'aria-invalid': error || undefined, 'aria-describedby': error ? id + '-error' : undefined };
  const textValue = type === 'list' ? Array.isArray(value) ? value.join('\n') : value ?? '' : value ?? '';
  return <div className={'field' + (wide ? ' wide' : '')}>
    {type === 'check' ? <label className="check" htmlFor={id}><input {...attrs} type="checkbox" checked={Boolean(value)} onChange={e => onChange(e.target.checked)} />{label}</label> :
      <><label htmlFor={id}>{label}{required && <span aria-hidden="true"> *</span>}</label>
        {['textarea', 'list'].includes(type) ? <textarea {...attrs} rows={type === 'list' ? 2 : 3} maxLength={maxLength} value={textValue} onChange={e => onChange(e.target.value)} />
          : type === 'select' || type === 'bool' ? <select {...attrs} value={value == null ? '' : String(value)} onChange={e => onChange(type === 'bool' ? e.target.value === '' ? null : e.target.value === 'true' : e.target.value)}>
            <option value="">Choose…</option>{(choices ?? ['true', 'false']).map(option => <option key={option} value={option}>{option === 'true' ? 'Yes' : option === 'false' ? 'No' : option}</option>)}
          </select> : <input {...attrs} type={type === 'period' ? 'text' : type} placeholder={type === 'period' ? 'YYYY-MM or YYYY-MM-DD' : undefined}
            pattern={type === 'period' ? '[0-9]{4}-[0-9]{2}(-[0-9]{2})?' : undefined} maxLength={maxLength}
            min={min} max={max} step={type === 'number' ? 'any' : undefined} value={textValue} onChange={e => onChange(e.target.value)} />}
      </>}
    {error && <small id={id + '-error'}>Check this value and try again.</small>}
  </div>;
}

export function useTask() {
  const active = useRef(null);
  const [state, setState] = useState({});
  useEffect(() => () => { const request = active.current; active.current = null; request?.abort(); }, []);
  async function run(work) {
    if (active.current) return;
    const request = new AbortController();
    active.current = request;
    setState({ busy: true });
    try {
      const result = await work(request.signal);
      if (active.current === request) setState({ notice: result });
    } catch (error) {
      if (active.current === request) setState(request.signal.aborted ? { notice: 'Processing canceled.' } : { error });
    } finally {
      if (active.current === request) active.current = null;
    }
  }
  return { ...state, run, cancel: () => active.current?.abort() };
}

export function Upload({ name, label, accept, disabled, onUpload }) {
  const [file, setFile] = useState(null);
  return <form className="upload actions" onSubmit={e => { e.preventDefault(); if (file) onUpload(file); }}>
    <label>{label}<input name={name} type="file" accept={accept} disabled={disabled} onChange={e => setFile(e.target.files[0])} required /></label>
    <button disabled={!file || disabled}>Upload</button>
  </form>;
}
