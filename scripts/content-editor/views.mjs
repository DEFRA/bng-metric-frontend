// The pages the content editor shows, and the states of each. A state is a
// request to the service (drawPage in service.mjs): the page's address, the
// example project it is about, what a form was sent with. The service draws
// it, so nothing here lays a page out.
//
// `title` and `route` name the page in the editor, `stateLabel` what its
// states choose between. `contents` are the page's own content files; the
// words of any other file the page shows, such as a shared component's or an
// error message's, are found by drawing it.
//
// Every word in a content file must be shown by a state here: views.test.js
// fails when one is not.

import { MAX_FILENAME_LENGTH } from '../../src/shared/file-checks.js'
import { MAX_PROJECT_NAME_LENGTH } from '../../src/server/common/helpers/project-name.js'
import {
  baselineOnly,
  bothStages,
  enhancementLoss,
  flagsNotChecked,
  habitatIn,
  incompleteAfter,
  incompleteBefore,
  intertidal,
  noName,
  notCalculated,
  nothingBefore,
  nothingToDo,
  nothingUploaded,
  oldAuthority,
  oneFlag,
  withFlags,
  withTradingRules
} from './example-projects.mjs'
import { fileRefusedView } from './file-refused.mjs'

const BAD_REQUEST = 400
const NOT_FOUND = 404
const CONFLICT = 409
const UNPROCESSABLE = 422
const TOO_MANY_REQUESTS = 429
const SERVICE_UNAVAILABLE = 503
const UNREADABLE = '\u0007\uFFFD'
const VERY_LONG = 'x'.repeat(MAX_PROJECT_NAME_LENGTH + 1)

const PROJECTS_LIST = [
  {
    id: 'example-1',
    project: { name: 'Riverside housing, Phase 2' },
    updatedAt: '2026-12-10T14:32:00Z',
    createdAt: '2026-11-02T09:00:00Z'
  },
  {
    id: 'example-2',
    project: { name: 'Northfield school extension' },
    updatedAt: '2026-12-01T09:05:00Z',
    createdAt: '2026-10-21T09:00:00Z'
  }
]

/** A page of a project. */
const projectPage = (page, project, more = {}) => ({
  url: `/projects/${project.id}/${page}`,
  project,
  ...more
})

// ------------------------------------------------------------ simple forms

const newProjectName = (projectName) => ({
  url: '/project-name',
  form: { projectName }
})

const changedProjectName = (projectName) => {
  const project = bothStages()
  return {
    url: `/change-project-name/${project.id}`,
    project,
    form: projectName === undefined ? undefined : { projectName }
  }
}

const NAME_ERRORS = {
  'Left blank': '',
  'Too long': VERY_LONG,
  'Invalid characters': UNREADABLE
}

const nameErrors = (page) =>
  Object.fromEntries(
    Object.entries(NAME_ERRORS).map(([state, name]) => [
      state,
      () => page(name)
    ])
  )

const detailsPage = (form, { project = nothingToDo(), answers } = {}) => ({
  url: `/project-details/${project.id}`,
  project,
  answers,
  form: form && { projectName: 'Riverside housing, Phase 2', ...form }
})

const surveyDate = (day, month, year) =>
  detailsPage({
    'surveyCompletionDate-day': day,
    'surveyCompletionDate-month': month,
    'surveyCompletionDate-year': year
  })

const everyDetail = (value) => ({
  projectName: value,
  surveyCompleters: value,
  applicant: value,
  planningApplicationReference: value,
  planningApplicationType: value
})

// ----------------------------------------------------------------- uploads

const UPLOAD_STARTED = {
  method: 'post',
  url: '/upload/initiate',
  payload: { uploadId: 'example', uploadUrl: '/upload-and-scan/example' }
}

const UPLOADS = {
  baseline: { page: 'upload-baseline-file', errorKey: 'uploadError' },
  postIntervention: {
    page: 'upload-post-intervention-file',
    errorKey: 'postInterventionUploadError'
  }
}

const uploadPage = (kind, rule, started = UPLOAD_STARTED) =>
  projectPage(UPLOADS[kind].page, bothStages(), {
    session: rule ? { [UPLOADS[kind].errorKey]: rule } : {},
    answers: [started]
  })

const UPLOAD_ERRORS = {
  'No file chosen': 'noFile',
  'Not a GeoPackage': 'notAGeoPackage',
  'File too large': 'tooLarge',
  'Invalid file name': 'invalidName',
  [`File name over ${MAX_FILENAME_LENGTH} characters`]: 'nameTooLong',
  'Service busy': 'serviceBusy',
  'Check timed out': 'timedOut',
  'Check failed': 'statusUnavailable'
}

const uploadView = (kind, title) => ({
  title,
  route: `/projects/{id}/${UPLOADS[kind].page}`,
  contents: ['upload-geopackage-file'],
  stateLabel: 'Error shown',
  states: {
    'No error': () => uploadPage(kind),
    ...Object.fromEntries(
      Object.entries(UPLOAD_ERRORS).map(([state, rule]) => [
        state,
        () => uploadPage(kind, rule)
      ])
    ),
    'Upload cannot start': () =>
      uploadPage(kind, 'serviceBusy', {
        ...UPLOAD_STARTED,
        status: SERVICE_UNAVAILABLE
      })
  }
})

// ----------------------------------------------------------- habitat pages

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

function baselineHabitat(layer, { project = baselineOnly(), form, answers }) {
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

const baselineDetailsStates = {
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

const laterDetailsStates = {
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

// ------------------------------------------------------- summaries and lists

const summaryStates = (page) => ({
  'Both stages, trading rules met': () =>
    projectPage(page, withTradingRules('Met')),
  'Both stages, trading rules not met': () =>
    projectPage(page, withTradingRules('Not met')),
  'Baseline only': () => projectPage(page, baselineOnly()),
  'Post-intervention habitats only': () => projectPage(page, nothingBefore()),
  'Not calculated': () => projectPage(page, notCalculated())
})

const summaryView = (title, page) => ({
  title,
  route: `/projects/{id}/${page}`,
  contents: [page],
  stateLabel: 'Project',
  states: summaryStates(page)
})

/** A list with two of its columns hidden, and the panel for that open. */
function columnsHidden(page, table, project) {
  return projectPage(page, project, {
    session: {
      hiddenTableColumns: {
        [project.id]: { [table]: ['status', 'units'] }
      },
      _flash: { openColumnFilter: [table] }
    }
  })
}

const listView = (title, page, states, contents = page) => ({
  title,
  route: `/projects/{id}/${page}`,
  contents: [contents],
  stateLabel: 'Project',
  states
})

const baselineList = (title, page, contents) =>
  listView(
    title,
    page,
    {
      'Baseline only': () => projectPage(page, baselineOnly()),
      'Incomplete habitats': () => projectPage(page, incompleteBefore(1)),
      'Both stages': () => projectPage(page, bothStages()),
      'Columns hidden': () => columnsHidden(page, page, baselineOnly())
    },
    contents
  )

const laterList = (title, page) =>
  listView(title, page, {
    'Both stages': () => projectPage(page, bothStages()),
    'Incomplete habitats': () => projectPage(page, incompleteAfter(1)),
    'Baseline only': () => projectPage(page, baselineOnly()),
    'Columns hidden': () => columnsHidden(page, `${page}-created`, bothStages())
  })

const tradingView = (title, page) => ({
  title,
  route: `/projects/{id}/${page}`,
  contents: [page, 'trading-summary'],
  stateLabel: 'Result',
  states: {
    'Trading rules not met': () =>
      projectPage(page, withTradingRules('Not met')),
    'Trading rules met': () => projectPage(page, withTradingRules('Met')),
    'Intertidal habitats': () => projectPage(page, intertidal()),
    'Not calculated': () => projectPage(page, withTradingRules(null))
  }
})

// ------------------------------------------------------------- error pages

const refusedProject = (status, headers) => {
  const project = bothStages()
  return {
    url: `/change-project-name/${project.id}`,
    answers: [{ url: '/projects/', status, headers }]
  }
}

/** The backend, busy with other people's spreadsheets. */
const busyDownload = (headers) => {
  const project = bothStages()
  return {
    url: `/projects/${project.id}/metric.xlsx`,
    project,
    answers: [
      { url: '/metric', status: SERVICE_UNAVAILABLE, headers },
      {
        method: 'post',
        url: '/metric',
        status: SERVICE_UNAVAILABLE,
        headers
      }
    ]
  }
}

const wait = (seconds) => ({ 'retry-after': String(seconds) })
const SHORT_WAIT = 30
const LONG_WAIT = 900
const FORBIDDEN = 403
const UNAUTHORIZED = 401

const authView = (title, page) => ({
  title,
  route: `/auth/${page}`,
  contents: [],
  states: { Page: { url: `/auth/${page}`, signedIn: false } }
})

// ------------------------------------------------------------------- views

export const views = {
  home: {
    title: 'Home',
    route: '/',
    contents: ['home'],
    stateLabel: 'Visitor',
    states: {
      'Signed out': { url: '/', signedIn: false },
      'Signed in': { url: '/' },
      'First visit, asked about cookies': { url: '/', cookies: null },
      'Analytics cookies accepted': {
        url: '/',
        cookies: 'cookie_preferences=analytics=yes&version=1',
        session: { _flash: { cookieBannerConfirmation: ['yes'] } }
      },
      'Analytics cookies rejected': {
        url: '/',
        session: { _flash: { cookieBannerConfirmation: ['no'] } }
      }
    }
  },
  projects: {
    title: 'Projects',
    route: '/manage-projects',
    contents: ['projects'],
    stateLabel: 'Projects',
    states: {
      'With projects': {
        url: '/manage-projects',
        answers: [{ url: '/projects', payload: PROJECTS_LIST }]
      }
    }
  },
  'project-name': {
    title: 'Name your project',
    route: '/project-name',
    contents: ['project-name'],
    stateLabel: 'Error shown',
    states: {
      'No error': { url: '/project-name' },
      ...nameErrors(newProjectName)
    }
  },
  'change-project-name': {
    title: 'Change project name',
    route: '/change-project-name/{id}',
    contents: ['change-project-name'],
    stateLabel: 'Error shown',
    states: {
      'No error': () => changedProjectName(),
      ...nameErrors(changedProjectName)
    }
  },
  'project-details': {
    title: 'Project details',
    route: '/project-details/{id}',
    contents: ['project-details'],
    stateLabel: 'Error shown',
    states: {
      'No error': () => detailsPage(),
      'Planning authority saved before the list': () =>
        detailsPage(undefined, { project: oldAuthority() }),
      'Project name left blank': () => detailsPage({ projectName: '' }),
      'Everything too long': () => detailsPage(everyDetail(VERY_LONG)),
      'Invalid characters': () => detailsPage(everyDetail(UNREADABLE)),
      'Planning authority not in the list': () =>
        detailsPage({ localPlanningAuthorityReference: 'Somewhere' }),
      'Date with one part missing': () => surveyDate('', '6', '2026'),
      'Date with no year': () => surveyDate('1', '6', ''),
      'Date with two parts missing': () => surveyDate('', '', '2026'),
      'Date that is not numbers': () => surveyDate('1', 'June', '2026'),
      'Date that does not exist': () => surveyDate('31', '2', '2026'),
      'Date in the future': () => surveyDate('1', '1', '2999')
    }
  },
  'project-summary': {
    title: 'Project summary',
    route: '/projects/{id}/project-summary',
    contents: ['project-summary'],
    stateLabel: 'Project',
    states: {
      'Both stages': () => projectPage('project-summary', bothStages()),
      'Baseline only': () => projectPage('project-summary', baselineOnly()),
      'Project with no name': () => projectPage('project-summary', noName()),
      'Nothing left to do': () => projectPage('project-summary', nothingToDo()),
      'One flag to review': () => projectPage('project-summary', oneFlag()),
      'One incomplete habitat of each kind': () =>
        projectPage('project-summary', incompleteAfter(1)),
      'Several incomplete habitats of each kind': () =>
        projectPage('project-summary', incompleteAfter(2)),
      'One incomplete baseline habitat of each kind': () =>
        projectPage('project-summary', incompleteBefore(1)),
      'Several incomplete baseline habitats of each kind': () =>
        projectPage('project-summary', incompleteBefore(2)),
      'Invalid enhancement': () =>
        projectPage('project-summary', enhancementLoss()),
      'Trading rules met': () =>
        projectPage('project-summary', withTradingRules('Met')),
      'Trading rules not met': () =>
        projectPage('project-summary', withTradingRules('Not met'))
    }
  },
  'upload-file': {
    title: 'Choose what to upload',
    route: '/projects/{id}/upload-file',
    contents: ['upload-file'],
    stateLabel: 'Error shown',
    states: {
      'No error': () => projectPage('upload-file', bothStages()),
      'New project': () => projectPage('upload-file', nothingUploaded()),
      'Nothing chosen': () =>
        projectPage('upload-file', bothStages(), { form: { uploadType: '' } })
    }
  },
  'upload-baseline-file': uploadView('baseline', 'Upload a baseline file'),
  'upload-post-intervention-file': uploadView(
    'postIntervention',
    'Upload a post-intervention file'
  ),
  'upload-received': {
    title: 'Checking your file',
    route: '/projects/{id}/upload-received',
    contents: ['upload-received'],
    states: {
      Page: () =>
        projectPage('upload-received', bothStages(), {
          session: { pendingUploadId: 'example' },
          answers: [
            { url: '/upload/example', payload: { uploadStatus: 'pending' } }
          ]
        })
    }
  },
  'upload-errors': fileRefusedView,
  flags: {
    title: 'Flags',
    route: '/projects/{id}/flags',
    contents: ['flags', 'orange-flags'],
    stateLabel: 'Project',
    states: {
      'Flags found': () => projectPage('flags', bothStages()),
      'Every flag': () =>
        projectPage(
          'flags',
          withFlags(Array.from({ length: 11 }, (_, i) => `FLAG${i + 1}`))
        ),
      'No flags': () => projectPage('flags', nothingToDo()),
      'Flags not checked': () => projectPage('flags', flagsNotChecked())
    }
  },
  'area-summary': summaryView('Area habitats summary', 'area-summary'),
  'area-baseline': baselineList('Area habitats baseline', 'area-baseline'),
  'area-post-intervention': laterList(
    'Area habitats post intervention',
    'area-post-intervention'
  ),
  'area-trading-summary': tradingView(
    'Area habitats trading summary',
    'area-trading-summary'
  ),
  'hedgerows-summary': summaryView('Hedgerows summary', 'hedgerows-summary'),
  'hedgerows-baseline': baselineList(
    'Hedgerows baseline',
    'hedgerows-baseline'
  ),
  'hedgerows-post-intervention': laterList(
    'Hedgerows post intervention',
    'hedgerows-post-intervention'
  ),
  'hedgerows-trading-summary': tradingView(
    'Hedgerows trading summary',
    'hedgerows-trading-summary'
  ),
  'watercourses-summary': summaryView(
    'Watercourses summary',
    'watercourses-summary'
  ),
  'watercourses-baseline': baselineList(
    'Watercourses baseline',
    'watercourses-baseline-summary',
    'watercourses-baseline'
  ),
  'watercourses-post-intervention': laterList(
    'Watercourses post intervention',
    'watercourses-post-intervention'
  ),
  'watercourses-trading-summary': tradingView(
    'Watercourses trading summary',
    'watercourses-trading-summary'
  ),
  'baseline-habitat-details': {
    title: 'Baseline habitat details',
    route: '/baseline-habitat-details',
    contents: ['baseline-habitat-details', 'habitat-details'],
    stateLabel: 'Habitat',
    manyStates: true,
    states: baselineDetailsStates
  },
  'post-intervention-habitat-details': {
    title: 'Post-intervention habitat details',
    route: '/post-intervention-habitat-details',
    contents: ['post-intervention-habitat-details', 'habitat-details'],
    stateLabel: 'Habitat',
    manyStates: true,
    states: laterDetailsStates
  },
  cookies: {
    title: 'Cookies',
    route: '/cookies',
    contents: ['cookies'],
    stateLabel: 'State',
    states: {
      'No error': { url: '/cookies' },
      'Choice saved': {
        url: '/cookies',
        session: { _flash: { cookiesPageSaved: [{ returnUrl: '/about' }] } }
      },
      'No choice made': { url: '/cookies', form: { returnUrl: '/' } }
    }
  },
  about: {
    title: 'About',
    route: '/about',
    contents: ['about'],
    states: { Page: { url: '/about' } }
  },
  'signed-out': authView('Signed out', 'signed-out'),
  'session-expired': authView('Session expired', 'session-expired'),
  forbidden: authView('Access denied', 'forbidden'),
  'private-beta': authView('Private beta', 'private-beta'),
  error: {
    title: 'Error page',
    route: 'Any page, when it cannot be shown',
    contents: [],
    // Words no example can show, and why.
    extra: {
      'error-text:common__unworded__text':
        'A safety net: shown in place of a message that has no words of its own. Every message has words now, so no example shows it.'
    },
    stateLabel: 'Error',
    manyStates: true,
    states: {
      'Page not found': { url: '/no-such-page' },
      Forbidden: () => refusedProject(FORBIDDEN),
      Unauthorized: () =>
        baselineHabitat('habitats', {
          answers: [{ url: '/reference/', status: UNAUTHORIZED }]
        }),
      'Bad request': { url: '/change-project-name/not-a-project' },
      'Someone else is editing': () => refusedProject(CONFLICT),
      'Service failed': () => refusedProject(SERVICE_UNAVAILABLE),
      'Too many requests': () =>
        refusedProject(TOO_MANY_REQUESTS, wait(SHORT_WAIT)),
      'Too many requests, 1 second to wait': () =>
        refusedProject(TOO_MANY_REQUESTS, wait(1)),
      'Too many requests, no time given': () =>
        refusedProject(TOO_MANY_REQUESTS),
      'Service busy': () => busyDownload(wait(SHORT_WAIT)),
      'Service busy, 1 second to wait': () => busyDownload(wait(1)),
      'Service busy, no time given': () => busyDownload(wait(LONG_WAIT))
    }
  }
}
