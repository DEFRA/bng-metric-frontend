import { config } from '../../../config/config.js'

/**
 * The consent default queued before GTM's first event (BMD-568): analytics
 * storage granted only when the user has accepted analytics cookies, so the
 * GA tag's analytics_storage check holds it back otherwise. Advertising is
 * always denied. Each variant is a static string, so CSP can allow it by hash.
 *
 * @param {'granted' | 'denied'} analyticsStorage
 */
const consentScript = (analyticsStorage) =>
  `window.dataLayer=window.dataLayer||[];window.gtag=function(){window.dataLayer.push(arguments);};window.gtag('consent','default',{analytics_storage:'${analyticsStorage}',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});`

export const analyticsGrantedConsentScript = consentScript('granted')
export const analyticsDeniedConsentScript = consentScript('denied')

/**
 * The consent default for a user who has, or has not, accepted analytics
 * cookies.
 *
 * @param {boolean} analyticsAccepted
 */
export function googleAnalyticsConsentScript(analyticsAccepted) {
  return analyticsAccepted
    ? analyticsGrantedConsentScript
    : analyticsDeniedConsentScript
}

// Removes any Google Analytics cookies (named or prefixed _ga or _gid) when
// the user has not accepted analytics cookies (BMD-568 BR5). GA sets them on
// the widest domain it can, so each parent domain of the host is cleared too.
export const googleAnalyticsCookieClearScript =
  "(function(){var d=document,p=location.hostname.split('.'),x='=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/';d.cookie.split(';').forEach(function(c){var n=c.split('=')[0].trim();if(!/^(_ga|_gid)/.test(n)){return;}d.cookie=n+x;for(var i=0;i<p.length-1;i++){d.cookie=n+x+';domain=.'+p.slice(i).join('.');}});})();"

// Supplied BMD-1010 snippet. Keep the script and its CSP hash in sync by
// sharing this static string; no request or user data is interpolated into it.
export const googleTagManagerScript =
  "(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start': new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0], j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src= 'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f); })(window,document,'script','dataLayer','GTM-K5LRK3HR');"

// Allowlist, so an empty, unknown or misspelled ENVIRONMENT counts as prod.
// infra-dev and management are deliberately absent: they are platform
// environments that do not need the non-prod GTM container. ENVIRONMENT is
// injected by the CDP platform, not set in cdp-app-config.
const nonProductionEnvironments = new Set([
  'local',
  'dev',
  'test',
  'ext-test',
  'perf-test'
])

export function isGoogleTagManagerEnabled() {
  return (
    config.get('googleTagManager.enabled') &&
    nonProductionEnvironments.has(config.get('environment'))
  )
}
