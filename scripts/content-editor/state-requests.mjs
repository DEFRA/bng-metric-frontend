// What the states of the editor's pages share: the answers a service gives
// when it refuses, values a form refuses, and the address of a project's page.

import { MAX_PROJECT_NAME_LENGTH } from '../../src/server/common/helpers/project-name.js'

export const BAD_REQUEST = 400
export const NOT_FOUND = 404
export const CONFLICT = 409
export const UNPROCESSABLE = 422
export const TOO_MANY_REQUESTS = 429
export const SERVICE_UNAVAILABLE = 503
export const UNREADABLE = '\u0007\uFFFD'
export const VERY_LONG = 'x'.repeat(MAX_PROJECT_NAME_LENGTH + 1)

/** A page of a project. */
export const projectPage = (page, project, more = {}) => ({
  url: `/projects/${project.id}/${page}`,
  project,
  ...more
})

/** What a page's states choose between, when each shows an error. */
export const ERROR_SHOWN = 'Error shown'

export const PROJECT_NAME_PAGE = '/project-name'
