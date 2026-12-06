import { describe, expect, it } from 'vitest';
import { hasEditorData, isEditorPath } from './serviceWorkerScope';

const storageWith = (entries: Record<string, string>) => ({ getItem: (key: string) => entries[key] ?? null });

describe('isEditorPath', () => {
  it('matches editor routes only', () => {
    expect(isEditorPath('/create')).toBe(true);
    expect(isEditorPath('/preview/flow-doc')).toBe(true);
    expect(isEditorPath('/admin-guide')).toBe(true);
    expect(isEditorPath('/')).toBe(false);
    expect(isEditorPath('/ABC234')).toBe(false);
    expect(isEditorPath('/ABC234/flow-doc')).toBe(false);
  });
});

describe('hasEditorData', () => {
  it('is false for a viewer-only browser', () => {
    expect(hasEditorData(storageWith({}))).toBe(false);
    expect(hasEditorData(storageWith({ evalmatrix_judges: '[]', evalmatrix_entrants: '[]' }))).toBe(false);
  });

  it('is true once judges, entrants or sessions exist', () => {
    expect(hasEditorData(storageWith({ evalmatrix_judges: '[{"id":"j1"}]' }))).toBe(true);
    expect(hasEditorData(storageWith({ evalmatrix_entrants: '[{"id":"e1"}]' }))).toBe(true);
    expect(hasEditorData(storageWith({ evalmatrix_session_blocks: '[{"id":"b1"}]' }))).toBe(true);
  });

  it('assumes an admin when storage cannot be read', () => {
    const throwing = {
      getItem: () => {
        throw new Error('denied');
      },
    };
    expect(hasEditorData(throwing)).toBe(true);
  });
});
