import { useState, useEffect, useMemo, type ReactNode } from 'react';
import { EntrantContext, type EntrantContextType } from './EntrantTypes';
import type { Entrant } from '../types';
import { getEntrants, subscribeToEntrants, STORAGE_KEYS } from '../utils/localStorage';

interface EntrantProviderProps {
  children: ReactNode;
}

export function EntrantProvider({ children }: EntrantProviderProps) {
  const [selectedEntrant, setSelectedEntrant] = useState<string | null>(null);
  const [entrants, setEntrants] = useState<Entrant[]>(() => getEntrants());

  useEffect(() => {
    // Saves in this tab arrive through the subscription; saves in other
    // tabs arrive as storage events.
    const unsubscribe = subscribeToEntrants(setEntrants);
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === STORAGE_KEYS.ENTRANTS) setEntrants(getEntrants());
    };
    window.addEventListener('storage', handleStorageChange);
    return () => {
      unsubscribe();
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const selectedGroupsToAvoid = useMemo(() => {
    if (!selectedEntrant || entrants.length === 0) return [];
    const entrant = entrants.find(e => e.id === selectedEntrant);
    return entrant?.groupsToAvoid ?? [];
  }, [selectedEntrant, entrants]);

  const value = useMemo<EntrantContextType>(
    () => ({
      selectedEntrant,
      setSelectedEntrant,
      selectedGroupsToAvoid,
      entrants,
      setEntrants,
    }),
    [selectedEntrant, selectedGroupsToAvoid, entrants]
  );

  return (
    <EntrantContext.Provider value={value}>
      {children}
    </EntrantContext.Provider>
  );
}
