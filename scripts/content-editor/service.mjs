// The service, run inside the content editor to draw its own pages. Each page
// is asked for as a browser would ask, so its controllers and templates lay it
// out exactly as a user sees it. Nothing leaves this computer: the backend is
// a stand-in that answers with example projects.

import './service-env.mjs'

import { AsyncLocalStorage } from 'node:async_hooks'

import Boom from '@hapi/boom'

import { serviceTemplateBackend } from '../../src/server/common/test-helpers/service-template-projects/backend-stub.js'
import { wreck } from '../../src/server/common/helpers/wreck-client.js'
import { _resetCreatedAreaReferenceCache } from '../../src/server/post-intervention-habitat-details/created-edit-reference.js'
import { createServer } from '../../src/server/server.js'

const HTTP_OK = 200
const HTTP_BAD_REQUEST = 400
const BACKEND_METHODS = ['get', 'post', 'put', 'patch', 'delete']

// Holds the example being drawn, for the stand-in backend and the session.
const drawing = new AsyncLocalStorage()

/** A backend response, as wreck gives it: a refusal is thrown. */
function answer({ status = HTTP_OK, payload = {}, headers = {} }) {
  const res = { statusCode: status, headers }
  if (status < HTTP_BAD_REQUEST) {
    return { res, payload }
  }
  throw new Boom.Boom(`Response Error: ${status}`, {
    statusCode: status,
    data: { isResponseError: true, res, payload }
  })
}

/** Answer a call to the backend with the example's own data. */
async function standInBackend(method, url) {
  const { answers = [], project } = drawing.getStore() ?? {}
  const own = answers.find(
    (entry) => (entry.method ?? 'get') === method && url.includes(entry.url)
  )
  if (own) {
    return answer(own)
  }
  if (method === 'get' && project) {
    return serviceTemplateBackend(project)(url)
  }
  throw new Error(`The example has no answer for ${method} ${url}`)
}

const sessionOf = {
  name: 'content-editor-session',
  register(server) {
    server.ext('onPreAuth', (request, h) => {
      const session = drawing.getStore()?.session ?? {}
      for (const [key, value] of Object.entries(session)) {
        request.yar.set(key, value)
      }
      return h.continue
    })
  }
}

const EXAMPLE_USER = Object.freeze({
  sub: 'example-user',
  email: 'sam.ecologist@example.com',
  roles: ['example-relationship:bng completer:3'],
  relationships: [
    'example-relationship:example-org:Example Ecology Ltd:0:Employee:0',
    'other-relationship:other-org:Another Ecology Ltd:0:Employee:0'
  ],
  currentRelationshipId: 'example-relationship'
})

const COOKIES_CHOSEN = 'cookie_preferences=analytics=no&version=1'

let starting

async function start() {
  for (const method of BACKEND_METHODS) {
    wreck[method] = (url) => standInBackend(method, url)
  }
  const server = await createServer()
  await server.register(sessionOf)
  await server.initialize()
  return server
}

/** The service, started once. */
function service() {
  starting ??= start()
  return starting
}

/** A token the service's forms accept, and the cookie that goes with it. */
async function formToken(server) {
  const { headers } = await server.inject('/health')
  const cookie = [headers['set-cookie']]
    .flat()
    .find((value) => value?.startsWith('crumb='))
    .split(';')[0]
  return { cookie, crumb: cookie.slice('crumb='.length) }
}

/**
 * One page of the service, drawn for an example.
 *
 * @param {object} example
 * @param {string} example.url - the page
 * @param {object} [example.form] - what a form on the page was sent with
 * @param {boolean} [example.signedIn]
 * @param {object} [example.session] - what the session holds
 * @param {string | null} [example.cookies] - the user's cookie choice
 * @param {object} [example.project] - the project, as the backend sends it
 * @param {Array<{ method?: string, url: string, status?: number, payload?: unknown, headers?: object }>} [example.answers]
 *   what the backend answers instead, by part of the address asked for
 * @returns {Promise<{ status: number, html: string, location?: string }>}
 */
export async function drawPage({
  url,
  form,
  signedIn = true,
  session = {},
  cookies = COOKIES_CHOSEN,
  headers = {},
  project,
  answers
}) {
  const server = await service()
  const sent = form ? await formToken(server) : null
  // The service keeps the lists it reads; each example has its own.
  _resetCreatedAreaReferenceCache()
  const user = signedIn ? { auth: { user: EXAMPLE_USER } } : {}
  const response = await drawing.run(
    // A copy, as the service takes a message out of the session once shown.
    { session: { ...user, ...structuredClone(session) }, project, answers },
    () =>
      server.inject({
        method: form ? 'POST' : 'GET',
        url,
        headers: {
          ...headers,
          cookie: [cookies, sent?.cookie].filter(Boolean).join('; ')
        },
        ...(form && { payload: { ...form, crumb: sent.crumb } }),
        ...(signedIn && {
          auth: { strategy: 'session', credentials: EXAMPLE_USER }
        })
      })
  )
  return {
    status: response.statusCode,
    html: response.payload,
    location: response.headers.location
  }
}
