import assert from 'node:assert/strict';
import test from 'node:test';
import { captureFrame, fateById, overlap, pairBirths } from './study-core.mjs';

function makeState(ids, traits = Array(ids.length * 5).fill(0), occupied = ids.map(Boolean)) {
  return {
    organismId: Uint32Array.from(ids),
    traits: Uint8Array.from(traits),
    occupied: Uint8Array.from(occupied),
  };
}

test('sample overlap compares previous sample, not intervening simulation step', () => {
  const sample0 = captureFrame(makeState([1, 0, 2]), 0);
  const intervening = captureFrame(makeState([0, 3, 2]), 9);
  const sample10 = captureFrame(makeState([1, 0, 0]), 10);

  assert.deepEqual(overlap(sample0, sample10), { sameCell: 1, retainedIds: 1 });
  assert.deepEqual(overlap(intervening, sample10), { sameCell: 0, retainedIds: 0 });
});

test('birth join requires occupied parent and newborn ID at birth slot', () => {
  const before = makeState(
    [77, 0, 88],
    [1, 2, 3, 4, 5, 0, 0, 0, 0, 0, 6, 7, 8, 9, 10],
  );
  const after = makeState(
    [77, 99, 0],
    [1, 2, 3, 4, 5, 11, 12, 13, 14, 15, 0, 0, 0, 0, 0],
  );
  const events = [
    { kind: 'birth', generation: 1, parentId: 77, organismId: 99, at: 1 },
    { kind: 'birth', generation: 1, parentId: 88, organismId: 100, at: 2 },
    { kind: 'birth', generation: 1, parentId: 999, organismId: 101, at: 0 },
  ];
  const records = pairBirths(before, after, events);

  assert.deepEqual(records[0].delta, [10, 10, 10, 10, 10]);
  assert.equal(records[1].excluded, 'newborn_not_occupying_birth_slot_after_step');
  assert.equal(records[2].excluded, 'parent_not_occupied_pre_step');
});

test('terminal frame is captured and fates distinguish death, censoring, and survival', () => {
  const terminal = captureFrame(makeState([0, 44]), 180);
  const records = fateById(
    [{ organismId: 1 }, { organismId: 2 }, { organismId: 44 }],
    [{ organismId: 1 }],
    terminal.ids,
    180,
    180,
  );

  assert.equal(terminal.generation, 180);
  assert.deepEqual(records.map((record) => record.fate), [
    'died_observed',
    'censored_unresolved_at_horizon',
    'alive_at_observation_end',
  ]);
});

test('offspring events count once per parent', () => {
  const events = [
    { kind: 'birth', parentId: 8, organismId: 9 },
    { kind: 'birth', parentId: 8, organismId: 10 },
    { kind: 'death', organismId: 8 },
  ];
  const counts = new Map();
  for (const event of events) {
    if (event.kind === 'birth') {
      counts.set(event.parentId, (counts.get(event.parentId) ?? 0) + 1);
    }
  }

  assert.equal(counts.get(8), 2);
});
