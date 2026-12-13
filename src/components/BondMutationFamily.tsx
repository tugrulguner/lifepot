"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { BondFrame } from "@/game/bond-contract";
import { GRID_SIZE } from "@/game/world";
import { mountMicroscope, type FollowStep, type Division } from "./family-microscope";
import { createMutationFork, stepMutationFork } from "@/game/bond-mutation";
import { familyDifferenceAt } from "@/game/bond-first-difference";
import type { DifferenceMetric, FamilyDifference } from "@/game/bond-first-difference";
import type { MutationBirth, MutationFork } from "@/game/bond-mutation";
import { beginNewbornFollow, advanceNewbornFollow } from "@/game/bond-newborn-follow";
import type { NewbornFollow } from "@/game/bond-newborn-follow";
import NewbornEventReadout from "./NewbornEventReadout";
import styles from "./BondMutationFamily.module.css";

const TICK_MS = 900;
type Props = {
  birth: MutationBirth;
  before: BondFrame;
  pausedGeneration: number;
  onReturn: () => void;
};

function aliveAt(frame: BondFrame, id: number): number {
  for (let at = 0; at < frame.world.organismId.length; at++) {
    if (frame.world.occupied[at] && frame.world.organismId[at] === id) return at;
  }
  return -1;
}
function armOutcome(fork: MutationFork, observed: boolean) {
  const arm = observed ? fork.observed : fork.unchanged;
  const daughterAlive = aliveAt(arm.frame, fork.birth.daughter) >= 0;
  return { arm, daughterAlive };
}
function FamilyMacro({ fork, observed, highlightCell, highlightLabel, preBirth = false, subjectId, eventMarks, selectableId, onSelect, step, following }: {
  fork: MutationFork; observed: boolean; highlightCell?: number; highlightLabel?: string; preBirth?: boolean;
  subjectId?: number; eventMarks?: Division; selectableId?: number; onSelect?: () => void;
  step?: FollowStep; following: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { arm } = armOutcome(fork, observed);
  const daughterAlive = !preBirth && aliveAt(arm.frame, fork.birth.daughter) >= 0;
  const frame = arm.frame;
  const focusId = daughterAlive ? fork.birth.daughter : arm.livingDescendants[0];
  const centerAt = highlightCell ?? (focusId === undefined ? fork.birth.daughterAt : aliveAt(frame, focusId));
  const caption = highlightCell !== undefined ? "Centered on the shared comparison cell" : daughterAlive ? `Centered on daughter #${focusId}` : focusId === undefined ? 'No living family · showing birth site' : `Centered on surviving descendant #${focusId}`;
  const daughterValue = frame.propensity.get(fork.birth.daughter);
  const bondActive = frame.bonds.some(edge => edge.daughter === fork.birth.daughter);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    return mountMicroscope(canvas, { fork, observed, centerAt, highlightCell, preBirth, subjectId, eventMarks, step, following });
  }, [fork, observed, centerAt, highlightCell, preBirth, subjectId, eventMarks, step, following]);

  return <figure className={styles.macro} data-subject={subjectId !== undefined || undefined}>
    <figcaption>{preBirth ? "Shared native frame" : observed ? "Observed change" : "Parent value instead"}{!following && <span>generation {frame.world.generation}</span>}</figcaption>
    <div className={styles.boardSurface}><canvas ref={canvasRef} aria-label={`${preBirth ? "Shared native" : observed ? "Observed" : "Unchanged"} family close-up at generation ${frame.world.generation}${highlightCell === undefined ? "" : `, comparison cell ${highlightCell}`}`} />
      {selectableId !== undefined && <button type="button" className={styles.boardTarget} aria-label={`Follow marked newborn #${selectableId}`} onClick={onSelect} />}
    </div>
    {!following && <>
    <small className={styles.focus}>{preBirth ? "Focal birth has not happened" : highlightCell === undefined ? caption : `${caption} · ${highlightLabel ?? "comparison site"}`}</small>
    {!preBirth && <><div className={styles.macroKey}><span><i className={styles.daughterKey}/> focal daughter</span><span><i className={styles.familyKey}/> living lineage</span></div>
    <p>{daughterAlive ? `Daughter #${fork.birth.daughter} is living` : `Daughter #${fork.birth.daughter} is no longer living`} · attachment now {daughterValue === undefined ? "unavailable" : `${daughterValue}/255`} · daughter bond {bondActive ? "attached" : "not attached"} · {arm.livingDescendants.length} living descendants · Family pieces that grew after a split: {arm.growingPieces} · {frame.world.outcome === "extinct" ? "world extinct" : frame.world.generation >= 180 ? "180-generation horizon reached" : "world still running"}</p></>}
    </>}
  </figure>;
}

export default function BondMutationFamily({ birth, before, pausedGeneration, onReturn }: Props) {
  const sectionRef = useRef<HTMLElement>(null);
  const returnRef = useRef<HTMLButtonElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const [originalFork] = useState(() => createMutationFork(before, birth));
  const [beforeBirthFork] = useState<MutationFork>(() => ({
    birth,
    observed: { frame: before, descendantBirthCells: [], livingDescendants: [], growingPieces: 0 },
    unchanged: { frame: before, descendantBirthCells: [], livingDescendants: [], growingPieces: 0 },
    ended: false,
  }));
  const [fork, setFork] = useState(originalFork);
  const [preBirth, setPreBirth] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [notice, setNotice] = useState("");
  const [metric, setMetric] = useState<DifferenceMetric>("attachment");
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<{ previous: MutationFork; difference: FamilyDifference } | null>(null);
  const [rewindNote, setRewindNote] = useState("");
  const [newbornFollow, setNewbornFollow] = useState<{ branch: "observed" | "unchanged"; state: NewbornFollow } | null>(null);
  const [transition, setTransition] = useState<FollowStep>();
  const step = newbornFollow ? transition : undefined;
  const searchToken = useRef(0);
  const followPanelRef = useRef<HTMLElement>(null);
  const followingId = newbornFollow?.state.organismId;
  useEffect(() => {
    if (followingId === undefined || !followPanelRef.current) return;
    followPanelRef.current.scrollIntoView({ behavior: "instant", block: "start" });
    followPanelRef.current.focus({ preventScroll: true });
  }, [followingId]);

  useEffect(() => { window.requestAnimationFrame(() => { sectionRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" }); returnRef.current?.focus(); }); }, []);
  const stepPair = useCallback(() => {
    if (fork.ended) return;
    if (preBirth) { setFork(originalFork); setPreBirth(false); }
    else {
      const next = stepMutationFork(fork);
      setFork(next);
      if (newbornFollow?.state.status === "following") {
        setTransition({ previous: fork, center: newbornFollow.state.cell, started: playing ? performance.now() : null });
        const state = advanceNewbornFollow(newbornFollow.state, next[newbornFollow.branch].frame, next.ended);
        setNewbornFollow({ branch: newbornFollow.branch, state });
        if (state.status !== "following") setPlaying(false);
      } else if (newbornFollow) setNewbornFollow(null);
      if (next.ended) setPlaying(false);
    }
    setRewindNote("");
  }, [fork, preBirth, originalFork, newbornFollow, playing]);
  useEffect(() => {
    if (!playing || fork.ended || searching) return;
    const timer = window.setTimeout(stepPair, TICK_MS);
    return () => window.clearTimeout(timer);
  }, [playing, fork.ended, searching, stepPair]);
  useEffect(() => () => { searchToken.current++; }, []);
  const advance = () => {
    stepPair();
    setNotice("Both histories advanced by one native generation.");
  };
  const compareToEnd = () => {
    setPlaying(false); setNewbornFollow(null); setResult(null); setRewindNote(""); setPreBirth(false);
    setFork(current => { let next = preBirth ? originalFork : current; for (let generation = 0; generation < 180 && !next.ended; generation++) next = stepMutationFork(next); return next; });
    setNotice("Both histories advanced together to the first native terminal state or horizon.");
  };
  const cancelSearch = () => { searchToken.current++; setSearching(false); setNotice("First-difference search cancelled; both histories are unchanged."); };
  const findFirstDifference = async () => {
    const token = ++searchToken.current;
    setPlaying(false); setNewbornFollow(null); setSearching(true); setNotice(`Searching from the original verified fork for ${metric === "attachment" ? "the focal birth attachment" : "the first unequal family-birth count"}…`);
    let current = originalFork;
    let previous = originalFork;
    let found: FamilyDifference | null = null;
    let matched: MutationFork | null = null;
    while (token === searchToken.current) {
      found = familyDifferenceAt(current, metric);
      if (found) { matched = current; break; }
      if (current.ended || metric === "attachment") break;
      previous = current;
      current = stepMutationFork(current);
      // Yield frequently so cancellation, input and paint remain responsive.
      if (current.observed.frame.world.generation % 4 === 0) await new Promise<void>(resolve => window.setTimeout(resolve, 0));
    }
    if (token !== searchToken.current) return;
    setSearching(false); setPreBirth(false); setRewindNote("");
    if (found && matched) {
      setFork(matched); setResult({ previous, difference: found });
      setNotice(`First ${metric === "attachment" ? "attachment" : "birth-count"} difference found at generation ${found.generation}.`);
      // A birth can be followed immediately from either board. Do not leave a
      // result animation moving the viewport after the player selects it.
      const instant = metric === "births" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: instant ? "instant" : "smooth", block: window.innerWidth < 680 ? "end" : "center" }));
    } else {
      setResult(null); setFork(current); setNotice(metric === "attachment" ? "No attachment difference at the focal birth." : `Family birth counts stayed equal through generation ${current.observed.frame.world.generation}${current.ended ? ", when a paired native stop was reached" : ", the search horizon"}.`);
    }
  };
  const rewindOne = () => {
    if (!result) return;
    const generation = result.previous.observed.frame.world.generation;
    setPlaying(false); setNewbornFollow(null);
    if (result.difference.generation === birth.generation && generation === birth.generation) {
      setFork(beforeBirthFork); setPreBirth(true);
      setRewindNote(`generation ${before.world.generation} · shared native frame before focal birth`);
    } else {
      setFork(result.previous); setPreBirth(false);
      setRewindNote(`generation ${generation} · immediately preceding paired frame; histories may already have diverged`);
    }
    setNotice("Rewound both paths by one native generation. Replay uses the ordinary 0.9-second step.");
  };
  const currentGeneration = fork.observed.frame.world.generation;
  const difference = !searching && result?.difference.generation === currentGeneration ? result.difference : undefined;
  const followedBranch = difference?.metric === "births" && difference.observed !== difference.unchanged ? difference.observed > difference.unchanged ? "observed" : "unchanged" : null;
  const followedArm = followedBranch ? fork[followedBranch] : null;
  // The difference observer already verified this native descendant birth site.
  const newbornTarget = followedArm?.frame.world.events.find(event => event.kind === "birth" && event.at === difference?.cell && followedArm.frame.world.occupied[event.at] && followedArm.frame.world.organismId[event.at] === event.organismId);
  const startFollowing = () => {
    if (!followedBranch || !followedArm || !newbornTarget) return;
    setNewbornFollow({ branch: followedBranch, state: beginNewbornFollow(followedArm.frame, newbornTarget, fork.ended) });
    setTransition(undefined);
    setPlaying(!fork.ended); setRewindNote(""); setNotice("");
  };
  const followDivision = newbornFollow?.state.frame.world.events.find(event => event.kind === "birth" && event.parentId === newbornFollow.state.organismId && event.generation === newbornFollow.state.generation);
  const followParentCell = newbornFollow ? aliveAt(newbornFollow.state.frame, newbornFollow.state.organismId) : -1;
  const followEventMarks = newbornFollow && followDivision && followParentCell >= 0
    ? { parentAt: followParentCell, newbornAt: followDivision.at, newbornId: followDivision.organismId }
    : undefined;
  const highlightCell = newbornFollow ? newbornFollow.state.cell : difference?.cell ?? (rewindNote ? result?.difference.cell : undefined);
  const togglePlayback = () => {
    // A pause settles the native frame. Resume never replays an old transition.
    setTransition(old => old && { ...old, started: null });
    setPlaying(value => !value);
  };
  const branchHighlightLabel = (observed: boolean) => {
    if (difference?.metric !== "births") return difference?.metric === "attachment" ? "focal birth attachment site" : undefined;
    const surplusObserved = difference.observed > difference.unchanged;
    return observed === surplusObserved ? "surplus native family birth in this branch" : "no family birth at this site this step";
  };

  const boards = (
    <div className={styles.pairs}>
      <FamilyMacro fork={fork} step={step} following={!!newbornFollow} observed highlightCell={highlightCell} highlightLabel={branchHighlightLabel(true)} preBirth={preBirth} selectableId={!newbornFollow && followedBranch === "observed" ? newbornTarget?.organismId : undefined} onSelect={startFollowing} subjectId={newbornFollow?.branch === "observed" ? newbornFollow.state.organismId : undefined} eventMarks={newbornFollow?.branch === "observed" ? followEventMarks : undefined} />
      <FamilyMacro fork={fork} step={step} following={!!newbornFollow} observed={false} highlightCell={highlightCell} highlightLabel={branchHighlightLabel(false)} preBirth={preBirth} selectableId={!newbornFollow && followedBranch === "unchanged" ? newbornTarget?.organismId : undefined} onSelect={startFollowing} subjectId={newbornFollow?.branch === "unchanged" ? newbornFollow.state.organismId : undefined} eventMarks={newbornFollow?.branch === "unchanged" ? followEventMarks : undefined} />
    </div>
  );
  return <section ref={sectionRef} className={styles.shell} role="region" aria-label="Paired family histories">
    <header className={styles.header}>
      <div><p className={styles.eyebrow}>ONE BIRTH · TWO CONTINUATIONS</p><h2>What changed for this family?</h2><p>Same birth, same generation. Only the daughter’s attachment value changes between the two histories.</p></div>
      <button ref={returnRef} className={styles.return} onClick={() => { searchToken.current++; setSearching(false); setPlaying(false); onReturn(); }}>Return to habitat</button>
    </header>
    <div className={styles.birthLine}>
      <span>generation {birth.generation} · parent #{birth.parent} → daughter #{birth.daughter}</span>
      <strong>{birth.parentValue}/255 <b aria-hidden="true">→</b> {birth.daughterValue}/255</strong>
      <span>Parent present after step: {birth.parentAt === null ? "no" : "yes"} · daughter cell {birth.daughterAt % GRID_SIZE}, {Math.floor(birth.daughterAt / GRID_SIZE)}</span>
      <span>Habitat paused at generation {pausedGeneration}</span>
    </div>
    {newbornFollow && <section ref={followPanelRef} tabIndex={-1} className={styles.followPanel} aria-label="Newborn follow">
      <div className={styles.followHeading}><p className={styles.eyebrow}>{newbornFollow.branch.toUpperCase()} BRANCH</p>
        <strong>{newbornFollow.state.status === "following" ? "Following" : "Newborn"} #{newbornFollow.state.organismId} · generation {newbornFollow.state.generation}</strong>
        <span>Cell {newbornFollow.state.cell % GRID_SIZE}, {Math.floor(newbornFollow.state.cell / GRID_SIZE)} · the marker in the other board is spatial context, not a matching organism ID.</span>
      </div>
      {boards}
        {newbornFollow.state.status === "divided" && <span>First native division recorded: newborn #{newbornFollow.state.organismId} produced #{newbornFollow.state.daughterId} at generation {newbornFollow.state.generation}. Playback paused.</span>}
        {newbornFollow.state.status === "dead" && <span>Native death event recorded at generation {newbornFollow.state.generation}{newbornFollow.state.deathCause ? ` · cause: ${newbornFollow.state.deathCause}` : ""}. Playback paused.</span>}
        {newbornFollow.state.status === "paired-stop" && <span>Paired native stop at generation {newbornFollow.state.generation}; no fate for this newborn was established. Playback paused.</span>}
      <NewbornEventReadout follow={newbornFollow.state} previous={step?.previous[newbornFollow.branch].frame} />
      <div className={styles.transport}>
      {newbornFollow.state.status === "following" && <button onClick={togglePlayback}>{playing ? "Pause newborn follow" : "Resume newborn follow at 1×"}</button>}
      <button onClick={() => { setPlaying(false); setNewbornFollow(null); setNotice("Returned to paired histories; the newborn follow is no longer active."); }}>Return to paired histories</button>
      </div>
    </section>}
    {!newbornFollow && boards}
    {difference && !newbornFollow && <div ref={resultRef} className={styles.difference} role="group" aria-label="First family difference" aria-live="polite">
      <strong>{difference.metric === "attachment" ? "Attachment differed at the focal birth" : "First unequal family-birth count"} · generation {difference.generation}</strong>
      <span>{difference.metric === "attachment" ? `Observed parent bond: ${difference.observed ? "attached" : "not attached"} · unchanged parent bond: ${difference.unchanged ? "attached" : "not attached"}` : `Observed branch: ${difference.observed} · unchanged branch: ${difference.unchanged} native family births`}</span>
      <span>Cell {difference.cell % GRID_SIZE}, {Math.floor(difference.cell / GRID_SIZE)} is highlighted on both boards.</span>
      <p>{difference.metric === "attachment" ? "The same daughter attached in one history but not in the other. This does not explain every later family difference." : `${difference.observed > difference.unchanged ? "The observed branch" : "The unchanged branch"} recorded a birth at the marked site. The other family had no birth there this step. The totals cover the whole family.`}</p>
      {newbornTarget && <button onClick={startFollowing} aria-label="Follow this newborn">Follow this newborn</button>}
      <button onClick={rewindOne} aria-label="Rewind one generation">Rewind one generation</button>
    </div>}
    {rewindNote && <p className={styles.rewind} role="status">{rewindNote}. {preBirth ? "No daughter or family metrics are shown before the focal birth." : "The paired branches retain their own native state; the earlier frame is not assumed to be shared."}</p>}
    <div className={styles.search}>
      <label htmlFor="family-difference-metric">Find the first difference by</label>
      <select id="family-difference-metric" aria-label="First difference outcome" value={metric} onChange={event => { setMetric(event.target.value as DifferenceMetric); setNewbornFollow(null); setPlaying(false); setResult(null); setRewindNote(""); setNotice(""); }} disabled={searching}>
        <option value="attachment">Attachment at birth</option><option value="births">Family births this generation</option>
      </select>
      {searching ? <button onClick={cancelSearch}>Cancel search</button> : <button onClick={findFirstDifference}>Find first difference</button>}
      <span>Every search starts from the original verified fork, even after playback or a previous result.</span>
    </div>
    <div className={styles.controls}>
      <button onClick={() => { if (newbornFollow && newbornFollow.state.status !== "following") setNewbornFollow(null); togglePlayback(); }} disabled={fork.ended || searching}>{playing ? "Pause both histories" : "Resume both at 1×"}</button>
      <button onClick={advance} disabled={fork.ended || searching}>Advance both 1 generation</button>
      <button onClick={compareToEnd} disabled={fork.ended || searching}>Compare to native end</button>
      <span>{fork.ended ? `Matched comparison ended at generation ${currentGeneration}.` : `Both histories · generation ${currentGeneration} · 1× is one generation per 0.9 s`}</span>
    </div>
    <p className={styles.note}>These are two deterministic paths, not a prediction or a claim that either value is better. Later organism IDs belong to their own history; only branch-local parentage links the family.</p>
    <p className={styles.live} role="status" aria-live="polite">{notice}</p>
  </section>;
}