import { buildHabitatPostIntervention } from './create-habitat-post-intervention-controller.js'
import { AREA_HABITATS_KEY } from './trading-summary-availability.js'
import { TYPED_AREA_HABITAT } from '../test-helpers/trading-rules.js'

const PROJECT_ID = '11111111-1111-4111-8111-111111111111'
const TRADING_HREF = `/projects/${PROJECT_ID}/area-trading-summary`

const config = {
  path: 'area-post-intervention',
  tradingSummaryPath: 'area-trading-summary',
  tradingSummaryUnitType: AREA_HABITATS_KEY,
  label: 'Area habitats',
  habitatKey: 'habitats',
  habitatNoun: 'area',
  baselineUnits: () => 1,
  buildIntervention: () => ({
    units: 2,
    netUnitChange: 1,
    netPercentageChange: 100
  }),
  baselineAction: () => null
}

describe('area post-intervention trading link', () => {
  test('includes the trading link in navigation and results after PI upload', () => {
    const project = {
      baseline: { habitats: [TYPED_AREA_HABITAT] },
      postIntervention: { habitats: [], units: {} }
    }
    const viewModel = buildHabitatPostIntervention(project, PROJECT_ID, config)
    const areaNav = viewModel.navigationItems.find(
      (item) => item.text === 'Area habitats'
    )

    expect(areaNav.children).toContainEqual({
      text: 'Trading rules',
      href: TRADING_HREF
    })
    expect(viewModel.unitSummary.tradingRules).toEqual({
      text: 'View area trading rules',
      href: TRADING_HREF,
      status: null
    })
  })

  // BMD-1247
  test('says Not applicable, with no status, when no baseline habitat has a type', () => {
    const project = {
      baseline: { habitats: [{ ...TYPED_AREA_HABITAT, type: null }] },
      postIntervention: { habitats: [], units: {} }
    }
    const viewModel = buildHabitatPostIntervention(
      { ...project, tradingRuleStatuses: { areaHabitats: { overall: 'Met' } } },
      PROJECT_ID,
      { ...config, tradingRulesStatus: () => ({ text: 'Met', classes: '' }) }
    )
    const areaNav = viewModel.navigationItems.find(
      (item) => item.text === 'Area habitats'
    )

    expect(
      areaNav.children.some((child) => child.text === 'Trading rules')
    ).toBe(false)
    expect(viewModel.unitSummary.tradingRules).toEqual({
      text: 'Not applicable',
      status: null
    })
  })
})
