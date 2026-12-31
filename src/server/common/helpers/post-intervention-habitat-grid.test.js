import {
  buildPostInterventionHabitatGrid,
  formatYears,
  habitatTabHeading
} from './post-intervention-habitat-grid.js'
import {
  formatLengthKmDisplay,
  formatTotalLengthSize
} from './format-habitat-values.js'

const PROJECT_ID = '11111111-1111-4111-8111-111111111111'

function buildGrid(interventionType, features) {
  return buildPostInterventionHabitatGrid({
    features,
    projectId: PROJECT_ID,
    interventionType,
    readSize: (feature) => feature.sizeMetres,
    formatSize: formatLengthKmDisplay,
    formatSizeTotal: formatTotalLengthSize
  })
}

describe('habitatTabHeading', () => {
  test('names the selected intervention type and habitat noun', () => {
    expect(habitatTabHeading('Created', 'hedgerow')).toBe(
      'Created hedgerow habitats'
    )
    expect(habitatTabHeading('Retained', 'hedgerow')).toBe(
      'Retained hedgerow habitats'
    )
    expect(habitatTabHeading('Enhanced', 'hedgerow')).toBe(
      'Enhanced hedgerow habitats'
    )
  })
})

describe('formatYears', () => {
  test('uses singular year for 1 and plural otherwise', () => {
    expect(formatYears(1)).toBe('1 year')
    expect(formatYears('1')).toBe('1 year')
    expect(formatYears(10)).toBe('10 years')
    expect(formatYears(0)).toBe('0 years')
    expect(formatYears(null)).toBe('')
  })

  test('words the engine\'s ">30" key as the metric does (BMD-1040)', () => {
    expect(formatYears('>30')).toBe('30+ years')
    expect(formatYears('30+')).toBe('30+ years')
  })
})

describe('buildPostInterventionHabitatGrid', () => {
  test('builds retained columns including condition and a PI details link', () => {
    const grid = buildGrid('Retained', [
      {
        featureId: 'hedge-1',
        ref: 'P-A1',
        units: 0.8,
        sizeMetres: 1234567.891,
        baseline: {
          type: 'Native hedgerow',
          distinctiveness: 'Low',
          distinctivenessScore: 2,
          condition: 'Fairly Poor',
          conditionScore: 1.5
        },
        proposed: {
          type: 'Line of trees',
          distinctiveness: 'Medium',
          distinctivenessScore: 4,
          condition: 'Good',
          conditionScore: 1
        }
      }
    ])

    expect(grid.columns.map((column) => column.text)).toEqual([
      'Ref',
      'Status',
      'Units',
      'Size',
      'Habitat type',
      'Distinctiveness',
      'Condition',
      'Strategic significance'
    ])
    expect(grid.habitatRows[0][0].href).toBe(
      `/post-intervention-habitat-details?featureId=hedge-1&projectId=${PROJECT_ID}`
    )
    // The details page's Save, Cancel and Back come back to this row.
    expect(grid.habitatRows[0][0].linkId).toBe('habitat-row-hedge-1')
    expect(grid.habitatRows[0][2].text).toBe('0.80')
    expect(grid.habitatRows[0][3].text).toBe('1234.568km')
    expect(grid.habitatRows[0][4].text).toBe('Native hedgerow')
    expect(grid.habitatRows[0][5].text).toBe('Low (2)')
    expect(grid.habitatRows[0][6].text).toBe('Fairly Poor (1.5)')
    expect(grid.habitatRows[0][7].text).toBe('Low (1)')
    expect(grid.totalsRow[0].text).toBe('Total')
    expect(grid.totalsRow[2].text).toBe('0.80')
    expect(grid.totalsRow[3].text).toBe('1234.568km')
    expect(grid.totalsRow).toHaveLength(grid.columns.length)
  })

  test('falls back to top-level values for blank retained fields', () => {
    const grid = buildGrid('Retained', [
      {
        type: 'Native hedgerow',
        distinctiveness: 'Low',
        distinctivenessScore: 2,
        condition: 'Fairly Poor',
        conditionScore: 1.5,
        baseline: {
          type: '',
          distinctiveness: '',
          distinctivenessScore: '',
          condition: '',
          conditionScore: ''
        },
        proposed: {
          type: 'Line of trees',
          distinctiveness: 'Medium',
          distinctivenessScore: 4,
          condition: 'Good',
          conditionScore: 3
        }
      }
    ])

    expect(grid.habitatRows[0][4].text).toBe('Native hedgerow')
    expect(grid.habitatRows[0][5].text).toBe('Low (2)')
    expect(grid.habitatRows[0][6].text).toBe('Fairly Poor (1.5)')
  })

  test('builds enhanced and created columns with target, time and difficulty', () => {
    const feature = {
      featureId: 'hedge-2',
      ref: 'P-A2',
      units: 1.5,
      sizeMetres: 2000,
      proposed: {
        type: 'Species-rich native hedgerow',
        distinctiveness: 'High',
        distinctivenessScore: 6,
        condition: 'Good',
        conditionScore: 3,
        standardTimeToTargetCondition: '1',
        advanceYears: 10,
        delayYears: 0,
        finalTimeToTargetCondition: '10 years (0.5555)',
        difficulty: 'Low',
        difficultyMultiplier: 1,
        standardDifficulty: 'Medium'
      }
    }

    const enhanced = buildGrid('Enhanced', [feature])
    const created = buildGrid('Created', [feature])

    expect(enhanced.columns.map((column) => column.text)).toEqual([
      'Ref',
      'Status',
      'Units',
      'Size',
      'Habitat type',
      'Distinctiveness',
      'Strategic significance',
      'Target condition',
      'Standard time to target',
      'Advance',
      'Delay',
      'Final time to target',
      'Standard difficulty',
      'Applied difficulty'
    ])
    expect(created.columns.map((column) => column.text)).toEqual(
      enhanced.columns.map((column) => column.text)
    )
    expect(enhanced.columns.some((column) => column.text === 'Condition')).toBe(
      false
    )
    expect(enhanced.habitatRows[0][7].text).toBe('Good (3)')
    expect(enhanced.habitatRows[0][8].text).toBe('1 year')
    expect(enhanced.habitatRows[0][9].text).toBe('10 years')
    expect(enhanced.habitatRows[0][10].text).toBe('0 years')
    expect(enhanced.habitatRows[0][11].text).toBe('10 years (0.556)')
    expect(enhanced.habitatRows[0][12].text).toBe('Medium')
    expect(enhanced.habitatRows[0][13].text).toBe('Low (1)')
  })

  test('shows the standard difficulty beside the applied one an advance lowers', () => {
    // H002 of created-advance-difficulty.gpkg: Reservoirs, created 5 years in
    // advance, so its units are priced at Low (x1), but its standard band is
    // still Medium (BMD-1273).
    const reservoirs = {
      featureId: 'area-1',
      ref: 'H002',
      units: 78.22,
      sizeMetres: 97772,
      proposed: {
        type: 'Reservoirs',
        advanceYears: 5,
        difficulty: 'Low',
        difficultyMultiplier: 1,
        standardDifficulty: 'Medium'
      }
    }
    const cell = (grid, heading) =>
      grid.habitatRows[0][grid.columns.findIndex((c) => c.text === heading)]
        .text

    for (const interventionType of ['Created', 'Enhanced']) {
      const grid = buildGrid(interventionType, [reservoirs])
      expect(cell(grid, 'Standard difficulty')).toBe('Medium')
      expect(cell(grid, 'Applied difficulty')).toBe('Low (1)')
    }
  })

  test('leaves the standard difficulty blank rather than show the applied band', () => {
    const feature = {
      featureId: 'area-2',
      ref: 'H003',
      units: 1,
      sizeMetres: 100,
      proposed: {
        type: 'Reservoirs',
        difficulty: 'Low',
        difficultyMultiplier: 1
      }
    }
    const grid = buildGrid('Created', [feature])
    const column = grid.columns.findIndex(
      (c) => c.text === 'Standard difficulty'
    )

    expect(grid.habitatRows[0][column].text).toBe('')
  })

  test('shows the proposed strategic significance for created and enhanced features only', () => {
    const feature = {
      featureId: 'hedge-3',
      ref: 'P-A3',
      units: 1.15,
      sizeMetres: 1000,
      proposed: {
        type: 'Native hedgerow',
        strategicSignificanceCategory: 'High',
        strategicSignificanceScore: 1.15
      }
    }
    const column = (grid) =>
      grid.columns.findIndex((c) => c.text === 'Strategic significance')

    for (const interventionType of ['Created', 'Enhanced']) {
      const grid = buildGrid(interventionType, [feature])
      expect(grid.habitatRows[0][column(grid)].text).toBe('High (1.15)')
    }
    const retained = buildGrid('Retained', [feature])
    expect(retained.habitatRows[0][column(retained)].text).toBe('Low (1)')
  })

  test('sums units and size for the current intervention type', () => {
    const grid = buildGrid('Created', [
      { units: 0.1, sizeMetres: 1000, proposed: {} },
      { units: 0.02, sizeMetres: 500, proposed: {} }
    ])

    expect(grid.totalsRow[2].text).toBe('0.12')
    expect(grid.totalsRow[3].text).toBe('1.5km')
  })

  test('inserts leadingExtraColumns after Size and before Habitat type', () => {
    const grid = buildPostInterventionHabitatGrid({
      features: [{ broadType: 'Grassland', proposed: {} }],
      projectId: PROJECT_ID,
      interventionType: 'Retained',
      readSize: (feature) => feature.sizeMetres,
      formatSize: formatLengthKmDisplay,
      formatSizeTotal: formatTotalLengthSize,
      leadingExtraColumns: [
        {
          text: 'Broad habitat',
          cell: (feature) => ({ text: feature.broadType })
        }
      ]
    })

    expect(grid.columns.map((column) => column.text)).toEqual([
      'Ref',
      'Status',
      'Units',
      'Size',
      'Broad habitat',
      'Habitat type',
      'Distinctiveness',
      'Condition',
      'Strategic significance'
    ])
    expect(grid.habitatRows[0][4].text).toBe('Grassland')
  })

  test.each(['Retained', 'Enhanced', 'Created'])(
    'shows a Status tag after Ref on the %s grid, blank in the totals (BMD-1102)',
    (interventionType) => {
      const grid = buildGrid(interventionType, [
        { featureId: 'a', ref: 'P-1', status: 'Complete' },
        { featureId: 'b', ref: 'P-2', status: 'Incomplete' },
        { featureId: 'c', ref: 'P-3' }
      ])

      expect(grid.columns[1]).toEqual({
        text: 'Status',
        attributes: { 'data-sort-ties-by-ref': true }
      })
      expect(grid.habitatRows.map((row) => row[1])).toEqual([
        {
          text: 'Complete',
          tag: { classes: 'govuk-tag--grey' },
          attributes: { 'data-sort-value': 'Complete' }
        },
        {
          text: 'Incomplete',
          tag: { classes: 'govuk-tag--blue' },
          attributes: { 'data-sort-value': 'Incomplete' }
        },
        { text: '' }
      ])
      expect(grid.totalsRow[1]).toEqual({ text: '' })
    }
  )
})
