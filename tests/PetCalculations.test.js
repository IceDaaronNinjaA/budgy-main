import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  applyGoalCompletion,
  classifyGoalCompletion,
  createInitialPet,
  getEvolution,
  PET_FORM,
  PET_STATUS,
} from '../src/domain/PetCalculations.js';

test('classifies goal completion timing', () => {
  assert.equal(classifyGoalCompletion('2026-12-09', '2026-12-10'), 'early');
  assert.equal(classifyGoalCompletion('2026-12-10', '2026-12-10'), 'on_time');
  assert.equal(classifyGoalCompletion('2026-12-11', '2026-12-10'), 'severely_late');
});

test('early completion awards XP and friendship', () => {
  const result = applyGoalCompletion(createInitialPet('ears'), 'early');
  assert.equal(result.xpTotal, 100);
  assert.equal(result.friendship, 10);
  assert.equal(result.form, PET_FORM.EAR_2);
  assert.equal(result.evolutionStage, 1);
});

test('on-time completion takes the neutral Ears branch', () => {
  const result = applyGoalCompletion(createInitialPet('ears'), 'on_time');
  assert.equal(result.xpTotal, 100);
  assert.equal(result.friendship, 0);
  assert.equal(result.form, PET_FORM.LEAF);
});

test('Ear 2 evolves into Ear 3 on the next completed goal', () => {
  const first = applyGoalCompletion(createInitialPet('ears'), 'early');
  const second = applyGoalCompletion(first, 'on_time');
  assert.equal(second.form, PET_FORM.EAR_3);
  assert.equal(second.goalCompletions, 2);
});

test('Slime chooses the high-friendship Bird branch', () => {
  assert.equal(getEvolution(PET_FORM.SLIME, 10, 1), PET_FORM.BIRD);
  assert.equal(getEvolution(PET_FORM.SLIME, 0, 1), PET_FORM.SLIME_2);
});

test('severe penalties can make a pet leave', () => {
  const pet = { ...createInitialPet('slime'), friendship: -40 };
  const result = applyGoalCompletion(pet, 'severely_late');
  assert.equal(result.friendship, -60);
  assert.equal(result.status, PET_STATUS.LEFT);
});
