import { useEffect, useState } from 'react';

const statusText = {
  checking: ['Checking backend…', 'Checking database…'],
  ready: ['Connected', 'Ready'],
  unavailable: ['Connected', 'Unavailable'],
  offline: ['Unavailable', 'Unknown'],
};

export default function Connection() {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState('checking');

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]);

    async function check() {
      try {
        const response = await fetch('/api/ready', { signal, cache: 'no-store' });
        const { success, data } = await response.json();
        if (controller.signal.aborted) return;
        if (response.ok && success === true && data?.database === 'ready') {
          setStatus('ready');
        } else if (response.status === 503 && success === false && data?.database === 'unavailable') {
          setStatus('unavailable');
        } else {
          setStatus('offline');
        }
      } catch {
        if (!controller.signal.aborted) setStatus('offline');
      }
    }

    void check();
    return () => controller.abort();
  }, [attempt]);

  const [backend, database] = statusText[status];

  return (
    <div className="connection">
      <header className="page-heading">
        <h1>AI Filler</h1>
      </header>
      <section className="status-card" aria-labelledby="status-heading">
        <h2 id="status-heading">Local connection</h2>
        <dl className="status-list" aria-live="polite" aria-busy={status === 'checking'}>
          <div><dt>Backend</dt><dd>{backend}</dd></div>
          <div><dt>MongoDB</dt><dd>{database}</dd></div>
        </dl>
        <button disabled={status === 'checking'} onClick={() => {
          setStatus('checking');
          setAttempt(value => value + 1);
        }}>Check again</button>
      </section>
    </div>
  );
}
