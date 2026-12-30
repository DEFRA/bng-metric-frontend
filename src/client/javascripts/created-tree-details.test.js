// @vitest-environment jsdom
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
    // An Enhanced tree may switch between Urban tree and Rural tree
    // (BMD-1243).
    habitatTypes: ['Rural tree', 'Urban tree']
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

    test('shows the applied difficulty for the chosen timing', () => {
      expect(text('standardDifficultyDisplay')).toBe('Low')
      expect(text('appliedDifficultyMultiplierDisplay')).toBe('Low (×1)')
      change('advanceYears', '5')
      expect(text('appliedDifficultyMultiplierDisplay')).toBe('Low (×1)')
      change('delayYears', '2')
      expect(text('appliedDifficultyMultiplierDisplay')).toBe('')
      expect(text('standardDifficultyDisplay')).toBe('Low')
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

describe('Enhanced tree details: switching between Urban tree and Rural tree (BMD-1243 AC2)', () => {
  const reference = {
    ...enhancedTreeReference(treeEnhancementReference, enhancedTree),
    featureType: 'enhancedTree'
  }

  test('resets the target condition, offering only those better than the baseline tree’s, and leaves the other choices and the units delivered alone', () => {
    render(enhancedTree, reference)
    const unchanged = ['strategicSignificance', 'advanceYears', 'delayYears']
    const before = Object.fromEntries(
      unchanged.map((id) => [id, element(id).value])
    )
    const units = () =>
      document
        .querySelector('.app-units-delivered .govuk-summary-list__value')
        .textContent.trim()
    const unitsBefore = units()
    expect(unitsBefore).not.toBe('')
    expect(enhancedTree.proposed.type).toBe('Urban tree')

    change('habitatType', 'Rural tree')

    expectBroadHabitatFixed()
    expect(element('habitatType').value).toBe('Rural tree')
    expect(element('condition').value).toBe('')
    expect(optionValues('condition')).toEqual(['', 'Good', 'Fairly Good'])
    expect(
      Object.fromEntries(unchanged.map((id) => [id, element(id).value]))
    ).toEqual(before)
    expect(text('treeSizeDisplay')).toBe('Medium (0.0163)')
    // Habitat units delivered is recalculated only on Save.
    expect(units()).toBe(unitsBefore)
  })
})
