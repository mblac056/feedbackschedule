import type { Entrant } from '../types';
import {
  type ImportResult,
  type DRCJReportImportData,
  parseComplexCSV,
  generateId
} from './csvImportShared';
import { createNameToIdMapper } from './nameToIdMapper';

/**
 * Import entrants from a DRCJ Report CSV
 *
 * Expected CSV format:
 * - OA (order of appearance: finals for choruses, semifinals for quartets)
 * - Group Name (required)
 * - BHS ID, District, Division, Area, Chapter(s), Director/Participant(s)
 * - Estimated POS, Evaluation?, Score/Eval-Only?, Award(s), Chart(s)
 * - Contacts, Shared Members (groups to avoid), Notes
 *
 * @param csvText The raw CSV text
 * @param fileName Optional import file name (used to infer Chorus vs Quartet)
 * @returns ImportResult with entrants data
 */
export const importDRCJReportCSV = (csvText: string, fileName?: string): ImportResult<DRCJReportImportData> => {
  try {
    const rows = parseComplexCSV(csvText); // Use complex parser for multi-line fields

    if (rows.length === 0) {
      return {
        success: false,
        message: 'CSV file is empty or could not be parsed'
      };
    }

    // Validate required columns
    const firstRow = rows[0];
    if (!('Group Name' in firstRow)) {
      return {
        success: false,
        message: 'Missing required column: "Group Name"',
        errors: ['Group Name column not found']
      };
    }

    // Quartets may also include the "Estimated POS" column, so infer Chorus vs Quartet
    // from the *file name* instead (case-insensitive) per user workflow.
    const baseFileName = (fileName ?? '').trim().replace(/\.[^/.]+$/, '');
    const isChorusImport = baseFileName.toLowerCase().includes('chorus');

    // Still detect whether the column exists before reading it.
    // (Some exports include the column even when the values are blank.)
    const hasEstimatedPOSColumn = Object.prototype.hasOwnProperty.call(firstRow, 'Estimated POS');
    const hasEvalOnlyColumn = Object.prototype.hasOwnProperty.call(firstRow, 'Score/Eval-Only?');

    // First pass: create all entrants without groups to avoid
    const entrants: Entrant[] = [];
    const warnings: string[] = [];
    let rowsSkipped = 0;

    rows.forEach((row, index) => {
      const groupName = row['Group Name']?.trim();
      const estimated_pos: number = Number(row['Estimated POS']);

      // Skip rows with no group name
      if (!groupName) {
        rowsSkipped++;
        warnings.push(`Row ${index + 2}: Skipped - no group name provided`);
        return;
      }

      // Parse O/A
      const parseNumber = (value: string | undefined): number | undefined => {
        if (!value) return undefined;
        const num = parseFloat(value);
        return isNaN(num) ? undefined : num;
      };

      // Choruses compete in a single round, so their O/A is a finals O/A;
      // quartet reports are for the semifinals.
      const oa = parseNumber(row['OA']);

      // Create entrant object (without groups to avoid for now)
      const entrant: Entrant = {
        id: generateId(groupName),
        name: groupName,
        groupsToAvoid: [], // Will be populated in second pass
        preference: null, // Default to null, can be set manually later
        judgePreference1: '',
        judgePreference2: '',
        judgePreference3: '',
        includeInSchedule: false, // Default to false for new imports
        roomNumber: undefined,
        overallSF: isChorusImport ? undefined : oa,
        overallF: isChorusImport ? oa : undefined,
        score: undefined, // Not available in DRCJ Report format
        groupType: isChorusImport ? 'Chorus' : 'Quartet',
        pos: isChorusImport && hasEstimatedPOSColumn && !isNaN(estimated_pos) ? estimated_pos : null,
        evalOnly: hasEvalOnlyColumn ? row['Score/Eval-Only?']?.trim().toUpperCase() === 'TRUE' : undefined
      };

      entrants.push(entrant);
    });

    // Second pass: process shared members using robust name-to-ID mapping
    const nameToIdMapper = createNameToIdMapper([], entrants); // Use newly created entrants

    rows.forEach((row, index) => {
      const groupName = row['Group Name']?.trim();
      if (!groupName) return; // Skip if no group name

      const entrant = entrants.find(e => e.name === groupName);
      if (!entrant) return; // Skip if entrant not found

      const sharedMembers = row['Shared Members']?.trim();
      if (sharedMembers) {

        // Split by comma and check each member against all group names
        const sharedMemberNames = sharedMembers.split(',').map(name => name.trim());

        sharedMemberNames.forEach(memberName => {

          // Use robust name-to-ID mapping
          const groupToAvoidId = nameToIdMapper.findIdByName(memberName);

          if (groupToAvoidId && groupToAvoidId !== entrant.id) {
            // Add the ID if not already present
            if (!entrant.groupsToAvoid.includes(groupToAvoidId)) {
              entrant.groupsToAvoid.push(groupToAvoidId);
            }

            // Reciprocal: also add this entrant to the other group's avoidance list
            const otherEntrant = entrants.find(e => e.id === groupToAvoidId);
            if (otherEntrant && !otherEntrant.groupsToAvoid.includes(entrant.id)) {
              otherEntrant.groupsToAvoid.push(entrant.id);
            }
          } else if (!groupToAvoidId) {
            // A group listing itself is ignored; only unknown names warn.
            warnings.push(`Row ${index + 2}: Shared member "${memberName}" not found in imported groups`);
          }
        });

      }
    });

    return {
      success: true,
      message: `Successfully imported ${entrants.length} entrants from ${rows.length} rows`,
      data: {
        entrants,
        rowsProcessed: rows.length,
        rowsSkipped
      },
      warnings: warnings.length > 0 ? warnings : undefined
    };
  } catch (error) {
    return {
      success: false,
      message: `Failed to import entrants: ${error instanceof Error ? error.message : 'Unknown error'}`
    };
  }
};
