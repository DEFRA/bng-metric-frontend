// Shared by the server render and browser preview. Units are only recalculated
// by the backend on Save, using the metric engine.
import { appliedDifficultyDisplay } from './difficulty-display.js'
import { finalTimeToTargetText } from './time-multiplier-display.js'

export const MAX_YEARS = 30
export const YEAR_OPTIONS = [
  ...Array.from({ length: MAX_YEARS + 1 }, (_, year) => String(year)),
  '30+'
]

const TYPE_INPUTS = ['broadHabitat', 'habitatType']
const CONDITION_INPUTS = [...TYPE_INPUTS, 'condition']
const TIMING_INPUTS = [...CONDITION_INPUTS, 'advanceYears', 'delayYears']
export const CREATED_DERIVED_INPUTS = {
  distinctivenessDisplay: TYPE_INPUTS,
  standardDifficultyDisplay: TYPE_INPUTS,
  appliedDifficultyMultiplierDisplay: TIMING_INPUTS,
  standardTimeToTargetDisplay: CONDITION_INPUTS,
  finalTimeToTargetDisplay: TIMING_INPUTS
}

export function createdDerivedInputsUnchanged(display, values, originalValues) {
  return CREATED_DERIVED_INPUTS[display].every(
    (input) => (values[input] ?? '') === (originalValues[input] ?? '')
  )
}

export function selectedHabitat(reference, values) {
  return reference.habitatTypes.find(
    (type) =>
      (reference.hasBroadHabitat === false ||
        type.broad === values.broadHabitat) &&
      type.name === values.habitatType
  )
}

export function createdAreaDerived(reference, values, baselineCondition = '') {
  const type = selectedHabitat(reference, values)
  const condition = type?.conditions.find(
    (c) => c.condition === values.condition
  )
  return {
    ...standardFields(type, condition, baselineCondition),
    finalTimeToTargetDisplay: finalTimeDisplay(reference, condition, values),
    appliedDifficultyMultiplierDisplay: appliedDifficultyStepDisplay(
      condition,
      values
    )
  }
}

function standardFields(type, condition, baselineCondition) {
  const baselinePrefix =
    baselineCondition && !baselineCondition.startsWith('N/A')
      ? `${baselineCondition} to `
      : ''
  return {
    distinctivenessDisplay: type
      ? `${type.distinctiveness} (${type.distinctivenessScore})`
      : '',
    standardDifficultyDisplay: type?.difficulty ?? '',
    // A condition with no time to target, such as an Enhanced tree's stored
    // one when its baseline condition is not one the Metric scores, shows none.
    standardTimeToTargetDisplay:
      condition?.years == null
        ? ''
        : `${baselinePrefix}${condition.condition} - ${condition.years} years`
  }
}

// The metric engine accepts 30+ as a legacy alias for 30 input years.
const inputYears = (value) =>
  ['30+', '>30'].includes(value) ? MAX_YEARS : Number(value)

// An Advance and a Delay the metric can price: each one offered, and not both.
function priceableTiming({ advanceYears, delayYears }) {
  return (
    YEAR_OPTIONS.includes(advanceYears) &&
    YEAR_OPTIONS.includes(delayYears) &&
    !(Number.parseInt(advanceYears) > 0 && Number.parseInt(delayYears) > 0)
  )
}

/**
 * The applied difficulty for the chosen advance. The reference gives each
 * target condition the band the metric prices it on from each advance
 * (`difficultySteps`, from the backend's engine), so this shows what Save
 * would. Delay never changes it.
 */
function appliedDifficultyStepDisplay(condition, values) {
  const steps = condition?.difficultySteps
  if (!Array.isArray(steps) || !priceableTiming(values)) {
    return ''
  }
  const advance = inputYears(values.advanceYears)
  // A loop, not findLast: this runs in browsers the bundle targets that lack it.
  let step
  for (const candidate of steps) {
    if (candidate.fromAdvanceYears <= advance) {
      step = candidate
    }
  }
  return appliedDifficultyDisplay(step?.difficulty, step?.difficultyMultiplier)
}

function finalTimeDisplay(reference, condition, values) {
  const { advanceYears, delayYears } = values
  if (condition?.years == null || !priceableTiming(values)) {
    return ''
  }
  const finalYears = Math.max(
    0,
    inputYears(String(condition.years)) +
      inputYears(delayYears) -
      inputYears(advanceYears)
  )
  const overMaxStandard = ['30+', '>30'].includes(String(condition.years))
  const key =
    finalYears > MAX_YEARS ||
    (overMaxStandard && inputYears(advanceYears) === 0)
      ? '30+'
      : String(finalYears)
  const multiplier = reference.timeMultipliers[key]
  if (typeof multiplier === 'number') {
    return finalTimeToTargetText(`${key} years`, multiplier)
  }
  return ''
}
