import { useEffect, useState } from 'react';
import Connection from './Connection.jsx';
import Demo from './Demo.jsx';
import Preferences from './Preferences.jsx';
import Profile from './Profile.jsx';
import Resumes from './Resumes.jsx';
import { useResource } from './data.js';
import { Confirm } from './ui.jsx';

const links = { profile: 'Profile', preferences: 'Job preferences', resumes: 'Résumé vault', demo: 'Demo form' };
const readRoute = () => window.location.hash.slice(1) || 'profile';

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [pending, setPending] = useState(null);
  const profile = useResource('/profile', { optional: true });
  const [page, section] = route.split('/');
  const current = Object.hasOwn(links, page) || page === 'connection' ? page : 'profile';

  useEffect(() => {
    function navigate() {
      const next = readRoute();
      if (next === route) return;
      if (document.querySelector('[data-dirty="true"]')) {
        window.history.replaceState(null, '', '#' + route);
        setPending(next);
        return;
      }
      if (next.startsWith('profile') && /^(preferences|resumes)/.test(route)) profile.reload();
      setRoute(next);
    }
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, [route, profile.reload]);

  useEffect(() => {
    document.title = (links[current] ? links[current] + ' · ' : '') + 'AI Filler';
  }, [current]);

  return <>
    <a className="skip" href="#workspace" onClick={event => { event.preventDefault(); document.getElementById('workspace').focus(); }}>Skip to content</a>
    <header className="app-header">
      <div className="topbar">
        <a href="#profile" className="brand"><span aria-hidden="true" className="brand-mark">↗</span> AI Filler</a>
        <nav aria-label="Main navigation">{Object.entries(links).map(([key, label]) =>
          <a key={key} href={'#' + key} aria-current={current === key ? 'page' : undefined}>{label}</a>)}</nav>
        <a className="connection-link" href="#connection" aria-current={current === 'connection' ? 'page' : undefined}>Local connection</a>
      </div>
    </header>
    <main className="shell" id="workspace" tabIndex={-1}>
      {current === 'connection' ? <Connection /> : current === 'profile' ? <Profile profile={profile} section={section} />
        : current === 'demo' ? <Demo profile={profile.data} />
          : profile.loading && profile.data === undefined ? <p role="status">Loading profile…</p>
            : profile.error ? <><p role="alert">{profile.error.message}</p><button onClick={profile.reload}>Try again</button></>
              : !profile.data ? <><header className="page-heading"><h1>{links[current]}</h1></header><section className="panel">
                <h2>Create a profile first</h2><p>Your preferences and résumés are saved with your profile.</p><a href="#profile">Go to profile</a>
              </section></> : current === 'preferences' ? <Preferences /> : <Resumes onImport={profile.reload} />}
    </main>
    {pending && <Confirm title="Discard unsaved changes?" action="Discard and leave" onClose={() => setPending(null)} onConfirm={() => {
      window.history.replaceState(null, '', '#' + pending);
      setRoute(pending);
      setPending(null);
    }}><p>The changes on this screen will be lost.</p></Confirm>}
  </>;
}
