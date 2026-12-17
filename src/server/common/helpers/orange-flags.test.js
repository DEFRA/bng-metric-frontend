import {
  ORANGE_FLAG_TEXT,
  collectFlaggedHabitats,
  countOrangeFlags,
  featureOrangeFlags,
  hasHabitatsWithoutOrangeFlags,
  orangeFlagTexts,
  postInterventionFlagTexts
} from './orange-flags.js'

describe('featureOrangeFlags', () => {
  test('puts the codes in Flag ref order, FLAG10 last (BMD-1137 AC3)', () => {
    expect(
      featureOrangeFlags({ orangeFlags: ['FLAG10', 'FLAG6', 'FLAG2', 'FLAG1'] })
    ).toEqual(['FLAG1', 'FLAG2', 'FLAG6', 'FLAG10'])
  })

  test('puts FLAG11 after FLAG10 (BMD-1244)', () => {
    expect(
      featureOrangeFlags({ orangeFlags: ['FLAG11', 'FLAG10', 'FLAG7'] })
    ).toEqual(['FLAG7', 'FLAG10', 'FLAG11'])
  })

  test('drops a code it has no text for', () => {
    expect(featureOrangeFlags({ orangeFlags: ['FLAG99', 'FLAG7'] })).toEqual([
      'FLAG7'
    ])
  })

  test.each([[undefined], [null], ['FLAG1'], [[]]])(
    'gives no flags for orangeFlags of %j',
    (orangeFlags) => {
      expect(featureOrangeFlags({ orangeFlags })).toEqual([])
    }
  )
})

describe('orangeFlagTexts', () => {
  test('gives each known flag’s text once, in Flag ref order', () => {
    expect(
      orangeFlagTexts({ orangeFlags: ['FLAG10', 'FLAG7', 'FLAG99', 'FLAG7'] })
    ).toEqual([ORANGE_FLAG_TEXT.FLAG7, ORANGE_FLAG_TEXT.FLAG10])
  })

  test('gives nothing for a feature with no flags saved', () => {
    expect(orangeFlagTexts({})).toEqual([])
  })
})

describe('postInterventionFlagTexts', () => {
  test.each([['Created'], ['Enhanced']])(
    'gives the flags of a %s habitat, in Flag ref order',
    (retentionCategory) => {
      expect(
        postInterventionFlagTexts({
          retentionCategory,
          orangeFlags: ['FLAG10', 'FLAG7']
        })
      ).toEqual([ORANGE_FLAG_TEXT.FLAG7, ORANGE_FLAG_TEXT.FLAG10])
    }
  )

  test.each([['Retained'], [undefined]])(
    'gives none for a habitat whose retention category is %s, though flags are saved against it',
    (retentionCategory) => {
      expect(
        postInterventionFlagTexts({ retentionCategory, orangeFlags: ['FLAG7'] })
      ).toEqual([])
    }
  )
})

describe('ORANGE_FLAG_TEXT', () => {
  test('has text for every flag, FLAG1 to FLAG11', () => {
    expect(Object.keys(ORANGE_FLAG_TEXT)).toEqual(
      Array.from({ length: 11 }, (_, index) => `FLAG${index + 1}`)
    )
    expect(ORANGE_FLAG_TEXT.FLAG8).toBe(
      'Ensure that the change in habitat type is BNG compliant.'
    )
    expect(ORANGE_FLAG_TEXT.FLAG6).toBe(
      "'Low' difficulty only applies if the new habitat is fully implemented before removing any others."
    )
  })

  test('has no placeholder text', () => {
    for (const text of Object.values(ORANGE_FLAG_TEXT)) {
      expect(text).not.toMatch(/placeholder/i)
    }
  })
})

describe('collectFlaggedHabitats', () => {
  const project = {
    baseline: {
      habitats: [
        { ref: 'B-A1', orangeFlags: ['FLAG7'] },
        { ref: 'B-A2', orangeFlags: [] },
        { ref: 'B-A3' }
      ],
      trees: [{ ref: 'B-T1', orangeFlags: ['FLAG7'] }],
      verticalHabitats: [{ ref: 'B-V1', orangeFlags: ['FLAG7'] }],
      hedgerows: [{ ref: 'B-H1', orangeFlags: ['FLAG7'] }],
      watercourses: [{ ref: 'B-W1', orangeFlags: ['FLAG7'] }]
    },
    postIntervention: {
      habitats: [
        { ref: 'P-A1', retentionCategory: 'Created', orangeFlags: ['FLAG2'] },
        {
          ref: 'P-A2',
          retentionCategory: 'Enhanced',
          orangeFlags: ['FLAG8', 'FLAG1']
        },
        { ref: 'P-A3', retentionCategory: 'Retained', orangeFlags: ['FLAG7'] },
        { ref: 'P-A4', orangeFlags: ['FLAG7'] }
      ],
      hedgerows: [
        { ref: 'P-H1', retentionCategory: 'Created', orangeFlags: ['FLAG4'] }
      ]
    }
  }

  test('lists each flagged habitat once, with its stage and unit type', () => {
    expect(
      collectFlaggedHabitats(project).map(
        ({ feature, stage, unitType, flags, detailsRoute }) => [
          feature.ref,
          stage,
          unitType,
          flags,
          detailsRoute
        ]
      )
    ).toEqual([
      ['B-A1', 'Baseline', 'Area', ['FLAG7'], 'baseline-habitat-details'],
      ['B-V1', 'Baseline', 'Area', ['FLAG7'], 'baseline-habitat-details'],
      ['B-T1', 'Baseline', 'Area', ['FLAG7'], 'baseline-habitat-details'],
      ['B-H1', 'Baseline', 'Hedgerow', ['FLAG7'], 'baseline-habitat-details'],
      [
        'B-W1',
        'Baseline',
        'Watercourse',
        ['FLAG7'],
        'baseline-habitat-details'
      ],
      [
        'P-A1',
        'Created',
        'Area',
        ['FLAG2'],
        'post-intervention-habitat-details'
      ],
      [
        'P-A2',
        'Enhanced',
        'Area',
        ['FLAG1', 'FLAG8'],
        'post-intervention-habitat-details'
      ],
      [
        'P-H1',
        'Created',
        'Hedgerow',
        ['FLAG4'],
        'post-intervention-habitat-details'
      ]
    ])
  })

  test('leaves out a Retained habitat, or one with no intervention, even if flagged', () => {
    const refs = collectFlaggedHabitats(project).map(
      ({ feature }) => feature.ref
    )
    expect(refs).not.toContain('P-A3')
    expect(refs).not.toContain('P-A4')
  })

  test('gives nothing for a project with no documents', () => {
    expect(collectFlaggedHabitats({})).toEqual([])
    expect(collectFlaggedHabitats(undefined)).toEqual([])
  })

  test('counts flags, not habitats (BMD-1202)', () => {
    // Five baseline flags, then 1 + 2 + 1 post-intervention; Retained none.
    expect(countOrangeFlags(project)).toBe(9)
  })
})

describe('hasHabitatsWithoutOrangeFlags', () => {
  test('is false when every habitat that can be flagged has its flags', () => {
    expect(
      hasHabitatsWithoutOrangeFlags({
        baseline: { habitats: [{ orangeFlags: [] }] },
        postIntervention: {
          hedgerows: [{ retentionCategory: 'Created', orangeFlags: ['FLAG4'] }]
        }
      })
    ).toBe(false)
  })

  test.each([
    ['a baseline habitat', { baseline: { trees: [{}] } }],
    [
      'a Created habitat',
      { postIntervention: { habitats: [{ retentionCategory: 'Created' }] } }
    ],
    [
      'an Enhanced habitat',
      {
        postIntervention: {
          watercourses: [{ retentionCategory: 'Enhanced', orangeFlags: null }]
        }
      }
    ]
  ])('is true when %s has no orangeFlags array', (_, project) => {
    expect(hasHabitatsWithoutOrangeFlags(project)).toBe(true)
  })

  test('ignores Retained habitats and ones with no intervention, which are never flagged', () => {
    expect(
      hasHabitatsWithoutOrangeFlags({
        baseline: { habitats: [{ orangeFlags: [] }] },
        postIntervention: {
          habitats: [{ retentionCategory: 'Retained' }, {}]
        }
      })
    ).toBe(false)
  })

  test('is false for a project with no documents', () => {
    expect(hasHabitatsWithoutOrangeFlags({})).toBe(false)
    expect(hasHabitatsWithoutOrangeFlags(undefined)).toBe(false)
  })
})
