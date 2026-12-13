import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

export function useResource(path, { optional = false, privateRead = false } = {}) {
  const [state, setState] = useState({ loading: true });
  const [generation, setGeneration] = useState(0);
  const reload = useCallback(() => setGeneration(value => value + 1), []);
  const accept = useCallback(result => setState(result), []);
  useEffect(() => {
    if (!path) return;
    const request = new AbortController();
    setState(previous => ({ ...previous, loading: true, error: undefined }));
    api(path, { signal: request.signal, privateRead }).then(result => {
      if (!request.signal.aborted) setState(result);
    }).catch(error => {
      if (request.signal.aborted) return;
      setState(optional && error.status === 404 ? { data: null } : { error });
    });
    return () => request.abort();
  }, [path, privateRead, optional, generation]);
  return { ...state, reload, accept };
}
