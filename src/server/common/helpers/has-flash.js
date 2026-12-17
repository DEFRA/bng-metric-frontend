// yar keeps flash messages in the session under this key. It is not part of
// yar's documented API, so this is the one place that depends on it.
const YAR_FLASH_KEY = '_flash'

/**
 * Whether the session holds a flash message under the key, read without
 * changing it. yar's flash() marks the session modified, and so saves it, and
 * gives a visitor without a session one, even when there is no message.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {string} key
 * @returns {boolean}
 */
export function hasFlash(request, key) {
  return request.yar?.get(YAR_FLASH_KEY)?.[key]?.length > 0
}
