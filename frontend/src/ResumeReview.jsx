import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { field, address, payload, personal, professional, records } from './formFields.js';
import { Feedback, Field, Section, pretty, show, useTask } from './ui.jsx';
import { Fields } from './editors.jsx';

function Candidate({ group, row, choice, onChange }) {
  const basic = group === 'basic';
  const title = basic ? pretty(row.field) : row.values[records[group]?.[1]] ?? pretty(group);
  const spec = basic ? personal.concat(professional).filter(item => item.name === row.field) : records[group]?.[2] ?? [];
  const value = choice?.draft;
  const label = 'Select ' + title;
  return <article className="review-card">
    <div className="section-heading"><h3>{title}</h3><span className="badge">{pretty(row.state.toLowerCase().replace('_', ' '))}</span></div>
    {basic && <p>Saved value: {typeof row.currentValue === 'object' && row.currentValue ? 'Existing details' : show(row.currentValue)}</p>}
    <dl className="details">{Object.entries(basic ? { [row.field]: row.value } : row.values).map(([key, item]) =>
      <div key={key}><dt>{pretty(key)}</dt><dd>{item && typeof item === 'object' && !Array.isArray(item) ? Object.values(item).filter(Boolean).join(', ') : Array.isArray(item) && item.some(entry => typeof entry === 'object') ? item.map(entry => entry.label + ' ' + entry.url).join(', ') : show(item)}</dd></div>)}</dl>
    <p className="muted">Evidence: {row.evidence.join(' · ')}</p>
    <Field name={row.id} label={label} type="check" value={choice?.selected} onChange={selected => onChange({ ...choice, selected })} />
    {choice?.selected && basic && row.state !== 'EMPTY' && <Field name={row.id + '-replace'} label="Allow replacement of the saved value"
      type="check" value={choice.replace} onChange={replace => onChange({ ...choice, replace })} />}
    {choice?.selected && (spec.length > 0 || row.field === 'address' || row.field === 'otherLinks') &&
      <button type="button" onClick={() => onChange({ ...choice, draft: value ? null : basic ? { [row.field]: row.value } : row.values })}>{value ? 'Use extracted values' : 'Edit selection'}</button>}
    {value && (row.field === 'address' ? <Fields spec={address} draft={value.address} setDraft={updater => onChange({ ...choice, draft: { address: updater(value.address) } })} />
      : row.field === 'otherLinks' ? value.otherLinks.map((link, index) => <Fields key={index}
        spec={[field('label', 'Link label'), field('url', 'Link URL', 'url')]} draft={link}
        setDraft={updater => onChange({ ...choice, draft: { otherLinks: value.otherLinks.map((item, i) => i === index ? updater(item) : item) } })} />)
        : <Fields spec={spec} draft={value} setDraft={updater => onChange({ ...choice, draft: updater(value) })} />)}
  </article>;
}

export function ResumeReview({ resume, onClose, onImport }) {
  const task = useTask();
  const [preview, setPreview] = useState(null);
  const [draft, setDraft] = useState(null);
  const [choices, setChoices] = useState({});
  const [consent, setConsent] = useState(false);
  const [auto, setAuto] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const region = useRef(null);
  const started = useRef(false);
  const path = '/resumes/' + resume.id;
  function load() {
    setConsent(false);
    setPreview(null);
    setDraft(null);
    setChoices({});
    setAuto(false);
    void task.run(async signal => {
      setPreview((await api(path + '/parse', { method: 'POST', body: { mode: 'preview' }, signal })).data);
    });
  }
  useEffect(() => {
    region.current?.focus();
    // Defer so StrictMode's initial cleanup never aborts the only preview.
    const start = setTimeout(() => { if (!started.current) { started.current = true; load(); } }, 0);
    return () => clearTimeout(start);
  }, []);
  const items = Object.entries(draft?.extracted ?? {}).flatMap(([group, rows]) => rows.map(row => ({ group, row })));
  function generate() {
    if (!consent || preview.configuration !== 'configured') return;
    const previewToken = preview.previewToken;
    setConsent(false);
    setPreview(null);
    void task.run(async signal => {
      setDraft((await api(path + '/parse', { method: 'POST', body: { mode: 'generate', previewToken, consent: true }, signal })).data);
    });
  }
  function apply(event) {
    event.preventDefault();
    void task.run(async signal => {
      const approvals = items.filter(({ row }) => choices[row.id]?.selected).map(({ group, row }) => {
        const choice = choices[row.id];
        const edited = choice.draft;
        let value;
        if (edited && group !== 'basic') {
          const spec = records[group][2].filter(({ name }) => Object.hasOwn(edited, name));
          value = payload(spec, edited);
        } else if (edited) {
          const spec = personal.concat(professional).find(item => item.name === row.field);
          value = spec ? payload([spec], edited)[row.field] : edited[row.field];
        }
        return { id: row.id, ...(value === undefined ? {} : { value }), ...(choice.replace ? { replace: true } : {}) };
      });
      const result = await api(path + '/apply-extracted-data', { method: 'POST', revision: draft.revision, signal,
        body: { draftToken: draft.draftToken, approve: true, approvals, autoFillEmptyBasics: auto } });
      setReceipt(result.data);
      setDraft(null);
      onImport();
      return result.message;
    });
  }
  const warnings = preview?.warnings ?? draft?.warnings ?? [];
  return <div ref={region} tabIndex={-1}>
    <Section title={receipt ? 'Import complete' : draft ? 'Review extracted data' : 'Résumé text preview'}
      actions={<button onClick={onClose} disabled={task.busy && Boolean(draft)}>Close review</button>}>
      <p>{resume.originalFilename}</p>
      <Feedback {...task} />
      {task.busy && !draft && <button onClick={task.cancel}>Cancel processing</button>}
      {!!warnings.length && <ul className="feedback">{warnings.map(warning => <li key={warning}>{pretty(warning.toLowerCase().replaceAll('_', ' '))}</li>)}</ul>}
      {preview && <>
        <p>This is the text that can be sent to the selected model. Review it before giving consent.</p>
        <pre className="preview" tabIndex={0}>{preview.text}</pre>
        <p>{preview.configuration === 'configured' ? preview.provider + ' · ' + preview.model : 'AI configuration is ' + preview.configuration + '. See server-side setup in the README.'}</p>
        {preview.configuration === 'configured' && <><Field name="resume-consent" label="I authorize sending the displayed text to this provider and model" type="check" value={consent} onChange={setConsent} />
          <button className="primary" disabled={!consent || task.busy} onClick={generate}>Process with AI</button></>}
      </>}
      {draft && <form onSubmit={apply} data-dirty={Object.values(choices).some(choice => choice.selected) || auto || undefined}>
        <fieldset disabled={task.busy}>
          <p>Select the details you want to save. Structured records are appended to your profile.</p>
          {!items.length && <p>No extractable information was found.</p>}
          {Object.entries(draft.extracted).filter(([, rows]) => rows.length).map(([group, rows]) => <section key={group} className="candidate-group">
            <h3>{group === 'basic' ? 'Basic information' : records[group]?.[0] ?? pretty(group)}</h3>
            {rows.map(row => <Candidate key={row.id} group={group} row={row} choice={choices[row.id]}
              onChange={choice => setChoices(old => ({ ...old, [row.id]: choice }))} />)}
          </section>)}
          {items.some(({ row }) => row.autoEligible) && <Field name="auto-fill" label="Also fill eligible empty basic fields" type="check" value={auto} onChange={setAuto} />}
          <button className="primary" disabled={!(auto || Object.values(choices).some(choice => choice.selected))}>Import approved information</button>
        </fieldset>
      </form>}
      {receipt && <dl className="details">{Object.entries(receipt.imported).map(([key, value]) => <div key={key}><dt>{pretty(key)}</dt><dd>{value} imported</dd></div>)}
        <div><dt>Duplicates skipped</dt><dd>{receipt.duplicatesSkipped}</dd></div></dl>}
      {!receipt && !task.busy && (!preview && !draft || task.error?.status === 412) && <button onClick={load}>Preview again</button>}
    </Section>
  </div>;
}
