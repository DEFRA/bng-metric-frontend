// @vitest-environment jsdom
/* global Node */
import { initCreatedAreaDetails } from './created-area-details.js'
import {
  buildCreatedAreaEditViewModel,
  createdAreaValues,
  validateCreatedArea
} from '../../server/post-intervention-habitat-details/created-area-edit.js'
import {
  createdAreaFeature,
  creationReference,
  enhancedAreaFeature,
  enhancementReference
} from '../../server/post-intervention-habitat-details/created-area-test-fixtures.js'
import { renderTemplateIntoDocument } from '../../server/test-helpers/render-template.js'
import { runAxeChecks } from '../../server/test-helpers/axe-helper.js'

const ctx = {
  projectId: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
  projectName: 'Test project'
}
const value = (id) => document.getElementById(id).value
const text = (id) => document.getElementById(id).textContent
function change(id, selected) {
  document.getElementById(id).value = selected
  document.getElementById(id).dispatchEvent(new Event('change'))
}
function render(values = createdAreaValues(createdAreaFeature), errors = {}) {
  renderTemplateIntoDocument(
    'habitat-details/pi-habitat-details-created-edit.njk',
    {
      ...buildCreatedAreaEditViewModel(
        createdAreaFeature,
        creationReference,
        ctx,
        values,
        errors
      ),
      crumb: 'test-token'
    }
  )
  initCreatedAreaDetails()
}

describe('Created area editing', () => {
  beforeEach(() => render())

  test('prepopulates saved fields and zero timing; keeps units unchanged', () => {
    expect(value('ref')).toBe('P-1')
    expect(value('condition')).toBe('Good')
    expect(value('advanceYears')).toBe('0')
    expect(value('delayYears')).toBe('0')
    expect(
      document
        .getElementById('advanceYears')
        .classList.contains('govuk-select--error')
    ).toBe(false)
    expect(document.querySelectorAll('#advanceYears option')).toHaveLength(33)
    expect(document.querySelector('input[name=crumb]').value).toBe('test-token')
    expect(document.body.textContent).toContain('11.68')
    expect(document.querySelector('a.govuk-button').href).toContain(
      '/upload-file?'
    )
  })

  test.each([
    ['Low', 'Low'],
    ['High', 'High']
  ])(
    'submits the saved significance %s from an incomplete form',
    (strategicSignificance, expected) => {
      const feature = {
        ...structuredClone(createdAreaFeature),
        units: null,
        status: 'Incomplete',
        proposed: {
          ...createdAreaFeature.proposed,
          condition: null,
          advanceYears: null,
          strategicSignificanceCategory: null,
          strategicSignificanceScore: null,
          strategicSignificance
        }
      }
      renderTemplateIntoDocument(
        'habitat-details/pi-habitat-details-created-edit.njk',
        buildCreatedAreaEditViewModel(feature, creationReference, ctx)
      )
      initCreatedAreaDetails()
      const form = document.getElementById('strategicSignificance').form
      expect(value('strategicSignificance')).toBe(expected)
      expect(new FormData(form).get('strategicSignificance')).toBe(expected)
      expect(document.body.textContent).not.toContain('is not available')
      expect(
        document
          .querySelector('.app-units-delivered .govuk-summary-list__value')
          .textContent.trim()
      ).toBe('0.00')

      // Clearing is still an explicit user choice, not a fallback to the raw label.
      change('strategicSignificance', '')
      expect(new FormData(form).get('strategicSignificance')).toBe('')
    }
  )

  test('announces changed calculation labels politely without moving focus', () => {
    const status = document.getElementById('created-area-results-status')
    expect(status.getAttribute('aria-live')).toBe('polite')
    expect(status.getAttribute('aria-atomic')).toBe('true')
    expect(status.textContent).toBe('')
    document.getElementById('advanceYears').focus()
    change('advanceYears', '2')
    expect(status.textContent).toContain(
      'Final time to target condition (multiplier): 5 years'
    )
    expect(document.activeElement.id).toBe('advanceYears')
    change('condition', '')
    expect(status.textContent).toContain(
      'Final time to target condition (multiplier): Not available'
    )
  })

  test('preserves stored calculation formatting and announces only changed calculations', () => {
    const imported = {
      ...createdAreaFeature,
      baseline: { condition: 'Poor' },
      proposed: {
        ...createdAreaFeature.proposed,
        standardTimeToTargetCondition: '7',
        finalTimeToTargetCondition: 'Saved final time label',
        difficultyMultiplier: 0.5
      }
    }
    renderTemplateIntoDocument(
      'habitat-details/pi-habitat-details-created-edit.njk',
      {
        ...buildCreatedAreaEditViewModel(imported, creationReference, ctx),
        crumb: 'test-token'
      }
    )
    const initialStandard = text('standardTimeToTargetDisplay')
    const initialFinal = text('finalTimeToTargetDisplay')
    const initialDifficulty = text('appliedDifficultyMultiplierDisplay')
    expect(initialStandard).toContain('Poor')
    expect(initialFinal).toBe('Saved final time label')
    initCreatedAreaDetails()
    change('delayYears', '0')
    expect(text('standardTimeToTargetDisplay')).toBe(initialStandard)
    expect(text('finalTimeToTargetDisplay')).toBe(initialFinal)
    expect(text('appliedDifficultyMultiplierDisplay')).toBe(initialDifficulty)
    expect(text('created-area-results-status')).toBe('')

    change('delayYears', '2')
    expect(text('standardTimeToTargetDisplay')).toBe(initialStandard)
    expect(text('created-area-results-status')).toContain(
      'Final time to target condition'
    )
    expect(text('created-area-results-status')).not.toContain(
      'Standard time to target condition:'
    )
    change('condition', 'Poor')
    expect(text('standardTimeToTargetDisplay')).toBe('Poor to Poor - 1 years')
    expect(text('created-area-results-status')).toContain(
      'Standard time to target condition: Poor'
    )
    change('condition', 'Good')
    expect(text('standardTimeToTargetDisplay')).toBe(initialStandard)
    change('delayYears', '0')
    expect(text('finalTimeToTargetDisplay')).toBe(initialFinal)
  })

  test('renders the matching baseline link, and goes back to the row on the list', () => {
    const returnUrl = `/projects/${ctx.projectId}/area-post-intervention`
    const rowHref = `${returnUrl}#habitat-row-${createdAreaFeature.featureId}`
    renderTemplateIntoDocument(
      'habitat-details/pi-habitat-details-created-edit.njk',
      {
        ...buildCreatedAreaEditViewModel(
          createdAreaFeature,
          creationReference,
          { ...ctx, baselineFeatureId: 'baseline-1', returnUrl }
        ),
        crumb: 'test-token'
      }
    )
    const baseline = [...document.querySelectorAll('a')].find(
      (a) => a.textContent === 'View baseline details'
    )
    expect(baseline.getAttribute('href')).toContain('featureId=baseline-1')
    expect(document.querySelector('input[name=returnUrl]').value).toBe(
      returnUrl
    )
    expect(
      document.querySelector('.govuk-back-link').getAttribute('href')
    ).toBe(rowHref)
  })

  // PO ruling (BMD-1046 testing): a stored choice its list does not offer is
  // not shown or kept; its dropdown shows the default option.
  test('shows an unavailable condition and fractional timing as their default options, without an imported-value hint', () => {
    const imported = {
      ...createdAreaFeature,
      proposed: {
        ...createdAreaFeature.proposed,
        condition: 'Fairly Poor',
        advanceYears: 2.5
      }
    }
    renderTemplateIntoDocument(
      'habitat-details/pi-habitat-details-created-edit.njk',
      {
        ...buildCreatedAreaEditViewModel(imported, creationReference, ctx),
        crumb: 'test-token'
      }
    )
    expect(value('condition')).toBe('')
    expect(value('advanceYears')).toBe('')
    expect(document.getElementById('condition-hint')).toBeNull()
    expect(document.getElementById('advanceYears-hint')).toBeNull()
    expect(document.body.textContent).not.toContain('imported value')
    expect(document.body.textContent).not.toContain('Fairly Poor')
    expect(
      [...document.querySelectorAll('option')].map((o) => o.value)
    ).not.toContain('unchanged')
  })

  test('retains 30+ selections while reading numeric stored years', () => {
    const feature = {
      ...createdAreaFeature,
      proposed: {
        ...createdAreaFeature.proposed,
        advanceYears: 30,
        advanceYearsIs30Plus: true
      }
    }
    expect(createdAreaValues(feature).advanceYears).toBe('30+')
    feature.proposed.advanceYearsIs30Plus = false
    expect(createdAreaValues(feature).advanceYears).toBe('30')
  })

  test.each(['Low', 'High'])(
    'keeps valid imported %s significance when incomplete units have no derived category',
    (strategicSignificance) => {
      const imported = {
        ...createdAreaFeature,
        units: null,
        status: 'Incomplete',
        proposed: {
          ...createdAreaFeature.proposed,
          advanceYears: null,
          strategicSignificance,
          strategicSignificanceCategory: null,
          strategicSignificanceScore: null
        }
      }
      renderTemplateIntoDocument(
        'habitat-details/pi-habitat-details-created-edit.njk',
        {
          ...buildCreatedAreaEditViewModel(imported, creationReference, ctx),
          crumb: 'test-token'
        }
      )
      expect(value('strategicSignificance')).toBe(strategicSignificance)
      expect(text('strategicSignificance-hint')).not.toContain('will clear')
    }
  )

  test('broad change resets type and condition but preserves independent choices', () => {
    change('broadHabitat', 'Urban')
    expect(value('habitatType')).toBe('')
    expect(value('condition')).toBe('')
    expect(value('strategicSignificance')).toBe('Low')
    expect(value('delayYears')).toBe('0')
    expect(text('distinctivenessDisplay')).toBe('')
    change('habitatType', 'Developed land; sealed surface')
    expect(text('distinctivenessDisplay')).toBe('Very low (0)')
    expect(text('standardDifficultyDisplay')).toBe('Low')
    expect(text('appliedDifficultyMultiplierDisplay')).toBe('')
    expect(text('standardTimeToTargetDisplay')).toBe('')
    change('condition', 'N/A - Other')
    expect(text('finalTimeToTargetDisplay')).toBe('0 years (1.000)')
    expect(text('appliedDifficultyMultiplierDisplay')).toBe('Low (×1)')
    change('broadHabitat', '')
    expect(document.querySelectorAll('#habitatType option')).toHaveLength(1)
    expect(document.querySelectorAll('#condition option')).toHaveLength(1)
    expect(document.body.textContent).toContain('11.68')
  })

  test('condition clearing retains type-derived fields and blanks time fields', () => {
    change('condition', '')
    expect(text('distinctivenessDisplay')).toBe('Low (2)')
    expect(text('standardTimeToTargetDisplay')).toBe('')
    expect(text('finalTimeToTargetDisplay')).toBe('')
    change('habitatType', '')
    expect(text('standardDifficultyDisplay')).toBe('')
    expect(text('appliedDifficultyMultiplierDisplay')).toBe('')
  })

  test('timing allows zero, blanks incomplete/conflicting inputs, and floors at zero', () => {
    change('advanceYears', '2')
    expect(text('finalTimeToTargetDisplay')).toBe('5 years (0.837)')
    change('delayYears', '2')
    expect(value('advanceYears')).toBe('2')
    expect(text('finalTimeToTargetDisplay')).toBe('')
    change('advanceYears', '0')
    expect(text('finalTimeToTargetDisplay')).toBe('9 years (0.726)')
    change('delayYears', '')
    expect(text('finalTimeToTargetDisplay')).toBe('')
    change('delayYears', '0')
    change('advanceYears', '30+')
    expect(text('finalTimeToTargetDisplay')).toBe('0 years (1.000)')
  })

  test('incomplete fields show null options and derived rows stay present', () => {
    render({
      ref: '',
      broadHabitat: '',
      habitatType: '',
      condition: '',
      strategicSignificance: '',
      advanceYears: '',
      delayYears: ''
    })
    for (const id of [
      'broadHabitat',
      'habitatType',
      'condition',
      'advanceYears',
      'delayYears'
    ]) {
      expect(value(id)).toBe('')
    }
    expect(document.getElementById('finalTimeToTargetDisplay')).not.toBeNull()
    expect(document.querySelector('button[type=submit]').textContent).toContain(
      'Save'
    )
  })

  test('error summary links and inline errors retain input, with one entry per rule', async () => {
    const values = {
      ...createdAreaValues(createdAreaFeature),
      ref: ' ',
      advanceYears: '2',
      delayYears: '3'
    }
    render(values, validateCreatedArea(values, creationReference))
    expect(
      document.querySelectorAll('.govuk-error-summary__list a')
    ).toHaveLength(2)
    expect(document.querySelectorAll('.govuk-error-message')).toHaveLength(2)
    expect(
      document.querySelector('.govuk-error-summary__title').textContent.trim()
    ).toBe('There is a problem')
    expect(
      [...document.querySelectorAll('.govuk-error-summary__list a')].map(
        (link) => ({
          text: link.textContent.trim(),
          href: link.getAttribute('href')
        })
      )
    ).toEqual([
      { text: 'You have entered an invalid habitat reference.', href: '#ref' },
      {
        text: 'A habitat cannot be created both in advance and with a delay.',
        href: '#advanceYears'
      }
    ])
    expect(document.getElementById('ref-error').textContent).toContain(
      'Enter a valid habitat reference.'
    )
    expect(document.getElementById('timing-error').textContent).toContain(
      'Either the advance or delay field must be set at zero.'
    )
    for (const id of ['advanceYears', 'delayYears']) {
      expect(
        document.getElementById(id).classList.contains('govuk-select--error')
      ).toBe(true)
      expect(document.getElementById(id).getAttribute('aria-describedby')).toBe(
        'timing-error'
      )
    }
    expect(value('advanceYears')).toBe('2')
    expect(value('delayYears')).toBe('3')
    await runAxeChecks(document.documentElement)
  })

  test('shows a choice error against its select, linked from the summary', async () => {
    const values = {
      ...createdAreaValues(createdAreaFeature),
      habitatType: 'Not a habitat type',
      condition: ''
    }
    render(values, validateCreatedArea(values, creationReference))
    const message = 'Choose a habitat type for the selected broad habitat'
    expect(
      [...document.querySelectorAll('.govuk-error-summary__list a')].map(
        (link) => ({
          text: link.textContent.trim(),
          href: link.getAttribute('href')
        })
      )
    ).toEqual([{ text: message, href: '#habitatType' }])
    const error = document.getElementById('habitatType-error')
    expect(error.textContent).toContain(message)
    expect(
      document
        .getElementById('habitatType')
        .getAttribute('aria-describedby')
        .split(/\s+/)
    ).toContain('habitatType-error')
    await runAxeChecks(document.documentElement)
  })

  test('associates a timing select with its shared error', async () => {
    const imported = {
      ...createdAreaFeature,
      proposed: { ...createdAreaFeature.proposed, advanceYears: 2.5 }
    }
    const error = {
      summary: 'A habitat cannot be created both in advance and with a delay.',
      inline: 'Either the advance or delay field must be set at zero.'
    }
    renderTemplateIntoDocument(
      'habitat-details/pi-habitat-details-created-edit.njk',
      {
        ...buildCreatedAreaEditViewModel(
          imported,
          creationReference,
          ctx,
          null,
          {
            advanceYears: error,
            delayYears: error
          }
        ),
        crumb: 'test-token'
      }
    )
    const descriptions = document
      .getElementById('advanceYears')
      .getAttribute('aria-describedby')
      .split(/\s+/)
    expect(descriptions).toContain('timing-error')
    for (const id of descriptions) {
      expect(document.getElementById(id)).not.toBeNull()
    }
    await runAxeChecks(document.documentElement)
  })

  test('complete page meets accessibility checks', async () => {
    await runAxeChecks(document.documentElement)
  })

  test('matches the shared design labels, hint and timing group within Created-area scope', () => {
    expect(document.querySelector('label[for="ref"]').textContent.trim()).toBe(
      'Habitat reference'
    )
    expect(
      document
        .querySelector('label[for="strategicSignificance"]')
        .textContent.trim()
    ).toBe('Strategic significance (multiplier)')
    expect(
      document.getElementById('strategicSignificance-hint').textContent
    ).toContain('Local Nature Recovery Strategy (LNRS).')
    const timing = document.querySelector('fieldset')
    expect(timing.querySelector('legend').textContent.trim()).toBe(
      'Advance or delay?'
    )
    expect(timing.querySelectorAll('select')).toHaveLength(2)
    expect(
      document
        .querySelector('a.govuk-button')
        .classList.contains('govuk-button--secondary')
    ).toBe(false)
    // BMD-1153: the supporting information box sits below the units, above
    // Save, and has no character count.
    const comment = document.querySelector('textarea#comment')
    expect(
      document.querySelector('label[for="comment"]').textContent.trim()
    ).toBe('Supporting information')
    expect(
      document
        .querySelector('.app-pi-edit-units')
        .compareDocumentPosition(comment) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(
      comment.compareDocumentPosition(
        document.querySelector('.govuk-button-group')
      ) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(document.querySelector('.govuk-character-count')).toBeNull()
    expect(text('interventionDisplay')).toBe('Created')
  })
})

// BMD-1045, under the PO ruling (BMD-1046 testing): an Enhanced area whose
// stored proposal its baseline's valid enhancements no longer list shows its
// choices as the default options, and offers only the listed choices.
describe('Enhanced area editing with a stored proposal the list no longer offers', () => {
  const unlisted = {
    ...enhancedAreaFeature,
    proposed: {
      ...enhancedAreaFeature.proposed,
      broadType: 'Urban',
      type: 'Artificial unvegetated, unsealed surface',
      condition: 'N/A - Other'
    }
  }
  const optionValues = (id) =>
    [...document.querySelectorAll(`#${id} option`)].map(
      (option) => option.value
    )

  beforeEach(() => {
    renderTemplateIntoDocument(
      'habitat-details/pi-habitat-details-created-edit.njk',
      {
        ...buildCreatedAreaEditViewModel(
          unlisted,
          { ...enhancementReference, featureType: 'enhancedHabitat' },
          ctx
        ),
        crumb: 'test-token'
      }
    )
    initCreatedAreaDetails()
  })

  test('shows the default options, with no kept choice', () => {
    expect(value('broadHabitat')).toBe('')
    expect(value('habitatType')).toBe('')
    expect(value('condition')).toBe('')
    expect(optionValues('condition')).toEqual([''])
    expect(document.body.textContent).not.toContain('imported value')
    for (const id of ['broadHabitat', 'habitatType', 'condition']) {
      expect(optionValues(id)).not.toContain('unchanged')
    }
  })

  test('offers only the listed habitat types and conditions as the choices change', () => {
    change('broadHabitat', 'Grassland')
    expect(optionValues('habitatType')).toEqual([
      '',
      ...enhancementReference.habitatTypes
        .filter((t) => t.broad === 'Grassland')
        .map((t) => t.name)
    ])
    const [type] = enhancementReference.habitatTypes.filter(
      (t) => t.broad === 'Grassland'
    )
    change('habitatType', type.name)
    expect(optionValues('condition')).toEqual([
      '',
      ...type.conditions.map((c) => c.condition)
    ])
  })
})

describe('the difficulty of a habitat created in advance', () => {
  // Hazel scrub is Medium to create. Created 5 years in advance it reaches
  // Poor, so the metric prices it on its Enhancement band, Low.
  const hazelScrub = {
    broad: 'Heathland and shrub',
    name: 'Hazel scrub',
    distinctiveness: 'Medium',
    distinctivenessScore: 4,
    difficulty: 'Medium',
    difficultyMultiplier: 0.67,
    conditions: [
      {
        condition: 'Moderate',
        score: 2,
        years: 10,
        difficultySteps: [
          {
            fromAdvanceYears: 0,
            difficulty: 'Medium',
            difficultyMultiplier: 0.67
          },
          { fromAdvanceYears: 5, difficulty: 'Low', difficultyMultiplier: 1 }
        ]
      }
    ]
  }
  const reference = {
    ...creationReference,
    habitatTypes: [...creationReference.habitatTypes, hazelScrub],
    timeMultipliers: { ...creationReference.timeMultipliers, 10: 0.7006 }
  }
  const feature = {
    ...createdAreaFeature,
    proposed: {
      ...createdAreaFeature.proposed,
      broadType: 'Heathland and shrub',
      type: 'Hazel scrub',
      condition: 'Moderate',
      advanceYears: 5,
      difficulty: 'Low',
      difficultyMultiplier: 1,
      standardDifficulty: 'Medium'
    }
  }

  beforeEach(() => {
    renderTemplateIntoDocument(
      'habitat-details/pi-habitat-details-created-edit.njk',
      {
        ...buildCreatedAreaEditViewModel(feature, reference, ctx),
        crumb: 'test-token'
      }
    )
    initCreatedAreaDetails()
  })

  test('shows the standard difficulty and the applied one on load', () => {
    expect(text('standardDifficultyDisplay')).toBe('Medium')
    expect(text('appliedDifficultyMultiplierDisplay')).toBe('Low (×1)')
  })

  test('works out the applied difficulty again as the advance changes', () => {
    change('advanceYears', '4')
    expect(text('standardDifficultyDisplay')).toBe('Medium')
    expect(text('appliedDifficultyMultiplierDisplay')).toBe('Medium (×0.67)')
    expect(text('created-area-results-status')).toContain(
      'Applied difficulty multiplier: Medium (×0.67).'
    )
    change('advanceYears', '30+')
    expect(text('appliedDifficultyMultiplierDisplay')).toBe('Low (×1)')
  })

  test('shows the band no advance changes when the habitat is delayed', () => {
    change('advanceYears', '0')
    change('delayYears', '3')
    expect(text('standardDifficultyDisplay')).toBe('Medium')
    expect(text('appliedDifficultyMultiplierDisplay')).toBe('Medium (×0.67)')
  })

  test('shows no applied difficulty for an advance and a delay together', () => {
    change('delayYears', '3')
    expect(text('appliedDifficultyMultiplierDisplay')).toBe('')
  })
})
