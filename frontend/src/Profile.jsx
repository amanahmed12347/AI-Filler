import { useState } from 'react';
import { api, uploadBody } from './api.js';
import { useResource } from './data.js';
import { Editor, Fields } from './editors.jsx';
import { address, personal, payload, professional, records } from './formFields.js';
import { Confirm, Feedback, Field, Section, Upload, useTask } from './ui.jsx';

function Photo({ profile }) {
  const task = useTask();
  const [confirm, setConfirm] = useState(false);
  const [broken, setBroken] = useState(false);
  function change(method, body) {
    void task.run(async signal => {
      const result = await api('/profile/photo', { method, body, revision: profile.revision, signal });
      profile.accept({ ...profile, data: { ...profile.data, photo: method === 'DELETE' ? null : result.data }, revision: result.revision });
      setBroken(false);
      return result.message;
    });
  }
  return <Section title="Profile photo">
    {profile.data.photo && !broken ? <img className="portrait" alt="Saved profile photo" onError={() => setBroken(true)}
      src={'/api/profile/photo?r=' + profile.revision} /> : <div className="portrait initials" aria-label="No profile photo">{profile.data.fullName.split(/\s+/).slice(0, 2).map(part => part[0]).join('')}</div>}
    {broken && <p role="alert">The saved photo file is missing. Replace or remove it.</p>}
    <p className="muted">PNG or JPEG, up to 5 MiB.</p>
    <Upload name="photo" label={profile.data.photo ? 'Choose replacement photo' : 'Choose photo'} accept="image/png,image/jpeg"
      disabled={task.busy} onUpload={file => change('POST', uploadBody('photo', file))} />
    {profile.data.photo && <button className="danger" disabled={task.busy} onClick={() => setConfirm(true)}>Remove photo</button>}
    {confirm && <Confirm title="Remove profile photo?" action="Remove photo" onClose={() => setConfirm(false)}
      onConfirm={() => { setConfirm(false); change('DELETE'); }}>Your profile details will be kept.</Confirm>}
    <Feedback {...task} />
  </Section>;
}

function Identity({ profile }) {
  const [draft, setDraft] = useState(null);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const task = useTask();
  const saved = profile.data;
  const form = draft ?? saved ?? {};
  const profilePath = '/profile' + (saved ? '/' + saved.id : '');
  const change = method => async signal => {
    const body = method !== 'DELETE' ? {
      ...payload(personal, form), ...payload(professional, form),
      address: payload(address, form.address ?? {}),
      otherLinks: (form.otherLinks ?? []).filter(row => row.label || row.url).map(({ label, url }) => ({ label: label.trim(), url: url.trim() })),
    } : undefined;
    const result = await api(profilePath, { method, body, revision: saved ? profile.revision : undefined, signal });
    profile.accept(method === 'DELETE' ? { data: null } : result);
    setEditing(false);
    setDraft(null);
    return result.message;
  };
  if (!saved && !editing) return <div className="empty-layout">
    <Section title="Create your profile" actions={<button className="primary" onClick={() => setEditing(true)}>Create profile</button>}>
      <p>Save the details you reuse on applications. Start with your name, then add experience, preferences, or résumés when you’re ready.</p>
      <Feedback {...task} />
    </Section>
    <aside className="sky-note"><h2>Start with the essentials</h2><p>You can review every suggestion before applying it to the demo form.</p><a href="#demo">Open the demo form <span aria-hidden="true">↗</span></a></aside>
  </div>;

  const setNested = key => update => setDraft(old => {
    const previous = old ?? saved ?? {};
    return { ...previous, [key]: update(previous[key] ?? {}) };
  });
  if (editing) return <Section title={saved ? 'Edit profile' : 'New profile'}>
    <Editor task={task} dirty={Boolean(draft)} label={saved ? 'Save profile' : 'Create profile'}
      onSave={change(saved ? 'PUT' : 'POST')} onCancel={() => { setEditing(false); setDraft(null); }} onReload={profile.reload}>
      <h3>Personal information</h3><Fields spec={personal} draft={form} error={task.error} setDraft={update => setDraft(old => update(old ?? saved ?? {}))} />
      <h3>Address</h3><Fields spec={address} draft={form.address ?? {}} error={task.error} setDraft={setNested('address')} />
      <h3>Professional information</h3><Fields spec={professional} draft={form} error={task.error} setDraft={update => setDraft(old => update(old ?? saved ?? {}))} />
      <h3>Other links</h3>
      {(form.otherLinks ?? []).map((row, index) => <div className="link-row" key={index}>
        {['label', 'url'].map(key => <Field key={key} name={key} label={'Link ' + (index + 1) + ' ' + key} required type={key === 'url' ? 'url' : 'text'}
          value={row[key]} onChange={value => setNested('otherLinks')(rows => rows.map((item, i) => i === index ? { ...item, [key]: value } : item))} />)}
        <button type="button" aria-label={'Remove link ' + (index + 1)} onClick={() => setNested('otherLinks')(rows => rows.filter((_, i) => i !== index))}>Remove</button>
      </div>)}
      <button type="button" disabled={(form.otherLinks?.length ?? 0) >= 50} onClick={() => setNested('otherLinks')(() => [...(form.otherLinks ?? []), { label: '', url: '' }])}>Add a link</button>
    </Editor>
  </Section>;

  return <div className="identity-layout">
    <Section title={saved.fullName} actions={<button onClick={() => setEditing(true)}>Edit profile</button>}>
      {saved.professionalHeadline && <p className="lead">{saved.professionalHeadline}</p>}
      <dl className="details">{personal.concat(professional).filter(({ name }) => name !== 'fullName' && name !== 'professionalHeadline' && saved[name] != null && saved[name] !== '').map(({ name, label }) =>
        <div key={name}><dt>{label}</dt><dd>{String(saved[name])}</dd></div>)}
        {address.filter(({ name }) => saved.address?.[name]).map(({ name, label }) => <div key={name}><dt>{label}</dt><dd>{saved.address[name]}</dd></div>)}
        {saved.otherLinks?.map(({ label, url }, index) => <div key={index}><dt>{label}</dt><dd>{url}</dd></div>)}
      </dl>
      <div className="actions"><button className="danger" disabled={task.busy} onClick={() => setConfirm(true)}>Delete profile</button></div>
      {confirm && <Confirm title="Delete the profile?" action="Delete profile" onClose={() => setConfirm(false)}
        onConfirm={() => { setConfirm(false); void task.run(change('DELETE')); }}><p>This removes the profile, preferences, saved records, photo and résumés.</p></Confirm>}
      <Feedback {...task} />
    </Section>
    <Photo profile={profile} />
  </div>;
}

function Records({ section, profile }) {
  const embedded = section === 'projects';
  const [title, titleField, spec] = records[section];
  const list = useResource(embedded ? null : '/profile/' + section);
  const [edit, setEdit] = useState(null);
  const [draft, setDraft] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const task = useTask();
  const rows = embedded ? profile.data.projects ?? [] : list.data ?? [];
  function write(method, record) {
    return async signal => {
      if (embedded) {
        let projects = rows.map(row => ({ ...payload(spec, row), id: row.id }));
        if (method === 'POST') projects = [...projects, payload(spec, record)];
        else if (method === 'PUT') projects = projects.map(row => row.id === record.id ? { ...payload(spec, record), id: row.id } : row);
        else projects = projects.filter(row => row.id !== record.id);
        profile.accept(await api('/profile/' + profile.data.id, { method: 'PUT', body: { projects }, revision: profile.revision, signal }));
      } else {
        const result = await api('/profile/' + section + (record.id ? '/' + record.id : ''), {
          method, revision: list.revision, signal,
          body: method === 'DELETE' ? undefined : payload(spec, record),
        });
        const data = method === 'POST' ? [...rows, result.data] : method === 'PUT'
          ? rows.map(row => row.id === record.id ? result.data : row) : rows.filter(row => row.id !== record.id);
        list.accept({ ...result, data });
        profile.accept({ ...profile, revision: result.revision });
      }
      setDraft(null);
      setEdit(null);
      return method === 'DELETE' ? 'Record deleted.' : 'Record saved.';
    };
  }
  return <Section title={title} actions={!edit && <button disabled={list.loading && !embedded || task.busy} onClick={() => { setEdit({}); setDraft(null); }}>Add record</button>}>
    {!embedded && list.loading && <p role="status">Loading records…</p>}
    {list.error && <><Feedback error={list.error} /><button onClick={list.reload}>Try again</button></>}
    {!!rows.length && <ul className="records">{rows.map(row => <li key={row.id} className="record">
      <div><h3>{row[titleField]}</h3><p className="muted">{[row.company, row.issuer, row.degree, row.category, row.proficiency, row.startDate, row.isCurrent ? 'Present' : row.endDate].filter(Boolean).join(' · ')}</p></div>
      <div className="actions"><button disabled={Boolean(edit) || task.busy} aria-label={'Edit ' + row[titleField]} onClick={() => { setEdit(row); setDraft(null); }}>Edit</button>
        <button disabled={Boolean(edit) || task.busy} className="danger" aria-label={'Delete ' + row[titleField]} onClick={() => setConfirm(row)}>Delete</button></div>
    </li>)}</ul>}
    {!edit && !rows.length && (embedded || !list.loading && !list.error) && <p className="muted">No records yet.</p>}
    {edit ? <Editor task={task} dirty={Boolean(draft)} onSave={write(edit.id ? 'PUT' : 'POST', draft ?? edit)}
      onCancel={() => { setEdit(null); setDraft(null); }} onReload={embedded ? profile.reload : list.reload}>
      <h3>{edit.id ? 'Edit record' : 'New record'}</h3>
      <Fields spec={spec} draft={draft ?? edit} error={task.error} setDraft={update => setDraft(previous => update(previous ?? edit))} />
    </Editor> : <Feedback {...task} />}
    {confirm && <Confirm title={'Delete ' + confirm[titleField] + '?'} action="Delete record" onClose={() => setConfirm(null)}
      onConfirm={() => { const selected = confirm; setConfirm(null); void task.run(write('DELETE', selected)); }}>This removes the selected record from your profile.</Confirm>}
  </Section>;
}

export default function Profile({ profile, section }) {
  if (profile.loading && profile.data === undefined) return <p role="status">Loading profile…</p>;
  if (profile.error) return <><Feedback error={profile.error} /><button onClick={profile.reload}>Try again</button></>;
  return <>
    <header className="page-heading"><h1>Profile</h1><p className="lead">Your application details in one place.</p></header>
    {profile.data && <nav className="subnav" aria-label="Profile sections">
      <a href="#profile" aria-current={section ? undefined : 'page'}>Overview</a>
      {Object.entries(records).map(([key, [label]]) => <a key={key} href={'#profile/' + key} aria-current={section === key ? 'page' : undefined}>{label}</a>)}
    </nav>}
    {profile.data && records[section] ? <Records key={section} section={section} profile={profile} /> : <Identity profile={profile} />}
  </>;
}
