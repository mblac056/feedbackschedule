import { describe, expect, it } from 'vitest';
import { importDRCJReportCSV } from './csvImportDRCJ';

const csv = 'OA,Group Name\n3,The Harmonizers\n';

describe('importDRCJReportCSV O/A', () => {
  it('imports chorus O/As as finals', () => {
    const result = importDRCJReportCSV(csv, 'District Chorus Report.csv');
    expect(result.data?.entrants[0]).toMatchObject({ groupType: 'Chorus', overallF: 3, overallSF: undefined });
  });

  it('imports quartet O/As as semifinals', () => {
    const result = importDRCJReportCSV(csv, 'Quartet Report.csv');
    expect(result.data?.entrants[0]).toMatchObject({ groupType: 'Quartet', overallSF: 3, overallF: undefined });
  });
});
