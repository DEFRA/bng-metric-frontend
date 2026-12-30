// Shared by the read-only and edit pages, server side and in the browser.

/**
 * The applied difficulty with its multiplier, "Low (×1)": the band the units
 * are priced on, which an advance can lower below the standard difficulty.
 *
 * @param {unknown} difficulty
 * @param {unknown} multiplier
 * @returns {string}
 */
export function appliedDifficultyDisplay(difficulty, multiplier) {
  if (typeof difficulty !== 'string' || difficulty === '') {
    return ''
  }
  return typeof multiplier === 'number' && Number.isFinite(multiplier)
    ? `${difficulty} (×${multiplier})`
    : difficulty
}
