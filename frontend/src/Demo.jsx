import { useState } from 'react';
import { api } from './api.js';
import { useResource } from './data.js';
import { checkProposal, demoFields, snapshot } from './demoFields.js';
import { Feedback, Field, Section, show, useTask } from './ui.jsx';

function Readiness({ health }) {
  return <div className="readiness">
    {health.loading ? 'Checking AI configuration…' : health.error ? 'Local backend unavailable' :
      health.data?.configuration === 'configured' ? health.data.provider + ' · ' + health.data.model :
        'AI configuration ' + (health.data?.configuration ?? 'unavailable')}
    {health.data?.configuration === 'configured' && <small>Configuration verified locally. Provider connectivity is checked during processing.</small>}
    {health.data && health.data.configuration !== 'configured' && <small>Set the provider and model in the server’s environment to enable external processing.</small>}
    {health.error && <button onClick={health.reload}>Check again</button>}
  </div>;
}

function Proposal({ row, values, onApply }) {
  const [decision, setDecision] = useState('');
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState(null);
  const field = demoFields.find(item => item.fieldId === row.fieldId);
  const canApply = field && !field.manual && row.proposedValue != null && ['MATCHED', 'GENERATED', 'NEEDS_REVIEW', 'PENDING_APPROVAL'].includes(row.status);
  function approve() {
    const value = edit ?? row.proposedValue;
    const problem = checkProposal(values, row, value);
    if (problem) return setError(new Error(problem));
    onApply(row.fieldId, String(value));
    setDecision('Applied to demo form.');
    setError(null);
  }
  return <article className="review-card">
    <div className="section-heading"><h3>{row.fieldLabel}</h3><span className="badge">{row.status.replaceAll('_', ' ')}</span></div>
    <dl className="details"><div><dt>Current value</dt><dd>{show(row.existingValue)}</dd></div>
      <div><dt>Proposed value</dt><dd>{show(row.optionLabel ?? row.proposedValue)}</dd></div></dl>
    {(row.reason ?? row.note) && <p>{row.reason ?? row.note}</p>}
    {row.source && row.source !== 'NONE' && <p className="muted">{row.source === 'PROFILE' ? 'Saved profile' : 'Generated from saved facts'}
      {typeof row.confidence === 'number' && ' · ' + Math.round(row.confidence * 100) + '% confidence'}</p>}
    <Feedback error={error} notice={decision} />
    {canApply && !decision && <>
      {edit !== null && <Field name={'edit-' + row.fieldId} label={'Edit proposed ' + field.label.toLowerCase()}
        type={field.options ? 'select' : field.type} choices={field.options?.map(option => option.value)}
        value={edit} maxLength={1000} min={field.type === 'number' ? 0 : undefined} onChange={setEdit} />}
      <div className="actions">
        <button className="primary" onClick={approve}>Approve</button>
        {edit === null && <button onClick={() => setEdit(String(row.proposedValue))}>Edit</button>}
        <button onClick={() => { setDecision('Rejected.'); setError(null); }}>Reject</button>
      </div>
    </>}
  </article>;
}

function Autofill({ values, onApply }) {
  const health = useResource('/autofill/health');
  const task = useTask();
  const [consent, setConsent] = useState(false);
  const [result, setResult] = useState(null);
  const configured = health.data?.configuration === 'configured';
  function analyze(external = false) {
    if (external && (!configured || !consent)) return;
    const fields = snapshot(values);
    const authorization = external ? { consent: true, provider: health.data.provider, model: health.data.model } : undefined;
    setConsent(false);
    setResult(null);
    void task.run(async signal => {
      const { data } = await api('/autofill/analyze', { method: 'POST', signal, body: { fields, authorization } });
      setResult(data.mappings.map(row => ({ ...row, proposedValue: row.suggestedValue, existingValue: fields.find(field => field.fieldId === row.fieldId)?.currentValue })));
      return 'Analysis ready for review.';
    });
  }
  return <Section title="Autofill analysis">
    <Readiness health={health} />
    <p>Local analysis checks your saved profile for exact matches.</p>
    <div className="actions"><button className="primary" disabled={task.busy} onClick={() => analyze()}>Analyze locally</button>
      {task.busy && <button onClick={task.cancel}>Cancel analysis</button>}</div>
    {configured && <>
      <Field name="autofill-consent" label="Authorize the selected model to analyze unmatched fields using relevant saved details" type="check"
        disabled={task.busy} value={consent} onChange={setConsent} />
      <button disabled={!consent || task.busy} onClick={() => analyze(true)}>Analyze with AI</button>
    </>}
    <Feedback {...task} />
    {result?.map(row => <Proposal key={row.fieldId} row={row} values={values} onApply={onApply} />)}
  </Section>;
}

function Assistant({ values, onApply }) {
  const health = useResource('/agent/health');
  const task = useTask();
  const [message, setMessage] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [history, setHistory] = useState([]);
  const [consent, setConsent] = useState(false);
  const [result, setResult] = useState(null);
  const configured = health.data?.configuration === 'configured';
  function send(event) {
    event.preventDefault();
    if (!configured || !consent || !message.trim()) return;
    const authorization = { consent: true, provider: health.data.provider, model: health.data.model };
    setConsent(false);
    setResult(null);
    void task.run(async signal => {
      const { data } = await api('/agent/chat', { method: 'POST', signal,
        body: { message: message.trim(), formContext: snapshot(values), jobDescription, history, authorization } });
      setResult(data);
      setHistory(old => [...old, { role: 'user', content: message.trim().slice(0, 1000) },
        { role: 'assistant', content: data.message.slice(0, 1000) }].slice(-6));
      setMessage('');
    });
  }
  return <Section title="AI assistant">
    <Readiness health={health} />
    <form onSubmit={send}>
      <fieldset disabled={task.busy}>
        <Field name="jobDescription" label="Job description (optional)" type="textarea" maxLength={4000} value={jobDescription} onChange={value => { setJobDescription(value); setConsent(false); }} />
        <Field name="instruction" label="What would you like to change?" type="textarea" maxLength={2000} required value={message} onChange={value => { setMessage(value); setConsent(false); }} />
        <Field name="assistantConsent" label="I authorize the selected provider and model to process this request and relevant saved details" type="check"
          disabled={!configured} value={consent} onChange={setConsent} />
        <button className="primary" disabled={!configured || !consent || !message.trim() || task.busy}>Request suggestions</button>
      </fieldset>
    </form>
    {task.busy && <button onClick={task.cancel}>Cancel request</button>}
    <Feedback {...task} />
    {history.length > 2 && <details><summary>Recent conversation</summary><ol>{history.slice(0, -2).map((turn, index) => <li key={index}><strong>{turn.role === 'user' ? 'You' : 'Assistant'}</strong> {turn.content}</li>)}</ol></details>}
    {result && <div aria-live="polite"><p className="feedback">{result.message}</p>
      {!!result.warnings.length && <ul>{result.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}
      {result.proposedChanges.map(row => <Proposal key={row.fieldId} row={row} values={values} onApply={onApply} />)}
    </div>}
  </Section>;
}

export default function Demo({ profile }) {
  const [values, setValues] = useState({});
  const setValue = (key, value) => setValues(old => ({ ...old, [key]: value }));
  return <>
    <header className="page-heading"><h1>Demo form</h1><p className="lead">Test autofill and review suggestions in a local practice form.</p></header>
    {profile === null && <p className="feedback">Create a profile to use saved details. <a href="#profile">Open profile</a></p>}
    <div className="demo-layout">
      <Section title="Application details">
        <div className="fields">{demoFields.map(({ fieldId, type, label, options }) => type === 'radio' ?
          <fieldset className="choice-group wide" key={fieldId}><legend>{label}</legend>
            {options.map(option => <label className="check" key={option.value}><input type="radio" name={fieldId} value={option.value}
              checked={values[fieldId] === option.value} onChange={() => setValue(fieldId, option.value)} />{option.label}</label>)}</fieldset>
          : <Field key={fieldId} name={fieldId} label={label} type={type === 'checkbox' ? 'check' : type} value={values[fieldId]}
            wide={['textarea', 'checkbox'].includes(type)} maxLength={1000} min={type === 'number' ? 0 : undefined} choices={options?.map(option => option.value)}
            onChange={value => setValue(fieldId, value)} />)}</div>
      </Section>
      <aside aria-label="Review tools"><Autofill values={values} onApply={setValue} /><Assistant values={values} onApply={setValue} /></aside>
    </div>
  </>;
}
