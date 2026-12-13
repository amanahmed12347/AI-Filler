import { useState } from 'react';
import { createRoot } from 'react-dom/client';

function Fixture() {
  const [name, setName] = useState('');
  return <main><h1>React-controlled fixture</h1>
    <label>First name <input autoComplete="given-name" data-fixture-state-id="react-value"
      value={name} onChange={event => setName(event.target.value)} /></label>
    <output id="react-value">{name}</output>
  </main>;
}

createRoot(document.getElementById('fixture')).render(<Fixture />);
