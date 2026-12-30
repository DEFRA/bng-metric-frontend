// The settings the service's own code runs with inside the content editor. It
// is imported before anything that reads them (src/config/config.js).

const EDITOR_SETTINGS = {
  LOG_ENABLED: 'false',
  SESSION_CACHE_ENGINE: 'memory',
  OIDC_USE_STUB: 'true',
  GTM_ENABLED: 'false',
  PRIVATE_BETA_ALLOWED_EMAILS: '',
  CDP_UPLOADER_URL: ''
}

Object.assign(process.env, EDITOR_SETTINGS)
