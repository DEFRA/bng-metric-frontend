import { all, text } from '../../test-helpers/parse-html.js'

const TILE_SELECTOR = '.app-unit-type-summary__tile'

/**
 * Every unit type summary tile with the given heading.
 * @param {ParentNode} root
 * @param {string} heading
 * @returns {Element[]}
 */
export const tilesByHeading = (root, heading) =>
  all(root, TILE_SELECTOR).filter(
    (tile) => tile.querySelector('h3')?.textContent.trim() === heading
  )

/**
 * The one unit type summary tile with the given heading. Throws when there is
 * none or more than one, so a check on the tile cannot pass by reading one of
 * several.
 * @param {ParentNode} root
 * @param {string} heading
 * @returns {Element}
 */
export const tileByHeading = (root, heading) => {
  const tiles = tilesByHeading(root, heading)
  if (tiles.length !== 1) {
    throw new Error(`Expected one "${heading}" tile, found ${tiles.length}`)
  }
  return tiles[0]
}

/**
 * Lists each tile in a section as `[heading, figure, status tag]`, with an
 * empty string for a tile that carries no tag.
 * @param {ParentNode} section
 */
export const tilesIn = (section) =>
  all(section, TILE_SELECTOR).map((tile) => [
    text(tile, 'h3'),
    text(tile, 'p'),
    text(tile, '.govuk-tag')
  ])
/**
 * Adds a trading rules verdict for one unit type to a project payload. The
 * bands deliberately disagree with each other, so a page that reads a band
 * instead of `overall` fails its test.
 * @param {object} project
 * @param {string} unitType - key in `tradingRuleStatuses`, e.g. 'hedgerows'
 * @param {string | null} overall
 */
export const withTradingRuleStatus = (project, unitType, overall) => ({
  ...project,
  tradingRuleStatuses: {
    [unitType]: { medium: 'Met', low: 'Not met', veryLow: 'Met', overall }
  }
})
