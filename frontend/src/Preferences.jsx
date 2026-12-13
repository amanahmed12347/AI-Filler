import { useState } from 'react';
import { api } from './api.js';
import { useResource } from './data.js';
import { Editor, Fields } from './editors.jsx';
import { field, payload } from './formFields.js';
import { Feedback, Field, Section, useTask } from './ui.jsx';

const path = '/profile/job-preferences';
const privatePath = '/profile/ethnicity-preference';
const spec = [
  field('desiredJobTitles', 'Desired job titles (one per line)', 'list'), field('employmentTypes', 'Employment types (one per line)', 'list'),
  field('noticePeriodDays', 'Notice period in days', 'number', { min: 0 }), field('availabilityDate', 'Availability date', 'date'),
  field('willingToRelocate', 'Willing to relocate', 'bool'), field('willingToTravel', 'Willing to travel', 'bool'),
  field('workAuthorization', 'Work authorization (optional)'), field('requiresSponsorship', 'Requires sponsorship', 'bool'),
  field('notes', 'Notes', 'textarea', { wide: true }),
];
const salarySpec = [field('min', 'Minimum', 'number', { min: 0 }), field('max', 'Maximum', 'number', { min: 0 }), field('currency', 'Currency code', 'text', { maxLength: 3 })];

const advance = (revision, commits) => commits.reduce((value, entry) => entry.from === value ? entry.to : value, revision);

function PrivatePreferences({ commits, onCommit }) {
  const saved = useResource(privatePath, { privateRead: true });
  const task = useTask();
  const [draft, setDraft] = useState(null);
  const values = draft ?? saved.data;
  return <Section title="Private preference">
    <p>Saving an ethnicity preference is optional. Uncheck the box and save to clear the stored value.</p>
    {saved.loading && <p role="status">Loading private preference…</p>}
    {saved.error && <><Feedback error={saved.error} /><button onClick={saved.reload}>Try again</button></>}
    {values && <Editor task={task} dirty={Boolean(draft)} label="Save private preference" onReload={saved.reload}
      onSave={async signal => {
        const body = values.optIn ? { optIn: true, ...(values.value?.trim() ? { value: values.value.trim() } : {}) } : { optIn: false };
        const result = await api(privatePath, { method: 'PUT', body, revision: advance(saved.revision, commits), signal });
        onCommit({ from: advance(saved.revision, commits), to: result.revision });
        saved.accept(result);
        setDraft(null);
        return values.optIn ? result.message : 'Private preference cleared.';
      }}>
      <Field name="optIn" label="I want to store an optional ethnicity preference" type="check" value={values.optIn}
        onChange={optIn => setDraft(optIn ? { ...values, optIn } : { optIn: false, value: '' })} />
      {values.optIn && <Field name="value" label="Ethnicity preference" value={values.value} maxLength={200} onChange={value => setDraft({ ...values, value })} />}
    </Editor>}
  </Section>;
}

export default function Preferences() {
  const saved = useResource(path);
  const [commits, setCommits] = useState([]);
  const commit = entry => setCommits(old => [...old, entry]);
  const [draft, setDraft] = useState(null);
  const task = useTask();
  const values = draft ?? saved.data;
  const update = updater => setDraft(old => updater(old ?? saved.data));
  async function save(signal) {
    const salary = payload(salarySpec, values.salary ?? {});
    salary.currency = salary.currency.toUpperCase();
    if (salary.min != null && salary.max != null && salary.max < salary.min) throw new Error('Maximum salary must be at least the minimum.');
    const result = await api(path, {
      method: 'PUT', revision: advance(saved.revision, commits), signal,
      body: { ...payload(spec, values), workModes: values.workModes ?? [],
        preferredLocations: (values.preferredLocations ?? []).filter(row => row.location.trim()).map(row => ({ ...row, location: row.location.trim() })),
        salary: salary.min != null || salary.max != null || salary.currency ? salary : null },
    });
    commit({ from: advance(saved.revision, commits), to: result.revision });
    saved.accept(result);
    setDraft(null);
    return result.message;
  }
  return <>
    <header className="page-heading"><h1>Job preferences</h1><p className="lead">Set the roles and work arrangements you’re looking for.</p></header>
    <Section title="Work preferences">
      {saved.loading && <p role="status">Loading preferences…</p>}
      {saved.error && <><Feedback error={saved.error} /><button onClick={saved.reload}>Try again</button></>}
      {values && <Editor task={task} dirty={Boolean(draft)} label="Save preferences" onSave={save} onReload={saved.reload}>
        <Fields spec={spec} draft={values} setDraft={update} error={task.error} />
        <fieldset className="choice-group"><legend>Work modes</legend>
          {['onsite', 'hybrid', 'remote'].map(mode => <Field key={mode} name={mode} label={mode[0].toUpperCase() + mode.slice(1)} type="check" value={values.workModes?.includes(mode)}
            onChange={checked => update(old => ({ ...old, workModes: checked ? [...(old.workModes ?? []), mode] : old.workModes.filter(item => item !== mode) }))} />)}
        </fieldset>
        <h3>Preferred locations</h3>
        <div className="fields">{[1, 2, 3].map(priority => <Field key={priority} name={'priority' + priority} label={'Priority ' + priority}
          value={values.preferredLocations?.find(row => row.priority === priority)?.location} onChange={location => update(old => ({ ...old,
            preferredLocations: [...(old.preferredLocations ?? []).filter(row => row.priority !== priority), { priority, location }],
          }))} />)}</div>
        <h3>Compensation</h3>
        <Fields spec={salarySpec} draft={values.salary ?? {}} error={task.error}
          setDraft={updater => update(old => ({ ...old, salary: updater(old.salary ?? {}) }))} />
      </Editor>}
    </Section>
    <PrivatePreferences commits={commits} onCommit={commit} />
  </>;
}
