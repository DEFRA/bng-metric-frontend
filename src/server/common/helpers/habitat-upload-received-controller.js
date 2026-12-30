import { randomInt } from 'node:crypto'

import { getUploadStatus } from '../services/uploader.js'
import { createLogger } from './logging/logger.js'
import { FILE_CHECK_CODES } from '../../../shared/file-checks.js'
import { FILE_ERROR_TEXT } from './file-validation-messages.js'
import { storeValidationErrors } from './store-validation-errors.js'
import { pageText } from '../page-content/page-content.js'

const logger = createLogger()
const REFRESH_INTERVAL_SECONDS = 5

/**
 * Seconds of jitter added to the refresh interval when we are waiting on a busy
 * validator. Without it every waiting browser retries in lockstep, so the pool
 * sees a burst every five seconds and idles in between — the worst possible
 * arrival pattern for a small fixed pool.
 */
const REFRESH_JITTER_SECONDS = 3

/**
 * Jitter is drawn in milliseconds and divided back down, so the spread is fine
 * grained rather than a choice between whole seconds. `crypto.randomInt` takes
 * an integer bound, which is why the scaling is explicit.
 */
const JITTER_STEPS_PER_SECOND = 1000
const MAX_WAIT_SECONDS = 120
const STATUS_READY = 'ready'
const STATUS_REJECTED = 'rejected'
const STATUS_ERROR = 'error'

/**
 * Status checks in a row that may fail before the wait ends. A failed check
 * means the backend or the file uploader could not answer, not that the file
 * is still being scanned, so waiting out MAX_WAIT_SECONDS would only keep the
 * user on the holding page for two minutes to tell them the check "timed out".
 * More than one, so a single blip, such as a deploy, does not end the wait.
 */
const MAX_STATUS_CHECK_FAILURES = 3

const GPKG_FORMAT_ERROR_CODES = new Set([
  'GPKG_INVALID_FILE',
  'GPKG_NOT_A_GEOPACKAGE'
])
// The rule of error-text.yaml each problem is worded by: forms.file's for a
// problem with the file, fileCheck's for a check that could not finish. The session
// carries its words to the upload page for now: an instance from before the
// upload page could word a rule would show the rule's name during a rolling
// deploy. Once every instance reads rules (uploadErrorText), it can carry the
// rule instead.
const GPKG_FORMAT_ERROR_RULE = 'notAGeoPackage'

const FILENAME_ERROR_RULES = Object.freeze({
  [FILE_CHECK_CODES.INVALID_FILENAME]: 'invalidName',
  [FILE_CHECK_CODES.FILENAME_TOO_LONG]: 'nameTooLong'
})

/**
 * Shown once we give up waiting for a busy validator — see MAX_WAIT_SECONDS.
 * Deliberately says nothing about the file: there is nothing wrong with it and
 * nothing for the user to change, so the message must not send them off to
 * re-draw perfectly good polygons.
 */
const SERVICE_BUSY_RULE = 'serviceBusy'
const TIMED_OUT_RULE = 'timedOut'
const STATUS_UNAVAILABLE_RULE = 'statusUnavailable'

function setUploadError(request, uploadType, rule) {
  request.yar.set(uploadType.uploadErrorSessionKey, FILE_ERROR_TEXT[rule])
}

/**
 * A refresh interval that will not put every waiting browser in lockstep.
 *
 * `baseSeconds` lets the backend set the pace via `Retry-After` — it is the side
 * that knows how loaded it is — while the jitter stays on this side, because
 * spreading clients out is a client-side concern. Falls back to the standard
 * interval when the backend has not said.
 *
 * Drawn from `crypto`, not `Math.random`. Nothing here is secret — it paces a
 * page refresh — but at one call per poll a CSPRNG costs nothing, and it keeps
 * a generator with no place in a service out of the codebase entirely.
 */
function jitteredRefreshInterval(baseSeconds = REFRESH_INTERVAL_SECONDS) {
  return (
    baseSeconds +
    randomInt(REFRESH_JITTER_SECONDS * JITTER_STEPS_PER_SECOND) /
      JITTER_STEPS_PER_SECOND
  )
}

/**
 * The "Checking your file" holding page, which self-refreshes.
 *
 * Both waits render it — the one for a busy validator and the one for an upload
 * still being scanned — and they differ only in who sets the pace. Sharing the
 * render keeps the page the user sees identical whichever wait they are in, and
 * keeps its title in one place.
 *
 * @param {object} h hapi response toolkit
 * @param {object} uploadType the upload flow's session keys and routes
 * @param {string} projectId
 * @param {number} [baseSeconds] pace from the backend's Retry-After, if it sent one
 */
function checkingFileView(h, uploadType, projectId, baseSeconds) {
  const title = pageText('upload-received', 'heading')

  return h.view('upload-received/upload-received', {
    pageTitle: title,
    heading: title,
    projectId,
    backHref: uploadHref(uploadType, projectId),
    refreshInterval: jitteredRefreshInterval(baseSeconds)
  })
}

function clearUploadSession(request, uploadType) {
  request.yar.clear(uploadType.pendingUploadSessionKey)
  request.yar.clear(uploadType.uploadStartedAtSessionKey)
  request.yar.clear(uploadType.statusFailuresSessionKey)
}

function uploadHref(uploadType, projectId) {
  return `/projects/${projectId}/${uploadType.uploadRoute}`
}

function successHref(uploadType, projectId) {
  return `/projects/${projectId}/${uploadType.successRoute}`
}

async function handleReadyUpload(
  request,
  h,
  uploadType,
  validateUpload,
  id,
  uploadId
) {
  const result = await validateUpload(request, id, uploadId)

  // Capacity, not a bad file — the backend never looked at it. Keep the user on
  // the "Checking your file" page and let its meta-refresh try again, exactly as
  // it already does while the uploader is still working. Handled BEFORE the
  // session is cleared, because the retry needs the uploadId that lives in it.
  if (result.busy) {
    return waitForCapacity(request, h, uploadType, id, result.retryAfterSeconds)
  }

  clearUploadSession(request, uploadType)

  if (!result.valid) {
    const errors = result.errors ?? []
    const isFormatError = errors.some((e) =>
      GPKG_FORMAT_ERROR_CODES.has(e?.code)
    )
    const filenameError = errors.find((e) => FILENAME_ERROR_RULES[e?.code])

    if (isFormatError) {
      setUploadError(request, uploadType, GPKG_FORMAT_ERROR_RULE)
      return h.redirect(uploadHref(uploadType, id))
    }

    if (filenameError) {
      setUploadError(
        request,
        uploadType,
        FILENAME_ERROR_RULES[filenameError.code]
      )
      return h.redirect(uploadHref(uploadType, id))
    }

    storeValidationErrors(request, uploadType, id, errors)
    return h.redirect('/error-file')
  }

  return h.redirect(successHref(uploadType, id))
}

/**
 * Hold the user on the polling page while the validator is saturated.
 *
 * The refresh loop IS the queue. Bouncing a request the backend cannot take is
 * cheap — it refuses before downloading the file — so retrying every few seconds
 * costs far less than holding a connection open, and it degrades gracefully:
 * everyone waits a little longer rather than some requests failing outright.
 *
 * Bounded by the same MAX_WAIT_SECONDS the uploader wait uses. A service that
 * has been too busy for two minutes is not going to be free in another five
 * seconds, and polling forever would be worse than saying so.
 */
function waitForCapacity(request, h, uploadType, id, retryAfterSeconds) {
  const elapsed = (Date.now() - uploadStartedAt(request, uploadType)) / 1000

  if (elapsed > MAX_WAIT_SECONDS) {
    clearUploadSession(request, uploadType)
    setUploadError(request, uploadType, SERVICE_BUSY_RULE)
    return h.redirect(uploadHref(uploadType, id))
  }

  return checkingFileView(h, uploadType, id, retryAfterSeconds ?? undefined)
}

function handleRejectedUpload(request, h, uploadType, id) {
  clearUploadSession(request, uploadType)
  storeValidationErrors(request, uploadType, id, [])
  return h.redirect('/error-file')
}

function uploadStartedAt(request, uploadType) {
  const startedAt =
    request.yar.get(uploadType.uploadStartedAtSessionKey) || Date.now()

  if (!request.yar.get(uploadType.uploadStartedAtSessionKey)) {
    request.yar.set(uploadType.uploadStartedAtSessionKey, startedAt)
  }

  return startedAt
}

/**
 * @param {number | null} [retryAfterSeconds] the backend's pace, when a rate
 *   limit refused the status check
 */
function handleWaitingUpload(request, h, uploadType, id, retryAfterSeconds) {
  const elapsed = (Date.now() - uploadStartedAt(request, uploadType)) / 1000

  if (elapsed > MAX_WAIT_SECONDS) {
    clearUploadSession(request, uploadType)
    setUploadError(request, uploadType, TIMED_OUT_RULE)
    return h.redirect(uploadHref(uploadType, id))
  }

  return checkingFileView(h, uploadType, id, retryAfterSeconds ?? undefined)
}

/**
 * Whether the status check itself failed. A rate limit's refusal is not a
 * failure: the page waits at the backend's pace and asks again.
 */
function statusCheckFailed(response) {
  return response.uploadStatus === STATUS_ERROR && !response.rateLimited
}

/**
 * Count a failed status check, and end the wait once MAX_STATUS_CHECK_FAILURES
 * have failed in a row. Until then the page waits as for an upload still being
 * scanned, MAX_WAIT_SECONDS included.
 */
function handleFailedStatusCheck(request, h, uploadType, id, uploadId) {
  const failures =
    (request.yar.get(uploadType.statusFailuresSessionKey) ?? 0) + 1

  if (failures >= MAX_STATUS_CHECK_FAILURES) {
    logger.error(
      `${uploadType.uploadReceivedRoute} - gave up after ${failures} failed status checks in a row - projectId: ${id}, uploadId: ${uploadId}`
    )
    clearUploadSession(request, uploadType)
    setUploadError(request, uploadType, STATUS_UNAVAILABLE_RULE)
    return h.redirect(uploadHref(uploadType, id))
  }

  request.yar.set(uploadType.statusFailuresSessionKey, failures)
  return handleWaitingUpload(request, h, uploadType, id)
}

/** A check that answered ends a run of failed ones. */
function resetStatusCheckFailures(request, uploadType) {
  if (request.yar.get(uploadType.statusFailuresSessionKey)) {
    request.yar.clear(uploadType.statusFailuresSessionKey)
  }
}

function createUploadReceivedController(uploadType, validateUpload) {
  return {
    async handler(request, h) {
      const { id } = request.params
      const uploadId = request.yar.get(uploadType.pendingUploadSessionKey)

      logger.info(
        `${uploadType.uploadReceivedRoute} - projectId: ${id}, pendingUploadId: ${uploadId}`
      )

      if (!uploadId) {
        return h.redirect(uploadHref(uploadType, id))
      }

      const response = await getUploadStatus(request, uploadId)
      const uploadStatus = response.uploadStatus

      logger.info(
        `${uploadType.uploadReceivedRoute} - uploadId: ${uploadId}, uploadStatus: ${uploadStatus}`
      )

      if (statusCheckFailed(response)) {
        return handleFailedStatusCheck(request, h, uploadType, id, uploadId)
      }

      // A check a rate limit refused did not answer either: it neither counts
      // as a failure nor ends a run of them.
      if (!response.rateLimited) {
        resetStatusCheckFailures(request, uploadType)
      }

      if (uploadStatus === STATUS_READY) {
        return handleReadyUpload(
          request,
          h,
          uploadType,
          validateUpload,
          id,
          uploadId
        )
      }

      if (uploadStatus === STATUS_REJECTED) {
        return handleRejectedUpload(request, h, uploadType, id)
      }

      return handleWaitingUpload(
        request,
        h,
        uploadType,
        id,
        response.retryAfterSeconds
      )
    }
  }
}

export { createUploadReceivedController }
