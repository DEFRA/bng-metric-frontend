// The states of the two habitat details pages: each kind of habitat, and each
// reason the service gives for refusing a change to one.

import { MAX_PROJECT_NAME_LENGTH } from '../../src/server/common/helpers/project-name.js'
import {
  baselineOnly,
  bothStages,
  enhancementLoss,
  habitatIn,
  withFlags
} from './example-projects.mjs'
import {
  BAD_REQUEST,
  NOT_FOUND,
  UNPROCESSABLE,
  UNREADABLE,
  VERY_LONG
} from './state-requests.mjs'

const LAYERS = {
  'Area habitat': 'habitats',
  Tree: 'trees',
  'Vertical habitat': 'verticalHabitats',
  Hedgerow: 'hedgerows',
  Watercourse: 'watercourses'
}

/** The address of a habitat's details page, and the form it sends. */
function detailsOf(project, stage, habitat, form) {
  const page =
    stage === 'baseline'
      ? '/baseline-habitat-details'
      : '/post-intervention-habitat-details'
  const ids = { projectId: project.id, featureId: habitat.featureId }
  return form
    ? { url: page, form: { ...ids, ...form } }
    : { url: `${page}?${new URLSearchParams(ids)}` }
}

export function baselineHabitat(
  layer,
  { project = baselineOnly(), form, answers }
) {
  const habitat = habitatIn(project, 'baseline', layer)
  return {
    ...detailsOf(project, 'baseline', habitat, form),
    project,
    answers
  }
}

const refusedSave = (status, payload) => ({
  method: 'put',
  url: '/projects/',
  status,
  payload
})

const LONG_COMMENT = 'x'.repeat(MAX_PROJECT_NAME_LENGTH)

const STORED_VALUE_REFUSED = refusedSave(UNPROCESSABLE, {
  code: 'STORED_VALUE_NOT_ALLOWED',
  fields: ['condition', 'comment']
})

const FEATURE_REFUSED = refusedSave(BAD_REQUEST, {
  code: 'FEATURE_NOT_EDITABLE'
})

const baselineErrors = {
  'Reference left blank': { form: { habitatRef: '' } },
  'Reference too long': { form: { habitatRef: VERY_LONG } },
  'Supporting information too long': { form: { comment: LONG_COMMENT } },
  'Supporting information invalid': { form: { comment: UNREADABLE } },
  'A value the service refused': {
    form: { habitatRef: 'H1a' },
    answers: [STORED_VALUE_REFUSED]
  },
  'A change that cannot be made': {
    form: { habitatRef: 'H1a' },
    answers: [FEATURE_REFUSED]
  }
}

/** Every baseline habitat's field a save can be refused for, one at a time. */
const REFUSABLE_FIELDS = [
  'ref',
  'type',
  'broadType',
  'condition',
  'strategicSignificance',
  'retentionCategory',
  'rawDistinctiveness',
  'watercourseEncroachment',
  'riparianEncroachment',
  'enhancementType',
  'treeSize',
  'treeSpecies',
  'ruralOrUrban',
  'comment',
  'location',
  'spatialRiskCategory',
  'habitatCreatedInAdvanceYears',
  'delayInStartingHabitatCreationYears'
]

const everyFieldRefused = (fields) => ({
  form: { habitatRef: 'H1a' },
  answers: [
    refusedSave(UNPROCESSABLE, { code: 'STORED_VALUE_NOT_ALLOWED', fields })
  ]
})

export const baselineDetailsStates = {
  ...Object.fromEntries(
    Object.entries(LAYERS).map(([state, layer]) => [
      state,
      () => baselineHabitat(layer, {})
    ])
  ),
  'With flags': () =>
    baselineHabitat('habitats', { project: withFlags(['FLAG1', 'FLAG2']) }),
  ...Object.fromEntries(
    Object.entries(LAYERS).map(([state, layer]) => [
      `${state}, after the post-intervention upload`,
      () => baselineHabitat(layer, { project: bothStages() })
    ])
  ),
  ...Object.fromEntries(
    Object.entries(baselineErrors).map(([state, refused]) => [
      state,
      () => baselineHabitat('habitats', refused)
    ])
  ),
  'Every value the service can refuse': () =>
    baselineHabitat(
      'habitats',
      everyFieldRefused([
        ...REFUSABLE_FIELDS,
        'baseline.condition',
        'proposed.condition'
      ])
    ),
  'A refusal that names no value': () =>
    baselineHabitat('habitats', everyFieldRefused([]))
}

const INTERVENTIONS = ['Retained', 'Enhanced', 'Created']

const isA = (intervention) => (habitat) =>
  habitat.retentionCategory === intervention

function laterHabitat(layer, intervention, more = {}) {
  const { project = bothStages(), form, answers } = more
  const habitat = habitatIn(
    project,
    'postIntervention',
    layer,
    isA(intervention)
  )
  const filled = form && {
    ...(intervention === 'Retained' ? {} : savedForm(habitat, layer)),
    ...form
  }
  return {
    ...detailsOf(project, 'postIntervention', habitat, filled),
    project,
    answers
  }
}

/** The details form as it would be sent with nothing changed. */
function savedForm({ ref, proposed }, layer) {
  return {
    ref,
    ...(['habitats', 'trees', 'verticalHabitats'].includes(layer) && {
      broadHabitat: proposed.broadType
    }),
    habitatType: proposed.type,
    condition: proposed.condition,
    strategicSignificance: 'Low',
    advanceYears: '0',
    delayYears: '0',
    ...(layer === 'watercourses' && {
      watercourseEncroachment: proposed.watercourseEncroachment,
      riparianEncroachment: proposed.riparianEncroachment
    })
  }
}

/** The lists the edit page chooses from, not there: the page is read-only. */
const NO_LISTS = ['creation', 'enhancement'].map((list) => ({
  url: `-${list}`,
  status: NOT_FOUND
}))

const laterHabitats = Object.entries(LAYERS).flatMap(([name, layer]) =>
  INTERVENTIONS.map((intervention) => ({
    name: `${intervention} ${name.toLowerCase()}`,
    layer,
    intervention
  }))
)

// A Created area habitat's page is never read-only: it needs its lists.
const readOnlyHabitats = laterHabitats.filter(
  ({ layer, intervention }) =>
    layer !== 'habitats' || intervention !== 'Created'
)

const ruleRefused = (code, rule) => ({
  form: {},
  answers: [refusedSave(UNPROCESSABLE, { code, rule })]
})

const areaErrors = {
  'Reference left blank': { ref: '' },
  'Reference too long': { ref: VERY_LONG },
  'Broad habitat not in the list': { broadHabitat: 'Moorland' },
  'Habitat type not in the broad habitat': { habitatType: 'Moss' },
  'Condition not for the habitat type': { condition: 'Superb' },
  'Significance not in the list': { strategicSignificance: 'Unknown' },
  'Both an advance and a delay': { advanceYears: '1', delayYears: '1' },
  'Supporting information too long': { comment: LONG_COMMENT },
  'Supporting information invalid': { comment: UNREADABLE }
}

const DEGRADE_RULES = {
  'condition no worse': 'degrade-worse-condition',
  'not 30+ years in advance': 'degrade-advance-30-plus'
}

const degradeErrors = Object.fromEntries(
  Object.entries(DEGRADE_RULES).flatMap(([name, rule]) => [
    [
      `Habitat that gets worse: ${name}`,
      () =>
        laterHabitat(
          'habitats',
          'Created',
          ruleRefused('HABITAT_DEGRADE_NOT_VALID', rule)
        )
    ],
    [
      `Tree that gets worse: ${name}`,
      () =>
        laterHabitat(
          'trees',
          'Created',
          ruleRefused('TREE_DEGRADE_NOT_VALID', rule)
        )
    ]
  ])
)

const errorIn = (layer, intervention, form) => () =>
  laterHabitat(layer, intervention, { form })

export const laterDetailsStates = {
  ...Object.fromEntries(
    laterHabitats.map(({ name, layer, intervention }) => [
      name,
      () => laterHabitat(layer, intervention)
    ])
  ),
  ...Object.fromEntries(
    readOnlyHabitats.map(({ name, layer, intervention }) => [
      `${name}, read-only`,
      () => laterHabitat(layer, intervention, { answers: NO_LISTS })
    ])
  ),
  'An error saved against the habitat': () =>
    laterHabitat('watercourses', 'Enhanced', { project: enhancementLoss() }),
  'A long imported reference': () => {
    const project = bothStages()
    habitatIn(project, 'postIntervention', 'habitats', isA('Created')).ref =
      VERY_LONG
    return laterHabitat('habitats', 'Created', { project })
  },
  'A habitat with no page of its own': () => {
    const project = bothStages()
    const habitat = habitatIn(project, 'postIntervention', 'habitats')
    return {
      ...detailsOf(project, 'postIntervention', habitat),
      project,
      answers: [
        {
          url: `/post-intervention/features/${habitat.featureId}`,
          payload: { type: 'iggi', feature: habitat }
        }
      ]
    }
  },
  ...Object.fromEntries(
    Object.entries(areaErrors).map(([state, form]) => [
      state,
      errorIn('habitats', 'Created', form)
    ])
  ),
  'Tree type not in the list': errorIn('trees', 'Created', {
    habitatType: 'Shrub'
  }),
  'Hedgerow type not in the list': errorIn('hedgerows', 'Created', {
    habitatType: 'Fence'
  }),
  'Watercourse values not in the lists': errorIn('watercourses', 'Created', {
    habitatType: 'Pond',
    watercourseEncroachment: 'Some',
    riparianEncroachment: 'Some'
  }),
  'Tree no better than its baseline': errorIn('trees', 'Enhanced', {
    condition: 'Superb'
  }),
  'Not a valid enhancement': errorIn('habitats', 'Enhanced', {
    condition: 'Superb'
  }),
  ...degradeErrors,
  'A value the service refused': () =>
    laterHabitat('habitats', 'Created', {
      form: {},
      answers: [STORED_VALUE_REFUSED]
    }),
  'A change that cannot be made': () =>
    laterHabitat('habitats', 'Created', {
      form: {},
      answers: [FEATURE_REFUSED]
    })
}
