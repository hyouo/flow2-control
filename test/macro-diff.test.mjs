import test from 'node:test';
import assert from 'node:assert/strict';
import { changedStepRanges, previewMacros } from '../public/macros.js';

test('macro previews isolate inserted, removed and disjoint edits, including the last step', () => {
  const steps = [4, 5, 6, 7].map(value => ({ type:'tap', value }));
  const wait = { type:'delay', value:120 };
  const inserted = steps.toSpliced(1, 0, wait);
  assert.deepEqual(changedStepRanges(steps, inserted), [{start:1, left:1, right:2}]);
  assert.deepEqual(changedStepRanges(inserted, steps), [{start:1, left:2, right:1}]);
  assert.deepEqual(changedStepRanges(steps, steps.with(0, wait).with(3, wait)), [{start:0, left:1, right:1}, {start:3, left:4, right:4}]);
  assert.deepEqual(changedStepRanges(steps, steps.toSpliced(1, 2, wait)), [{start:1, left:3, right:2}]);
  assert.deepEqual(changedStepRanges(steps, steps), []);
  assert.deepEqual(changedStepRanges([], steps), [{start:0, left:0, right:4}]);
  assert.deepEqual(changedStepRanges(steps, []), [{start:0, left:4, right:0}]);
});

test('unknown actions stay distinct from empty and interrupted slots in a backup preview', () => {
  const bytes = [1, 7, 0, 1, 1, 5, 0, 0, 0];
  assert.deepEqual(previewMacros(bytes, 3), [null, [{type:'tap', value:5}], []]);
  assert.deepEqual(previewMacros(bytes.with(-1, 255), 3), []);
  assert.deepEqual(previewMacros(bytes, 4), []);
});
