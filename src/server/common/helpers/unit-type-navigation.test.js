import { buildUnitTypeNavigation } from './unit-type-navigation.js'
import { tradingSummaryFigures } from '../test-helpers/trading-rules.js'

const PROJECT_ID = '11111111-1111-4111-8111-111111111111'
const PROJECT_SUMMARY_HREF = `/projects/${PROJECT_ID}/project-summary`
const AREA_SUMMARY_HREF = `/projects/${PROJECT_ID}/area-summary`
const AREA_BASELINE_HREF = `/projects/${PROJECT_ID}/area-baseline`
const AREA_POST_INTERVENTION_HREF = `/projects/${PROJECT_ID}/area-post-intervention`
const AREA_TRADING_SUMMARY_HREF = `/projects/${PROJECT_ID}/area-trading-summary`
const HEDGEROWS_SUMMARY_HREF = `/projects/${PROJECT_ID}/hedgerows-summary`
const HEDGEROWS_BASELINE_HREF = `/projects/${PROJECT_ID}/hedgerows-baseline`
const HEDGEROWS_POST_INTERVENTION_HREF = `/projects/${PROJECT_ID}/hedgerows-post-intervention`
const HEDGEROWS_TRADING_SUMMARY_HREF = `/projects/${PROJECT_ID}/hedgerows-trading-summary`
const WATERCOURSES_SUMMARY_HREF = `/projects/${PROJECT_ID}/watercourses-summary`
const FLAGS_HREF = `/projects/${PROJECT_ID}/flags`
const PROJECT_DETAILS_PATH = `/project-details/${PROJECT_ID}`
const projectDetailsFrom = (returnUrl) =>
  `${PROJECT_DETAILS_PATH}?returnUrl=${encodeURIComponent(returnUrl)}`
const WATERCOURSES_BASELINE_HREF = `/projects/${PROJECT_ID}/watercourses-baseline-summary`
const WATERCOURSES_POST_INTERVENTION_HREF = `/projects/${PROJECT_ID}/watercourses-post-intervention`
const WATERCOURSES_TRADING_SUMMARY_HREF = `/projects/${PROJECT_ID}/watercourses-trading-summary`

// Post-intervention data whose trading-rules figures give the area trading
// summary something to show (BMD-1247).
const AREA_PI_WITH_TRADING = tradingSummaryFigures('areaHabitats')

describe('buildUnitTypeNavigation', () => {
  test('omits habitat sections before a file is uploaded', () => {
    const items = buildUnitTypeNavigation({}, PROJECT_ID, PROJECT_SUMMARY_HREF)

    expect(items).toEqual([
      { text: 'Summary', current: true },
      {
        text: 'Project details',
        href: projectDetailsFrom(PROJECT_SUMMARY_HREF)
      }
    ])
  })

  test('shows Area habitats with only the uploaded phase', () => {
    const baselineItems = buildUnitTypeNavigation(
      { baseline: {} },
      PROJECT_ID,
      AREA_SUMMARY_HREF
    )

    expect(baselineItems).toEqual([
      { text: 'Summary', href: PROJECT_SUMMARY_HREF },
      {
        text: 'Area habitats',
        current: true,
        children: [{ text: 'Baseline', href: AREA_BASELINE_HREF }]
      },
      { text: 'Project details', href: projectDetailsFrom(AREA_SUMMARY_HREF) }
    ])

    const piItems = buildUnitTypeNavigation(
      { postIntervention: {} },
      PROJECT_ID,
      AREA_SUMMARY_HREF
    )
    expect(
      piItems.find((item) => item.text === 'Area habitats').children
    ).toEqual([
      { text: 'Post intervention', href: AREA_POST_INTERVENTION_HREF },
      { text: 'Trading rules', href: AREA_TRADING_SUMMARY_HREF }
    ])
  })

  test('links area Trading rules on every area page only after PI upload', () => {
    for (const currentHref of [
      AREA_SUMMARY_HREF,
      AREA_BASELINE_HREF,
      AREA_POST_INTERVENTION_HREF
    ]) {
      const items = buildUnitTypeNavigation(
        { baseline: {}, postIntervention: AREA_PI_WITH_TRADING },
        PROJECT_ID,
        currentHref
      )
      const area = items.find((item) => item.text === 'Area habitats')

      expect(area.children).toContainEqual({
        text: 'Trading rules',
        href: AREA_TRADING_SUMMARY_HREF
      })
    }

    for (const currentHref of [AREA_SUMMARY_HREF, AREA_BASELINE_HREF]) {
      const items = buildUnitTypeNavigation(
        { baseline: {} },
        PROJECT_ID,
        currentHref
      )
      const area = items.find((item) => item.text === 'Area habitats')

      expect(area.children).toEqual([
        currentHref === AREA_BASELINE_HREF
          ? { text: 'Baseline', current: true }
          : { text: 'Baseline', href: AREA_BASELINE_HREF }
      ])
    }
  })

  test('BMD-1141 has no Reports item, whatever the project holds', () => {
    const items = buildUnitTypeNavigation(
      { baseline: { hedgerows: [{}] }, postIntervention: {} },
      PROJECT_ID,
      AREA_SUMMARY_HREF
    )
    expect(items.map((item) => item.text)).not.toContain('Reports')
  })

  test('BMD-849 links Project details, last, from every page', () => {
    for (const currentHref of [
      PROJECT_SUMMARY_HREF,
      AREA_BASELINE_HREF,
      HEDGEROWS_TRADING_SUMMARY_HREF
    ]) {
      const items = buildUnitTypeNavigation(
        { baseline: { hedgerows: [{}] }, postIntervention: {} },
        PROJECT_ID,
        currentHref
      )
      expect(items.at(-1)).toEqual({
        text: 'Project details',
        href: projectDetailsFrom(currentHref)
      })
    }
  })

  test('BMD-849 marks Project details current on its own page', () => {
    const items = buildUnitTypeNavigation(
      { baseline: {} },
      PROJECT_ID,
      PROJECT_DETAILS_PATH
    )
    expect(items.at(-1)).toEqual({ text: 'Project details', current: true })
    expect(items[0]).toEqual({ text: 'Summary', href: PROJECT_SUMMARY_HREF })
  })

  test('includes Hedgerows as a collapsed link when the project has hedgerows', () => {
    const withHedgerows = buildUnitTypeNavigation(
      { baseline: { hedgerows: [{}] } },
      PROJECT_ID,
      AREA_SUMMARY_HREF
    )

    expect(withHedgerows).toContainEqual({
      text: 'Hedgerows',
      href: HEDGEROWS_SUMMARY_HREF
    })

    const withoutHedgerows = buildUnitTypeNavigation(
      {},
      PROJECT_ID,
      AREA_SUMMARY_HREF
    )

    expect(withoutHedgerows.some((item) => item.text === 'Hedgerows')).toBe(
      false
    )
  })

  test('includes Watercourses as a collapsed link when the project has watercourses', () => {
    const withWatercourses = buildUnitTypeNavigation(
      { postIntervention: { watercourses: [{}] } },
      PROJECT_ID,
      AREA_SUMMARY_HREF
    )

    expect(withWatercourses).toContainEqual({
      text: 'Watercourses',
      href: WATERCOURSES_SUMMARY_HREF
    })

    const withoutWatercourses = buildUnitTypeNavigation(
      {},
      PROJECT_ID,
      AREA_SUMMARY_HREF
    )

    expect(
      withoutWatercourses.some((item) => item.text === 'Watercourses')
    ).toBe(false)
  })

  test('expands only the current unit type with a Baseline child', () => {
    const items = buildUnitTypeNavigation(
      { baseline: { hedgerows: [{}], watercourses: [{}] } },
      PROJECT_ID,
      HEDGEROWS_SUMMARY_HREF
    )
    const hedgerowsItem = items.find((item) => item.text === 'Hedgerows')
    const areaHabitatsItem = items.find((item) => item.text === 'Area habitats')
    const watercoursesItem = items.find((item) => item.text === 'Watercourses')

    expect(hedgerowsItem.current).toBe(true)
    expect(hedgerowsItem.href).toBeUndefined()
    expect(hedgerowsItem.children).toEqual([
      { text: 'Baseline', href: HEDGEROWS_BASELINE_HREF }
    ])
    expect(areaHabitatsItem).toEqual({
      text: 'Area habitats',
      href: AREA_SUMMARY_HREF
    })
    expect(watercoursesItem).toEqual({
      text: 'Watercourses',
      href: WATERCOURSES_SUMMARY_HREF
    })
  })

  test('marks only the matching Baseline child as current and collapses other unit types', () => {
    const items = buildUnitTypeNavigation(
      { baseline: { hedgerows: [{}] } },
      PROJECT_ID,
      HEDGEROWS_BASELINE_HREF
    )
    const hedgerowsItem = items.find((item) => item.text === 'Hedgerows')
    const areaHabitatsItem = items.find((item) => item.text === 'Area habitats')

    expect(hedgerowsItem.href).toBe(HEDGEROWS_SUMMARY_HREF)
    expect(hedgerowsItem.current).toBeUndefined()
    expect(hedgerowsItem.children).toEqual([
      { text: 'Baseline', current: true }
    ])
    expect(areaHabitatsItem).toEqual({
      text: 'Area habitats',
      href: AREA_SUMMARY_HREF
    })
  })

  test('marks the Watercourses Baseline child as current by href', () => {
    const items = buildUnitTypeNavigation(
      { baseline: { watercourses: [{}] } },
      PROJECT_ID,
      WATERCOURSES_BASELINE_HREF
    )
    const watercoursesItem = items.find((item) => item.text === 'Watercourses')
    const areaHabitatsItem = items.find((item) => item.text === 'Area habitats')

    expect(watercoursesItem.href).toBe(WATERCOURSES_SUMMARY_HREF)
    expect(watercoursesItem.children).toEqual([
      { text: 'Baseline', current: true }
    ])
    expect(areaHabitatsItem).toEqual({
      text: 'Area habitats',
      href: AREA_SUMMARY_HREF
    })
  })

  test('omits Baseline from Watercourses when it only exists post intervention', () => {
    const items = buildUnitTypeNavigation(
      { postIntervention: { watercourses: [{}] } },
      PROJECT_ID,
      WATERCOURSES_POST_INTERVENTION_HREF
    )
    const watercoursesItem = items.find((item) => item.text === 'Watercourses')

    expect(watercoursesItem.children).toEqual([
      { text: 'Post intervention', current: true },
      { text: 'Trading rules', href: WATERCOURSES_TRADING_SUMMARY_HREF }
    ])
  })

  test('shows watercourses trading navigation on each watercourse page after PI upload', () => {
    for (const currentHref of [
      WATERCOURSES_SUMMARY_HREF,
      WATERCOURSES_BASELINE_HREF,
      WATERCOURSES_POST_INTERVENTION_HREF,
      WATERCOURSES_TRADING_SUMMARY_HREF
    ]) {
      const items = buildUnitTypeNavigation(
        {
          baseline: { watercourses: [{}] },
          postIntervention: {
            watercourses: [{}],
            ...tradingSummaryFigures('watercourses')
          }
        },
        PROJECT_ID,
        currentHref
      )
      const watercourses = items.find((item) => item.text === 'Watercourses')
      expect(watercourses.children).toContainEqual(
        currentHref === WATERCOURSES_TRADING_SUMMARY_HREF
          ? { text: 'Trading rules', current: true }
          : { text: 'Trading rules', href: WATERCOURSES_TRADING_SUMMARY_HREF }
      )
    }
  })

  test('omits watercourse trading rules before a post-intervention upload', () => {
    const items = buildUnitTypeNavigation(
      { baseline: { watercourses: [{}] } },
      PROJECT_ID,
      WATERCOURSES_SUMMARY_HREF
    )

    expect(
      items
        .find((item) => item.text === 'Watercourses')
        .children.some((child) => child.text === 'Trading rules')
    ).toBe(false)
  })

  test('keeps Watercourses collapsed on the area post-intervention page', () => {
    const items = buildUnitTypeNavigation(
      { baseline: { watercourses: [{}] }, postIntervention: {} },
      PROJECT_ID,
      AREA_POST_INTERVENTION_HREF
    )

    expect(items.find((item) => item.text === 'Watercourses')).toEqual({
      text: 'Watercourses',
      href: WATERCOURSES_SUMMARY_HREF
    })
  })

  test('expands Area habitats with a Post-intervention child once PI is uploaded', () => {
    for (const currentHref of [AREA_SUMMARY_HREF, AREA_BASELINE_HREF]) {
      const items = buildUnitTypeNavigation(
        { baseline: {}, postIntervention: AREA_PI_WITH_TRADING },
        PROJECT_ID,
        currentHref
      )
      const areaHabitatsItem = items.find(
        (item) => item.text === 'Area habitats'
      )

      expect(areaHabitatsItem.children.map((child) => child.text)).toEqual([
        'Baseline',
        'Post intervention',
        'Trading rules'
      ])
    }
  })

  test('marks the Area habitats Post-intervention child as current', () => {
    const items = buildUnitTypeNavigation(
      { baseline: {}, postIntervention: AREA_PI_WITH_TRADING },
      PROJECT_ID,
      AREA_POST_INTERVENTION_HREF
    )
    const areaHabitatsItem = items.find((item) => item.text === 'Area habitats')

    expect(areaHabitatsItem.href).toBe(AREA_SUMMARY_HREF)
    expect(areaHabitatsItem.children).toEqual([
      { text: 'Baseline', href: AREA_BASELINE_HREF },
      { text: 'Post intervention', current: true },
      { text: 'Trading rules', href: AREA_TRADING_SUMMARY_HREF }
    ])
  })

  test('collapses Area habitats when viewing another section', () => {
    const items = buildUnitTypeNavigation(
      { baseline: { hedgerows: [{}] } },
      PROJECT_ID,
      HEDGEROWS_SUMMARY_HREF
    )
    const areaHabitatsItem = items.find((item) => item.text === 'Area habitats')

    expect(areaHabitatsItem).toEqual({
      text: 'Area habitats',
      href: AREA_SUMMARY_HREF
    })
  })

  test('omits Post-intervention and Trading Rules before PI upload', () => {
    const items = buildUnitTypeNavigation(
      { baseline: { hedgerows: [{}] } },
      PROJECT_ID,
      HEDGEROWS_SUMMARY_HREF
    )
    const hedgerowsItem = items.find((item) => item.text === 'Hedgerows')

    expect(hedgerowsItem.children).toEqual([
      { text: 'Baseline', href: HEDGEROWS_BASELINE_HREF }
    ])
  })

  test('marks the Hedgerows Post-intervention child as current', () => {
    const items = buildUnitTypeNavigation(
      {
        baseline: { hedgerows: [{}] },
        postIntervention: {
          hedgerows: [{}],
          ...tradingSummaryFigures('hedgerows')
        }
      },
      PROJECT_ID,
      HEDGEROWS_POST_INTERVENTION_HREF
    )
    const hedgerowsItem = items.find((item) => item.text === 'Hedgerows')

    expect(hedgerowsItem.href).toBe(HEDGEROWS_SUMMARY_HREF)
    expect(hedgerowsItem.children).toEqual([
      { text: 'Baseline', href: HEDGEROWS_BASELINE_HREF },
      { text: 'Post intervention', current: true },
      { text: 'Trading rules', href: HEDGEROWS_TRADING_SUMMARY_HREF }
    ])
  })

  test('omits the Hedgerows Baseline child when there are no baseline hedgerows', () => {
    const items = buildUnitTypeNavigation(
      { postIntervention: { hedgerows: [{}] } },
      PROJECT_ID,
      HEDGEROWS_POST_INTERVENTION_HREF
    )
    const hedgerowsItem = items.find((item) => item.text === 'Hedgerows')

    expect(hedgerowsItem.children).toEqual([
      { text: 'Post intervention', current: true },
      { text: 'Trading rules', href: HEDGEROWS_TRADING_SUMMARY_HREF }
    ])
  })

  test('keeps every unit type collapsed on the project summary page', () => {
    const items = buildUnitTypeNavigation(
      { baseline: { hedgerows: [{}], watercourses: [{}] } },
      PROJECT_ID,
      PROJECT_SUMMARY_HREF
    )

    expect(items).toEqual([
      { text: 'Summary', current: true },
      { text: 'Area habitats', href: AREA_SUMMARY_HREF },
      { text: 'Hedgerows', href: HEDGEROWS_SUMMARY_HREF },
      { text: 'Watercourses', href: WATERCOURSES_SUMMARY_HREF },
      {
        text: 'Project details',
        href: projectDetailsFrom(PROJECT_SUMMARY_HREF)
      }
    ])
  })

  test('links Flags between Summary and Area habitats when a habitat is flagged', () => {
    const items = buildUnitTypeNavigation(
      { baseline: { habitats: [{ orangeFlags: ['FLAG7'] }] } },
      PROJECT_ID,
      PROJECT_SUMMARY_HREF
    )
    expect(items.slice(0, 3)).toEqual([
      { text: 'Summary', current: true },
      { text: 'Flags', href: FLAGS_HREF },
      { text: 'Area habitats', href: AREA_SUMMARY_HREF }
    ])
  })

  test('links Flags for a flagged Created or Enhanced post-intervention habitat', () => {
    for (const retentionCategory of ['Created', 'Enhanced']) {
      const items = buildUnitTypeNavigation(
        {
          baseline: { habitats: [{ orangeFlags: [] }] },
          postIntervention: {
            habitats: [{ retentionCategory, orangeFlags: ['FLAG3'] }]
          }
        },
        PROJECT_ID,
        PROJECT_SUMMARY_HREF
      )
      expect(items[1]).toEqual({ text: 'Flags', href: FLAGS_HREF })
    }
  })

  test('omits Flags when no habitat is flagged', () => {
    for (const project of [
      {},
      { baseline: {} },
      { baseline: { habitats: [{ orangeFlags: [] }] } },
      { baseline: { habitats: [{ orangeFlags: ['UNKNOWN'] }] } },
      {
        baseline: { habitats: [{ orangeFlags: [] }] },
        postIntervention: {
          habitats: [{ retentionCategory: 'Retained', orangeFlags: ['FLAG1'] }]
        }
      }
    ]) {
      const items = buildUnitTypeNavigation(
        project,
        PROJECT_ID,
        PROJECT_SUMMARY_HREF
      )
      expect(items.map((item) => item.text)).not.toContain('Flags')
    }
  })

  test('omits Flags without a baseline, as the Flags page redirects away', () => {
    const items = buildUnitTypeNavigation(
      {
        postIntervention: {
          habitats: [{ retentionCategory: 'Created', orangeFlags: ['FLAG3'] }]
        }
      },
      PROJECT_ID,
      PROJECT_SUMMARY_HREF
    )
    expect(items.map((item) => item.text)).not.toContain('Flags')
  })

  test('omits Flags for a project whose flags were never worked out', () => {
    // Saved before flags existed: no habitat has `orangeFlags` yet. That is
    // no flag to display, so the link stays hidden, as the summary's Actions
    // row is; the Flags page still tells the user to upload the file again.
    const items = buildUnitTypeNavigation(
      { baseline: { habitats: [{}] }, postIntervention: { habitats: [{}] } },
      PROJECT_ID,
      PROJECT_SUMMARY_HREF
    )
    expect(items.map((item) => item.text)).not.toContain('Flags')
  })

  test('marks Flags current on its own page, after Summary', () => {
    const items = buildUnitTypeNavigation(
      { baseline: { habitats: [{ orangeFlags: ['FLAG7'] }] } },
      PROJECT_ID,
      FLAGS_HREF
    )
    expect(items[1]).toEqual({ text: 'Flags', current: true })
    expect(items.filter((item) => item.current)).toHaveLength(1)
  })

  test('keeps Flags, as the current item, on its own page when nothing is flagged', () => {
    const items = buildUnitTypeNavigation(
      { baseline: { habitats: [{ orangeFlags: [] }] } },
      PROJECT_ID,
      FLAGS_HREF
    )
    expect(items.map((item) => item.text)).toEqual([
      'Summary',
      'Flags',
      'Area habitats',
      'Project details'
    ])
    expect(items[1]).toEqual({ text: 'Flags', current: true })
  })

  // BMD-1247: Trading rules is linked only when the trading summary has a
  // habitat type to show. Which bands count is covered in
  // trading-summary-availability.test.js.
  describe('Trading rules after a post-intervention upload', () => {
    const tradingChild = (project, sectionText, currentHref) =>
      buildUnitTypeNavigation(project, PROJECT_ID, currentHref)
        .find((item) => item.text === sectionText)
        .children.find((child) => child.text === 'Trading rules')

    test.each([
      [
        'Area habitats',
        'areaHabitats',
        'habitats',
        AREA_SUMMARY_HREF,
        AREA_TRADING_SUMMARY_HREF
      ],
      [
        'Hedgerows',
        'hedgerows',
        'hedgerows',
        HEDGEROWS_SUMMARY_HREF,
        HEDGEROWS_TRADING_SUMMARY_HREF
      ],
      [
        'Watercourses',
        'watercourses',
        'watercourses',
        WATERCOURSES_SUMMARY_HREF,
        WATERCOURSES_TRADING_SUMMARY_HREF
      ]
    ])(
      '%s: links Trading rules only when the trading summary has a habitat type to show',
      (section, unitType, habitatKey, summaryHref, tradingHref) => {
        const project = (figures) => ({
          baseline: { [habitatKey]: [{}] },
          postIntervention: { [habitatKey]: [{}], ...figures }
        })

        expect(
          tradingChild(
            project(tradingSummaryFigures(unitType)),
            section,
            summaryHref
          )
        ).toEqual({ text: 'Trading rules', href: tradingHref })
        // High is outside every unit type's trading rules.
        expect(
          tradingChild(
            project(tradingSummaryFigures(unitType, 'High')),
            section,
            summaryHref
          )
        ).toBeUndefined()
        expect(
          tradingChild(
            project({ tradingRules: { [unitType]: {} } }),
            section,
            summaryHref
          )
        ).toBeUndefined()
      }
    )
  })
})
