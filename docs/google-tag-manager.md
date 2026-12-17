# Google Tag Manager (BMD-1010)

The shared layout loads non-prod container `GTM-K5LRK3HR`. CDP automatically
injects `ENVIRONMENT` into application containers in its
[deployment template](https://github.com/DEFRA/cdp-ecs-deployment-lambda/blob/main/templates/application_container.json#L28).
The recognised deployed values are `dev`, `test`, `ext-test` and `perf-test`;
local development defaults to `local`. No new CDP configuration entry is required
for `ENVIRONMENT`. `NODE_ENV=production` is also used by non-prod deployments and does
not determine whether GTM is enabled. Production (`prod`), missing and unknown
deployment environments omit both snippets and the Google CSP permissions.
Set `GTM_ENABLED=false` to disable GTM in any environment.

The supplied head script is unchanged. CSP permits its exact SHA-256 hash,
GTM and the GA collection endpoints, without allowing arbitrary inline scripts
or eval. The noscript iframe uses the first available GOV.UK `bodyStart` hook,
after GOV.UK's built-in feature-detection script and before the skip link.
Its URL's trailing space was removed and an accessible title added. Its inline
hiding style is allowed by a matching CSP hash.

## Consent (BMD-568)

The cookie banner saves the user's choice in the `cookie_preferences` cookie
(`analytics=yes|no&version=N`; HttpOnly, host-only, one year, Secure wherever
the session cookie is). Before GTM loads, a separate inline script queues
`consent default` with `analytics_storage` `granted` only when the user has
accepted analytics cookies for the current cookie policy version, and `denied`
otherwise: no choice, rejected, or a choice for an older version. `ad_storage`,
`ad_user_data` and `ad_personalization` are always `denied`. The container
still loads on every page whatever the choice; the GA tag's additional
`analytics_storage` consent check holds it back until consent is granted. Both
consent variants and the GTM snippet have exact CSP hashes.

When analytics cookies are not accepted, an inline script (also allowed by
hash, in every environment) removes any cookie named or prefixed `_ga` or
`_gid`, on the host and each parent domain, before GTM loads. A choice
changes the consent from the next page load. With JavaScript, the banner saves
the choice without leaving the page, and Accept also sends `consent update`
with `analytics_storage` `granted`, so GA can start on that page.

The Cookies page (`/cookies`, BMD-1145) saves the same `cookie_preferences`
value as the banner, so a choice made on either has the same effect. It works
without JavaScript: the form posts the choice and returns to the page with a
success banner, so the new consent applies from that page load.

`COOKIE_POLICY_VERSION` in `src/server/common/helpers/cookie-preferences.js`
is the cookie policy version. Increase it when the use of non-essential
cookies changes in a meaningful way; a choice saved for an older version is
cleared on the next page load and the banner asks again. Update the cookie
tables on the Cookies page (`src/server/cookies/index.njk`) to match.

Container loading and GA tag firing are separate: the tags and their triggers
are maintained in GTM, not in this application. Keep the GA tag's additional
`analytics_storage` consent check, so no GA request, cookieless or not, is sent
without explicit consent.

The snippet adds only `gtm.start` and `gtm.js` to the data layer. It does not
send user details, project names or form values. This alone cannot guarantee
that the container's tags do not collect PII: before enabling its GA tags,
configure them to exclude user/project data, query strings, identifiers and
unsafe referrers from page views, and disable collection of form values or
DOM text. Check the actual GA payloads; default page-location tracking can
include query strings. Use synthetic data for verification.

## Non-prod verification

1. Confirm `ENVIRONMENT` is set and GTM is enabled. Open the landing page with
   the network tab active: `gtm.js?id=GTM-K5LRK3HR` should load.
2. Navigate to another service page, such as Projects, with the network log
   preserved. Confirm the container loads once on each full navigation.
3. Using the container's GTM Preview and/or GA4 DebugView, verify GA tags fire
   once analytics cookies are accepted, and inspect outgoing collection
   requests for PII.
   In Preview, confirm analytics consent is granted before the GTM event and
   the GA tag's additional `analytics_storage` check is satisfied.
   The app does not publish tags or configure a GA measurement ID.
4. CSP permits normal GTM/GA loading. Preview-specific assets may need a
   separately scoped non-prod policy; use GA4 DebugView or the network tab
   if the Preview UI reports blocked assets. Do not enable unsafe-eval.
5. Set `GTM_ENABLED=false`, then restart: no container snippets or Google CSP
   permissions should remain. Repeat with `ENVIRONMENT=prod` and GTM enabled.
6. Test accepted, rejected, un-actioned and version-cleared consent on this
   page and the next page, verifying that no GA requests are sent without
   explicit consent while the GTM container still loads. To clear a choice by
   version, accept analytics cookies, edit `cookie_preferences` to
   `version=0`, then reload.

Browser verification requires access to the deployed service and GTM/GA
accounts. Automated tests check environment isolation, rendering across four
page templates, consent before GTM startup, preservation of an existing data
layer, script execution and CSP hash consistency; they do not verify
the live container's tag configuration or claim that GA requests are PII-free.

The Confluence setup guide also requires importing the supplied Google tag
template into the non-prod container, replacing `G-XXXXXXXXXX` with the real
GA4 data-stream measurement ID, and publishing it after QA. Its additional
consent check requires `analytics_storage`, which the initialisation above
grants only when analytics cookies are accepted. A GTM consent-initialisation tag can override the site's defaults,
so check the final state in Preview. Publishing and verifying that configuration
requires GTM/GA account access; the application change does not configure tags.

References: [Google's CSP guidance](https://developers.google.com/tag-platform/security/guides/csp),
[consent implementation](https://developers.google.com/tag-platform/security/guides/consent),
and [avoiding PII in Analytics](https://support.google.com/analytics/answer/6366371).
