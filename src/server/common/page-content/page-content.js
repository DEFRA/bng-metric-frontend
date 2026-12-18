import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

import Joi from 'joi'
import { load } from 'js-yaml'
import nunjucks from 'nunjucks'

import { splitLink } from '../error-text/links.js'

// SPIKE: the words on a page live in one YAML file per page, in pages/, so a
// content designer can change them without touching a template. A template
// reads them with {% set content = pageContent('home', { name: value }) %}
// and uses content.heading, or content.body for a field of typed blocks, which
// comes as their GOV.UK markup. The local content editor (scripts/content-editor) reads and
// writes the same files, so what it shows is what the service serves.
//
// A file's shape
//
//   title:  the page's name in the editor
//   route:  where the page is in the service, for the editor to show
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
//   cannot, as it often goes in a button or a label, unless it says `links`.
//
// A field's `group` gathers it with others under one heading in the content
// editor, such as each problem's words on the drop-out page.

export const PAGES_DIR = path.join(import.meta.dirname, 'pages')

const BRACES = /\{(\w+)\}/g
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
  group: words,
  links: Joi.boolean(),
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
  return Object.entries(page.fields).flatMap(([key, entry]) =>
    checkField(key, entry)
  )
}

function checkField(key, entry) {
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
  if (entry.text !== undefined) {
    const { target, after } = splitLink(entry.text)
    if (target !== undefined && !entry.links) {
      problems.push(`${entry.label}: a link cannot go here`)
    } else if (target !== undefined && splitLink(after).target !== undefined) {
      problems.push(`${entry.label}: only one link can go here`)
    }
  }
  return problems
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

const escape = (value) => nunjucks.lib.escape(`${value}`)

/**
 * Fill a sentence's {braces} with values, escaped. When marking, each value
 * is shown as a value, so the editor can tell it apart from the words.
 */
function fill(sentence, values, mark) {
  return sentence
    .split(BRACES)
    .map((part, index) => {
      // split with one capture group puts each brace's name at an odd index
      if (index % 2 === 0) {
        return escape(part)
      }
      const value = Object.hasOwn(values, part) ? values[part] : `{${part}}`
      return mark
        ? `<span class="ce-var" title="Filled in by the page: {${part}}">${escape(value)}</span>`
        : escape(value)
    })
    .join('')
}

function sentenceHtml(sentence, values, mark) {
  const { before, linkText, target, after } = splitLink(sentence)
  if (target === undefined) {
    return fill(before, values, mark)
  }
  return `${fill(before, values, mark)}<a class="govuk-link" href="${escape(target)}">${fill(linkText, values, mark)}</a>${fill(after, values, mark)}`
}

function blockHtml(item, values, mark) {
  if (item.bullets) {
    const items = item.bullets
      .map((b) => `<li>${sentenceHtml(b, values, mark)}</li>`)
      .join('')
    return `<ul class="govuk-list govuk-list--bullet">${items}</ul>`
  }
  if (item.inset) {
    return `<div class="govuk-inset-text">${sentenceHtml(item.inset, values, mark)}</div>`
  }
  if (item.warning) {
    return `<div class="govuk-warning-text"><span class="govuk-warning-text__icon" aria-hidden="true">!</span><strong class="govuk-warning-text__text"><span class="govuk-visually-hidden">Warning</span>${sentenceHtml(item.warning, values, mark)}</strong></div>`
  }
  return `<p class="govuk-body">${sentenceHtml(item.paragraph, values, mark)}</p>`
}

/**
 * A page's content, ready for its template: a text field as its words, a
 * blocks field as the GOV.UK markup of its blocks. Both are marked safe, as
 * every word and value in them has been escaped here.
 *
 * With mark, each field is wrapped in a span the content editor finds it by:
 * the page's id and the field's key.
 *
 * @param {object} page
 * @param {Record<string, string | number>} [values]
 * @param {{ mark?: boolean }} [options]
 */
export function resolvePage(page, values = {}, { mark = false, id = '' } = {}) {
  const resolved = {}
  for (const [key, entry] of Object.entries(page.fields)) {
    const html =
      entry.text === undefined
        ? entry.blocks.map((item) => blockHtml(item, values, mark)).join('')
        : fill(entry.text, values, mark)
    const tag = entry.text === undefined ? 'div' : 'span'
    resolved[key] = new nunjucks.runtime.SafeString(
      mark
        ? `<${tag} class="ce-field" data-ce-page="${id}" data-ce="${key}">${html}</${tag}>`
        : html
    )
  }
  return resolved
}

let pages

/** Every page's content, read once. */
export function allPages() {
  pages ??= loadPages()
  return pages
}

/**
 * The content of one page, for its template. The nunjucks global of the same
 * name. The content editor swaps it for one that reads its unsaved changes.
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
 * One text field's words, plain, for a controller: a tab title, say.
 *
 * @param {string} id
 * @param {string} key
 */
export function pageText(id, key) {
  const entry = allPages()[id]?.fields[key]
  if (entry?.text === undefined) {
    throw new Error(`Page "${id}" has no text field "${key}"`)
  }
  return entry.text
}
