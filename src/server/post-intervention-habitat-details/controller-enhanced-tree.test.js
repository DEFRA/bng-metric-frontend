import Boom from '@hapi/boom'
import { wreck } from '../common/helpers/wreck-client.js'
import { createServer } from '../server.js'
import { primeCrumb } from '../common/test-helpers/csrf.js'
import {
  createMockH,
  featureId,
  isProjectUrl,
  projectId,
  projectPayload,
  viewBaselineHref
} from './controller-test-helpers.js'
import {
  createdAreaValues,
  enhancedTreeReference,
  _resetCreatedAreaReferenceCache
} from './created-area-edit.js'
import { getController, postController } from './controller.js'
import {
  enhancedTree,
  treeEnhancementReference
} from './created-tree-test-fixtures.js'

vi.mock('../common/helpers/wreck-client.js', () => ({
  wreck: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn()
  }
}))

// An Enhanced individual tree is edited on the Created edit page. It keeps its
// baseline tree's size, may switch between Urban tree and Rural tree
// (BMD-1243), and is offered only the target conditions better than its
// baseline one.

function mockTree(feature = enhancedTree, project = projectPayload) {
  vi.mocked(wreck.get).mockImplementation((url) => {
    if (url.endsWith('/reference/tree-enhancement')) {
      return Promise.resolve({
        res: { statusCode: 200 },
        payload: treeEnhancementReference
      })
    }
    if (url.includes(`/post-intervention/features/${featureId}`)) {
      return Promise.resolve({
        payload: { type: 'tree', feature: structuredClone(feature) }
      })
    }
    if (isProjectUrl(url)) {
      return Promise.resolve(project)
    }
    throw new Error(`Unexpected URL ${url}`)
  })
}

const values = createdAreaValues(enhancedTree)
const request = (overrides = {}) => ({
  payload: { projectId, featureId, ...values, ...overrides }
})

const itemValues = (field) =>
  field.items.map((item) => item.value).filter(Boolean)

beforeEach(() => {
  _resetCreatedAreaReferenceCache()
  mockTree()
  vi.mocked(wreck.put).mockResolvedValue({
    res: { statusCode: 200 },
    payload: {}
  })
})

describe('enhancedTreeReference', () => {
  test('offers both Urban tree and Rural tree, each with the targets its baseline condition allows (BMD-1243 AC1)', () => {
    const reference = enhancedTreeReference(
      treeEnhancementReference,
      enhancedTree
    )

    expect(reference.habitatTypes.map((t) => t.name)).toEqual([
      'Rural tree',
      'Urban tree'
    ])
    for (const type of reference.habitatTypes) {
      expect(type.conditions).toEqual(
        treeEnhancementReference.habitatTypes[0].enhancements.Moderate
      )
    }
  })

  test('gives the same choices when narrowed again', () => {
    const once = enhancedTreeReference(treeEnhancementReference, enhancedTree)

    expect(enhancedTreeReference(once, enhancedTree)).toEqual(once)
  })

  test('reads the baseline condition', () => {
    const reference = enhancedTreeReference(treeEnhancementReference, {
      ...enhancedTree,
      baseline: { ...enhancedTree.baseline, condition: 'Moderate' }
    })

    expect(reference.habitatTypes[0].conditions).toEqual(
      treeEnhancementReference.habitatTypes[0].enhancements.Moderate
    )
  })

  test('offers both settings for a tree whose file left its proposed one blank', () => {
    const reference = enhancedTreeReference(treeEnhancementReference, {
      ...enhancedTree,
      proposed: { ...enhancedTree.proposed, type: null }
    })

    expect(reference.habitatTypes.map((t) => t.name)).toEqual([
      'Rural tree',
      'Urban tree'
    ])
  })

  test.each([
    ['a blank', undefined],
    ['an "N/A"', 'N/A - Other']
  ])(
    'keeps the stored target condition as the only choice for a tree with %s baseline condition',
    (_label, condition) => {
      const reference = enhancedTreeReference(treeEnhancementReference, {
        ...enhancedTree,
        baseline: { ...enhancedTree.baseline, condition },
        proposed: { ...enhancedTree.proposed, conditionScore: 3 }
      })

      expect(reference.habitatTypes[0].conditions).toEqual([
        { condition: 'Good', score: 3 }
      ])
    }
  )

  test('offers no target condition for a tree already in Good condition', () => {
    const reference = enhancedTreeReference(treeEnhancementReference, {
      ...enhancedTree,
      baseline: { ...enhancedTree.baseline, condition: 'Good' }
    })

    expect(reference.habitatTypes[0].conditions).toEqual([])
  })
})

describe('Enhanced tree controller', () => {
  test('loads the edit page with the tree’s saved selections, its broad habitat fixed and both settings offered (BMD-1243 AC1)', async () => {
    const h = createMockH()
    await getController.handler({ query: { projectId, featureId } }, h)

    expect(h.view).toHaveBeenCalledWith(
      'habitat-details/pi-habitat-details-created-edit',
      expect.objectContaining({
        fixedBroadHabitat: 'Individual trees',
        showTreeRows: true,
        treeSizeDisplay: 'Medium (0.0163)',
        values: expect.objectContaining({
          broadHabitat: 'Individual trees',
          habitatType: 'Urban tree',
          condition: 'Good'
        }),
        standardDifficultyDisplay: 'Low',
        appliedDifficultyMultiplierDisplay: 'Low (×1)',
        cancelHref: `/projects/${projectId}/area-post-intervention`
      })
    )
    const vm = h.view.mock.calls[0][1]
    expect(itemValues(vm.fields.habitatType)).toEqual([
      'Rural tree',
      'Urban tree'
    ])
    expect(itemValues(vm.fields.condition)).toEqual(['Good', 'Fairly Good'])
  })

  test('shows the enhancement time to target from the baseline condition', async () => {
    const h = createMockH()
    await getController.handler({ query: { projectId, featureId } }, h)

    const vm = h.view.mock.calls[0][1]
    expect(vm.standardTimeToTargetDisplay).toBe('Moderate to Good - 16 years')
    expect(vm.fields.advanceYears.label).toBe(
      'Habitat enhanced in advance (years)'
    )
    expect(vm.fields.delayYears.label).toBe(
      'Delay in starting habitat enhancement (years)'
    )
  })

  // Its "View baseline details" opens the baseline tree that shares its ref,
  // on the page and whenever a refused save shows it again.
  describe('the baseline tree link', () => {
    const baselineTreeId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
    const baselineTreeHref = viewBaselineHref(baselineTreeId)
    const projectWithBaselineTree = {
      payload: {
        project: {
          name: 'Test Project',
          baseline: {
            trees: [{ featureId: baselineTreeId, ref: enhancedTree.ref }]
          }
        }
      }
    }
    // The toolkit a refused save sets the status on.
    const refusalH = () => {
      const h = createMockH()
      h.code = vi.fn().mockReturnThis()
      return h
    }

    beforeEach(() =>
      mockTree(
        { ...enhancedTree, parentFeatureId: baselineTreeId },
        projectWithBaselineTree
      )
    )

    test('is shown on the page', async () => {
      const h = createMockH()
      await getController.handler({ query: { projectId, featureId } }, h)

      expect(h.view.mock.calls[0][1].viewBaselineHref).toBe(baselineTreeHref)
    })

    test('is kept when a field error shows the page again', async () => {
      const h = createMockH()
      await postController.handler(request({ condition: 'Moderate' }), h)

      expect(wreck.put).not.toHaveBeenCalled()
      const vm = h.view.mock.calls[0][1]
      expect(vm.errors.condition).toBeDefined()
      expect(vm.viewBaselineHref).toBe(baselineTreeHref)
    })

    test('is kept when the backend refuses the enhancement', async () => {
      const refused = Boom.badData('not a valid enhancement')
      refused.data = {
        res: { statusCode: 422 },
        payload: {
          statusCode: 422,
          error: 'Unprocessable Entity',
          message:
            'The proposed habitat is not a valid enhancement of its baseline (rule tree-better-condition)',
          code: 'ENHANCEMENT_NOT_VALID',
          rule: 'tree-better-condition'
        }
      }
      vi.mocked(wreck.put).mockRejectedValue(refused)
      const h = refusalH()
      await postController.handler(request({ condition: 'Fairly Good' }), h)

      expect(wreck.put).toHaveBeenCalled()
      expect(h.code).toHaveBeenCalledWith(422)
      const vm = h.view.mock.calls[0][1]
      expect(vm.errors.condition).toBeDefined()
      expect(vm.viewBaselineHref).toBe(baselineTreeHref)
    })
  })

  test('saves the tree to the trees endpoint and redirects to the area list', async () => {
    const h = createMockH()
    await postController.handler(
      request({ condition: 'Fairly Good', strategicSignificance: 'High' }),
      h
    )

    expect(wreck.put).toHaveBeenCalledWith(
      expect.stringContaining(
        `/projects/${projectId}/post-intervention/trees/${featureId}`
      ),
      expect.objectContaining({
        payload: JSON.stringify({
          ref: 'T006',
          broadType: 'Individual trees',
          habitatType: 'Urban tree',
          condition: 'Fairly Good',
          strategicSignificance: 'High',
          advanceYears: '0',
          delayYears: '0'
        })
      })
    )
    expect(h.redirect).toHaveBeenCalledWith(
      `/projects/${projectId}/area-post-intervention`
    )
  })

  // BMD-1211 AC4: the broad habitat is not the user's to change, so one
  // posted in its place is ignored.
  test('saves the tree as Individual trees whatever broad habitat is posted', async () => {
    const h = createMockH()
    await postController.handler(
      request({ broadHabitat: 'Grassland', condition: 'Fairly Good' }),
      h
    )

    expect(JSON.parse(wreck.put.mock.calls[0][1].payload)).toMatchObject({
      broadType: 'Individual trees',
      habitatType: 'Urban tree'
    })
    expect(h.redirect).toHaveBeenCalled()
  })

  test.each([
    ['its baseline condition', 'Moderate'],
    ['a worse one', 'Poor']
  ])(
    'refuses %s as the target condition without saving',
    async (_label, condition) => {
      const h = createMockH()
      await postController.handler(request({ condition }), h)

      expect(wreck.put).not.toHaveBeenCalled()
      const vm = h.view.mock.calls[0][1]
      expect(vm.errors.condition.summary).toBe(
        "Choose a target condition better than the tree's baseline condition"
      )
    }
  )

  test('selects the baseline setting, and offers its target conditions, for a tree whose file left its proposed setting blank', async () => {
    const blankSetting = {
      ...enhancedTree,
      proposed: { ...enhancedTree.proposed, type: null }
    }
    mockTree(blankSetting)
    const h = createMockH()
    await getController.handler({ query: { projectId, featureId } }, h)

    const vm = h.view.mock.calls[0][1]
    expect(vm.values.habitatType).toBe('Urban tree')
    expect(vm.fields.habitatType.items).toEqual([
      expect.objectContaining({ value: 'Rural tree', selected: false }),
      expect.objectContaining({ value: 'Urban tree', selected: true })
    ])
    expect(itemValues(vm.fields.condition)).toEqual(['Good', 'Fairly Good'])
    expect(vm.fields.condition.hint).toBeNull()
  })

  test('saves a tree whose file left its proposed setting blank in its baseline setting, keeping its target condition', async () => {
    const blankSetting = {
      ...enhancedTree,
      proposed: { ...enhancedTree.proposed, type: null }
    }
    mockTree(blankSetting)
    const h = createMockH()
    await postController.handler(
      {
        payload: {
          projectId,
          featureId,
          ...createdAreaValues(blankSetting),
          habitatType: 'Urban tree'
        }
      },
      h
    )

    expect(JSON.parse(wreck.put.mock.calls[0][1].payload)).toMatchObject({
      habitatType: 'Urban tree',
      condition: 'Good'
    })
    expect(h.redirect).toHaveBeenCalled()
  })

  // The Metric cannot price an advance from a baseline condition it does not
  // score, so the edit page shows the band the tree was saved with, as the
  // view page does, whatever advance is chosen.
  test.each([
    [{ difficulty: 'Medium', difficultyMultiplier: 0.67 }, 'Medium (×0.67)'],
    [{}, '']
  ])(
    'shows the saved applied band of a tree whose baseline condition the Metric does not score (%o)',
    async (saved, display) => {
      mockTree({
        ...enhancedTree,
        baseline: { ...enhancedTree.baseline, condition: null },
        proposed: { ...enhancedTree.proposed, conditionScore: 3, ...saved }
      })
      const h = createMockH()
      await getController.handler({ query: { projectId, featureId } }, h)
      expect(h.view.mock.calls[0][1].appliedDifficultyMultiplierDisplay).toBe(
        display
      )

      await postController.handler(request({ ref: '', advanceYears: '5' }), h)
      expect(wreck.put).not.toHaveBeenCalled()
      expect(h.view.mock.calls[1][1].appliedDifficultyMultiplierDisplay).toBe(
        display
      )
    }
  )

  test('saves a new reference for a tree whose baseline condition the Metric does not score, keeping its target condition', async () => {
    const unscored = {
      ...enhancedTree,
      baseline: { ...enhancedTree.baseline, condition: null },
      proposed: { ...enhancedTree.proposed, conditionScore: 3 }
    }
    mockTree(unscored)
    const h = createMockH()
    await getController.handler({ query: { projectId, featureId } }, h)
    const vm = h.view.mock.calls[0][1]
    expect(itemValues(vm.fields.condition)).toEqual(['Good'])
    expect(vm.standardTimeToTargetDisplay).toBe('')

    await postController.handler(request({ ref: 'T006-renamed' }), h)

    expect(JSON.parse(wreck.put.mock.calls[0][1].payload)).toMatchObject({
      ref: 'T006-renamed',
      condition: 'Good'
    })
    expect(h.redirect).toHaveBeenCalled()
  })

  test('saves the tree switched to the other setting, keeping its other choices (BMD-1243 AC3)', async () => {
    const h = createMockH()
    await postController.handler(request({ habitatType: 'Rural tree' }), h)

    expect(JSON.parse(wreck.put.mock.calls[0][1].payload)).toMatchObject({
      broadType: 'Individual trees',
      habitatType: 'Rural tree',
      condition: values.condition,
      strategicSignificance: values.strategicSignificance
    })
    expect(h.redirect).toHaveBeenCalled()
  })

  test('refuses a habitat type that is not a tree without saving', async () => {
    const h = createMockH()
    await postController.handler(request({ habitatType: 'Mixed scrub' }), h)

    expect(wreck.put).not.toHaveBeenCalled()
    const vm = h.view.mock.calls[0][1]
    expect(vm.errors.habitatType.summary).toBe(
      'Choose Urban tree or Rural tree'
    )
    expect(vm.errors.habitatType.inline).toBe(
      "Choose 'urban' tree or 'rural' tree"
    )
  })

  // An Enhanced tree has the Created tree's supporting information box
  // (BMD-1190); controller-supporting-information.test.js covers its rules.
  test('has a supporting information box, filled from the saved comment', async () => {
    mockTree({ ...enhancedTree, comment: 'Imported note' })
    const h = createMockH()
    await getController.handler({ query: { projectId, featureId } }, h)

    const vm = h.view.mock.calls[0][1]
    expect(vm.showCommentRow).toBe(true)
    expect(vm.commentInput).toMatchObject({
      id: 'comment',
      value: 'Imported note'
    })
  })

  test('sends a posted comment with the rest of the edit', async () => {
    const h = createMockH()
    await postController.handler(
      request({ condition: 'Fairly Good', comment: '  A note  ' }),
      h
    )

    const [, options] = vi.mocked(wreck.put).mock.calls[0]
    expect(JSON.parse(options.payload)).toMatchObject({
      condition: 'Fairly Good',
      comment: 'A note'
    })
  })
})

// BMD-1129 AC6: an Enhanced tree is priced at its baseline tree's size, so
// its size class is shown, not edited, and never sent.
describe('Enhanced tree size class', () => {
  const templateProject = {
    payload: {
      project: {
        name: 'Test Project',
        postIntervention: { template: { name: 'bng-service' } }
      }
    }
  }

  test('shows a template tree’s size class read-only', async () => {
    mockTree(enhancedTree, templateProject)
    const h = createMockH()
    await getController.handler({ query: { projectId, featureId } }, h)
    const vm = h.view.mock.calls[0][1]

    expect(vm.treeSizeField).toBeNull()
    expect(vm.treeSizeDisplay).toBe('Medium (0.0163)')
  })

  test('shows no data for a tree whose baseline tree has no size class', async () => {
    mockTree(
      {
        ...enhancedTree,
        proposed: { ...enhancedTree.proposed, treeSize: null }
      },
      templateProject
    )
    const h = createMockH()
    await getController.handler({ query: { projectId, featureId } }, h)
    const vm = h.view.mock.calls[0][1]

    expect(vm.treeSizeDisplay).toBe('No data')
    expect(vm.sizeDisplay).toBe('No data')
    expect(vm.habitatUnitsDisplay).toBe('No data')
  })

  test('refuses a posted size class without saving', async () => {
    mockTree(enhancedTree, templateProject)

    await expect(
      postController.handler(
        request({ condition: 'Fairly Good', treeSize: '' }),
        createMockH()
      )
    ).rejects.toMatchObject({ output: { statusCode: 400 } })
    expect(wreck.put).not.toHaveBeenCalled()
  })
})

describe('Enhanced tree authenticated form', () => {
  let server
  const auth = {
    strategy: 'session',
    credentials: {
      sub: 'test-user',
      email: 'test@example.com',
      roles: ['aaa-bbb:bng completer:3']
    }
  }
  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })
  afterAll(async () => server.stop({ timeout: 0 }))

  const optionsOf = (payload, name) =>
    [
      ...payload
        .slice(payload.indexOf(`name="${name}"`))
        .split('</select>')[0]
        .matchAll(/<option value="([^"]*)"/g)
    ]
      .map(([, value]) => value)
      .filter(Boolean)

  test('renders the broad habitat as text, both settings as types, and only better target conditions', async () => {
    const response = await server.inject({
      method: 'GET',
      url: `/post-intervention-habitat-details?projectId=${projectId}&featureId=${featureId}`,
      auth
    })

    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain(
      '<input type="hidden" id="broadHabitat" name="broadHabitat" value="Individual trees">'
    )
    expect(optionsOf(response.payload, 'habitatType')).toEqual([
      'Rural tree',
      'Urban tree'
    ])
    expect(optionsOf(response.payload, 'condition')).toEqual([
      'Good',
      'Fairly Good'
    ])
    expect(response.payload).toContain('Habitat enhanced in advance (years)')
  })

  test('shows the condition error when the backend refuses the enhancement', async () => {
    const refused = Boom.badData('not a valid enhancement')
    refused.data = {
      res: { statusCode: 422 },
      payload: {
        statusCode: 422,
        error: 'Unprocessable Entity',
        message:
          'The proposed habitat is not a valid enhancement of its baseline (rule tree-better-condition)',
        code: 'ENHANCEMENT_NOT_VALID',
        rule: 'tree-better-condition'
      }
    }
    vi.mocked(wreck.put).mockRejectedValue(refused)
    const { token, cookie } = await primeCrumb(server)

    const response = await server.inject({
      method: 'POST',
      url: '/post-intervention-habitat-details',
      auth,
      headers: { cookie },
      payload: { ...request().payload, crumb: token }
    })

    expect(response.statusCode).toBe(422)
    expect(response.payload).toMatch(/<title>\s*Error: /)
    expect(response.payload).toContain('href="#condition"')
    expect(response.payload).toContain(
      'Choose a target condition better than the tree&#39;s baseline condition'
    )
    expect(response.payload).toContain(`value="${values.ref}"`)
  })
})
