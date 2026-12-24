export const DEFAULT_PROJECT_NAME = 'Project'

// Backend field names for each unit type, used to key baseline and
// post-intervention habitats and trading-rule statuses.
export const AREA_HABITATS_KEY = 'areaHabitats'
export const HEDGEROWS_KEY = 'hedgerows'
export const WATERCOURSES_KEY = 'watercourses'

// Distinctiveness bands as the reference data spells them.
export const MEDIUM_DISTINCTIVENESS = 'Medium'
export const LOW_DISTINCTIVENESS = 'Low'
export const VERY_LOW_DISTINCTIVENESS = 'V.Low'

// Backend field names for the per-unit-type baseline/post-intervention totals.
export const HEDGEROWS_TOTAL_KEY = 'hedgerowsTotal'
export const WATERCOURSES_TOTAL_KEY = 'watercoursesTotal'

export const statusCodes = {
  ok: 200,
  noContent: 204,
  movedPermanently: 301,
  redirect: 302,
  badRequest: 400,
  unauthorized: 401,
  forbidden: 403,
  notFound: 404,
  conflict: 409,
  unprocessableEntity: 422,
  tooManyRequests: 429,
  imATeapot: 418,
  internalServerError: 500,
  badGateway: 502,
  gatewayTimeout: 504,
  serviceUnavailable: 503
}

export const MAX_FILE_SIZE_BYTES = 104857600 // 100 MB

export const HTTP_SUCCESS_MAX = 300
