import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

import Joi from 'joi'
import { load } from 'js-yaml'
import nunjucks from 'nunjucks'

import { splitLink } from '../error-text/links.js'

// The words on a page live in one YAML file per page, in pages/, so a
// content designer can change them without touching a template. A template
// reads them with {% set content = pageContent('home', { name: value }) %}
// and uses content.heading, or content.body for a field of typed blocks, which
// comes as their GOV.UK markup. A controller or helper reads one text field
// with pageText('home', 'heading'). The local content editor
// (scripts/content-editor, docs/content-editor.md) reads and writes the same
// files, so what it shows is what the service serves.
//
// Values the service gets from the project, the backend or the metric, such as
// a habitat's type or condition, are data, not content, and are not here.
//
// A file's shape
//
//   title:  the page's name in the editor
//   route:  where the words are in the service, for the editor to show
//   chosenBy: (optional) for a file whose fields are variants the code picks
//           between by a value, such as orange flags by their code: what
//           picks one. Its fields are used by key from code, not by name.
//   fields: keyed by the name the template uses. Each field has a label for
//           the editor, a hint (optional), the names of the {placeholders}
//           the page fills in (optional), and either
//             text:   one line of plain text, or
//             blocks: a list of typed blocks, each one of
//                       - paragraph: words
//                       - inset: words
//                       - warning: words
//                       - bullets: [words, words]
//
// Wording rules, as error-text.yaml's
//
// - Plain text: no HTML. A page shows the words as typed.
// - {braces} are filled in by the page, and only the names a field lists in
//   placeholders can be used.
// - A block's words can hold one [link text](https://…) link. A text field
//   cannot, as it often goes in a button or a label.
//   A link goes to an https:// address, or to a page of the service (/…).

export const PAGES_DIR = path.join(import.meta.dirname, 'pages')

const BRACES = /\{(\w+)\}/g
// Another site by https, or a page of the service. Never a script, nor
// another site by an address with no scheme (//example.com).
// It holds no spaces and no character that cannot be seen: a browser drops tabs
// and line breaks, and a reviewer would miss the others.
const LINK_TARGET = /^(?:https:\/\/[^\s\p{C}\\]+|\/(?!\/)[^\s\p{C}\\]*)$/u
const BLOCK_TYPES = ['paragraph', 'inset', 'warning', 'bullets']

const words = Joi.string().trim().min(1)
const placeholderName = Joi.string().pattern(/^\w+$/)

const block = Joi.object({
  paragraph: words,
  inset: words,
  warning: words,
  bullets: Joi.array().items(words).min(1)
}).xor(...BLOCK_TYPES)

const field = Joi.object({
  label: words.required(),
  hint: words,
  placeholders: Joi.array().items(placeholderName).unique(),
  text: words,
  blocks: Joi.array().items(block).min(1)
}).xor('text', 'blocks')

export const pageSchema = Joi.object({
  title: words.required(),
  route: words.required(),
  chosenBy: words,
  fields: Joi.object().pattern(Joi.string().pattern(/^\w+$/), field).min(1)
})

/**
 * The words of each block of a field, in order, for the checks.
 *
 * @param {{ text?: string, blocks?: Array<Record<string, string | string[]>> }} entry
 * @returns {string[]}
 */
export function fieldWords(entry) {
  if (entry.text !== undefined) {
    return [entry.text]
  }
  return entry.blocks.flatMap((item) => Object.values(item).flat())
}

/**
 * Every rule a page's content must keep beyond its shape: each {brace} is one
 * the field lists, each listed placeholder is used, and a text field has no
 * link. Returns the problems, in words a content designer can act on.
 *
 * @param {object} page
 * @returns {string[]}
 */
export function checkPage(page) {
  const { error } = pageSchema.validate(page, { abortEarly: false })
  if (error) {
    return error.details.map((detail) => detail.message)
  }
  return Object.values(page.fields).flatMap((entry) => checkField(entry))
}

const targetProblem = (target) =>
  LINK_TARGET.test(target)
    ? null
    : 'a link must go to an address that starts with https:// or /, with no spaces or hidden characters'

/** What is wrong with a sentence's link, if anything. */
function linkProblem(sentence, linksAllowed, problemWith) {
  const { target, after } = splitLink(sentence)
  if (target === undefined) {
    return null
  }
  if (!linksAllowed) {
    return 'a link cannot go here'
  }
  if (splitLink(after).target !== undefined) {
    return 'only one link can go here'
  }
  return problemWith(target)
}

/**
 * One field's problems, as checkPage gives them.
 *
 * @param {object} entry its `links` says whether a text field can hold a link,
 *   as some of error-text.yaml's can
 * @param {(target: string) => string | null} [problemWith] what is wrong with
 *   where a link goes. The default takes the addresses a page's words can use
 * @returns {string[]}
 */
export function checkField(entry, problemWith = targetProblem) {
  const allowed = entry.placeholders ?? []
  const all = fieldWords(entry)
  const used = new Set(
    all.flatMap((w) => [...w.matchAll(BRACES)].map((m) => m[1]))
  )
  const problems = []
  for (const name of used) {
    if (!allowed.includes(name)) {
      problems.push(
        `${entry.label}: {${name}} is not a value this page fills in`
      )
    }
  }
  for (const name of allowed) {
    if (!used.has(name)) {
      problems.push(
        `${entry.label}: {${name}} has been removed, but the page needs it`
      )
    }
  }
  const linksAllowed = entry.blocks !== undefined || entry.links === true
  return [
    ...problems,
    ...all
      .map((sentence) => linkProblem(sentence, linksAllowed, problemWith))
      .filter(Boolean)
      .map((problem) => `${entry.label}: ${problem}`)
  ]
}

/**
 * Read and check every page's content file.
 *
 * @param {string} [dir]
 * @returns {Record<string, object>} keyed by page id (the file's name)
 */
export function loadPages(dir = PAGES_DIR) {
  const pages = {}
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.yaml'))) {
    const id = path.basename(file, '.yaml')
    const page = load(readFileSync(path.join(dir, file), 'utf8'))
    const problems = checkPage(page)
    if (problems.length > 0) {
      throw new Error(`${file}: ${problems.join('; ')}`)
    }
    pages[id] = page
  }
  return pages
}

const escapeHtml = (value) => nunjucks.lib.escape(`${value}`)

/**
 * Fill a sentence's {braces} with values, escaped.
 */
function fill(sentence, values) {
  return sentence
    .split(BRACES)
    .map((part, index) => {
      // split with one capture group puts each brace's name at an odd index
      if (index % 2 === 0) {
        return escapeHtml(part)
      }
      const value = Object.hasOwn(values, part) ? values[part] : `{${part}}`
      return escapeHtml(value)
    })
    .join('')
}

function sentenceHtml(sentence, values) {
  const { before, linkText, target, after } = splitLink(sentence)
  if (target === undefined) {
    return fill(before, values)
  }
  return `${fill(before, values)}<a class="govuk-link" href="${escapeHtml(target)}">${fill(linkText, values)}</a>${fill(after, values)}`
}

function blockHtml(item, values) {
  if (item.bullets) {
    const items = item.bullets
      .map((b) => `<li>${sentenceHtml(b, values)}</li>`)
      .join('')
    return `<ul class="govuk-list govuk-list--bullet">${items}</ul>`
  }
  if (item.inset) {
    return `<div class="govuk-inset-text">${sentenceHtml(item.inset, values)}</div>`
  }
  if (item.warning) {
    return `<div class="govuk-warning-text"><span class="govuk-warning-text__icon" aria-hidden="true">!</span><strong class="govuk-warning-text__text"><span class="govuk-visually-hidden">Warning</span>${sentenceHtml(item.warning, values)}</strong></div>`
  }
  return `<p class="govuk-body">${sentenceHtml(item.paragraph, values)}</p>`
}

/**
 * A page's content, ready for its template: a text field as its words, a
 * blocks field as the GOV.UK markup of its blocks. Both are marked safe, as
 * every word and value in them has been escaped here.
 *
 * @param {object} page
 * @param {Record<string, string | number>} [values]
 */
export function resolvePage(page, values = {}) {
  const resolved = {}
  for (const [key, entry] of Object.entries(page.fields)) {
    const html =
      entry.text === undefined
        ? entry.blocks.map((item) => blockHtml(item, values)).join('')
        : fill(entry.text, values)
    resolved[key] = new nunjucks.runtime.SafeString(html)
  }
  return resolved
}

let everyPage

/** Every page's content, read once. */
export function allPages() {
  everyPage ??= loadPages()
  return everyPage
}

/**
 * The content of one page, for its template. The nunjucks global of the same
 * name.
 *
 * @param {string} id
 * @param {Record<string, string | number>} [values]
 */
export function pageContent(id, values = {}) {
  const page = allPages()[id]
  if (!page) {
    throw new Error(`No content file for page "${id}" in ${PAGES_DIR}`)
  }
  return resolvePage(page, values)
}

/**
 * One text field's words, plain, for a controller: a tab title, say. A
 * template escapes them, and the values in them, as it does any other text.
 *
 * @param {string} id
 * @param {string} key
 * @param {Record<string, string | number>} [values] for its {placeholders}
 */
export function pageText(id, key, values = {}) {
  const entry = allPages()[id]?.fields[key]
  if (entry?.text === undefined) {
    throw new Error(`Page "${id}" has no text field "${key}"`)
  }
  return entry.text.replaceAll(BRACES, (_, name) => {
    if (!Object.hasOwn(values, name)) {
      throw new Error(`Page "${id}": no value for {${name}} in "${key}"`)
    }
    return `${values[name]}`
  })
}

/**
 * A page's text fields, for code that shows several of them.
 *
 * @param {string} id
 * @returns {(key: string, values?: Record<string, string | number>) => string}
 */
export const pageTextOf = (id) => (key, values) => pageText(id, key, values)
