import path from 'node:path'
import { readFileSync } from 'node:fs'

import { config } from '../../config.js'
import { buildNavigation } from './build-navigation.js'
import { createLogger } from '../../../server/common/helpers/logging/logger.js'
import { canSelectDifferentOrganisation } from '../../../server/common/helpers/auth/organisation-reselection.js'
import {
  googleAnalyticsConsentScript,
  googleAnalyticsCookieClearScript,
  googleTagManagerScript,
  isGoogleTagManagerEnabled
} from '../../../server/common/helpers/google-tag-manager.js'
import { areAnalyticsCookiesAccepted } from '../../../server/common/helpers/cookie-preferences.js'
import { buildCookieBanner } from '../../../server/common/helpers/cookie-banner.js'
import { isServiceTemplateEnabled } from '../../../server/common/helpers/service-template.js'

const logger = createLogger()
const assetPath = config.get('assetPath')
const manifestPath = path.join(
  config.get('root'),
  '.public/assets-manifest.json'
)

let webpackManifest

export function context(request) {
  if (!webpackManifest) {
    try {
      webpackManifest = JSON.parse(readFileSync(manifestPath, 'utf-8'))
    } catch (error) {
      logger.error(`Webpack ${path.basename(manifestPath)} not found`)
    }
  }

  let user = null
  try {
    user = request?.yar?.get('auth')?.user ?? null
  } catch {
    user = null
  }

  const analyticsAccepted = areAnalyticsCookiesAccepted(request)

  return {
    assetPath: `${assetPath}/assets`,
    serviceName: config.get('serviceName'),
    serviceUrl: '/',
    googleTagManager: {
      enabled: isGoogleTagManagerEnabled(),
      consentScript: googleAnalyticsConsentScript(analyticsAccepted),
      script: googleTagManagerScript
    },
    googleAnalyticsCookieClearScript: analyticsAccepted
      ? null
      : googleAnalyticsCookieClearScript,
    cookieBanner: buildCookieBanner(request),
    serviceTemplate: { enabled: isServiceTemplateEnabled() },
    breadcrumbs: [],
    navigation: buildNavigation(request),
    user,
    isAuthenticated: Boolean(user),
    canSelectDifferentOrganisation: canSelectDifferentOrganisation(user),
    getAssetPath(asset) {
      const webpackAssetPath = webpackManifest?.[asset]
      return `${assetPath}/${webpackAssetPath ?? asset}`
    }
  }
}
