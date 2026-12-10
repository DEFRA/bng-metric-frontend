import { isSafeRelativePath } from './safe-relative-path.js'

function defaultUploadReturnUrl(projectId) {
  return `/projects/${projectId}/project-summary`
}

function safeUploadReturnUrl(returnUrl, projectId) {
  return isSafeRelativePath(returnUrl)
    ? returnUrl
    : defaultUploadReturnUrl(projectId)
}

function uploadFileHref(projectId, returnUrl) {
  const safeReturnUrl = safeUploadReturnUrl(returnUrl, projectId)
  const params = new URLSearchParams({ returnUrl: safeReturnUrl })
  return `/projects/${projectId}/upload-file?${params.toString()}`
}

function selectedUploadHref(projectId, uploadRoute, returnUrl) {
  const params = new URLSearchParams({
    returnUrl: safeUploadReturnUrl(returnUrl, projectId)
  })
  return `/projects/${projectId}/${uploadRoute}?${params.toString()}`
}

export {
  defaultUploadReturnUrl,
  safeUploadReturnUrl,
  selectedUploadHref,
  uploadFileHref
}
