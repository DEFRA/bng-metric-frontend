// SPIKE: a local editor for the words on the service's pages.
//
//   npm run content-editor        then open http://localhost:3010
//   npm run content-editor -- --record
//                                 first record the backend's errors for the
//                                 example GeoPackages (record-sample-errors.mjs)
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
import {
  FORM_ERRORS_ID,
  formErrorKey,
  loadFormErrors,
  saveFormErrors
} from './form-errors.mjs'
import { recordSampleErrors } from './record-sample-errors.mjs'
import { scenarios } from './scenarios.mjs'
import {
  UPLOAD_ERRORS_ID,
  loadUploadErrors,
  saveUploadErrors,
  showMarks
} from './upload-errors.mjs'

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
// Templates are compiled once, as the editor draws every state of every page
// to find where each field is shown: restart it after changing a template.
const env = nunjucks.configure(
  [
    path.join(root, 'node_modules/govuk-frontend/dist'),
    path.join(root, 'src/server/common/templates'),
    path.join(root, 'src/server/common/components'),
    path.join(root, 'src/server'),
    import.meta.dirname
  ],
  { autoescape: true, trimBlocks: true, lstripBlocks: true }
)
for (const [name, value] of Object.entries(globals)) {
  env.addGlobal(name, value)
}
for (const [name, value] of Object.entries(filters)) {
  env.addFilter(name, value)
}

// What is in each file, and what the content designer has typed since.
// The page content files, and the forms section of error-text.yaml as one
// more page.
// With --record, the drop-out page's examples are recorded from the backend
// first. If that fails, the editor starts with the errors last committed.
if (process.argv.includes('--record')) {
  try {
    await recordSampleErrors()
  } catch (error) {
    console.error(
      `Could not record the backend's errors, so the editor shows the ones last recorded. ${error.message}`
    )
  }
}

const loadAll = () => ({
  ...loadPages(),
  [FORM_ERRORS_ID]: loadFormErrors(),
  [UPLOAD_ERRORS_ID]: loadUploadErrors()
})
let saved = loadAll()
const drafts = structuredClone(saved)

// What files outside the content pages are saved by.
const savers = {
  [FORM_ERRORS_ID]: saveFormErrors,
  [UPLOAD_ERRORS_ID]: saveUploadErrors
}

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
    if (field) parent.postMessage({ page: field.dataset.cePage, field: field.dataset.ce }, '*')
  }, true)
  document.addEventListener('submit', (event) => event.preventDefault(), true)
  window.addEventListener('message', ({ data }) => {
    document.querySelectorAll('.ce-active').forEach((el) => el.classList.remove('ce-active'))
    const el = document.querySelector('[data-ce-page="' + data.page + '"][data-ce="' + data.field + '"]')
    if (el) { el.classList.add('ce-active'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }) }
  })
</script>`

/** A draft's words, marked for the editor, as a template asks for them. */
const draftContent = (pageId, values = {}) =>
  resolvePage(drafts[pageId], values, { mark: true, id: pageId })

/** A form rule's draft words, marked, as a controller would give them. */
const draftErrorText = (field, rule, values = {}) =>
  draftContent(FORM_ERRORS_ID, values)[formErrorKey(field, rule)]

/** The toggle's values of a view that has one, or a single no-value. */
const toggleValues = (id) => scenarios[id]?.toggle?.values ?? [undefined]

function renderState(id, state, toggle) {
  const scenario = scenarios[id]
  const given = scenario.states[state] ?? Object.values(scenario.states)[0]
  const data =
    typeof given === 'function'
      ? given({
          content: draftContent,
          errorText: draftErrorText,
          draft: (page) => drafts[page],
          toggle: toggle ?? toggleValues(id)[0]
        })
      : given
  // A template asks for its words with pageContent(); here it gets the
  // drafts, marked, rather than the saved files.
  env.addGlobal('pageContent', draftContent)
  // Words the service's own code lays out carry marks, made markings here.
  return showMarks(
    env.render(scenario.template, {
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
  )
}

function renderPreview(id, state, toggle) {
  return renderState(id, state, toggle)
    .replace('</head>', `${previewStyle}</head>`)
    .replace('</body>', `${previewScript}</body>`)
}

const MARK = /data-ce-page="([^"]+)" data-ce="([^"]+)"/g

/**
 * Where each field is shown: every state of every page that shows it, found
 * by drawing them all. A variant no state shows is one an example is needed
 * for, or one no page uses.
 *
 * @returns {Record<string, Array<{ page: string, title: string, state: string, toggle?: string }>>}
 *   keyed by "page:field"
 */
function whereShown() {
  const shown = {}
  for (const [id, scenario] of Object.entries(scenarios)) {
    for (const state of Object.keys(scenario.states)) {
      for (const toggle of toggleValues(id)) {
        const html = renderState(id, state, toggle)
        for (const [, page, field] of html.matchAll(MARK)) {
          const places = (shown[`${page}:${field}`] ??= [])
          if (!places.some((p) => p.page === id && p.state === state)) {
            places.push({ page: id, title: drafts[id].title, state, toggle })
          }
        }
      }
    }
  }
  return shown
}

/** Write a page's drafts into its file, keeping the file's comments. */
function save(id) {
  if (savers[id]) {
    const file = savers[id](drafts[id], root)
    saved = loadAll()
    return file
  }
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
  saved = loadAll()
  return path.relative(root, file)
}

const SEPARATOR = '__'

/** The fields of a page that a view shows, by its include (field__rule keys). */
const includedKeys = (page, field) =>
  Object.keys(drafts[page].fields).filter((key) =>
    key.startsWith(`${field}${SEPARATOR}`)
  )

/**
 * The editor's views: one for each content page, with the fields of other
 * files that show on it (a form's error messages), and one for the form
 * error messages no page shows yet.
 *
 * @returns {Record<string, { title: string, route: string, chosenBy?: string, parts: Array<{ page: string, keys: string[] }> }>}
 */
function views() {
  const result = {}
  const taken = new Set()
  for (const [id, page] of Object.entries(drafts)) {
    if (id === FORM_ERRORS_ID) {
      continue
    }
    const parts = [{ page: id, keys: Object.keys(page.fields) }]
    for (const { page: other, field } of scenarios[id]?.include ?? []) {
      const keys = includedKeys(other, field)
      keys.forEach((key) => taken.add(`${other}:${key}`))
      parts.push({ page: other, keys })
    }
    result[id] = { title: page.title, route: page.route, parts }
  }
  const rest = Object.keys(drafts[FORM_ERRORS_ID].fields).filter(
    (key) => !taken.has(`${FORM_ERRORS_ID}:${key}`)
  )
  if (rest.length > 0) {
    result[FORM_ERRORS_ID] = {
      title: 'Other form error messages',
      route: 'Forms the editor has no example of yet',
      parts: [{ page: FORM_ERRORS_ID, keys: rest }]
    }
  }
  return result
}

const isChanged = (page) =>
  JSON.stringify(drafts[page]) !== JSON.stringify(saved[page])

/** The view's fields, keyed "page:field", as the editor shows them. */
function viewFields(view) {
  const fields = {}
  for (const { page, keys } of view.parts) {
    for (const key of keys) {
      fields[`${page}:${key}`] = { ...drafts[page].fields[key], page, key }
    }
  }
  return fields
}

function viewList() {
  const shown = whereShown()
  return Object.entries(views()).map(([id, view]) => {
    const fields = viewFields(view)
    return {
      id,
      title: view.title,
      route: view.route,
      states: Object.keys(scenarios[id]?.states ?? {}).map((name) => ({
        name,
        label: name,
        ...scenarios[id].describeState?.(name, {
          draft: (page) => drafts[page]
        })
      })),
      stateLabel: scenarios[id]?.stateLabel,
      toggle: scenarios[id]?.toggle,
      // The file each part of the view's words is in, and what picks one of
      // its fields, for the editor's group headings.
      groups: view.parts.map(({ page }) => ({
        page,
        title: drafts[page].title,
        chosenBy: drafts[page].chosenBy
      })),
      fields,
      shown: Object.fromEntries(
        Object.keys(fields).map((key) => [key, shown[key] ?? []])
      ),
      changed: view.parts.some(({ page }) => isChanged(page)),
      problems: view.parts.flatMap(({ page }) => checkPage(drafts[page]))
    }
  })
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
    send(res, HTTP_OK, viewList())
    return
  }
  const view = views()[id ?? '']
  if (!view) {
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
      renderPreview(
        id,
        url.searchParams.get('state'),
        url.searchParams.get('toggle') ?? undefined
      ),
      'text/html'
    )
    return
  }
  const pagesOfView = view.parts.map(({ page }) => page)
  if (area === 'draft' && req.method === 'POST') {
    const { fields } = await readJson(req)
    // The view's fields, back into the files they come from. A draft with
    // problems is kept in the editor, so the words are not lost, but the
    // preview shows the page from the last draft without any.
    const problems = []
    for (const page of pagesOfView) {
      const draft = structuredClone(drafts[page])
      for (const { page: from, key, ...entry } of Object.values(fields)) {
        if (from === page && Object.hasOwn(draft.fields, key)) {
          draft.fields[key] = entry
        }
      }
      const found = checkPage(draft)
      problems.push(...found)
      if (found.length === 0) {
        drafts[page] = draft
      }
    }
    send(res, HTTP_OK, {
      problems,
      changed: pagesOfView.some((page) => isChanged(page))
    })
    return
  }
  if (area === 'save' && req.method === 'POST') {
    const problems = pagesOfView.flatMap((page) => checkPage(drafts[page]))
    if (problems.length > 0) {
      send(res, HTTP_UNPROCESSABLE, { problems })
      return
    }
    try {
      const files = pagesOfView.filter(isChanged).map((page) => save(page))
      send(res, HTTP_OK, { files })
    } catch (error) {
      // error-text.yaml's own checks refused the result
      send(res, HTTP_UNPROCESSABLE, { problems: [error.message] })
    }
    return
  }
  if (area === 'discard' && req.method === 'POST') {
    // Only this view's fields: another view's unsaved words in the same file
    // are kept.
    for (const { page, keys } of view.parts) {
      for (const key of keys) {
        drafts[page].fields[key] = structuredClone(saved[page].fields[key])
      }
    }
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
