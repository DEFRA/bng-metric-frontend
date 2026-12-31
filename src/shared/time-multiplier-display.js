// Shared by the read-only and edit pages and the habitat lists, server side and
// in the browser. The multiplier the units are priced on keeps its full
// precision; only what the user sees is rounded, as the metric formats its cell.

const TIME_MULTIPLIER_DECIMAL_PLACES = 3
const TIME_MULTIPLIER_SCALE = 10 ** TIME_MULTIPLIER_DECIMAL_PLACES
// Drops the floating-point noise scaling adds (1.0005 * 1000 is 1000.4999…)
// before rounding, so a value that is exactly half way rounds away from zero.
const SIGNIFICANT_FIGURES = 15
const OPEN_BRACKET = '('
const CLOSE_BRACKET = ')'

/**
 * A final time to target multiplier to 3 decimal places, rounded half away
 * from zero, with trailing zeros kept: 0.3434151104 is "0.343", 1 is "1.000".
 * Returns '' for anything that is not a finite number.
 *
 * @param {unknown} multiplier
 * @returns {string}
 */
export function formatTimeMultiplier(multiplier) {
  if (typeof multiplier !== 'number' || !Number.isFinite(multiplier)) {
    return ''
  }
  const scaled = Number(
    (Math.abs(multiplier) * TIME_MULTIPLIER_SCALE).toPrecision(
      SIGNIFICANT_FIGURES
    )
  )
  const rounded = Math.round(scaled) / TIME_MULTIPLIER_SCALE
  const sign = multiplier < 0 && rounded !== 0 ? '-' : ''
  return `${sign}${rounded.toFixed(TIME_MULTIPLIER_DECIMAL_PLACES)}`
}

/**
 * The final time to target with its multiplier, "30 years (0.343)".
 *
 * @param {string} years e.g. "30 years"
 * @param {unknown} multiplier
 * @returns {string}
 */
export function finalTimeToTargetText(years, multiplier) {
  const formatted = formatTimeMultiplier(multiplier)
  return formatted ? `${years} (${formatted})` : years
}

/**
 * The backend's worded final time to target, "30 years (0.3434151104)", with
 * its multiplier shown to 3 decimal places: "30 years (0.343)". Text with no
 * multiplier in brackets is returned trimmed and otherwise as it is.
 *
 * @param {unknown} worded
 * @returns {string}
 */
export function formatWordedFinalTimeToTarget(worded) {
  if (typeof worded !== 'string') {
    return ''
  }
  const text = worded.trim()
  const open = text.lastIndexOf(OPEN_BRACKET)
  if (open <= 0 || !text.endsWith(CLOSE_BRACKET)) {
    return text
  }
  const years = text.slice(0, open).trim()
  const multiplier = text.slice(open + 1, -1).trim()
  if (
    years === '' ||
    multiplier === '' ||
    !Number.isFinite(Number(multiplier))
  ) {
    return text
  }
  return finalTimeToTargetText(years, Number(multiplier))
}
