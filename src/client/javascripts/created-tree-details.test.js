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

const createdReference = { ...treeCreationReference, featureType: 'tree' }

describe.each([
  {
    label: 'Created',
    feature: createdTree,
    reference: createdReference,
    habitatTypes: ['Rural tree', 'Urban tree']
  },
  {
    label: 'Enhanced',
    feature: enhancedTree,
    reference: {
      ...enhancedTreeReference(treeEnhancementReference, enhancedTree),
      featureType: 'enhancedTree'
    },
    // An Enhanced tree keeps its baseline tree's setting (BMD-1045, BMD-1172),
    // so its own is the only habitat type it can have.
    habitatTypes: ['Urban tree']
  }
])(
  '$label tree details (BMD-1211 AC1)',
  ({ feature, reference, habitatTypes }) => {
    beforeEach(() => render(feature, reference))

    // A tree with a habitat type has no default option for it (BMD-1172): a
    // tree is always an Urban tree or a Rural tree. So a complete tree's
    // habitat type can be changed, but not cleared.
    test('shows the broad habitat as a fixed value, and only tree habitat types, with no default option', () => {
      expectBroadHabitatFixed()
      expect(element('habitatType').value).toBe(feature.proposed.type)
      expect(optionValues('habitatType')).toEqual(habitatTypes)
    })
  }
)

describe('Created tree details: choosing another habitat type (BMD-1211 AC3 A)', () => {
  test('keeps the broad habitat fixed, and works out the new habitat type’s values', () => {
    render(createdTree, createdReference)
    const other = 'Rural tree'
    expect(createdTree.proposed.type).not.toBe(other)

    change('habitatType', other)

    expectBroadHabitatFixed()
    expect(element('habitatType').value).toBe(other)
    expect(optionValues('habitatType')).toEqual(['Rural tree', 'Urban tree'])
    expect(text('distinctivenessDisplay')).toBe('Medium (4)')
  })
})

describe('Incomplete Created tree details (BMD-1211 AC2, AC3 B)', () => {
  const TREE_OPTIONS = ['', 'Rural tree', 'Urban tree']

  beforeEach(() =>
    render(
      {
        ...createdTree,
        status: 'Incomplete',
        proposed: { ...createdTree.proposed, type: null, condition: null }
      },
      createdReference
    )
  )

  test('shows the broad habitat fixed, and the habitat type default with every tree habitat type to choose from (AC2)', () => {
    expectBroadHabitatFixed()
    expect(element('habitatType').value).toBe('')
    expect(optionValues('habitatType')).toEqual(TREE_OPTIONS)
  })

  test('keeps the broad habitat fixed, and every tree habitat type on offer, when the default option is chosen again (AC3 B)', () => {
    change('habitatType', 'Rural tree')
    expect(text('distinctivenessDisplay')).toBe('Medium (4)')

    change('habitatType', '')

    expectBroadHabitatFixed()
    expect(element('habitatType').value).toBe('')
    expect(optionValues('habitatType')).toEqual(TREE_OPTIONS)
    expect(text('distinctivenessDisplay')).toBe('')

    change('habitatType', 'Urban tree')

    expect(element('habitatType').value).toBe('Urban tree')
    expect(text('distinctivenessDisplay')).toBe('Medium (4)')
  })
})
