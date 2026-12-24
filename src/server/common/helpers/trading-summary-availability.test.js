import {
  AREA_HABITATS_KEY,
  HEDGEROWS_KEY,
  WATERCOURSES_KEY
} from '../constants.js'
import {
  hasTradingSummary,
  tradingRulesLink
} from './trading-summary-availability.js'
import { tradingSummaryFigures } from '../test-helpers/trading-rules.js'

const HREF = '/projects/1/area-trading-summary'

const withFigures = (unitType, figures) => ({
  baseline: {},
  postIntervention: { tradingRules: { [unitType]: figures } }
})

describe('hasTradingSummary', () => {
  test.each([null, undefined, {}])(
    'is false for a project of %j',
    (project) => {
      expect(hasTradingSummary(project, AREA_HABITATS_KEY)).toBe(false)
    }
  )

  test('is false for an unknown unit type', () => {
    expect(
      hasTradingSummary(
        { postIntervention: tradingSummaryFigures(AREA_HABITATS_KEY) },
        'unknown'
      )
    ).toBe(false)
  })

  describe.each([
    [
      AREA_HABITATS_KEY,
      'habitatTypes',
      'habitats',
      ['Medium', 'Low'],
      ['High', 'V.High', 'V.Low']
    ],
    [
      HEDGEROWS_KEY,
      'habitatTypes',
      'hedgerows',
      ['Medium', 'Low', 'V.Low'],
      ['High', 'V.High']
    ],
    [
      WATERCOURSES_KEY,
      'habitats',
      'watercourses',
      ['Medium', 'Low'],
      ['High', 'V.High', 'V.Low']
    ]
  ])('%s', (key, listKey, habitatKey, shownBands, hiddenBands) => {
    const habitat = (distinctiveness) => ({
      habitatType: 'A habitat type',
      distinctiveness,
      netUnitChange: 0
    })

    test.each(shownBands)(
      'is true when the figures list a %s habitat type',
      (distinctiveness) => {
        expect(
          hasTradingSummary(
            withFigures(key, { [listKey]: [habitat(distinctiveness)] }),
            key
          )
        ).toBe(true)
      }
    )

    test.each(hiddenBands)(
      'is false when the figures list only a %s habitat type, which the page has no section for',
      (distinctiveness) => {
        expect(
          hasTradingSummary(
            withFigures(key, { [listKey]: [habitat(distinctiveness)] }),
            key
          )
        ).toBe(false)
      }
    )

    test('is true for a shown band beside a hidden one', () => {
      expect(
        hasTradingSummary(
          withFigures(key, {
            [listKey]: [habitat(hiddenBands[0]), habitat(shownBands[0])]
          }),
          key
        )
      ).toBe(true)
    })

    test.each([
      ['figures with no habitat types', withFigures(key, { [listKey]: [] })],
      ['figures with no list at all', withFigures(key, {})]
    ])('is false with %s', (_, project) => {
      expect(hasTradingSummary(project, key)).toBe(false)
    })

    // Unknown is not "Not applicable": the page says the figures are
    // unavailable.
    test('is true after an upload whose figures were never saved', () => {
      expect(
        hasTradingSummary(
          { baseline: { [habitatKey]: [{}] }, postIntervention: {} },
          key
        )
      ).toBe(true)
    })

    test('is false before a post-intervention upload', () => {
      expect(hasTradingSummary({ baseline: { [habitatKey]: [{}] } }, key)).toBe(
        false
      )
    })

    test('reads only its own unit type’s figures', () => {
      const other = key === HEDGEROWS_KEY ? WATERCOURSES_KEY : HEDGEROWS_KEY
      expect(
        hasTradingSummary(
          {
            postIntervention: {
              tradingRules: {
                ...tradingSummaryFigures(other).tradingRules,
                [key]: { [listKey]: [] }
              }
            }
          },
          key
        )
      ).toBe(false)
    })
  })

  // Without figures, hedgerows and watercourses link only when the project has
  // any, in either phase. Area habitats always do, as before BMD-1247.
  test.each([HEDGEROWS_KEY, WATERCOURSES_KEY])(
    'is false for %s without figures when neither phase has any',
    (key) => {
      expect(
        hasTradingSummary(
          {
            baseline: { habitats: [{}] },
            postIntervention: { habitats: [{}] }
          },
          key
        )
      ).toBe(false)
    }
  )

  test.each([HEDGEROWS_KEY, WATERCOURSES_KEY])(
    'is true for %s without figures when only post-intervention has some',
    (key) => {
      expect(
        hasTradingSummary(
          { baseline: {}, postIntervention: { [key]: [{}] } },
          key
        )
      ).toBe(true)
    }
  )

  // The figures come from baseline and post-intervention habitats alike, so a
  // habitat type only the post-intervention file creates gets a section.
  test('is true for a habitat type only the post-intervention file creates', () => {
    expect(
      hasTradingSummary(
        {
          baseline: {
            habitats: [{ type: 'Lowland meadows', distinctiveness: 'V.High' }]
          },
          postIntervention: {
            habitats: [{ type: 'Modified grassland', distinctiveness: 'Low' }],
            ...tradingSummaryFigures(AREA_HABITATS_KEY, 'Low')
          }
        },
        AREA_HABITATS_KEY
      )
    ).toBe(true)
  })
})

describe('tradingRulesLink', () => {
  test('gives neither a link nor Not applicable before a post-intervention upload', () => {
    expect(
      tradingRulesLink(
        { baseline: { habitats: [{}] } },
        AREA_HABITATS_KEY,
        HREF
      )
    ).toEqual({ tradingRulesHref: null, tradingRulesNotApplicable: false })
  })

  test('links when the trading summary has something to show', () => {
    expect(
      tradingRulesLink(
        {
          baseline: {},
          postIntervention: tradingSummaryFigures(AREA_HABITATS_KEY)
        },
        AREA_HABITATS_KEY,
        HREF
      )
    ).toEqual({ tradingRulesHref: HREF, tradingRulesNotApplicable: false })
  })

  test('is Not applicable after an upload with nothing to show', () => {
    expect(
      tradingRulesLink(
        withFigures(AREA_HABITATS_KEY, { habitatTypes: [] }),
        AREA_HABITATS_KEY,
        HREF
      )
    ).toEqual({ tradingRulesHref: null, tradingRulesNotApplicable: true })
  })
})
