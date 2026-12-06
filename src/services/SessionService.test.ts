import { describe, expect, it } from 'vitest';
import type { Entrant, SessionBlock } from '../types';
import { SessionService } from './SessionService';

const entrant = (id: string): Entrant => ({
  id,
  name: id,
  groupsToAvoid: [],
  preference: null,
  judgePreference1: '',
  judgePreference2: '',
  judgePreference3: '',
  includeInSchedule: true,
});

const block = (id: string, entrantId: string): SessionBlock => ({
  id,
  entrantId,
  entrantName: entrantId,
  type: '1xLong',
});

describe('SessionService.cleanSessionBlocks', () => {
  it('keeps blocks whose entrant exists, in order, and drops the rest', () => {
    const blocks = [block('1', 'a'), block('2', 'gone'), block('3', 'b'), block('4', 'a')];

    const cleaned = SessionService.cleanSessionBlocks(blocks, [entrant('a'), entrant('b')]);

    expect(cleaned.map((b) => b.id)).toEqual(['1', '3', '4']);
  });

  it('drops malformed blocks with no entrant id', () => {
    const malformed = [block('1', ''), null as unknown as SessionBlock, block('2', 'a')];

    const cleaned = SessionService.cleanSessionBlocks(malformed, [entrant('a')]);

    expect(cleaned.map((b) => b.id)).toEqual(['2']);
  });
});
