import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('html2canvas', () => ({
  default: async () => ({ width: 100, height: 50, toDataURL: () => 'data:' }),
}));
vi.mock('jspdf', () => ({
  default: class JsPDF {
    internal = { pageSize: { getWidth: () => 11, getHeight: () => 8.5 } };
    addImage() {}
    output() {
      return new Blob();
    }
  },
}));

import type { Judge } from '../types';
import type { SessionSettings } from '../config/timeConfig';
import { generateMatrixPage } from './printTemplate-matrix';

const settings: SessionSettings = {
  startTime: '09:00',
  oneXLongLength: 40,
  threeX20Length: 20,
  threeX10Length: 10,
  moving: 'groups',
  timeFormat: '24h',
};

/** Captures the HTML the template lays out before snapshotting it. */
function stubDocument(): { html: () => string } {
  const element = { innerHTML: '', style: {} as Record<string, string> };
  (globalThis as unknown as { document: unknown }).document = {
    createElement: () => element,
    body: { appendChild: () => undefined, removeChild: () => undefined },
  };
  return { html: () => element.innerHTML };
}

describe('generateMatrixPage', () => {
  afterEach(() => {
    delete (globalThis as { document?: unknown }).document;
  });

  it('escapes judge names and room numbers in the header', async () => {
    const page = stubDocument();
    const judge: Judge = { id: 'j1', name: 'Smith & <Jones>', category: 'MUS', roomNumber: '"A"' };

    await generateMatrixPage([], [judge], [], settings);

    expect(page.html()).toContain('<th>Smith &amp; &lt;Jones&gt;<br />(MUS)<br>&quot;A&quot;</th>');
    expect(page.html()).not.toContain('<Jones>');
  });
});
