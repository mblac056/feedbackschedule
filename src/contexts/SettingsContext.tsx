import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { SettingsContext, type SettingsContextType } from './SettingsTypes';
import type { SessionSettings } from '../config/timeConfig';
import { LocalStorageService, STORAGE_KEYS } from '../utils/localStorage';

interface SettingsProviderProps {
  children: ReactNode;
}

export function SettingsProvider({ children }: SettingsProviderProps) {
  const [settings, setSettingsState] = useState<SessionSettings>(() => LocalStorageService.getSettings());

  const loadSettings = useCallback(() => {
    setSettingsState(LocalStorageService.getSettings());
  }, []);

  const setSettings = useCallback((newSettings: SessionSettings) => {
    setSettingsState(newSettings);
    LocalStorageService.saveSettings(newSettings);
  }, []);

  // Keep in step with settings changed in another tab.
  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === STORAGE_KEYS.SETTINGS) loadSettings();
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [loadSettings]);

  const value = useMemo<SettingsContextType>(
    () => ({ settings, setSettings, loadSettings }),
    [settings, setSettings, loadSettings]
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}
