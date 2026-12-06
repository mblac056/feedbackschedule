import { getSessionDurationSlots } from "../config/timeConfig";
import type { SessionBlock, Judge, Entrant } from "../types";
import type { SessionSettings } from "../config/timeConfig";
import { DEFAULT_SETTINGS } from "./localStorage";
import { analyzeConflicts, isSessionEndingAfterMidnight } from "./scheduleHelpers";

/*
 * Auto-populates the grid in three stages:
 *
 * 1. Pods: 3x10 / 3x20 groups are bundled into pods (usually three groups)
 *    that rotate through a set of three judges.
 * 2. Matrix: each pod's rotation is laid onto the least-busy judge set, then
 *    1xLong sessions go to whichever judge has the fewest slots. The result is
 *    a schedule per judge of numbered "group slots" (0 = bye).
 * 3. Assignment: real judges are given judge numbers (balancing first-choice
 *    popularity across pods), and real groups are matched to group slots by
 *    judge preference while avoiding listed groups where possible.
 * 4. 1xLong preferences: a 1xLong moves to a better-preferred judge when it
 *    still finishes by the end of the day and adds no conflicts.
 *
 * Judge numbers and group numbers are 1-based throughout.
 */

/** 3x10 / 3x20 sessions rotate through pods of this many judges. */
export const JUDGES_PER_POD = 3;

type PodSlot = '3x10' | '3x20' | 'bye';
type GroupSlotType = PodSlot | '1xLong';

/** A judge's timeline: one group number per grid row, 0 for a bye. */
type JudgeSchedule = number[];

const POD_KINDS = ['3x10', '3x20'] as const;

/**
 * Why the grid cannot be auto-populated with these judges, or null if it can.
 * 3x10 / 3x20 sessions need at least one full pod; 1xLong sessions need any active judge.
 */
export const getPopulateBlockedReason = (
  allSessionBlocks: SessionBlock[],
  activeJudgeCount: number
): string | null => {
  if (allSessionBlocks.length === 0) return null;
  const needsPods = allSessionBlocks.some(block => block.type !== '1xLong');
  if (needsPods && activeJudgeCount < JUDGES_PER_POD) {
    return `Populate Grid needs at least ${JUDGES_PER_POD} active judges for 3×10 / 3×20 sessions.`;
  }
  if (activeJudgeCount === 0) {
    return 'Populate Grid needs at least one active judge.';
  }
  return null;
};

export const populateGrid = (
  allSessionBlocks: SessionBlock[],
  judges: Judge[],
  entrants: Entrant[],
  sessionSettings?: SessionSettings
): { blocks: SessionBlock[]; judges: Judge[] } => {
  const entrantIdsWithBlocks = new Set(allSessionBlocks.map(block => block.entrantId));
  const relevantEntrants = entrants.filter(entrant => entrantIdsWithBlocks.has(entrant.id));

  const countOfType = (type: SessionBlock['type']) =>
    allSessionBlocks.filter(block => block.type === type).length;
  const oneXLongCount = countOfType('1xLong');
  const heights = {
    threeX10: getSessionDurationSlots('3x10', sessionSettings),
    threeX20: getSessionDurationSlots('3x20', sessionSettings),
    oneXLong: getSessionDurationSlots('1xLong', sessionSettings),
  };

  // Stage 1 and 2: pods, then per-judge schedules of group numbers.
  const pods = createPods(countOfType('3x10'), countOfType('3x20'));
  const judgeSchedules = generateScheduleMatrix(pods, judges.length, heights, oneXLongCount);

  // Stage 3: real judges and groups for those numbers.
  const { judgeNumberToJudge, groupNumberToGroup } = assignGroupsAndJudges(
    getJudgeGroupAssignments(judgeSchedules),
    getGroupTypes(pods, oneXLongCount),
    judges,
    relevantEntrants,
    allSessionBlocks
  );

  const assignments = assignSessionBlocksToGrid(
    judgeNumberToJudge,
    groupNumberToGroup,
    judgeSchedules,
    allSessionBlocks
  );
  const assignedById = new Map(assignments.map(block => [block.id, block]));
  const placedBlocks = allSessionBlocks.map(block => {
    const assigned = assignedById.get(block.id);
    if (assigned) return assigned;
    if (!block.isScheduled) return { ...block };
    return {
      ...block,
      isScheduled: false,
      startRowIndex: undefined,
      judgeId: undefined,
    };
  });

  // Stage 4: better judges for 1xLong groups where it costs no time.
  const blocks = honourOneXLongPreferences(
    placedBlocks,
    judges,
    relevantEntrants,
    sessionSettings ?? { ...DEFAULT_SETTINGS }
  );

  return {
    blocks,
    judges: reorderJudgesByPods(judgeNumberToJudge, judges.length),
  };
};

type ConflictScore = { red: number; yellow: number; avoidedOverlaps: number; late: number };

const isPlaced = (block: SessionBlock): boolean =>
  Boolean(block.isScheduled && block.judgeId && block.startRowIndex !== undefined);

/**
 * Moves each 1xLong group, in list order, to the best-ranked of its 1st-3rd
 * choice judges that beats its current judge, appending it to the end of that
 * judge's day. A move is kept only if it still finishes by the current end of
 * the day and no conflict count rises (red or yellow blocks, groups-to-avoid
 * overlaps, sessions running past midnight). Any 1xLongs queued after it on
 * its old judge move up to close the gap when that adds no conflicts either.
 */
const honourOneXLongPreferences = (
  blocks: SessionBlock[],
  judges: Judge[],
  entrants: Entrant[],
  settings: SessionSettings
): SessionBlock[] => {
  const lengthOf = (block: SessionBlock) => getSessionDurationSlots(block.type, settings);
  const endOf = (block: SessionBlock) => block.startRowIndex! + lengthOf(block);
  const activeJudgeIds = new Set(judges.map(judge => judge.id));

  const scoreOf = (candidate: SessionBlock[]): ConflictScore => {
    const placed = candidate.filter(isPlaced);
    const analysis = analyzeConflicts(placed, judges, entrants, settings);
    let red = 0;
    let yellow = 0;
    analysis.severityBySessionId.forEach(severity => {
      if (severity === 'red') red++;
      else if (severity === 'yellow') yellow++;
    });
    return {
      red,
      yellow,
      avoidedOverlaps: analysis.avoidedGroupOverlaps.length,
      late: placed.filter(block => isSessionEndingAfterMidnight(block, settings)).length,
    };
  };
  const noWorse = (next: ConflictScore, baseline: ConflictScore) =>
    next.red <= baseline.red &&
    next.yellow <= baseline.yellow &&
    next.avoidedOverlaps <= baseline.avoidedOverlaps &&
    next.late <= baseline.late;

  const withUpdates = (base: SessionBlock[], updates: SessionBlock[]) => {
    const byId = new Map(updates.map(block => [block.id, block]));
    return base.map(block => byId.get(block.id) ?? block);
  };

  let current = blocks;
  let currentScore = scoreOf(current);
  const dayEnd = Math.max(0, ...current.filter(isPlaced).map(endOf));
  const judgeDayEnd = (judgeId: string, excludingId: string) =>
    Math.max(0, ...current.filter(b => isPlaced(b) && b.judgeId === judgeId && b.id !== excludingId).map(endOf));

  for (const entrant of entrants) {
    const block = current.find(b => b.entrantId === entrant.id && b.type === '1xLong' && isPlaced(b));
    if (!block) continue;

    const preferences = [entrant.judgePreference1, entrant.judgePreference2, entrant.judgePreference3];
    const currentRank = preferences.indexOf(block.judgeId!);
    const ranksToTry = currentRank === -1 ? preferences.length : currentRank;

    for (const judgeId of preferences.slice(0, ranksToTry)) {
      if (!judgeId || !activeJudgeIds.has(judgeId)) continue;

      const start = judgeDayEnd(judgeId, block.id);
      if (start + lengthOf(block) > dayEnd) continue;
      const moved: SessionBlock = { ...block, judgeId, startRowIndex: start };

      // 1xLongs after it on the old judge can move up, if nothing else follows.
      const laterOnOldJudge = current.filter(
        b => isPlaced(b) && b.judgeId === block.judgeId && b.id !== block.id && b.startRowIndex! >= endOf(block)
      );
      const closedGap = laterOnOldJudge.length > 0 && laterOnOldJudge.every(b => b.type === '1xLong')
        ? laterOnOldJudge.map(b => ({ ...b, startRowIndex: b.startRowIndex! - lengthOf(block) }))
        : [];

      const candidates = closedGap.length > 0
        ? [withUpdates(current, [moved, ...closedGap]), withUpdates(current, [moved])]
        : [withUpdates(current, [moved])];
      const accepted = candidates
        .map(candidate => ({ candidate, score: scoreOf(candidate) }))
        .find(({ score }) => noWorse(score, currentScore));
      if (accepted) {
        current = accepted.candidate;
        currentScore = accepted.score;
        break;
      }
    }
  }

  return current;
};

/** Turns each judge's group numbers into scheduled session blocks. */
const assignSessionBlocksToGrid = (
  judgeNumberToJudge: Map<number, Judge>,
  groupNumberToGroup: Map<number, Entrant>,
  judgeSchedules: JudgeSchedule[],
  allSessionBlocks: SessionBlock[]
): SessionBlock[] => {
  const sessionBlocksByEntrant = new Map<string, SessionBlock[]>();
  allSessionBlocks.forEach(block => {
    const list = sessionBlocksByEntrant.get(block.entrantId);
    if (list) list.push(block);
    else sessionBlocksByEntrant.set(block.entrantId, [block]);
  });

  const assignedBlocks = new Set<SessionBlock>();
  const result: SessionBlock[] = [];

  judgeSchedules.forEach((judgeSchedule, judgeIndex) => {
    const judge = judgeNumberToJudge.get(judgeIndex + 1);
    if (!judge) return;

    // A session starts at the first row where its group appears.
    const groupFirstOccurrence = new Map<number, number>();
    judgeSchedule.forEach((groupNumber, rowIndex) => {
      if (groupNumber !== 0 && !groupFirstOccurrence.has(groupNumber)) {
        groupFirstOccurrence.set(groupNumber, rowIndex);
      }
    });

    for (const [groupNumber, startRowIndex] of groupFirstOccurrence) {
      const group = groupNumberToGroup.get(groupNumber);
      if (!group) continue;

      const unassignedBlock = sessionBlocksByEntrant.get(group.id)?.find(block => !assignedBlocks.has(block));
      if (!unassignedBlock) continue;

      result.push({
        ...unassignedBlock,
        isScheduled: true,
        startRowIndex,
        judgeId: judge.id,
      });
      assignedBlocks.add(unassignedBlock);
    }
  });

  return result;
};

const CATEGORY_ORDER: Record<'SNG' | 'MUS' | 'PER', number> = {
  SNG: 0,
  MUS: 1,
  PER: 2
};

const categoryRank = (judge: Judge): number =>
  judge.category ? CATEGORY_ORDER[judge.category] ?? Number.POSITIVE_INFINITY : Number.POSITIVE_INFINITY;

/** Judge order for the grid: pod by pod, SNG / MUS / PER within each pod. */
const reorderJudgesByPods = (judgeNumberToJudge: Map<number, Judge>, totalJudges: number): Judge[] => {
  const reorderedJudges: Judge[] = [];
  const numPods = Math.floor(totalJudges / JUDGES_PER_POD);

  for (let podIndex = 0; podIndex < numPods; podIndex++) {
    const podJudges = getPodJudgeNumbers(podIndex)
      .map(judgeNumber => judgeNumberToJudge.get(judgeNumber))
      .filter((judge): judge is Judge => Boolean(judge));
    podJudges.sort((a, b) => categoryRank(a) - categoryRank(b));
    reorderedJudges.push(...podJudges);
  }

  for (let judgeNumber = numPods * JUDGES_PER_POD + 1; judgeNumber <= totalJudges; judgeNumber++) {
    const judge = judgeNumberToJudge.get(judgeNumber);
    if (judge) reorderedJudges.push(judge);
  }

  // Ensure all judges from the map are included even if judge numbering exceeds totalJudges
  const includedJudgeIds = new Set(reorderedJudges.map(judge => judge.id));
  judgeNumberToJudge.forEach(judge => {
    if (!includedJudgeIds.has(judge.id)) reorderedJudges.push(judge);
  });

  return reorderedJudges;
};

/** Judge numbers that make up a pod: pod 0 is 1-3, pod 1 is 4-6, and so on. */
const getPodJudgeNumbers = (podIndex: number): number[] =>
  Array.from({ length: JUDGES_PER_POD }, (_, offset) => podIndex * JUDGES_PER_POD + offset + 1);

const getPodIndexForJudgeNumber = (judgeNumber: number): number =>
  Math.floor((judgeNumber - 1) / JUDGES_PER_POD);

// ---------------------------------------------------------------------------
// Stage 1: pods
// ---------------------------------------------------------------------------

/**
 * Bundles 3x10 / 3x20 groups into pods. Prefers pods of 3; otherwise pods of
 * 4 and 3, never stranding a single group when it can be avoided. Leftover
 * pairs share a three-slot pod with a bye; a lone group rotates on its own.
 */
const createPods = (threeX10Count: number, threeX20Count: number): PodSlot[][] => {
  // Each 3x10 / 3x20 group has three sessions.
  const remaining: Record<'3x10' | '3x20', number> = {
    '3x10': threeX10Count / 3,
    '3x20': threeX20Count / 3,
  };
  const totalGroups = remaining['3x10'] + remaining['3x20'];
  const pods: PodSlot[][] = [];

  /** As many single-format pods of `size` as fit, 3x10 first. */
  const takeUniformPods = (size: number) => {
    for (const kind of POD_KINDS) {
      while (remaining[kind] >= size) {
        pods.push(Array<PodSlot>(size).fill(kind));
        remaining[kind] -= size;
      }
    }
  };

  /** One mixed pod when exactly three groups remain across both formats. */
  const takeMixedPodOfThree = () => {
    if (remaining['3x10'] === 1 && remaining['3x20'] === 2) {
      pods.push(['3x10', '3x20', '3x20']);
    } else if (remaining['3x10'] === 2 && remaining['3x20'] === 1) {
      pods.push(['3x10', '3x10', '3x20']);
    } else {
      return;
    }
    remaining['3x10'] = 0;
    remaining['3x20'] = 0;
  };

  /** Two same-format groups use a pod-of-3 rotation; the third slot is a bye. */
  const takePairWithBye = (kind: '3x10' | '3x20') => {
    pods.push([kind, kind, 'bye']);
    remaining[kind] -= 2;
  };

  if (totalGroups % 3 === 0) {
    takeUniformPods(3);
    takeMixedPodOfThree();
  } else if (totalGroups >= 4) {
    // Pods of 4 would leave a single group behind: use pods of 3, leaving pairs instead.
    const wouldLeaveSingle = remaining['3x10'] % 4 === 1 || remaining['3x20'] % 4 === 1;
    takeUniformPods(wouldLeaveSingle ? 3 : 4);
    takeUniformPods(3);
    takeMixedPodOfThree();
    for (const kind of POD_KINDS) {
      if (remaining[kind] >= 2) takePairWithBye(kind);
    }
    if (remaining['3x10'] === 1 && remaining['3x20'] === 1) {
      pods.push(['3x10', '3x20']);
      remaining['3x10'] = 0;
      remaining['3x20'] = 0;
    }
  }

  for (const kind of POD_KINDS) {
    if (remaining[kind] === 2) takePairWithBye(kind);
  }

  // Last resort: a single group rotates through the pod's judges alone.
  for (const kind of POD_KINDS) {
    if (remaining[kind] === 1) {
      pods.push([kind]);
      remaining[kind] = 0;
    }
  }

  if (remaining['3x10'] > 0 || remaining['3x20'] > 0) {
    console.warn(`Unassigned groups: ${remaining['3x10']} 3x10, ${remaining['3x20']} 3x20`);
  }
  return pods;
};

/**
 * Which group (numbered within the pod) each of the pod's three judges sees in
 * each round; 0 is a bye. Indexed by the number of groups in the pod.
 */
const POD_ROTATIONS: Record<number, number[][]> = {
  // A lone group visits each judge in turn.
  1: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  2: [[1, 2, 0], [0, 1, 2], [2, 0, 1]],
  3: [[1, 2, 3], [2, 3, 1], [3, 1, 2]],
  // Four groups: one group sits out each round.
  4: [[1, 2, 3], [4, 1, 2], [3, 4, 1], [2, 3, 4]],
};

/** Each of the pod's three judges' schedules, groups numbered within the pod. */
const rotatePodThroughJudges = (pod: PodSlot[], threeX10Height: number, threeX20Height: number): JudgeSchedule[] => {
  const judgeAssignments: JudgeSchedule[] = [[], [], []];

  const nonByeKinds = pod.filter(group => group !== 'bye');
  const isMixed310And320 = nonByeKinds.includes('3x10') && nonByeKinds.includes('3x20');
  const uniformKind = nonByeKinds.length > 0 && nonByeKinds.every(group => group === nonByeKinds[0]);

  // Height: one session kind (+ optional bye slots) uses that kind's duration; true 3x10/3x20 mix uses max
  const podHeight = uniformKind
    ? (nonByeKinds[0] === '3x10' ? threeX10Height : threeX20Height)
    : Math.max(threeX10Height, threeX20Height);

  // A bye slot holds no group, so its rows are plain byes (0). That lets a
  // trailing bye be trimmed like any other.
  const isByeSlot = (groupNumber: number) => pod[groupNumber - 1] === 'bye';
  for (const round of POD_ROTATIONS[pod.length] ?? []) {
    round.forEach((groupNumber, judgeIndex) => {
      const row = isByeSlot(groupNumber) ? 0 : groupNumber;
      for (let slot = 0; slot < podHeight; slot++) judgeAssignments[judgeIndex].push(row);
    });
  }

  if (isMixed310And320) {
    // Rounds run at 3x20 length; a judge seeing a 3x10 group gets the difference as a bye.
    const threeX10GroupNumbers = new Set(
      pod.flatMap((group, index) => (group === '3x10' ? [index + 1] : []))
    );
    const byeSlots = threeX20Height - threeX10Height;

    for (const judgeArray of judgeAssignments) {
      const numRounds = Math.floor(judgeArray.length / threeX20Height);
      for (let round = 0; round < numRounds; round++) {
        const roundStart = round * threeX20Height;
        const roundEnd = roundStart + threeX20Height;
        const seesThreeX10 = judgeArray.slice(roundStart, roundEnd).some(group => threeX10GroupNumbers.has(group));
        if (!seesThreeX10) continue;
        for (let byeSlot = roundEnd - byeSlots; byeSlot < roundEnd; byeSlot++) {
          if (byeSlot < judgeArray.length) judgeArray[byeSlot] = 0;
        }
      }
    }
  }

  return judgeAssignments;
};

// ---------------------------------------------------------------------------
// Stage 2: matrix
// ---------------------------------------------------------------------------

/** Lays every pod onto the least-busy judge set, then adds 1xLong sessions. */
const generateScheduleMatrix = (
  pods: PodSlot[][],
  judgeCount: number,
  heights: { threeX10: number; threeX20: number; oneXLong: number },
  oneXLongCount: number
): JudgeSchedule[] => {
  const judgeSchedules: JudgeSchedule[] = Array.from({ length: judgeCount }, () => []);
  // Only complete sets of three judges take pods.
  const judgeSets = Array.from({ length: Math.floor(judgeCount / JUDGES_PER_POD) }, (_, setIndex) =>
    getPodJudgeNumbers(setIndex).map(judgeNumber => judgeNumber - 1)
  );
  const setLoad = (judgeSet: number[]) =>
    judgeSet.reduce((sum, judgeIndex) => sum + judgeSchedules[judgeIndex].length, 0);

  let lastGroupNumber = 0;
  for (const pod of pods) {
    const podSchedules = rotatePodThroughJudges(pod, heights.threeX10, heights.threeX20);
    lastGroupNumber = renumberGroups(podSchedules, lastGroupNumber, pod.length);

    // Without a full pod of judges these groups cannot be placed. Keep the group
    // numbering advancing (so 1xLong numbers still line up with getGroupTypes)
    // and leave the pod's blocks unscheduled.
    if (judgeSets.length === 0) continue;

    // The first set with the fewest slots wins ties.
    let bestJudgeSet = judgeSets[0];
    for (const judgeSet of judgeSets.slice(1)) {
      if (setLoad(judgeSet) < setLoad(bestJudgeSet)) bestJudgeSet = judgeSet;
    }
    bestJudgeSet.forEach((judgeIndex, podPosition) => {
      judgeSchedules[judgeIndex] = judgeSchedules[judgeIndex].concat(podSchedules[podPosition]);
    });
  }

  clearTrailingByeSlots(judgeSchedules);
  assign1xLongGroups(judgeSchedules, oneXLongCount, heights.oneXLong, lastGroupNumber + 1);

  return judgeSchedules;
};

/** Drops bye rows (0) from the end of every judge's schedule. */
const clearTrailingByeSlots = (judgeSchedules: JudgeSchedule[]) => {
  for (const schedule of judgeSchedules) {
    while (schedule.length > 0 && schedule[schedule.length - 1] === 0) schedule.pop();
  }
};

/** Each 1xLong session goes to the judge with the fewest rows so far (first wins ties). */
const assign1xLongGroups = (judgeSchedules: JudgeSchedule[], oneXLongCount: number, oneXLongHeight: number, startGroupNumber: number) => {
  if (oneXLongCount === 0 || judgeSchedules.length === 0) return;

  for (let i = 0; i < oneXLongCount; i++) {
    const judgeSlotCounts = judgeSchedules.map(schedule => schedule.length);
    const judgeWithFewestSlots = judgeSlotCounts.indexOf(Math.min(...judgeSlotCounts));
    for (let slot = 0; slot < oneXLongHeight; slot++) {
      judgeSchedules[judgeWithFewestSlots].push(startGroupNumber + i);
    }
  }
};

/**
 * Offsets a pod's group numbers past those already used, in place.
 * Every pod slot, a bye included, uses up a number, so group numbers stay
 * in step with getGroupTypes. Returns the last group number now in use.
 */
const renumberGroups = (podSchedules: JudgeSchedule[], lastGroupNumber: number, podSlotCount: number): number => {
  for (const schedule of podSchedules) {
    schedule.forEach((groupNumber, row) => {
      if (groupNumber !== 0) schedule[row] = groupNumber + lastGroupNumber;
    });
  }
  return lastGroupNumber + podSlotCount;
};

// ---------------------------------------------------------------------------
// Stage 3: assignment
// ---------------------------------------------------------------------------

/** The group numbers each judge number evaluates. */
const getJudgeGroupAssignments = (judgeSchedules: JudgeSchedule[]): Map<number, Set<number>> => {
  const judgeGroups = new Map<number, Set<number>>();
  judgeSchedules.forEach((schedule, judgeIndex) => {
    judgeGroups.set(judgeIndex + 1, new Set(schedule.filter(groupNumber => groupNumber !== 0)));
  });
  return judgeGroups;
};

/** The format of every group number: pod slots in order, then the 1xLongs. */
const getGroupTypes = (pods: PodSlot[][], oneXLongCount: number): Map<number, GroupSlotType> => {
  const slotTypes: GroupSlotType[] = [...pods.flat(), ...Array<GroupSlotType>(oneXLongCount).fill('1xLong')];
  return new Map(slotTypes.map((type, index) => [index + 1, type]));
};

/** How many groups chose each judge first. */
const countFirstChoices = (judges: Judge[], groups: Entrant[]): Map<string, number> => {
  const counts = new Map(judges.map(judge => [judge.id, 0]));
  for (const group of groups) {
    const count = counts.get(group.judgePreference1);
    if (count !== undefined) counts.set(group.judgePreference1, count + 1);
  }
  return counts;
};

/**
 * Gives judges their judge numbers, one MUS / SNG / PER trio per pod with
 * first-choice popularity spread evenly; leftover judges follow the pods.
 */
const assignJudgeNumbers = (judges: Judge[], groups: Entrant[]): Map<number, Judge> => {
  const firstChoiceCounts = countFirstChoices(judges, groups);
  const firstChoices = (judge: Judge) => firstChoiceCounts.get(judge.id) ?? 0;

  const judgeNumberToJudge = new Map<number, Judge>();
  const assignedJudges = new Set<Judge>();
  const unassigned = () => judges.filter(judge => !assignedJudges.has(judge));
  const availableIn = (category: Judge['category']) =>
    judges.filter(judge => judge.category === category && !assignedJudges.has(judge));

  const numPods = Math.floor(judges.length / JUDGES_PER_POD);
  for (let podIndex = 0; podIndex < numPods; podIndex++) {
    const podJudgeNumbers = getPodJudgeNumbers(podIndex);

    // Aim for this pod's share of the first choices still unassigned.
    const remainingPods = numPods - podIndex;
    const targetTotal = unassigned().reduce((sum, judge) => sum + firstChoices(judge), 0) / remainingPods;

    // Try every MUS / SNG / PER combination; the first closest to the target wins.
    const [availableMUS, availableSNG, availablePER] = [availableIn('MUS'), availableIn('SNG'), availableIn('PER')];
    let podAssignment: (Judge | null)[] = [null, null, null];
    let bestScore = Infinity;
    for (const mus of availableMUS) {
      for (const sng of availableSNG) {
        for (const per of availablePER) {
          const score = Math.abs(firstChoices(mus) + firstChoices(sng) + firstChoices(per) - targetTotal);
          if (score < bestScore) {
            bestScore = score;
            podAssignment = [mus, sng, per];
          }
        }
      }
    }
    // A category ran out: take the first available judge of each category left.
    if (bestScore === Infinity) {
      podAssignment = [availableMUS[0] ?? null, availableSNG[0] ?? null, availablePER[0] ?? null];
    }

    podAssignment.forEach((judge, i) => {
      if (!judge) return;
      assignedJudges.add(judge);
      judgeNumberToJudge.set(podJudgeNumbers[i], judge);
    });

    // Fill any empty seats with unassigned judges, in list order.
    const fillers = unassigned();
    podAssignment.forEach((judge, i) => {
      if (judge !== null || fillers.length === 0) return;
      const filler = fillers.shift()!;
      assignedJudges.add(filler);
      judgeNumberToJudge.set(podJudgeNumbers[i], filler);
    });
  }

  unassigned().forEach((judge, i) => {
    judgeNumberToJudge.set(numPods * JUDGES_PER_POD + i + 1, judge);
  });

  return judgeNumberToJudge;
};

const assignGroupsAndJudges = (
  judgeGroups: Map<number, Set<number>>,
  groupTypes: Map<number, GroupSlotType>,
  judges: Judge[],
  groups: Entrant[],
  allSessionBlocks: SessionBlock[]
): { judgeNumberToJudge: Map<number, Judge>; groupNumberToGroup: Map<number, Entrant> } => {
  const judgeNumberToJudge = assignJudgeNumbers(judges, groups);
  const groupNumberToGroup = new Map<number, Entrant>();
  const numPods = Math.floor(judges.length / JUDGES_PER_POD);

  const entrantSessionTypes = new Map<string, SessionBlock['type']>();
  allSessionBlocks.forEach(block => {
    if (!entrantSessionTypes.has(block.entrantId)) entrantSessionTypes.set(block.entrantId, block.type);
  });

  // Which judge numbers see each group number never changes (pod swaps move
  // judges between numbers, not schedules), so look it up once. Ascending order.
  const evaluatingJudgesByGroup = new Map<number, number[]>();
  for (const [judgeNumber, groupNumbers] of judgeGroups) {
    for (const groupNumber of groupNumbers) {
      const list = evaluatingJudgesByGroup.get(groupNumber);
      if (list) list.push(judgeNumber);
      else evaluatingJudgesByGroup.set(groupNumber, [judgeNumber]);
    }
  }
  const evaluatingJudges = (groupNumber: number) => evaluatingJudgesByGroup.get(groupNumber) ?? [];

  const findJudgeNumberById = (judgeId: string): number | null => {
    for (const [judgeNumber, judge] of judgeNumberToJudge) {
      if (judge.id === judgeId) return judgeNumber;
    }
    return null;
  };

  /** A pod can still be swapped while none of its judges has a group placed. */
  const isPodUnlocked = (podIndex: number): boolean => {
    if (podIndex < 0 || podIndex >= numPods) return false;
    const judgeNumbers = getPodJudgeNumbers(podIndex).filter(judgeNumber => judgeNumberToJudge.has(judgeNumber));
    if (judgeNumbers.length === 0) return false;
    return judgeNumbers.every(judgeNumber =>
      [...(judgeGroups.get(judgeNumber) ?? [])].every(groupNumber => !groupNumberToGroup.has(groupNumber))
    );
  };

  /** Exchanges the judges of two unlocked pods, seat for seat. */
  const swapPods = (podIndexA: number, podIndexB: number): boolean => {
    if (podIndexA === podIndexB) return false;
    if (!isPodUnlocked(podIndexA) || !isPodUnlocked(podIndexB)) return false;

    const numbersA = getPodJudgeNumbers(podIndexA);
    const numbersB = getPodJudgeNumbers(podIndexB);
    numbersA.forEach((judgeNumberA, seat) => {
      const judgeNumberB = numbersB[seat];
      const judgeA = judgeNumberToJudge.get(judgeNumberA);
      const judgeB = judgeNumberToJudge.get(judgeNumberB);
      if (judgeA) judgeNumberToJudge.set(judgeNumberB, judgeA);
      else judgeNumberToJudge.delete(judgeNumberB);
      if (judgeB) judgeNumberToJudge.set(judgeNumberA, judgeB);
      else judgeNumberToJudge.delete(judgeNumberA);
    });
    return true;
  };

  /** True when the judge sees no group that this group wants to avoid. */
  const canAssignGroupToJudge = (group: Entrant, judgeNumber: number): boolean => {
    if (!Array.isArray(group.groupsToAvoid)) return true;
    for (const groupNumber of judgeGroups.get(judgeNumber) ?? []) {
      const otherGroup = groupNumberToGroup.get(groupNumber);
      if (otherGroup && group.groupsToAvoid.includes(otherGroup.id)) return false;
    }
    return true;
  };

  /**
   * The group number to give a group, in priority order:
   * 1. a slot seen by its 1st-choice judge, swapping unlocked pods to make one
   *    if needed (groups to avoid are ignored for the 1st choice);
   * 2-3. a slot seen by its 2nd, then 3rd choice without a group to avoid;
   * 4. any slot with any judge without a group to avoid;
   * 5. the first free slot of its format.
   */
  const findGroupNumberForGroup = (group: Entrant): number | null => {
    const sessionType = entrantSessionTypes.get(group.id);
    if (!sessionType) return null;

    const availableGroupNumbers = [...groupTypes]
      .filter(([groupNumber, type]) => type === sessionType && !groupNumberToGroup.has(groupNumber))
      .map(([groupNumber]) => groupNumber);
    if (availableGroupNumbers.length === 0) return null;

    if (group.judgePreference1) {
      let preferredJudgeNumber = findJudgeNumberById(group.judgePreference1);
      for (const groupNumber of availableGroupNumbers) {
        if (preferredJudgeNumber === null) break;

        const judgesForSlot = evaluatingJudges(groupNumber);
        if (judgesForSlot.includes(preferredJudgeNumber)) return groupNumber;
        if (judgesForSlot.length === 0) continue;

        const preferredPodIndex = getPodIndexForJudgeNumber(preferredJudgeNumber);
        const targetPodIndex = getPodIndexForJudgeNumber(judgesForSlot[0]);
        if (preferredPodIndex < numPods && targetPodIndex < numPods && swapPods(preferredPodIndex, targetPodIndex)) {
          preferredJudgeNumber = findJudgeNumberById(group.judgePreference1);
          if (preferredJudgeNumber !== null && judgesForSlot.includes(preferredJudgeNumber)) return groupNumber;
        }
      }
    }

    for (const preference of [group.judgePreference2, group.judgePreference3]) {
      if (!preference) continue;
      const preferredJudgeNumber = findJudgeNumberById(preference);
      if (preferredJudgeNumber === null) continue;
      const match = availableGroupNumbers.find(groupNumber =>
        evaluatingJudges(groupNumber).includes(preferredJudgeNumber) &&
        canAssignGroupToJudge(group, preferredJudgeNumber)
      );
      if (match !== undefined) return match;
    }

    const conflictFree = availableGroupNumbers.find(groupNumber =>
      evaluatingJudges(groupNumber).some(judgeNumber => canAssignGroupToJudge(group, judgeNumber))
    );
    if (conflictFree !== undefined) return conflictFree;

    return availableGroupNumbers[0];
  };

  // Groups are placed one at a time, in list order.
  for (const group of groups) {
    const groupNumber = findGroupNumberForGroup(group);
    if (groupNumber !== null) {
      groupNumberToGroup.set(groupNumber, group);
    } else {
      console.warn(`Could not assign group ${group.name} - no available group numbers for session type`);
    }
  }

  return { judgeNumberToJudge, groupNumberToGroup };
};
