const TILE_SELECTOR = '.app-unit-type-summary__tile'

/**
 * Finds the unit type summary tile with the given heading.
 * @param {import('cheerio').CheerioAPI} $
 * @param {string} heading
 * @param {import('cheerio').Cheerio<any>} [scope] - only tiles inside this,
 *   e.g. one unit type's section on the project summary
 */
export const tileByHeading = ($, heading, scope = $.root()) =>
  scope
    .find(TILE_SELECTOR)
    .filter((_, tile) => $(tile).find('h3').first().text().trim() === heading)

/**
 * Lists each tile in a section as `[heading, figure, status tag]`, with an
 * empty string for a tile that carries no tag.
 * @param {import('cheerio').CheerioAPI} $
 * @param {import('cheerio').Cheerio<any>} section
 */
export const tilesIn = ($, section) =>
  section
    .find(TILE_SELECTOR)
    .map((_, tile) => [
      [
        $(tile).find('h3').text(),
        $(tile).find('p').text(),
        $(tile).find('.govuk-tag').text()
      ]
    ])
    .get()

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

/**
 * Baseline habitats with a habitat type chosen, as the trading summary needs
 * before the service links to it (BMD-1247). Add one to a fixture's baseline
 * for a test that expects the trading summary to be reachable.
 */
export const TYPED_AREA_HABITAT = {
  ref: 'H1',
  type: 'Modified grassland',
  broadType: 'Grassland',
  distinctiveness: 'Low',
  status: 'Complete'
}

export const TYPED_HEDGEROW = {
  ref: 'HG1',
  type: 'Native hedgerow',
  distinctiveness: 'Low',
  status: 'Complete'
}

export const TYPED_WATERCOURSE = {
  ref: 'R1',
  type: 'Ditches',
  distinctiveness: 'Medium',
  status: 'Complete'
}
