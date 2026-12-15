import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { persist, readSection } from '../services/boutique';

// Consumers are keyed by account so late reads cannot change another session.
export function useSavedList(section, initial, paused = false) {
  const { user, showToast } = useApp();
  const [rows, setRows] = useState(initial);
  const [state, setState] = useState(user.id ? 'loading' : 'local');
  useEffect(() => {
    if (!user.id) return;
    let active = true;
    readSection(user.id, section)
      .then((saved) => {
        if (!active) return;
        if (saved?.length) setRows(saved);
        setState('ready');
      })
      .catch(() => {
        if (active) {
          setState('offline');
          showToast('Could not load saved ' + section + '. Sync paused.', 'warning');
        }
      });
    return () => {
      active = false;
    };
  }, [user.id, section, showToast]);
  useEffect(() => {
    if (state === 'ready' && !paused)
      persist(user.id, section, section === 'chat' ? rows.slice(-40) : rows).catch(() =>
        showToast('Could not sync ' + section + '.', 'warning'),
      );
  }, [user.id, section, state, rows, paused, showToast]);
  return [rows, setRows, state];
}
