import { formatUnitFigure } from './format-unit-figure.js'
import { formatHabitatUnits } from './format-habitat-values.js'
import { formatUnits } from './unit-summary.js'

const HUNDREDTHS = 100
const THOUSANDTHS = 1000
const BOUNDARIES_TO_CHECK = 10000

describe('#formatUnitFigure (BMD-1269 BR1)', () => {
  test.each([
    [0.965, '0.97'],
    [-0.035, '-0.04'],
    [1.005, '1.01'],
    [2.675, '2.68']
  ])(
    'AC1: rounds %s, whose third decimal place is 5, away from zero to %s',
    (units, expected) => {
      expect(formatUnitFigure(units)).toBe(expected)
    }
  )

  test.each([
    [0.96499999999, '0.97'],
    [0.96500000001, '0.97'],
    [-0.03499999999, '-0.04'],
    [-0.03500000001, '-0.04']
  ])(
    'AC1: treats %s, a 5 held with a tiny calculation error, as the 5 it is',
    (units, expected) => {
      expect(formatUnitFigure(units)).toBe(expected)
    }
  )

  test.each([
    [0.964999994, '0.96'],
    [0.964999996, '0.97'],
    [-0.964999994, '-0.96'],
    [-0.964999996, '-0.97']
  ])(
    'AC1: drops a calculation error only past the 8th decimal place, so %s shows as %s',
    (units, expected) => {
      expect(formatUnitFigure(units)).toBe(expected)
    }
  )

  test.each([
    [0.964, '0.96'],
    [0.966, '0.97'],
    [-0.034, '-0.03'],
    [-0.036, '-0.04'],
    [1, '1.00'],
    [0, '0.00']
  ])('AC2: rounds %s to the nearest hundredth as %s', (units, expected) => {
    expect(formatUnitFigure(units)).toBe(expected)
  })

  test.each([-0.004, -0.00499, -0])(
    'AC2: shows %s, which rounds to nothing, as 0.00 not -0.00',
    (units) => {
      expect(formatUnitFigure(units)).toBe('0.00')
    }
  )

  test('keeps every digit of a large figure, without grouping', () => {
    expect(formatUnitFigure(12345678901234.56)).toBe('12345678901234.56')
  })

  test('AC4: shows the UAT hedgerow figures as the metric does', () => {
    // As the service calculates them from the tester's GeoPackage
    // ("hedgerow test metric 1-bng-service-20261217-1419-27.gpkg"): HG025 and
    // HG050 are each 1km drawn a hair over, and the very low net change is
    // HG050 less HG025.
    expect(formatUnitFigure(1.0000000000000699)).toBe('1.00')
    expect(formatUnitFigure(0.965000000000086)).toBe('0.97')
    expect(formatUnitFigure(-0.034999999999983933)).toBe('-0.04')
  })

  test('rounds every x.xx5 from 0.005 to 99.995 up, and its negative down', () => {
    const wrong = []
    for (let i = 0; i < BOUNDARIES_TO_CHECK; i++) {
      const units = (i * 10 + 5) / THOUSANDTHS
      const expected = ((i + 1) / HUNDREDTHS).toFixed(2)
      if (formatUnitFigure(units) !== expected) {
        wrong.push(units)
      }
      if (formatUnitFigure(-units) !== `-${expected}`) {
        wrong.push(-units)
      }
    }
    expect(wrong).toEqual([])
  })
})

describe('AC3: the same unit figure reads the same on every page', () => {
  test.each([
    0.965, -0.035, 1.005, 0.96499999999, 0.96500000001, 0.965000000000086,
    -0.034999999999983933, -0.004, 1234567.891
  ])('habitat pages and summaries both show %s alike', (units) => {
    expect(formatHabitatUnits(units)).toBe(formatUnitFigure(units))
    expect(formatUnits(units)).toBe(formatUnitFigure(units))
  })
})
