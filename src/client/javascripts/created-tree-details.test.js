// @vitest-environment happy-dom
// BMD-1211: a Created or Enhanced individual tree's broad habitat is fixed as
// Individual trees on its post-intervention details page, whatever the user
// does with its habitat type.
import { initCreatedAreaDetails } from './created-area-details.js'
import { buildCreatedAreaEditViewModel } from '../../server/post-intervention-habitat-details/created-area-edit.js'
import { enhancedTreeReference } from '../../server/post-intervention-habitat-details/tree-edit-kinds.js'
import {
  createdTree,
  enhancedTree,
  treeCreationReference,
  treeEnhancementReference
} from '../../server/post-intervention-habitat-details/created-tree-test-fixtures.js'
import { renderTemplateIntoDocument } from '../../server/test-helpers/render-template.js'

const INDIVIDUAL_TREES = 'Individual trees'
const ctx = {
  projectId: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
  projectName: 'Test project'
}

beforeAll(() => {
  window.happyDOM.settings.enableJavaScriptEvaluation = false
  window.happyDOM.settings.disableCSSFileLoading = true
  window.happyDOM.settings.handleDisabledFileLoadingAsSuccess = true
})

const element = (id) => document.getElementById(id)
const text = (id) => element(id).textContent.trim()
const optionValues = (id) =>
  [...document.querySelectorAll(`#${id} option`)].map((option) => option.value)

function change(id, selected) {
  element(id).value = selected
  element(id).dispatchEvent(new Event('change'))
}

function render(feature, reference) {
  renderTemplateIntoDocument(
    'habitat-details/pi-habitat-details-created-edit.njk',
    {
      ...buildCreatedAreaEditViewModel(feature, reference, ctx),
      crumb: 'test-token'
    }
  )
  initCreatedAreaDetails()
}

/** The broad habitat is shown as a fixed value and sent, never chosen. */
function expectBroadHabitatFixed() {
  expect(text('broadHabitatDisplay')).toBe(INDIVIDUAL_TREES)
  expect(element('broadHabitat').tagName).toBe('INPUT')
  expect(element('broadHabitat').type).toBe('hidden')
  expect(element('broadHabitat').value).toBe(INDIVIDUAL_TREES)
  expect(document.querySelector('select#broadHabitat')).toBeNull()
}

const CASES = [
  {
    label: 'Created',
    feature: createdTree,
    reference: { ...treeCreationReference, featureType: 'tree' },
    habitatTypes: ['Rural tree', 'Urban tree'],
    other: 'Rural tree'
  },
  {
    label: 'Enhanced',
    feature: enhancedTree,
    reference: {
      ...enhancedTreeReference(treeEnhancementReference, enhancedTree),
      featureType: 'enhancedTree'
    },
    habitatTypes: ['Urban tree'],
    other: 'Urban tree'
  }
]

describe.each(CASES)(
  '$label tree details (BMD-1211)',
  ({ feature, reference, habitatTypes, other }) => {
    beforeEach(() => render(feature, reference))

    test('shows the broad habitat as a fixed value, and only tree habitat types (AC1)', () => {
      expectBroadHabitatFixed()
      expect(element('habitatType').value).toBe(feature.proposed.type)
      expect(optionValues('habitatType')).toEqual(habitatTypes)
    })

    test('keeps the broad habitat fixed when a habitat type is chosen (AC3 A)', () => {
      change('habitatType', other)

      expectBroadHabitatFixed()
      expect(text('distinctivenessDisplay')).toBe('Medium (4)')
    })

    test('keeps the broad habitat fixed, and the tree habitat types on offer, when the habitat type is cleared (AC3 B)', () => {
      change('habitatType', '')

      expectBroadHabitatFixed()
      expect(text('distinctivenessDisplay')).toBe('')
      expect(optionValues('habitatType')).toEqual(
        expect.arrayContaining(habitatTypes)
      )

      change('habitatType', other)

      expect(element('habitatType').value).toBe(other)
      expect(text('distinctivenessDisplay')).toBe('Medium (4)')
    })
  }
)

describe('Incomplete Created tree details (BMD-1211 AC2)', () => {
  test('shows the broad habitat fixed, and the habitat type default with every tree habitat type to choose from', () => {
    render(
      {
        ...createdTree,
        status: 'Incomplete',
        proposed: { ...createdTree.proposed, type: null, condition: null }
      },
      { ...treeCreationReference, featureType: 'tree' }
    )

    expectBroadHabitatFixed()
    expect(element('habitatType').value).toBe('')
    expect(optionValues('habitatType')).toEqual([
      '',
      'Rural tree',
      'Urban tree'
    ])
  })
})
