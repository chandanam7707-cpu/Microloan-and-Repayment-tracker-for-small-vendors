import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { DataContext } from '../context/DataContext.jsx';

const cache = new Map();
export const clearApiCache = () => cache.clear();

/**
 * Tiny stale-while-revalidate data hook. Re-fetches when `path` changes or when
 * any mutation calls `bump()` from DataContext. Pass a falsy path to skip.
 */
export function useApi(path, { optional = false } = {}) {
  const { version } = useContext(DataContext);
  const [state, setState] = useState(() => ({ data: path ? cache.get(path) ?? null : null, error: null, loading: !!path && !cache.has(path) }));
  const alive = useRef(0);

  const run = useCallback(async () => {
    if (!path) { setState({ data: null, error: null, loading: false }); return null; }
    const id = ++alive.current;
    setState((s) => ({ data: cache.get(path) ?? (s.path === path ? s.data : null), error: null, loading: !cache.has(path), path }));
    try {
      const data = await api(path);
      if (id !== alive.current) return null;
      cache.set(path, data);
      setState({ data, error: null, loading: false, path });
      return data;
    } catch (e) {
      if (id !== alive.current) return null;
      setState((s) => ({ data: optional ? null : s.data, error: e, loading: false, path }));
      return null;
    }
  }, [path, optional]);

  useEffect(() => { run(); return () => { alive.current++; }; }, [run, version]);

  const setData = useCallback((fn) => setState((s) => ({ ...s, data: typeof fn === 'function' ? fn(s.data) : fn })), []);
  return { data: state.data, error: state.error, loading: state.loading, reload: run, setData };
}
