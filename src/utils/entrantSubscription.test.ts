import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Entrant } from '../types';
import { addEntrant, saveEntrants, subscribeToEntrants } from './localStorage';

function entrant(id: string): Entrant {
  return {
    id,
    name: `Group ${id}`,
    groupsToAvoid: [],
    preference: null,
    judgePreference1: '',
    judgePreference2: '',
    judgePreference3: '',
    includeInSchedule: true,
  };
}

describe('subscribeToEntrants', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('calls the listener with the saved list', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToEntrants(listener);

    const list = [entrant('a'), entrant('b')];
    saveEntrants(list);

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(list);
    unsubscribe();
  });

  it('is notified by helpers that save entrants, such as addEntrant', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToEntrants(listener);

    addEntrant(entrant('a'));

    expect(listener).toHaveBeenCalledWith([expect.objectContaining({ id: 'a' })]);
    unsubscribe();
  });

  it('stops calling the listener after unsubscribing', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToEntrants(listener);
    unsubscribe();

    saveEntrants([entrant('a')]);

    expect(listener).not.toHaveBeenCalled();
  });

  it('does not notify when the save fails', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const listener = vi.fn();
    const unsubscribe = subscribeToEntrants(listener);

    expect(saveEntrants([entrant('a')])).toBe(false);
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });
});
