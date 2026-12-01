export type BondMetricFrame = {
  generation: number;
  organisms: readonly { id: number; parentId: number }[];
  bonds: readonly { parent: number; daughter: number }[];
};
export type ConfirmedBondSplit = {
  priorGeneration: number;
  splitGeneration: number;
  confirmedGeneration: number;
  priorGroupSize: number;
  daughterSizes: number[];
  sourceFocus: number;
  splitFocus: number[];
  confirmedFocus: number[];
  repeatedDescendant: boolean;
};
export type BondMetricSummary = {
  observations: number;
  totalBirths: number;
  birthsByGeneration: Array<{ generation: number; count: number }>;
  trueBondFrames: number;
  maxBondedGroupSize: number;
  longestConsecutiveBondedGroupFrames: number;
  finalPopulation: number;
  survivedHorizon: boolean;
  finalBondedGroupCount: number;
  confirmedSplits: ConfirmedBondSplit[];
  repeatedDescendantSplits: number;
  censoredSplitCandidates: number;
};

type Group = Set<number>;
type Daughter = { members: Set<number>; viableFrames: number; grew: boolean; size: number };
type Candidate = {
  priorGeneration: number;
  splitGeneration: number;
  priorGroupSize: number;
  daughters: Daughter[];
  sourceFocus: number;
  splitFocus: number[];
  repeatedDescendant: boolean;
};

function components(ids: Set<number>, bonds: readonly { parent: number; daughter: number }[]): Group[] {
  const adjacency = new Map<number, Set<number>>([...ids].map((id) => [id, new Set<number>()]));
  for (const { parent, daughter } of bonds) {
    if (parent !== daughter && adjacency.has(parent) && adjacency.has(daughter)) {
      adjacency.get(parent)!.add(daughter);
      adjacency.get(daughter)!.add(parent);
    }
  }
  const remaining = new Set(ids);
  const result: Group[] = [];
  while (remaining.size) {
    const start = remaining.values().next().value as number;
    const group = new Set<number>();
    const stack = [start];
    remaining.delete(start);
    while (stack.length) {
      const id = stack.pop()!;
      group.add(id);
      for (const neighbor of adjacency.get(id)!) if (remaining.delete(neighbor)) stack.push(neighbor);
    }
    result.push(group);
  }
  return result;
}

export function summarizeBondTransitions(
  frames: readonly BondMetricFrame[],
  options: { minimumViableGroupFrames?: number; onCensored?: (splitGeneration:number, sourceFocus:number, reason:'gap'|'end')=>void } = {},
): BondMetricSummary {
  const minFrames = Math.max(1, Math.floor(options.minimumViableGroupFrames ?? 10));
  const summary: BondMetricSummary = {
    observations: frames.length, totalBirths: 0, birthsByGeneration: [], trueBondFrames: 0,
    maxBondedGroupSize: 0, longestConsecutiveBondedGroupFrames: 0, finalPopulation: 0,
    survivedHorizon: false, finalBondedGroupCount: 0, confirmedSplits: [],
    repeatedDescendantSplits: 0, censoredSplitCandidates: 0,
  };
  let previousIds = new Set<number>();
  let previousGroups: Group[] = [];
  let previousAges = new Map<Group, number>();
  let previousTokens = new Map<Group, number>();
  let previousGeneration: number | undefined;
  let nextToken = 1;
  let pending: Candidate[] = [];
  let bondedRun = 0;
  let previousViable = false;

  for (const frame of frames) {
    const ids = new Set(frame.organisms.map(({ id }) => id).filter((id) => id > 0));
    const consecutive = previousGeneration !== undefined && frame.generation === previousGeneration + 1;
    const birthParents = new Map<number, number>();
    const bondedPairs = new Set<string>();
    for (const edge of frame.bonds) bondedPairs.add(`${edge.parent}:${edge.daughter}`).add(`${edge.daughter}:${edge.parent}`);
    let births = 0;
    for (const { id, parentId } of frame.organisms) {
      if (id > 0 && !previousIds.has(id) && parentId > 0) {
        births++;
        birthParents.set(id, parentId);
      }
    }
    summary.totalBirths += births;
    if (births) summary.birthsByGeneration.push({ generation: frame.generation, count: births });

    const groups = components(ids, frame.bonds);
    const groupById = new Map<number, Group>();
    for (const group of groups) for (const id of group) groupById.set(id, group);
    const bonded = groups.filter((group) => group.size > 1);
    summary.trueBondFrames += bonded.length ? 1 : 0;
    summary.maxBondedGroupSize = Math.max(summary.maxBondedGroupSize, ...bonded.map((g) => g.size), 0);
    bondedRun = consecutive && bonded.length && previousViable ? bondedRun + 1 : bonded.length ? 1 : 0;
    summary.longestConsecutiveBondedGroupFrames = Math.max(summary.longestConsecutiveBondedGroupFrames, bondedRun);
    previousViable = bonded.length > 0;

    // Index previous components through retained IDs; all lineage work is O(population + edges).
    const priorGroupsByCurrent = new Map<Group, Set<Group>>();
    const oldGroupById = new Map<number, Group>();
    for (const old of previousGroups) for (const id of old) oldGroupById.set(id, old);
    for (const group of groups) {
      const oldGroups = new Set<Group>();
      for (const id of group) { const old = oldGroupById.get(id); if (old) oldGroups.add(old); }
      priorGroupsByCurrent.set(group, oldGroups);
    }
    const successors = new Map<Group, Set<Group>>();
    for (const [current, sources] of priorGroupsByCurrent) for (const source of sources) {
      let next = successors.get(source); if (!next) successors.set(source,next=new Set()); next.add(current);
    }
    const uniqueSuccessor = (old: Group) => {
      const targets = successors.get(old); if (!consecutive || targets?.size !== 1) return;
      const current = targets.values().next().value!;
      return priorGroupsByCurrent.get(current)?.size === 1 ? current : undefined;
    };
    const ages = new Map<Group,number>(), tokens = new Map<Group,number>();
    for (const group of groups) {
      const source = priorGroupsByCurrent.get(group)!.values().next().value;
      const continuous = source && uniqueSuccessor(source) === group;
      ages.set(group,group.size < 2 ? 0 : 1 + (continuous ? previousAges.get(source) ?? 0 : 0));
      if (continuous && group.size >= 2 && previousTokens.has(source)) tokens.set(group,previousTokens.get(source)!);
    }
    const growing = new Set<Group>();
    for (const [child,parent] of birthParents) {
      const group = groupById.get(child);
      if (group && oldGroupById.has(parent) && groupById.get(parent) === group && bondedPairs.has(`${parent}:${child}`)) growing.add(group);
    }
    const completed: Candidate[] = [];
    const remaining: Candidate[] = [];
    for (const candidate of pending) {
      if (!consecutive) { summary.censoredSplitCandidates++; options.onCensored?.(candidate.splitGeneration,candidate.sourceFocus,'gap'); continue; }
      let invalid = false;
      for (const daughter of candidate.daughters) {
        const component = uniqueSuccessor(daughter.members);
        // Fusion, further fragmentation or disappearance ends this exact piece's observation.
        if (!component) { invalid = true; break; }
        daughter.members = component;
        daughter.size = component.size;
        daughter.viableFrames = component.size >= 2 ? daughter.viableFrames + 1 : 0;
        daughter.grew = component.size >= 2 && (daughter.grew || growing.has(component));
      }
      if (invalid) continue;
      if (candidate.daughters.every((d) => d.viableFrames >= minFrames && d.grew)) completed.push(candidate);
      else remaining.push(candidate);
    }
    for (const candidate of completed) {
      summary.confirmedSplits.push({
        priorGeneration: candidate.priorGeneration,
        splitGeneration: candidate.splitGeneration,
        confirmedGeneration: frame.generation,
        priorGroupSize: candidate.priorGroupSize,
        sourceFocus:candidate.sourceFocus, splitFocus:candidate.splitFocus,
        confirmedFocus:candidate.daughters.map(d=>Math.min(...d.members)),
        daughterSizes: candidate.daughters.map((d) => d.size).sort((a, b) => b - a),
        repeatedDescendant: candidate.repeatedDescendant,
      });
      for (const daughter of candidate.daughters) {
        tokens.set(daughter.members, nextToken++);
      }
    }

    const newlyPending: Candidate[] = [];
    if (consecutive) {
      for (const old of previousGroups) {
        const oldAge = previousAges.get(old) ?? 0;
        if (old.size < 2 || oldAge < minFrames) continue;
        const piecesByCurrent = new Map<Group, Set<number>>();
        for (const id of old) {
          const current = groupById.get(id);
          if (!current) continue;
          let piece = piecesByCurrent.get(current);
          if (!piece) { piece = new Set(); piecesByCurrent.set(current, piece); }
          piece.add(id);
        }
        if (piecesByCurrent.size < 2) continue;
        // A piece is contaminated if its current component also retains IDs from another old component.
        const pieces = [...piecesByCurrent.entries()];
        if (pieces.some(([current]) => priorGroupsByCurrent.get(current)!.size !== 1)) continue;
        const sourceToken = previousTokens.get(old);
        const daughters = pieces.map(([current]) => ({ members: current, viableFrames: 0, grew: false, size: 0 }));
        newlyPending.push({
          priorGeneration: previousGeneration!, splitGeneration: frame.generation,
          priorGroupSize: old.size, daughters, sourceFocus:Math.min(...old), splitFocus:pieces.map(([, retained])=>Math.min(...retained)), repeatedDescendant: sourceToken !== undefined,
        });
      }
    }
    pending = [...remaining, ...newlyPending];
    previousGroups = groups;
    previousAges = ages;
    previousTokens = tokens;
    previousIds = ids;
    previousGeneration = frame.generation;
  }
  summary.repeatedDescendantSplits = summary.confirmedSplits.filter((split) => split.repeatedDescendant).length;
  summary.finalPopulation = previousIds.size;
  summary.survivedHorizon = previousIds.size > 0;
  summary.finalBondedGroupCount = previousGroups.filter((group) => group.size > 1).length;
  summary.censoredSplitCandidates += pending.length;
  if (options.onCensored) for (const candidate of pending) options.onCensored(candidate.splitGeneration,candidate.sourceFocus,'end');
  return summary;
}