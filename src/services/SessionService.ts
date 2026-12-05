import type { Entrant, SessionBlock, EntrantJudgeAssignments } from '../types';
import { LocalStorageService } from '../utils/localStorage';

export class SessionService {
  /**
   * Generate session blocks for all included entrants
   */
  static generateSessionBlocks(entrants: Entrant[]): SessionBlock[] {
    const sessionBlocks: SessionBlock[] = [];
    const includedEntrants = entrants.filter(e => e.includeInSchedule);
    
    for (const entrant of includedEntrants) {
      // Use preference if set, otherwise default to 3x20
      const sessionType = entrant.preference || '3x20';
      
      if (sessionType === '1xLong') {
        sessionBlocks.push({
          id: `${entrant.id}-1xlong`,
          entrantId: entrant.id,
          entrantName: entrant.name,
          groupType: entrant.groupType,
          type: '1xLong',
          isScheduled: false
        });
      } else if (sessionType === '3x20') {
        for (let i = 0; i < 3; i++) {
          sessionBlocks.push({
            id: `${entrant.id}-3x20-${i}`,
            entrantId: entrant.id,
            entrantName: entrant.name,
            groupType: entrant.groupType,
            type: '3x20',
            sessionIndex: i,
            isScheduled: false
          });
        }
      } else if (sessionType === '3x10') {
        for (let i = 0; i < 3; i++) {
          sessionBlocks.push({
            id: `${entrant.id}-3x10-${i}`,
            entrantId: entrant.id,
            entrantName: entrant.name,
            groupType: entrant.groupType,
            type: '3x10',
            sessionIndex: i,
            isScheduled: false
          });
        }
      }
    }
    
    return sessionBlocks;
  }

  /**
   * Regenerate session blocks while preserving existing scheduled sessions
   */
  static regenerateSessionBlocks(entrants: Entrant[], existingBlocks: SessionBlock[]): SessionBlock[] {
    const newBlocks = this.generateSessionBlocks(entrants);
    const scheduledBlocks = existingBlocks.filter(block => block.isScheduled);
    
    // Create a map of existing scheduled blocks by entrant ID and session type
    const scheduledMap = new Map<string, SessionBlock>();
    scheduledBlocks.forEach(block => {
      const key = `${block.entrantId}-${block.type}-${block.sessionIndex || 0}`;
      scheduledMap.set(key, block);
    });
    
    // Update new blocks with existing scheduled data where applicable
    return newBlocks.map(block => {
      const key = `${block.entrantId}-${block.type}-${block.sessionIndex || 0}`;
      const existingScheduled = scheduledMap.get(key);
      
      if (existingScheduled) {
        // Preserve the scheduled session data
        return {
          ...block,
          isScheduled: existingScheduled.isScheduled,
          startRowIndex: existingScheduled.startRowIndex,
          judgeId: existingScheduled.judgeId
        };
      }
      
      return block;
    });
  }

  /**
   * Save session blocks to localStorage
   */
  static saveSessionBlocks(sessionBlocks: SessionBlock[]): void {
    LocalStorageService.saveSessionBlocks(sessionBlocks);
  }

  /**
   * Get session blocks from localStorage
   */
  static getSessionBlocks(): SessionBlock[] {
    return LocalStorageService.getSessionBlocks();
  }

  /**
   * Clean up session blocks that reference non-existent entrants
   */
  static cleanSessionBlocks(sessionBlocks: SessionBlock[], entrants: Entrant[]): SessionBlock[] {
    return sessionBlocks.filter(block => 
      block && block.entrantId && 
      entrants.find(entrant => entrant.id === block.entrantId) !== undefined
    );
  }

  /**
   * Get scheduled sessions from all session blocks
   */
  static getScheduledSessions(sessionBlocks: SessionBlock[]): SessionBlock[] {
    return sessionBlocks.filter(block => 
      block.isScheduled && 
      block.startRowIndex !== undefined && 
      block.judgeId
    );
  }

  /**
   * Update a session block
   */
  static updateSessionBlock(
    currentBlocks: SessionBlock[], 
    updatedBlock: SessionBlock
  ): SessionBlock[] {
    const existingIndex = currentBlocks.findIndex(block => 
      block.entrantId === updatedBlock.entrantId && 
      block.type === updatedBlock.type && 
      block.sessionIndex === updatedBlock.sessionIndex
    );
    
    let updated;
    if (existingIndex !== -1) {
      // Update existing session block
      updated = [...currentBlocks];
      updated[existingIndex] = updatedBlock;
    } else {
      // Add new session block
      updated = [...currentBlocks, updatedBlock];
    }
    
    return updated;
  }

  /**
   * Remove a session block by ID
   */
  static removeSessionBlock(currentBlocks: SessionBlock[], sessionBlockId: string): SessionBlock[] {
    return currentBlocks.filter(block => block.id !== sessionBlockId);
  }

  /**
   * Clear the grid by unscheduling all session blocks
   */
  static clearGrid(sessionBlocks: SessionBlock[]): SessionBlock[] {
    return sessionBlocks.map(block => ({
      ...block,
      isScheduled: false,
      startRowIndex: undefined,
      judgeId: undefined
    }));
  }

  /**
   * Update entrant-judge assignments based on scheduled sessions
   */
  static updateEntrantJudgeAssignments(
    scheduledSessions: SessionBlock[], 
    entrants: Entrant[]
  ): EntrantJudgeAssignments {
    const assignments: EntrantJudgeAssignments = {};
    
    // Initialize empty arrays for all entrants
    entrants.forEach(entrant => {
      assignments[entrant.id] = [];
    });
    
    // Populate assignments based on current sessions
    scheduledSessions.forEach(session => {
      if (assignments[session.entrantId] && session.judgeId) {
        assignments[session.entrantId].push(session.judgeId);
      }
    });
    
    return assignments;
  }
}
