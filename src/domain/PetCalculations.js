export const PET_RULES_VERSION = 1;
export const PET_FORM = Object.freeze({
  EARS: 'ears',
  EAR_2: 'ear_2',
  EAR_3: 'ear_3',
  LEAF: 'leaf',
  SLIME: 'slime',
  SLIME_2: 'slime_2',
  BIRD: 'bird',
});

export const PET_STATUS = Object.freeze({
  ACTIVE: 'active',
  LEFT: 'left',
});

export const PET_RULES = Object.freeze({
  completionXp: 100,
  earlyFriendship: 10,
  onTimeFriendship: 0,
  lateFriendship: -10,
  severelyLateFriendship: -20,
  severeLateDays: 1,
  evolutionGoalCount: 1,
  branchFriendship: 10,
  leaveFriendship: -50,
  minFriendship: -100,
  maxFriendship: 100,
});

function compareDates(first, second) {
  if (!first || !second) return 0;
  return first < second ? -1 : first > second ? 1 : 0;
}

function daysLate(completionDate, deadlineDate) {
  if (!completionDate || !deadlineDate || completionDate <= deadlineDate) return 0;
  const completion = new Date(`${completionDate}T00:00:00Z`);
  const deadline = new Date(`${deadlineDate}T00:00:00Z`);
  return Math.max(0, Math.round((completion - deadline) / 86400000));
}

export function classifyGoalCompletion(completionDate, deadlineDate) {
  const comparison = compareDates(completionDate, deadlineDate);
  if (comparison < 0) return 'early';
  if (comparison === 0) return 'on_time';
  return daysLate(completionDate, deadlineDate) >= PET_RULES.severeLateDays ? 'severely_late' : 'late';
}

export function getGoalCompletionDelta(completionTiming) {
  const friendshipDelta = completionTiming === 'early'
    ? PET_RULES.earlyFriendship
    : completionTiming === 'on_time'
      ? PET_RULES.onTimeFriendship
      : completionTiming === 'severely_late'
        ? PET_RULES.severelyLateFriendship
        : PET_RULES.lateFriendship;
  return { xpDelta: PET_RULES.completionXp, friendshipDelta };
}

function clampFriendship(value) {
  return Math.min(PET_RULES.maxFriendship, Math.max(PET_RULES.minFriendship, value));
}

export function getEvolution(form, friendship, goalCompletions) {
  if (goalCompletions < PET_RULES.evolutionGoalCount) return null;
  if (form === PET_FORM.EARS) return friendship >= PET_RULES.branchFriendship ? PET_FORM.EAR_2 : PET_FORM.LEAF;
  if (form === PET_FORM.SLIME) return friendship >= PET_RULES.branchFriendship ? PET_FORM.BIRD : PET_FORM.SLIME_2;
  if (form === PET_FORM.EAR_2) return PET_FORM.EAR_3;
  return null;
}

export function applyGoalCompletion(pet, completionTiming) {
  const { xpDelta, friendshipDelta } = getGoalCompletionDelta(completionTiming);
  const xpTotal = Math.max(0, (pet.xpTotal ?? 0) + xpDelta);
  const friendship = clampFriendship((pet.friendship ?? 0) + friendshipDelta);
  const goalCompletions = (pet.goalCompletions ?? 0) + 1;
  const status = friendship <= PET_RULES.leaveFriendship ? PET_STATUS.LEFT : (pet.status ?? PET_STATUS.ACTIVE);
  const nextForm = status === PET_STATUS.LEFT ? pet.form : getEvolution(pet.form, friendship, goalCompletions) ?? pet.form;
  return {
    ...pet,
    xpTotal,
    friendship,
    goalCompletions,
    form: nextForm,
    evolutionStage: nextForm !== pet.form ? (pet.evolutionStage ?? 0) + 1 : (pet.evolutionStage ?? 0),
    status,
  };
}

export function createInitialPet(speciesLine) {
  const form = speciesLine === 'slime' ? PET_FORM.SLIME : PET_FORM.EARS;
  return {
    speciesLine,
    form,
    status: PET_STATUS.ACTIVE,
    xpTotal: 0,
    friendship: 0,
    goalCompletions: 0,
    evolutionStage: 0,
    rulesVersion: PET_RULES_VERSION,
  };
}
