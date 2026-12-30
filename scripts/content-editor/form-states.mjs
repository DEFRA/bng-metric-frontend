// The states of the pages with a form to fill in or a file to upload: each
// error one can show.

import { MAX_FILENAME_LENGTH } from '../../src/shared/file-checks.js'
import { bothStages, nothingToDo } from './example-projects.mjs'
import {
  SERVICE_UNAVAILABLE,
  UNREADABLE,
  VERY_LONG,
  projectPage,
  ERROR_SHOWN,
  PROJECT_NAME_PAGE
} from './state-requests.mjs'

export const newProjectName = (projectName) => ({
  url: PROJECT_NAME_PAGE,
  form: { projectName }
})

export const changedProjectName = (projectName) => {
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

export const nameErrors = (page) =>
  Object.fromEntries(
    Object.entries(NAME_ERRORS).map(([state, name]) => [
      state,
      () => page(name)
    ])
  )

export const detailsPage = (
  form,
  { project = nothingToDo(), answers } = {}
) => ({
  url: `/project-details/${project.id}`,
  project,
  answers,
  form: form && { projectName: 'Riverside housing, Phase 2', ...form }
})

export const surveyDate = (day, month, year) =>
  detailsPage({
    'surveyCompletionDate-day': day,
    'surveyCompletionDate-month': month,
    'surveyCompletionDate-year': year
  })

export const everyDetail = (value) => ({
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

export const uploadView = (kind, title) => ({
  title,
  route: `/projects/{id}/${UPLOADS[kind].page}`,
  contents: ['upload-geopackage-file'],
  stateLabel: ERROR_SHOWN,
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
