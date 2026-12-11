import Boom from '@hapi/boom'

import { config } from '../../../config/config.js'
import { createLogger } from '../helpers/logging/logger.js'
import { backendRequest } from '../helpers/auth/backend-request.js'
import { describeBackendFailure } from '../helpers/backend-failure.js'
import { isRateLimited, pollWaitSeconds } from '../helpers/rate-limited.js'

const logger = createLogger()

const backendUrl = config.get('backend').url
const timeoutMs = config.get('backend').timeoutMs

/**
 * Prepend the CDP uploader base URL for local development.
 * In CDP cloud, the platform proxy handles routing so the path is used as-is.
 * @param {string} path - Upload path from the backend
 * @returns {string}
 */
function buildUploadUrl(path) {
  const cdpUploaderUrl = config.get('cdpUploader.url')

  if (!cdpUploaderUrl || path.startsWith('http')) {
    return path
  }

  return `${cdpUploaderUrl}${path}`
}

/**
 * Initiate an upload session via the backend
 * @param {import('@hapi/hapi').Request} request - forwards the user's bearer token
 * @param {object} options - Upload options
 * @param {string} options.redirect - URL to redirect to after upload
 * @param {{ projectId: string, uploadType: string }} options.metadata - the
 *   project and stage the upload is for. The backend records the upload
 *   against them, and chooses the bucket and the path of the file itself.
 * @returns {Promise<{uploadId: string, uploadUrl: string}>}
 * @throws {Boom} badGateway if the backend is unreachable or returns an error
 */
export async function initiateUpload(request, { redirect, metadata }) {
  const url = `${backendUrl}/upload/initiate`

  logger.info(
    `Initiating upload - url: ${url}, projectId: ${metadata?.projectId}, uploadType: ${metadata?.uploadType}`
  )
  const startedAt = performance.now()

  try {
    const { payload } = await backendRequest(request, 'post', url, {
      payload: JSON.stringify({
        redirect,
        metadata
      }),
      headers: {
        'Content-Type': 'application/json'
      }
    })

    const uploadUrl = buildUploadUrl(payload.uploadUrl)
    logger.info(
      `Upload initiated - uploadId: ${payload.uploadId}, raw uploadUrl: ${payload.uploadUrl}, resolved uploadUrl: ${uploadUrl}`
    )
    return {
      uploadId: payload.uploadId,
      uploadUrl
    }
  } catch (error) {
    // A sign-in that has expired and cannot be renewed goes, unwrapped, to
    // catchAll, which sends the user to sign in again (BMD-1200 review).
    if (error?.data?.sessionExpired) {
      throw error
    }

    // A rate limit refused the upload start: not a backend failure. The
    // "too many requests" page shows it (catchAll).
    if (isRateLimited(error)) {
      logger.info(
        `Upload start refused by the backend's rate limit - retryAfterSeconds: ${error.data.retryAfterSeconds ?? 'unset'}`
      )
      throw error
    }

    const statusCode = error?.output?.statusCode
    // Gives only the safe fields of the backend's body, never its messages.
    const failure = describeBackendFailure(error, {
      elapsedMs: performance.now() - startedAt,
      timeoutMs
    })

    logger.error(
      `Error initiating upload - url: ${url}, backendUrl: ${backendUrl}, projectId: ${metadata?.projectId}, uploadType: ${metadata?.uploadType}, statusCode: ${statusCode}, ${failure}, message: ${error?.message}`
    )

    throw Boom.badGateway('Unable to initiate upload', error)
  }
}

/**
 * Get the upload status from the backend
 * @param {import('@hapi/hapi').Request} request - forwards the user's bearer token
 * @param {string} uploadId - The upload ID to check status for
 * @returns {Promise<{uploadStatus: string, error?: string, rateLimited?: boolean, retryAfterSeconds?: number | null}>}
 */
export async function getUploadStatus(request, uploadId) {
  const url = `${backendUrl}/upload/${uploadId}/status`

  logger.info(`Fetching upload status - url: ${url}, uploadId: ${uploadId}`)
  const startedAt = performance.now()

  try {
    const { payload } = await backendRequest(request, 'get', url)

    if (payload.numberOfRejectedFiles > 0) {
      logger.info(
        `Upload rejected - uploadId: ${uploadId}, numberOfRejectedFiles: ${payload.numberOfRejectedFiles}, errorMessage: ${payload.errorMessage}`
      )
      return {
        uploadStatus: 'rejected',
        errorMessage: payload.errorMessage
      }
    }

    return {
      uploadStatus: payload.uploadStatus ?? 'unknown'
    }
  } catch (error) {
    // The sign-in has ended: the error page sends the user to sign in again.
    // Answered as a failed check, it would keep them on the holding page.
    if (error?.data?.sessionExpired) {
      throw error
    }

    // A rate limit refused the status check: not a backend failure, and not a
    // reason to end the poll. It answers as a failed check does, below, but
    // says it was refused, so the page refreshes and checks again rather than
    // counting it as a failure — at the backend's pace, so it does not send
    // more checks into the same limit.
    if (isRateLimited(error)) {
      const retryAfterSeconds = pollWaitSeconds(error)
      logger.info(
        `Upload status check refused by the backend's rate limit - uploadId: ${uploadId}, retryAfterSeconds: ${retryAfterSeconds ?? 'unset'}`
      )
      return {
        uploadStatus: 'error',
        error: 'Unable to check upload status',
        rateLimited: true,
        retryAfterSeconds
      }
    }

    const statusCode = error?.output?.statusCode
    // Gives only the safe fields of the backend's body, never its messages.
    const failure = describeBackendFailure(error, {
      elapsedMs: performance.now() - startedAt,
      timeoutMs
    })

    logger.error(
      `Error fetching upload status - url: ${url}, backendUrl: ${backendUrl}, uploadId: ${uploadId}, statusCode: ${statusCode}, ${failure}, message: ${error?.message}`
    )

    // Return an error status rather than throwing Boom — the caller retries
    // via meta-refresh, and gives up after a few failures in a row
    return {
      uploadStatus: 'error',
      error: 'Unable to check upload status'
    }
  }
}
