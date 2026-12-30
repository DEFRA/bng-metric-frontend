// The editor's web server: its own page (client/), the service's pages as
// previews, and the requests that edit and save words.

import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'

import {
  allProblems,
  changedFields,
  currentFiles,
  discard,
  draftOf,
  edit,
  forgetRefused,
  hasField,
  save,
  undo
} from './contents.mjs'
import { drawState, statesOf, views, whereShown } from './preview.mjs'

const HTTP_OK = 200
const HTTP_BAD_REQUEST = 400
const HTTP_FORBIDDEN = 403
const HTTP_NOT_FOUND = 404
const HTTP_TOO_LARGE = 413
const HTTP_UNPROCESSABLE = 422
const MAX_BODY_BYTES = 1_000_000

const JSON_TYPE = 'application/json'
const HTML_TYPE = 'text/html; charset=utf-8'
const CONTENT_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': HTML_TYPE,
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
}

const root = path.resolve(import.meta.dirname, '..', '..')
// The folders the editor serves files from, by the start of their address.
const FOLDERS = {
  public: path.join(root, '.public'),
  editor: path.join(import.meta.dirname, 'client')
}

// The names this computer calls itself by. A page on another site that has
// pointed its own name here is refused.
const OWN_NAMES = new Set(['localhost', '127.0.0.1'])

class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function send(res, status, body, type = JSON_TYPE) {
  res.writeHead(status, {
    'content-type': type,
    'cache-control': 'no-store',
    // Only the editor can hold its pages in a frame, not another site.
    'x-frame-options': 'SAMEORIGIN'
  })
  res.end(type === JSON_TYPE ? JSON.stringify(body) : body)
}

function sendFile(res, folder, name) {
  const file = path.join(folder, path.normalize(`/${name}`))
  const type = CONTENT_TYPES[path.extname(file)]
  if (!type || !existsSync(file)) {
    throw new RequestError(HTTP_NOT_FOUND, 'No such file')
  }
  send(res, HTTP_OK, readFileSync(file), type)
}

async function readJson(req) {
  // A form on another site cannot send JSON without this computer's leave.
  if (req.headers['content-type'] !== JSON_TYPE) {
    throw new RequestError(HTTP_BAD_REQUEST, 'Send JSON')
  }
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) {
      throw new RequestError(HTTP_TOO_LARGE, 'Too many words at once')
    }
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

/** The field a request names, if there is one. */
function fieldNamed({ id }) {
  if (typeof id !== 'string' || !hasField(id)) {
    throw new RequestError(HTTP_NOT_FOUND, 'No such field')
  }
  return id
}

/** The words the page holds, for the editor to outline what scripts add. */
const wordList = (plain) =>
  JSON.stringify(Object.fromEntries(plain)).replaceAll('<', String.raw`\u003c`)

async function preview(id, params) {
  const view = Object.hasOwn(views, id) ? views[id] : null
  const state = params.get('state') ?? ''
  if (!view || !Object.hasOwn(view.states, state)) {
    throw new RequestError(HTTP_NOT_FOUND, 'No such page')
  }
  const { html, plain } = await drawState(
    id,
    state,
    params.get('toggle') ?? undefined
  )
  return html
    .replace(
      '</head>',
      () => '<link rel="stylesheet" href="/editor/preview.css"></head>'
    )
    .replace(
      '</body>',
      () =>
        `<script type="application/json" id="ce-words">${wordList(plain)}</script></body>`
    )
}

/** What the editor's page asks its server for. */
class Editor {
  /** Where each field is shown (whereShown). */
  shown = {}

  async lookAgain() {
    this.shown = await whereShown()
  }

  contents() {
    return {
      files: currentFiles(),
      views: Object.entries(views).map(([id, view]) => ({
        id,
        title: view.title,
        route: view.route,
        contents: view.contents,
        extra: view.extra ?? {},
        stateLabel: view.stateLabel,
        toggle: view.toggle,
        states: statesOf(view)
      })),
      shown: this.shown,
      changed: changedFields()
    }
  }

  // What the page can send, each by the name it is sent to.
  actions = {
    load: () => {
      // The editor's page starts afresh, without any words it was refused.
      forgetRefused()
      return this.contents()
    },
    draft(body) {
      const id = fieldNamed(body)
      return { problems: edit(id, body), changed: changedFields() }
    },
    undo(body) {
      const id = fieldNamed(body)
      undo(id)
      return { entry: draftOf(id), changed: changedFields() }
    },
    discard() {
      discard()
      return {}
    },
    save: async () => {
      const problems = allProblems()
      if (problems.length > 0) {
        throw new RequestError(HTTP_UNPROCESSABLE, problems.join(' '))
      }
      const { files, moved } = save()
      if (moved) {
        await this.lookAgain()
      }
      return { files: files.map((file) => path.relative(root, file)) }
    }
  }

  async act(name, req) {
    if (!Object.hasOwn(this.actions, name)) {
      throw new RequestError(HTTP_NOT_FOUND, 'No such action')
    }
    return this.actions[name](await readJson(req))
  }

  async show(res, area, name, choices) {
    if (area === '') {
      sendFile(res, FOLDERS.editor, 'editor.html')
    } else if (Object.hasOwn(FOLDERS, area)) {
      sendFile(res, FOLDERS[area], name)
    } else if (area === 'preview') {
      send(res, HTTP_OK, await preview(name, choices), HTML_TYPE)
    } else {
      throw new RequestError(HTTP_NOT_FOUND, 'Not found')
    }
  }

  async handle(req, res) {
    const [ownName] = (req.headers.host ?? '').split(':')
    if (!OWN_NAMES.has(ownName)) {
      throw new RequestError(HTTP_FORBIDDEN, 'Only this computer can use this')
    }
    const url = new URL(req.url, 'http://localhost')
    const [, area, ...rest] = decodeURIComponent(url.pathname).split('/')
    const name = rest.join('/')
    if (req.method === 'POST' && area === 'api') {
      send(res, HTTP_OK, await this.act(name, req))
    } else {
      await this.show(res, area, name, url.searchParams)
    }
  }
}

/**
 * The editor's server, ready to listen.
 *
 * @returns {Promise<import('node:http').Server>}
 */
export async function createEditor() {
  const editor = new Editor()
  await editor.lookAgain()
  return createServer((req, res) => {
    editor.handle(req, res).catch((error) => {
      if (!error.status) {
        console.error(error)
      }
      send(res, error.status ?? HTTP_BAD_REQUEST, { error: error.message })
    })
  })
}
