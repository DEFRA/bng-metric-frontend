import { buildOutcomeTable } from './baseline-outcome-table.js'

const AREA_ID = 'area-1'
const HEDGEROW_ID = 'hedgerow-1'
const WATERCOURSE_ID = 'watercourse-1'
const NO_DATA = 'No data'

const share = (sizeSquareMetres, units) => ({ sizeSquareMetres, units })
const lengthShare = (sizeMetres, units) => ({ sizeMetres, units })

// A 2.5ha area habitat of 15 units: 1ha retained, 0.75ha enhanced and
// 0.75ha lost, its units shared in proportion.
const areaOutcome = {
  layer: 'habitats',
  featureId: AREA_ID,
  retained: share(10000, 6),
  enhanced: share(7500, 4.5),
  lost: share(7500, 4.5)
}

const enhancedChild = {
  featureId: 'pi-enhanced',
  parentFeatureId: AREA_ID,
  retentionCategory: 'Enhanced',
  status: 'Complete',
  sizeSquareMetres: 7500
}

function projectWith({ outcomes = [areaOutcome], habitats = [] } = {}) {
  return {
    baseline: {},
    postIntervention: { baselineOutcomes: outcomes, habitats }
  }
}

/** The table's rows as [label, value] pairs. */
const rowsOf = (table) =>
  table.rows.map(([label, value]) => [label.text, value.text])

describe('#buildOutcomeTable (BMD-1205)', () => {
  test('heads an area habitat’s table Intervention and Units (hectares), in two equal columns', () => {
    const table = buildOutcomeTable(projectWith(), 'habitat', AREA_ID)

    expect(table.head).toEqual([
      { text: 'Intervention', classes: 'govuk-!-width-one-half' },
      { text: 'Units (hectares)', classes: 'govuk-!-width-one-half' }
    ])
    // Left-aligned under their heading, as designed.
    expect(table.rows.every(([, value]) => value.format === undefined)).toBe(
      true
    )
  })

  test('AC1: shows the units and hectares retained, enhanced and lost, in that order', () => {
    const table = buildOutcomeTable(projectWith(), 'habitat', AREA_ID)

    expect(rowsOf(table)).toEqual([
      ['Retained', '6.00 (1ha)'],
      ['Enhanced', '4.50 (0.75ha)'],
      ['Lost', '4.50 (0.75ha)']
    ])
  })

  test.each([
    ['hedgerow', 'hedgerows', HEDGEROW_ID],
    ['watercourse', 'watercourses', WATERCOURSE_ID]
  ])(
    'AC2/AC3: shows a %s’s in kilometres, under Units (kilometres)',
    (type, layer, featureId) => {
      const project = projectWith({
        outcomes: [
          {
            layer,
            featureId,
            retained: lengthShare(500, 2),
            enhanced: lengthShare(250, 1),
            lost: lengthShare(250, 1)
          }
        ]
      })

      const table = buildOutcomeTable(project, type, featureId)

      expect(table.head[1].text).toBe('Units (kilometres)')
      expect(rowsOf(table)).toEqual([
        ['Retained', '2.00 (0.5km)'],
        ['Enhanced', '1.00 (0.25km)'],
        ['Lost', '1.00 (0.25km)']
      ])
    }
  )

  test.each([
    ['tree', 'trees'],
    ['verticalHabitat', 'verticalHabitats']
  ])('shows a %s in hectares, as an area habitat', (type, layer) => {
    const project = projectWith({
      outcomes: [{ ...areaOutcome, layer }]
    })

    const table = buildOutcomeTable(project, type, AREA_ID)

    expect(table.head[1].text).toBe('Units (hectares)')
    expect(table.rows[0][1].text).toBe('6.00 (1ha)')
  })

  test('rounds units to 2 decimal places within 7 significant figures, area to 10 significant figures', () => {
    const project = projectWith({
      outcomes: [
        {
          ...areaOutcome,
          retained: share(12345.678901234, 1.23456),
          enhanced: share(1, 12345678.9)
        }
      ]
    })

    const [retained, enhanced] = rowsOf(
      buildOutcomeTable(project, 'habitat', AREA_ID)
    )

    expect(retained[1]).toBe('1.23 (1.23456789ha)')
    expect(enhanced[1]).toBe('12345680.00 (0.0001ha)')
  })

  test('rounds length to 7 significant figures', () => {
    const project = projectWith({
      outcomes: [
        {
          layer: 'hedgerows',
          featureId: HEDGEROW_ID,
          retained: lengthShare(1234.56789, 1),
          enhanced: lengthShare(0, 0),
          lost: lengthShare(0, 0)
        }
      ]
    })

    const table = buildOutcomeTable(project, 'hedgerow', HEDGEROW_ID)

    expect(table.rows[0][1].text).toBe('1.00 (1.234568km)')
  })

  test('AC4: shows a single "No data" in each row when no post-intervention data is uploaded', () => {
    const table = buildOutcomeTable({ baseline: {} }, 'habitat', AREA_ID)

    expect(rowsOf(table)).toEqual([
      ['Retained', NO_DATA],
      ['Enhanced', NO_DATA],
      ['Lost', NO_DATA]
    ])
  })

  test('shows "No data" in each row when the upload saved no figures for the habitat', () => {
    const legacy = { baseline: {}, postIntervention: { units: {} } }
    const otherHabitat = projectWith({
      outcomes: [{ ...areaOutcome, featureId: 'another' }]
    })

    for (const project of [legacy, otherHabitat]) {
      const values = rowsOf(buildOutcomeTable(project, 'habitat', AREA_ID))
      expect(values.map(([, value]) => value)).toEqual([
        NO_DATA,
        NO_DATA,
        NO_DATA
      ])
    }
  })

  test('reads only the figures saved for the habitat’s own layer', () => {
    const project = projectWith({
      outcomes: [{ ...areaOutcome, layer: 'trees' }]
    })

    const table = buildOutcomeTable(project, 'habitat', AREA_ID)

    expect(table.rows[0][1].text).toBe(NO_DATA)
  })

  test('AC5: shows "No data" with the size for enhanced and lost units when an enhanced habitat is incomplete', () => {
    const project = projectWith({
      habitats: [{ ...enhancedChild, status: 'Incomplete' }]
    })

    expect(rowsOf(buildOutcomeTable(project, 'habitat', AREA_ID))).toEqual([
      ['Retained', '6.00 (1ha)'],
      ['Enhanced', 'No data (0.75ha)'],
      ['Lost', 'No data (0.75ha)']
    ])
  })

  test('AC5: shows the saved zero for a share of no size, as a habitat enhanced whole loses nothing', () => {
    const project = projectWith({
      outcomes: [
        {
          ...areaOutcome,
          retained: share(0, 0),
          enhanced: share(25000, 15),
          lost: share(0, 0)
        }
      ],
      habitats: [
        { ...enhancedChild, status: 'Incomplete', sizeSquareMetres: 25000 }
      ]
    })

    expect(rowsOf(buildOutcomeTable(project, 'habitat', AREA_ID))).toEqual([
      ['Retained', '0.00 (0.00ha)'],
      ['Enhanced', 'No data (2.5ha)'],
      ['Lost', '0.00 (0.00ha)']
    ])
  })

  test('AC5: shows "No data" when any one of several enhanced habitats is incomplete', () => {
    const project = projectWith({
      habitats: [
        { ...enhancedChild, sizeSquareMetres: 5000 },
        {
          ...enhancedChild,
          featureId: 'pi-enhanced-2',
          retentionCategory: '2. Enhanced',
          status: 'Incomplete',
          sizeSquareMetres: 2500
        }
      ]
    })

    const [, enhanced, lost] = rowsOf(
      buildOutcomeTable(project, 'habitat', AREA_ID)
    )

    expect(enhanced[1]).toBe('No data (0.75ha)')
    expect(lost[1]).toBe('No data (0.75ha)')
  })

  test('AC5: shows a hedgerow’s sizes in kilometres beside "No data"', () => {
    const project = {
      baseline: {},
      postIntervention: {
        baselineOutcomes: [
          {
            layer: 'hedgerows',
            featureId: HEDGEROW_ID,
            retained: lengthShare(500, 2),
            enhanced: lengthShare(250, 1),
            lost: lengthShare(250, 1)
          }
        ],
        hedgerows: [
          {
            parentFeatureId: HEDGEROW_ID,
            retentionCategory: 'Enhanced',
            status: 'Incomplete',
            sizeMetres: 250
          }
        ]
      }
    }

    const [, enhanced, lost] = rowsOf(
      buildOutcomeTable(project, 'hedgerow', HEDGEROW_ID)
    )

    expect(enhanced[1]).toBe('No data (0.25km)')
    expect(lost[1]).toBe('No data (0.25km)')
  })

  test.each([
    ['complete', { status: 'Complete' }],
    ['of no size', { status: 'Incomplete', sizeSquareMetres: 0 }],
    ['Retained', { status: 'Incomplete', retentionCategory: 'Retained' }],
    ['Created', { status: 'Incomplete', retentionCategory: 'Created' }],
    [
      'linked to another habitat',
      { status: 'Incomplete', parentFeatureId: 'another' }
    ]
  ])(
    'shows the enhanced and lost units when the only incomplete habitat is %s',
    (_name, child) => {
      const project = projectWith({
        habitats: [{ ...enhancedChild, ...child }]
      })

      const [, enhanced, lost] = rowsOf(
        buildOutcomeTable(project, 'habitat', AREA_ID)
      )

      expect(enhanced[1]).toBe('4.50 (0.75ha)')
      expect(lost[1]).toBe('4.50 (0.75ha)')
    }
  )

  test('AC6: shows zeroes, not "No data", when nothing is enhanced', () => {
    const project = projectWith({
      outcomes: [
        {
          ...areaOutcome,
          retained: share(15000, 9),
          enhanced: share(0, 0),
          lost: share(10000, 6)
        }
      ]
    })

    expect(rowsOf(buildOutcomeTable(project, 'habitat', AREA_ID))).toEqual([
      ['Retained', '9.00 (1.5ha)'],
      ['Enhanced', '0.00 (0.00ha)'],
      ['Lost', '6.00 (1ha)']
    ])
  })

  test('AC7: shows zeroes, not "No data", when nothing is lost', () => {
    const project = projectWith({
      outcomes: [
        {
          ...areaOutcome,
          retained: share(15000, 9),
          enhanced: share(10000, 6),
          lost: share(0, 0)
        }
      ],
      habitats: [enhancedChild]
    })

    const [, , lost] = rowsOf(buildOutcomeTable(project, 'habitat', AREA_ID))

    expect(lost[1]).toBe('0.00 (0.00ha)')
  })

  test('shows "No data" with the size where no units are saved for a share', () => {
    const project = projectWith({
      outcomes: [{ ...areaOutcome, retained: share(10000, null) }]
    })

    const table = buildOutcomeTable(project, 'habitat', AREA_ID)

    expect(table.rows[0][1].text).toBe('No data (1ha)')
  })

  test('builds no table for a feature type it does not know', () => {
    expect(buildOutcomeTable(projectWith(), 'somethingElse', AREA_ID)).toBe(
      null
    )
  })
})
