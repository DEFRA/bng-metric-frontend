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

import {
  baselineOnly,
  bothStages,
  enhancementLoss,
  flagsNotChecked,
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
import {
  newProjectName,
  changedProjectName,
  nameErrors,
  detailsPage,
  surveyDate,
  everyDetail,
  uploadView
} from './form-states.mjs'
import {
  baselineDetailsStates,
  baselineHabitat,
  laterDetailsStates
} from './habitat-details-states.mjs'
import {
  CONFLICT,
  TOO_MANY_REQUESTS,
  SERVICE_UNAVAILABLE,
  UNREADABLE,
  VERY_LONG,
  projectPage,
  ERROR_SHOWN,
  PROJECT_NAME_PAGE
} from './state-requests.mjs'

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

const projectSummary = (project) => projectPage('project-summary', project)

const uploadChoice = (project, more) =>
  projectPage('upload-file', project, more)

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
    route: PROJECT_NAME_PAGE,
    contents: ['project-name'],
    stateLabel: ERROR_SHOWN,
    states: {
      'No error': { url: PROJECT_NAME_PAGE },
      ...nameErrors(newProjectName)
    }
  },
  'change-project-name': {
    title: 'Change project name',
    route: '/change-project-name/{id}',
    contents: ['change-project-name'],
    stateLabel: ERROR_SHOWN,
    states: {
      'No error': () => changedProjectName(),
      ...nameErrors(changedProjectName)
    }
  },
  'project-details': {
    title: 'Project details',
    route: '/project-details/{id}',
    contents: ['project-details'],
    stateLabel: ERROR_SHOWN,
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
      'Both stages': () => projectSummary(bothStages()),
      'Baseline only': () => projectSummary(baselineOnly()),
      'Project with no name': () => projectSummary(noName()),
      'Nothing left to do': () => projectSummary(nothingToDo()),
      'One flag to review': () => projectSummary(oneFlag()),
      'One incomplete habitat of each kind': () =>
        projectSummary(incompleteAfter(1)),
      'Several incomplete habitats of each kind': () =>
        projectSummary(incompleteAfter(2)),
      'One incomplete baseline habitat of each kind': () =>
        projectSummary(incompleteBefore(1)),
      'Several incomplete baseline habitats of each kind': () =>
        projectSummary(incompleteBefore(2)),
      'Invalid enhancement': () => projectSummary(enhancementLoss()),
      'Trading rules met': () => projectSummary(withTradingRules('Met')),
      'Trading rules not met': () => projectSummary(withTradingRules('Not met'))
    }
  },
  'upload-file': {
    title: 'Choose what to upload',
    route: '/projects/{id}/upload-file',
    contents: ['upload-file'],
    stateLabel: ERROR_SHOWN,
    states: {
      'No error': () => uploadChoice(bothStages()),
      'New project': () => uploadChoice(nothingUploaded()),
      'Nothing chosen': () =>
        uploadChoice(bothStages(), { form: { uploadType: '' } })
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
      'File being checked': () =>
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
      'Not allowed': () => refusedProject(FORBIDDEN),
      'Sign-in refused': () =>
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
