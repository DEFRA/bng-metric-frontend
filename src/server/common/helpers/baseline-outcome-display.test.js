import { displayedOutcome } from './baseline-outcome-display.js'
import { buildOutcomeTable } from './baseline-outcome-table.js'

// default-site.gpkg's R006: a 128.6m canal of 0.7716 units, enhanced by a
// re-meandered channel drawn 143.9m long. The backend saves it enhanced by
// its own length; the Metric download enhances it by the length drawn.
const R006_ID = 'r006'
const R006_METRES = 128.600920003324
const R006_UNITS = 0.771605520019944
const R006_DRAWN_METRES = 143.94027647075023

const watercourse = (overrides) => ({
  featureId: R006_ID,
  ref: 'R006',
  sizeMetres: R006_METRES,
  units: R006_UNITS,
  ...overrides
})

const child = (retentionCategory, sizeMetres, overrides = {}) => ({
  parentFeatureId: R006_ID,
  retentionCategory,
  status: 'Complete',
  sizeMetres,
  ...overrides
})

const share = (sizeMetres, units) => ({ sizeMetres, units })

const keptWhole = {
  layer: 'watercourses',
  featureId: R006_ID,
  retained: share(0, 0),
  enhanced: share(R006_METRES, R006_UNITS),
  lost: share(0, 0)
}

function projectWith({ parent = watercourse(), children, outcome }) {
  return {
    baseline: { watercourses: [parent] },
    postIntervention: {
      watercourses: children,
      baselineOutcomes: [outcome]
    }
  }
}

describe('#displayedOutcome (BMD-1206)', () => {
  test('shows a watercourse enhanced by a longer channel by the length drawn, priced at the baseline rate', () => {
    const project = projectWith({
      children: [child('Enhanced', R006_DRAWN_METRES)],
      outcome: keptWhole
    })

    const shown = displayedOutcome(project, keptWhole)

    expect(shown.enhanced.sizeMetres).toBe(R006_DRAWN_METRES)
    expect(shown.enhanced.units).toBeCloseTo(0.863641658824501, 12)
    expect(shown.retained).toEqual(share(0, 0))
    expect(shown.lost).toEqual(share(0, 0))
  })

  test('shows a watercourse kept by Retained and Enhanced parts by both as drawn', () => {
    const parent = watercourse({ sizeMetres: 100, units: 0.8 })
    const outcome = {
      ...keptWhole,
      retained: share(100 * (20 / 110), 0.8 * (20 / 110)),
      enhanced: share(100 * (90 / 110), 0.8 * (90 / 110))
    }
    const project = projectWith({
      parent,
      children: [child('Retained', 20), child('Enhanced', 90)],
      outcome
    })

    const shown = displayedOutcome(project, outcome)

    expect(shown.retained).toEqual(share(20, 0.8 * (20 / 100)))
    expect(shown.enhanced).toEqual(share(90, 0.8 * (90 / 100)))
    expect(shown.lost).toEqual(outcome.lost)
  })

  // The download writes it retained whole, with no enhancement, as the
  // service gives such an Enhanced part no units.
  test('shows a watercourse whose Retained parts are drawn longer than it retained whole, and enhanced by nothing', () => {
    const parent = watercourse({ sizeMetres: 100, units: 0.8 })
    const outcome = {
      ...keptWhole,
      retained: share(100 * (100.004 / 120.004), 0.8 * (100.004 / 120.004)),
      enhanced: share(100 * (20 / 120.004), 0.8 * (20 / 120.004))
    }
    const project = projectWith({
      parent,
      children: [child('Retained', 100.004), child('Enhanced', 20)],
      outcome
    })

    const shown = displayedOutcome(project, outcome)

    expect(shown.retained).toEqual(share(100, 0.8))
    expect(shown.enhanced).toEqual(share(0, 0))
    expect(shown.lost).toBe(outcome.lost)
  })

  test('keeps the lost share as saved where a shorter Enhanced part is drawn', () => {
    const parent = watercourse({ sizeMetres: 100, units: 0.8 })
    const outcome = {
      ...keptWhole,
      enhanced: share(79.99, 0.63992),
      lost: share(20.01, 0.16008)
    }
    const project = projectWith({
      parent,
      children: [child('Enhanced', 70)],
      outcome
    })

    const shown = displayedOutcome(project, outcome)

    expect(shown.retained).toEqual(outcome.retained)
    expect(shown.enhanced.sizeMetres).toBe(70)
    expect(shown.enhanced.units).toBeCloseTo(0.56, 12)
    expect(shown.lost).toBe(outcome.lost)
  })

  test('keeps no units for a share the backend saved with none, so it still shows "No data"', () => {
    const outcome = {
      ...keptWhole,
      retained: share(40, null),
      enhanced: share(R006_METRES - 40, null)
    }
    const project = projectWith({
      children: [
        child('Retained', 40),
        child('Enhanced', R006_DRAWN_METRES, { status: 'Incomplete' })
      ],
      outcome
    })

    const shown = displayedOutcome(project, outcome)

    expect(shown.retained).toEqual(share(40, null))
    expect(shown.enhanced).toEqual(share(R006_DRAWN_METRES, null))
  })

  test.each([
    ['a watercourse with no Enhanced part', [child('Retained', 120)]],
    ['an Enhanced part with no length yet', [child('Enhanced', null)]]
  ])('leaves %s as the backend saved it', (_, children) => {
    const project = projectWith({ children, outcome: keptWhole })

    expect(displayedOutcome(project, keptWhole)).toBe(keptWhole)
  })

  test('leaves an area habitat, and no outcome, as they are', () => {
    const areaOutcome = { ...keptWhole, layer: 'habitats' }

    expect(displayedOutcome({}, areaOutcome)).toBe(areaOutcome)
    expect(displayedOutcome({}, undefined)).toBeUndefined()
  })

  test('gives no units where the watercourse has none', () => {
    const project = projectWith({
      parent: watercourse({ units: null }),
      children: [child('Enhanced', R006_DRAWN_METRES)],
      outcome: keptWhole
    })

    expect(displayedOutcome(project, keptWhole).enhanced).toEqual(
      share(R006_DRAWN_METRES, null)
    )
  })

  test('shows R006 on its details page as the Metric download does', () => {
    const project = projectWith({
      children: [child('Enhanced', R006_DRAWN_METRES)],
      outcome: keptWhole
    })

    const table = buildOutcomeTable(project, 'watercourse', R006_ID)

    expect(
      table.rows.map(([label, value]) => [label.text, value.text])
    ).toEqual([
      ['Retained', '0.00 (0.00km)'],
      ['Enhanced', '0.86 (0.1439403km)'],
      ['Lost', '0.00 (0.00km)']
    ])
  })
})
