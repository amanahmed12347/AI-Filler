import { useState } from 'react';
import { api, uploadBody } from './api.js';
import { useResource } from './data.js';
import { ResumeReview } from './ResumeReview.jsx';
import { Confirm, Feedback, Section, Upload, useTask } from './ui.jsx';

export default function Resumes({ onImport }) {
  const list = useResource('/resumes');
  const task = useTask();
  const [confirm, setConfirm] = useState(null);
  const [review, setReview] = useState(null);
  function change(path, method, body) {
    void task.run(async signal => {
      const result = await api(path, { method, body, signal });
      list.reload();
      return result.message;
    });
  }
  function download(row) {
    void task.run(async signal => {
      const { data } = await api('/resumes/' + row.id + '/download', { binary: true, signal });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = row.originalFilename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return 'Download started.';
    });
  }
  return <>
    <header className="page-heading"><h1>Résumé vault</h1><p className="lead">Manage your documents and review the details you want to import.</p></header>
    <Section title="Saved résumés">
      <p className="muted">PDF or DOCX, up to 10 MiB per file.</p>
      <Upload name="resume" label="Choose résumé" accept=".pdf,.docx" disabled={task.busy}
        onUpload={file => change('/resumes', 'POST', uploadBody('resume', file))} />
      {list.loading && <p role="status">Loading résumés…</p>}
      {list.error && <><Feedback error={list.error} /><button onClick={list.reload}>Try again</button></>}
      {list.data?.length === 0 && <p className="muted">No résumés uploaded yet.</p>}
      {list.data?.length > 0 && <ul className="records">{list.data.map(row =>
        <li className="record" key={row.id}>
          <div><h3>{row.originalFilename}</h3><p className="muted">{(row.sizeBytes / 1024).toFixed(1)} KiB · {new Date(row.uploadedAt).toLocaleDateString()}</p>
            {row.isPrimary && <span className="badge">Primary résumé</span>}</div>
          <div className="actions">
            <button disabled={task.busy} onClick={() => download(row)}>Download</button>
            {!row.isPrimary && <button disabled={task.busy} onClick={() => change('/resumes/' + row.id + '/primary', 'PUT')}>Make primary</button>}
            <button disabled={Boolean(review) || task.busy} onClick={() => setReview(row)}>Preview text</button>
            <button className="danger" disabled={task.busy || review?.id === row.id} onClick={() => setConfirm(row)}>Delete</button>
          </div>
        </li>)}</ul>}
      <Feedback {...task} />
    </Section>
    {review && <ResumeReview key={review.id} resume={review} onClose={() => setReview(null)} onImport={onImport} />}
    {confirm && <Confirm title="Delete résumé?" action="Delete résumé" onClose={() => setConfirm(null)} onConfirm={() => {
      change('/resumes/' + confirm.id, 'DELETE'); setConfirm(null);
    }}><p>{confirm.originalFilename} will be removed from the vault.</p></Confirm>}
  </>;
}
