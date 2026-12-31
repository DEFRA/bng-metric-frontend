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

// The list each unit type's trading-rules figures keep their habitat types in.
const TRADING_SUMMARY_LIST_KEYS = {
  areaHabitats: 'habitatTypes',
  hedgerows: 'habitatTypes',
  watercourses: 'habitats'
}

const TRADING_SUMMARY_HABITAT_TYPES = {
  areaHabitats: 'Grassland - Modified grassland',
  hedgerows: 'Native hedgerow',
  watercourses: 'Ditches'
}

/**
 * Trading-rules figures for one unit type, as the backend saves them on the
 * post-intervention document, holding one habitat type in the given band. The
 * service links to a trading summary only when these list a habitat type in a
 * band the page shows (BMD-1247). Spread the result into a fixture's
 * `postIntervention` for a test that expects the trading summary to be
 * reachable.
 *
 * @param {'areaHabitats' | 'hedgerows' | 'watercourses'} unitType
 * @param {string} [distinctiveness]
 * @returns {{ tradingRules: object }}
 */
export const tradingSummaryFigures = (unitType, distinctiveness = 'Low') => ({
  tradingRules: {
    [unitType]: {
      [TRADING_SUMMARY_LIST_KEYS[unitType]]: [
        {
          habitatType: TRADING_SUMMARY_HABITAT_TYPES[unitType],
          distinctiveness,
          netUnitChange: 0
        }
      ]
    }
  }
})

/**
 * Trading-rules figures for every unit type at once, for a page such as the
 * project summary that shows all three.
 */
export const allTradingSummaryFigures = () => ({
  tradingRules: Object.assign(
    {},
    ...Object.keys(TRADING_SUMMARY_LIST_KEYS).map(
      (unitType) => tradingSummaryFigures(unitType).tradingRules
    )
  )
})
