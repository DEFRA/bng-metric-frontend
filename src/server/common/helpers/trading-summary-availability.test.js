import {
  AREA_HABITATS_KEY,
  HEDGEROWS_KEY,
  WATERCOURSES_KEY
} from '../constants.js'
import {
  hasTradingSummary,
  tradingRulesLink
} from './trading-summary-availability.js'
import {
  TYPED_AREA_HABITAT,
  TYPED_HEDGEROW,
  TYPED_WATERCOURSE
} from '../test-helpers/trading-rules.js'

const HREF = '/projects/1/area-trading-summary'

const withBaseline = (baseline) => ({ baseline, postIntervention: {} })

describe('hasTradingSummary', () => {
  test.each([AREA_HABITATS_KEY, HEDGEROWS_KEY, WATERCOURSES_KEY])(
    'is false for %s before a post-intervention upload',
    (key) => {
      expect(
        hasTradingSummary(
          {
            baseline: {
              habitats: [TYPED_AREA_HABITAT],
              hedgerows: [TYPED_HEDGEROW],
              watercourses: [TYPED_WATERCOURSE]
            }
          },
          key
        )
      ).toBe(false)
    }
  )

  test.each([null, undefined, {}])(
    'is false for a project of %j',
    (project) => {
      expect(hasTradingSummary(project, AREA_HABITATS_KEY)).toBe(false)
    }
  )

  test('is false for an unknown unit type', () => {
    expect(
      hasTradingSummary(
        withBaseline({ habitats: [TYPED_AREA_HABITAT] }),
        'unknown'
      )
    ).toBe(false)
  })

  describe('area habitats', () => {
    test.each([
      ['a Complete habitat with a type', { habitats: [TYPED_AREA_HABITAT] }],
      [
        'an Incomplete habitat with a type',
        { habitats: [{ ...TYPED_AREA_HABITAT, status: 'Incomplete' }] }
      ],
      [
        'a tree with a type',
        { trees: [{ type: 'Urban tree', distinctiveness: 'Medium' }] }
      ],
      [
        'a vertical habitat with a type',
        {
          verticalHabitats: [
            { type: 'Facade-bound green wall', distinctiveness: 'Low' }
          ]
        }
      ],
      [
        'a low habitat beside a high one',
        {
          habitats: [
            { ...TYPED_AREA_HABITAT, distinctiveness: 'High' },
            { ...TYPED_AREA_HABITAT, distinctiveness: 'Low' }
          ]
        }
      ]
    ])('is true for a baseline with %s', (_, baseline) => {
      expect(hasTradingSummary(withBaseline(baseline), AREA_HABITATS_KEY)).toBe(
        true
      )
    })

    test.each([
      ['no habitats', {}],
      [
        'only very low distinctiveness habitats',
        { habitats: [{ ...TYPED_AREA_HABITAT, distinctiveness: 'V.Low' }] }
      ],
      [
        'only high distinctiveness habitats',
        { habitats: [{ ...TYPED_AREA_HABITAT, distinctiveness: 'High' }] }
      ],
      [
        'only very high distinctiveness habitats',
        { habitats: [{ ...TYPED_AREA_HABITAT, distinctiveness: 'V.High' }] }
      ],
      [
        'only habitats with no type',
        {
          habitats: [
            { ...TYPED_AREA_HABITAT, type: null, status: 'Incomplete' }
          ]
        }
      ],
      [
        'a very low habitat and an untyped one',
        {
          habitats: [
            { ...TYPED_AREA_HABITAT, distinctiveness: 'V.Low' },
            { ...TYPED_AREA_HABITAT, type: '' }
          ]
        }
      ]
    ])('is false for a baseline with %s', (_, baseline) => {
      expect(hasTradingSummary(withBaseline(baseline), AREA_HABITATS_KEY)).toBe(
        false
      )
    })

    test('ignores post-intervention habitats', () => {
      expect(
        hasTradingSummary(
          {
            baseline: {},
            postIntervention: { habitats: [TYPED_AREA_HABITAT] }
          },
          AREA_HABITATS_KEY
        )
      ).toBe(false)
    })
  })

  describe.each([
    [
      HEDGEROWS_KEY,
      TYPED_HEDGEROW,
      ['Medium', 'Low', 'V.Low'],
      ['High', 'V.High']
    ],
    [
      WATERCOURSES_KEY,
      TYPED_WATERCOURSE,
      ['Medium', 'Low'],
      ['High', 'V.High', 'V.Low']
    ]
  ])('%s', (key, typed, tradedBands, untradedBands) => {
    test.each([
      ['a Complete habitat with a type', [typed]],
      [
        'an Incomplete habitat with a type',
        [{ ...typed, status: 'Incomplete' }]
      ],
      [
        'an untraded habitat beside a traded one',
        [{ ...typed, distinctiveness: untradedBands[0] }, typed]
      ]
    ])('is true for a baseline with %s', (_, habitats) => {
      expect(hasTradingSummary(withBaseline({ [key]: habitats }), key)).toBe(
        true
      )
    })

    test.each(tradedBands)(
      'is true for a typed habitat of %s distinctiveness',
      (distinctiveness) => {
        expect(
          hasTradingSummary(
            withBaseline({ [key]: [{ ...typed, distinctiveness }] }),
            key
          )
        ).toBe(true)
      }
    )

    test.each(untradedBands)(
      'is false for a baseline with only %s distinctiveness habitats',
      (distinctiveness) => {
        expect(
          hasTradingSummary(
            withBaseline({ [key]: [{ ...typed, distinctiveness }] }),
            key
          )
        ).toBe(false)
      }
    )

    test.each([
      ['no habitats', []],
      ['only habitats with no type', [{ ...typed, type: null }]]
    ])('is false for a baseline with %s', (_, habitats) => {
      expect(hasTradingSummary(withBaseline({ [key]: habitats }), key)).toBe(
        false
      )
    })

    test('ignores post-intervention habitats', () => {
      expect(
        hasTradingSummary(
          { baseline: {}, postIntervention: { [key]: [typed] } },
          key
        )
      ).toBe(false)
    })
  })
})

describe('tradingRulesLink', () => {
  test('gives neither a link nor Not applicable before a post-intervention upload', () => {
    expect(
      tradingRulesLink(
        { baseline: { habitats: [TYPED_AREA_HABITAT] } },
        AREA_HABITATS_KEY,
        HREF
      )
    ).toEqual({ tradingRulesHref: null, tradingRulesNotApplicable: false })
  })

  test('links once there is something to group', () => {
    expect(
      tradingRulesLink(
        withBaseline({ habitats: [TYPED_AREA_HABITAT] }),
        AREA_HABITATS_KEY,
        HREF
      )
    ).toEqual({ tradingRulesHref: HREF, tradingRulesNotApplicable: false })
  })

  test('is Not applicable after an upload with nothing to group', () => {
    expect(tradingRulesLink(withBaseline({}), AREA_HABITATS_KEY, HREF)).toEqual(
      { tradingRulesHref: null, tradingRulesNotApplicable: true }
    )
  })
})
