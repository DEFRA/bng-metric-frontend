// SPIKE: a local editor for the words on the service's pages.
//
//   npm run content-editor        then open http://localhost:3010
//
// It shows each page as the service draws it, from the service's own
// templates and GOV.UK styles, with every word that comes from a content file
// marked. A content designer clicks a word to edit it, sees the page change
// as they type, and saves. Saving writes the page's file in
// src/server/common/page-content/pages, which the service reads: nothing else
// changes. Getting the change into the service is a pull request, as now.
//
// It runs on this computer only, and is not part of the deployed service.

import { createServer } from 'node:http'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import nunjucks from 'nunjucks'
import { parseDocument } from 'yaml'

import * as filters from '../../src/config/nunjucks/filters/filters.js'
import * as globals from '../../src/config/nunjucks/globals/globals.js'
import {
  PAGES_DIR,
  checkPage,
  loadPages,
  resolvePage
} from '../../src/server/common/page-content/page-content.js'
import { scenarios } from './scenarios.mjs'

const PORT = Number(process.env.CONTENT_EDITOR_PORT ?? 3010)
const HOST = '127.0.0.1'
const MAX_BODY_BYTES = 1_000_000
const HTTP_OK = 200
const HTTP_BAD_REQUEST = 400
const HTTP_NOT_FOUND = 404
const HTTP_UNPROCESSABLE = 422
const HTTP_TOO_LARGE = 413

const root = path.resolve(import.meta.dirname, '..', '..')
const publicDir = path.join(root, '.public')
const manifestPath = path.join(publicDir, 'assets-manifest.json')
const editorHtml = path.join(import.meta.dirname, 'editor.html')

if (!existsSync(manifestPath)) {
  console.error(
    'The GOV.UK styles are not built yet. Run `npm run build:frontend`, then start the editor again.'
  )
  process.exit(1)
}
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))

// The same template folders, filters and globals as the service
// (src/config/nunjucks/nunjucks.js), so a page looks as it does there.
const env = nunjucks.configure(
  [
    path.join(root, 'node_modules/govuk-frontend/dist'),
    path.join(root, 'src/server/common/templates'),
    path.join(root, 'src/server/common/components'),
    path.join(root, 'src/server')
  ],
  { autoescape: true, trimBlocks: true, lstripBlocks: true, noCache: true }
)
for (const [name, value] of Object.entries(globals)) {
  env.addGlobal(name, value)
}
for (const [name, value] of Object.entries(filters)) {
  env.addFilter(name, value)
}

// What is in each file, and what the content designer has typed since.
let saved = loadPages()
const drafts = structuredClone(saved)

// The editor's own markings, put into each preview: a box round each word
// from a content file, and a click that tells the editor which one.
const previewStyle = `<style>
  .ce-field { outline: 2px dashed #1d70b8; outline-offset: 2px; cursor: pointer; }
  .ce-field:hover, .ce-active { outline: 3px solid #ffdd00; background: #fff7bf; color: #0b0c0c; }
  .ce-var { background: #d2e2f1; border-bottom: 2px dotted #1d70b8; }
</style>`
const previewScript = `<script>
  document.addEventListener('click', (event) => {
    const field = event.target.closest('[data-ce]')
    event.preventDefault()
    if (field) parent.postMessage({ field: field.dataset.ce }, '*')
  }, true)
  document.addEventListener('submit', (event) => event.preventDefault(), true)
  window.addEventListener('message', ({ data }) => {
    document.querySelectorAll('.ce-active').forEach((el) => el.classList.remove('ce-active'))
    const el = document.querySelector('[data-ce="' + data.field + '"]')
    if (el) { el.classList.add('ce-active'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }) }
  })
</script>`

function renderPreview(id, state) {
  const scenario = scenarios[id]
  const data = scenario.states[state] ?? Object.values(scenario.states)[0]
  // A template asks for its words with pageContent(); here it gets the
  // drafts, marked, rather than the saved files.
  env.addGlobal('pageContent', (pageId, values = {}) =>
    resolvePage(drafts[pageId], values, { mark: true })
  )
  const html = env.render(scenario.template, {
    serviceName: 'Biodiversity Net Gain',
    serviceUrl: '/',
    assetPath: '/public/assets',
    breadcrumbs: [],
    navigation: [],
    isAuthenticated: false,
    crumb: 'preview',
    pageTitle: drafts[id].fields.pageTitle?.text ?? drafts[id].title,
    getAssetPath: (asset) => `/public/${manifest[asset] ?? asset}`,
    ...data
  })
  return html
    .replace('</head>', `${previewStyle}</head>`)
    .replace('</body>', `${previewScript}</body>`)
}

/** Write a page's drafts into its file, keeping the file's comments. */
function save(id) {
  const file = path.join(PAGES_DIR, `${id}.yaml`)
  const doc = parseDocument(readFileSync(file, 'utf8'))
  for (const [key, entry] of Object.entries(drafts[id].fields)) {
    if (entry.text === undefined) {
      doc.setIn(['fields', key, 'blocks'], doc.createNode(entry.blocks))
    } else {
      doc.setIn(['fields', key, 'text'], entry.text)
    }
  }
  writeFileSync(
    file,
    doc.toString({
      lineWidth: 0,
      singleQuote: true,
      flowCollectionPadding: false
    })
  )
  saved = loadPages()
  return path.relative(root, file)
}

function pageList() {
  return Object.entries(drafts).map(([id, page]) => ({
    id,
    title: page.title,
    route: page.route,
    states: Object.keys(scenarios[id]?.states ?? {}),
    fields: page.fields,
    changed: JSON.stringify(page) !== JSON.stringify(saved[id]),
    problems: checkPage(page)
  }))
}

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' })
  res.end(type === 'application/json' ? JSON.stringify(body) : body)
}

async function readJson(req) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) {
      throw Object.assign(new Error('Too large'), { status: HTTP_TOO_LARGE })
    }
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

const contentTypes = {
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
}

function serveStatic(res, urlPath) {
  const file = path.normalize(
    path.join(publicDir, urlPath.replace(/^\/public\//, ''))
  )
  if (!file.startsWith(publicDir) || !existsSync(file)) {
    send(res, HTTP_NOT_FOUND, 'Not found', 'text/plain')
    return
  }
  send(
    res,
    HTTP_OK,
    readFileSync(file),
    contentTypes[path.extname(file)] ?? 'application/octet-stream'
  )
}

async function handle(req, res) {
  const url = new URL(req.url, `http://${HOST}`)
  const [, area, id] = url.pathname.split('/')

  if (url.pathname === '/') {
    send(res, HTTP_OK, readFileSync(editorHtml), 'text/html')
    return
  }
  if (area === 'public') {
    serveStatic(res, url.pathname)
    return
  }
  if (url.pathname === '/api/pages') {
    send(res, HTTP_OK, pageList())
    return
  }
  if (!Object.hasOwn(drafts, id ?? '')) {
    send(res, HTTP_NOT_FOUND, { error: 'No such page' })
    return
  }
  if (area === 'preview') {
    if (!scenarios[id]) {
      send(res, HTTP_OK, '<p>This page has no preview yet.</p>', 'text/html')
      return
    }
    send(
      res,
      HTTP_OK,
      renderPreview(id, url.searchParams.get('state')),
      'text/html'
    )
    return
  }
  if (area === 'draft' && req.method === 'POST') {
    const { fields } = await readJson(req)
    const page = { ...drafts[id], fields }
    // A draft with problems is kept, so the words are not lost, but the
    // preview shows the page from the last draft without any.
    const problems = checkPage(page)
    if (problems.length === 0) {
      drafts[id] = page
    }
    send(res, HTTP_OK, {
      problems,
      changed: JSON.stringify(page) !== JSON.stringify(saved[id])
    })
    return
  }
  if (area === 'save' && req.method === 'POST') {
    const problems = checkPage(drafts[id])
    if (problems.length > 0) {
      send(res, HTTP_UNPROCESSABLE, { problems })
      return
    }
    send(res, HTTP_OK, { file: save(id) })
    return
  }
  if (area === 'discard' && req.method === 'POST') {
    drafts[id] = structuredClone(saved[id])
    send(res, HTTP_OK, {})
    return
  }
  send(res, HTTP_NOT_FOUND, { error: 'Not found' })
}

createServer((req, res) => {
  handle(req, res).catch((error) => {
    console.error(error)
    send(res, error.status ?? HTTP_BAD_REQUEST, { error: error.message })
  })
}).listen(PORT, HOST, () => {
  console.log(`Content editor: http://localhost:${PORT}`)
  console.log(`Editing the files in ${path.relative(root, PAGES_DIR)}`)
})
