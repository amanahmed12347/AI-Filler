import { useState } from 'react';
import { createRoot } from 'react-dom/client';

function Fixture() {
  const [name, setName] = useState('');
  const [mode, setMode] = useState('');
  return <main><h1>React-controlled fixture</h1>
    <label>First name <input autoComplete="given-name" data-fixture-state-id="react-value"
      value={name} onChange={event => setName(event.target.value)} /></label>
    <output id="react-value">{name}</output>
    <label>Work arrangement <select value={mode} data-fixture-state-id="react-mode"
      onChange={event => setMode(event.target.value)}>
      <option value="">Select...</option><option value="r">Remote</option><option value="o">Onsite</option>
    </select></label>
    <output id="react-mode">{mode}</output>
  </main>;
}

createRoot(document.getElementById('fixture')).render(<Fixture />);
