// A length of time in seconds, in words, such as "4 hours" or "90 minutes",
// in the largest unit that divides it exactly.

const SECONDS_PER_MINUTE = 60
const SECONDS_PER_HOUR = 60 * SECONDS_PER_MINUTE
const SECONDS_PER_DAY = 24 * SECONDS_PER_HOUR

const UNITS = [
  ['day', SECONDS_PER_DAY],
  ['hour', SECONDS_PER_HOUR],
  ['minute', SECONDS_PER_MINUTE]
]

/**
 * @param {number} seconds
 * @returns {string}
 */
function durationText(seconds) {
  const [unit, size] = UNITS.find(
    ([, unitSeconds]) => seconds > 0 && seconds % unitSeconds === 0
  ) ?? ['second', 1]
  const count = seconds / size
  return `${count} ${unit}${count === 1 ? '' : 's'}`
}

export { durationText }
