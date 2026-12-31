import {
  BROAD_HABITAT_COLUMN,
  BROAD_HABITAT_HEADER,
  NO_OUTCOME_TEXT,
  buildBaselineHabitatGrid
} from './baseline-habitat-grid.js'
import { sortHabitatFeatures } from './habitat-grid.js'
import {
  formatAreaHectares,
  formatBaselineTotalLengthSize,
  formatLengthKmDisplay
} from './format-habitat-values.js'

const PROJECT_ID = '11111111-1111-4111-8111-111111111111'

describe('sortHabitatFeatures', () => {
  test('orders features by ref, using featureId when ref is blank', () => {
    const sorted = sortHabitatFeatures([
      { ref: 'H-10', featureId: 'c' },
      { ref: 'H-2', featureId: 'b' },
      { ref: 'H-1', featureId: 'a' }
    ])

    expect(sorted.map((feature) => feature.featureId)).toEqual(['a', 'b', 'c'])
  })
})

describe('buildBaselineHabitatGrid', () => {
  test('pads ref sort keys so double-figure refs stay in server order', () => {
    const features = sortHabitatFeatures([
      { featureId: 'a', ref: 'H-10' },
      { featureId: 'b', ref: 'H-2' },
      { featureId: 'c', ref: 'H-11' },
      { featureId: 'd', ref: 'H-1' }
    ])
    const grid = buildBaselineHabitatGrid({
      features,
      projectId: PROJECT_ID,
      readSize: (feature) => feature.sizeMetres,
      formatSize: formatLengthKmDisplay,
      formatSizeTotal: formatBaselineTotalLengthSize
    })

    const rendered = grid.habitatRows.map((row) => ({
      ref: row[0].text,
      sortValue: row[0].attributes['data-sort-value']
    }))
    const clientSorted = [...rendered].sort((left, right) =>
      left.sortValue.localeCompare(right.sortValue)
    )

    expect(clientSorted.map(({ ref }) => ref)).toEqual(
      rendered.map(({ ref }) => ref)
    )
  })

  test('shows the first 10 characters of a longer ref, then an ellipsis, but sorts on the whole ref (BMD-1058 AC6)', () => {
    const grid = buildBaselineHabitatGrid({
      features: [
        { featureId: 'a', ref: 'H-0123456789-north' },
        { featureId: 'b', ref: 'H-01234567' },
        { featureId: 'c', ref: '草地草地草地草地草地草' }
      ],
      projectId: PROJECT_ID,
      readSize: (feature) => feature.sizeMetres,
      formatSize: formatLengthKmDisplay,
      formatSizeTotal: formatBaselineTotalLengthSize
    })

    const [long, exactlyTen, wide] = grid.habitatRows.map((row) => row[0])
    expect(long.text).toBe('H-01234567…')
    expect(long.attributes['data-sort-value']).toBe('H-0123456789-north')
    expect(long.href).toBe(
      `/baseline-habitat-details?featureId=a&projectId=${PROJECT_ID}`
    )
    expect(long.truncated).toEqual({
      shown: 'H-01234567',
      hidden: '89-north',
      mark: '…'
    })
    expect(exactlyTen.text).toBe('H-01234567')
    expect(exactlyTen.truncated).toBeUndefined()
    expect(wide.text).toBe('草地草地草地草地草地…')
    expect(wide.truncated.hidden).toBe('草')
  })

  test('builds aligned columns with formatted size, units and a Low (1) default', () => {
    const grid = buildBaselineHabitatGrid({
      features: [
        {
          featureId: 'hedge-1',
          ref: 'H-1',
          type: 'Native hedgerow',
          units: 0.8,
          sizeMetres: 1234567.891,
          distinctiveness: 'Low',
          distinctivenessScore: 2,
          condition: 'Good',
          conditionScore: 3
        }
      ],
      projectId: PROJECT_ID,
      readSize: (feature) => feature.sizeMetres,
      formatSize: formatLengthKmDisplay,
      formatSizeTotal: formatBaselineTotalLengthSize
    })

    expect(grid.columns).toHaveLength(11)
    expect(
      grid.columns.some((column) => column.text === BROAD_HABITAT_HEADER)
    ).toBe(false)
    expect(grid.habitatRows).toHaveLength(1)
    expect(grid.habitatRows[0][0].href).toBe(
      `/baseline-habitat-details?featureId=hedge-1&projectId=${PROJECT_ID}`
    )
    // The details page's Save, Cancel and Back come back to this row.
    expect(grid.habitatRows[0][0].linkId).toBe('habitat-row-hedge-1')
    expect(grid.habitatRows[0][2].text).toBe('0.80')
    expect(grid.habitatRows[0][3].text).toBe('1234.568km')
    expect(grid.habitatRows[0][3].attributes['data-sort-value']).toBe(
      1234567.891
    )
    expect(grid.habitatRows[0][7].text).toBe('Low (1)')
    expect(grid.totalsRow[0].text).toBe('Total')
    expect(grid.totalsRow[2].text).toBe('0.80')
    expect(grid.totalsRow[3].text).toBe('1234.567891km')
    expect(grid.totalsRow).toHaveLength(grid.columns.length)
  })

  test('includes Broad habitat when the extra column is supplied', () => {
    const grid = buildBaselineHabitatGrid({
      features: [{ ref: 'P-1', broadType: 'Grassland', type: 'Meadow' }],
      projectId: PROJECT_ID,
      readSize: () => 100,
      formatSize: () => '1ha',
      formatSizeTotal: () => '1ha',
      extraColumns: [BROAD_HABITAT_COLUMN]
    })

    expect(grid.columns).toHaveLength(12)
    expect(grid.columns.map((column) => column.text)).toContain(
      BROAD_HABITAT_HEADER
    )
    expect(grid.habitatRows[0][4].text).toBe('Grassland')
  })

  test('returns an empty body with the same column count when there are no features', () => {
    const grid = buildBaselineHabitatGrid({
      features: [],
      projectId: PROJECT_ID,
      readSize: (feature) => feature.sizeMetres,
      formatSize: formatLengthKmDisplay,
      formatSizeTotal: formatBaselineTotalLengthSize
    })

    expect(grid.habitatRows).toEqual([])
    expect(grid.columns).toHaveLength(11)
    expect(grid.totalsRow).toHaveLength(11)
    expect(grid.totalsRow[2].text).toBe('0.00')
    expect(grid.totalsRow[3].text).toBe('0km')
  })

  test('shows a Status tag after Ref, sorted on the status and blank in the totals (BMD-1101)', () => {
    const grid = buildBaselineHabitatGrid({
      features: [
        { featureId: 'a', ref: 'H-1', status: 'Complete' },
        { featureId: 'b', ref: 'H-2', status: 'Incomplete' },
        { featureId: 'c', ref: 'H-3' }
      ],
      projectId: PROJECT_ID,
      readSize: (feature) => feature.sizeMetres,
      formatSize: formatLengthKmDisplay,
      formatSizeTotal: formatBaselineTotalLengthSize
    })

    expect(grid.columns.map((column) => column.text).slice(0, 3)).toEqual([
      'Ref',
      'Status',
      'Units'
    ])
    expect(grid.columns[1].attributes).toEqual({
      'data-sort-ties-by-ref': true
    })
    const [complete, incomplete, missing] = grid.habitatRows.map(
      (row) => row[1]
    )
    expect(complete).toEqual({
      text: 'Complete',
      tag: { classes: 'govuk-tag--grey' },
      attributes: { 'data-sort-value': 'Complete' }
    })
    expect(incomplete).toEqual({
      text: 'Incomplete',
      tag: { classes: 'govuk-tag--blue' },
      attributes: { 'data-sort-value': 'Incomplete' }
    })
    expect(missing).toEqual({ text: '' })
    expect(grid.totalsRow[1]).toEqual({ text: '' })
  })

  describe('Retained, Enhanced and Lost (BMD-1206)', () => {
    const area = {
      featureId: 'parcel-1',
      ref: 'P-1',
      units: 8,
      sizeSquareMetres: 1000
    }
    const grid = (outcomeFor) =>
      buildBaselineHabitatGrid({
        features: [area],
        projectId: PROJECT_ID,
        readSize: (feature) => feature.sizeSquareMetres,
        formatSize: formatAreaHectares,
        formatSizeTotal: formatAreaHectares,
        outcomeFor
      })
    const outcomes = (built) => built.habitatRows[0].slice(-3)

    test('adds the three numeric columns last, in order, with nothing in the totals', () => {
      const built = grid()

      expect(built.columns.slice(-3)).toEqual([
        { text: 'Retained', numeric: true, attributes: undefined },
        { text: 'Enhanced', numeric: true, attributes: undefined },
        { text: 'Lost', numeric: true, attributes: undefined }
      ])
      expect(built.totalsRow.slice(-3)).toEqual([
        { text: '' },
        { text: '' },
        { text: '' }
      ])
    })

    test('shows each as units to 2 d.p. and size as the Size column rounds it, sorted by units', () => {
      const built = grid((feature) =>
        feature.featureId === 'parcel-1'
          ? {
              retained: { sizeSquareMetres: 123.456789, units: 0.987654 },
              enhanced: { sizeSquareMetres: 0, units: 0 },
              lost: { sizeSquareMetres: 876.543211, units: 7.012346 }
            }
          : undefined
      )

      expect(outcomes(built)).toEqual([
        {
          text: '0.99 (0.0123456789ha)',
          numeric: true,
          attributes: { 'data-sort-value': 0.987654 }
        },
        {
          text: '0.00 (0.00ha)',
          numeric: true,
          attributes: { 'data-sort-value': 0 }
        },
        {
          text: '7.01 (0.0876543211ha)',
          numeric: true,
          attributes: { 'data-sort-value': 7.012346 }
        }
      ])
    })

    test('shows No data for a habitat with no figures, or with a share it cannot show', () => {
      expect(outcomes(grid()).map((cell) => cell.text)).toEqual([
        NO_OUTCOME_TEXT,
        NO_OUTCOME_TEXT,
        NO_OUTCOME_TEXT
      ])
      expect(
        outcomes(
          grid(() => ({
            retained: { sizeSquareMetres: 100, units: null },
            enhanced: { units: 1 },
            lost: undefined
          }))
        )
      ).toEqual([
        { text: NO_OUTCOME_TEXT, numeric: true },
        { text: NO_OUTCOME_TEXT, numeric: true },
        { text: NO_OUTCOME_TEXT, numeric: true }
      ])
    })
  })
})
