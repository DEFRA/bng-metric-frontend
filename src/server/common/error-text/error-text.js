import { readFileSync } from 'node:fs'
import path from 'node:path'

import Joi from 'joi'
import { load } from 'js-yaml'

import { splitLink } from './links.js'
import {
  WORDING,
  forbiddenWhenNone,
  logErrorTextWarnings,
  shownWordingField,
  wordingField,
  wordsUnlessNone
} from './wording.js'

// Every message a customer can see when the service refuses something lives
// in error-text.yaml, for product, BAs and UCD to review in one place. This
// module reads it once and checks the sections it serves, so a slip in an
// edit fails the tests and the server's start rather than a user's page. The
// drop-out page's section, upload, has a shape of its own, which
// error-file/dropout-copy.js checks.

export const ERROR_TEXT_FILE = path.join(import.meta.dirname, 'error-text.yaml')

const text = Joi.string().pattern(/\S/)
const code = Joi.string().pattern(/^[A-Z][A-Z0-9_]*$/)

// The error summary and the inline message say different things by design.
// An entry with no wording yet has neither, and the page shows its generic
// error.
const message = Joi.object({
  wording: wordingField,
  summary: wordsUnlessNone(text),
  inline: wordsUnlessNone(text)
}).and('summary', 'inline')

// A refusal no one field can put right: shown in the error summary only.
const summaryOnlyMessage = Joi.object({
  wording: wordingField,
  summaryOnly: wordsUnlessNone(text)
})

// A form field's message is one text that the error summary and the inline
// message both show, either alone or as `text` beside a `wording` field, or a
// pair. One with no wording yet has none of them, and shows common.unworded.
const formMessage = Joi.alternatives().conditional(Joi.string(), {
  then: text,
  otherwise: Joi.object({
    wording: wordingField,
    text: forbiddenWhenNone(text),
    summary: forbiddenWhenNone(text),
    inline: forbiddenWhenNone(text)
  })
    .and('summary', 'inline')
    .oxor('text', 'summary')
    // Only "none" frees a rule of its words, as for wordsUnlessNone.
    .when(Joi.object({ wording: Joi.invalid(WORDING.NONE) }).unknown(), {
      then: Joi.object().or('text', 'summary')
    })
})

// A {name} in a message, filled in by the page from a value it knows.
const BRACES = /\{(\w+)\}/g

/**
 * Where a page's [link text](target) can go: the service's home page, or the
 * statutory metric tool, whose address is the drop-out page's (upload.links),
 * so the two cannot drift apart.
 */
export const PAGE_LINK_TARGETS = Object.freeze(['home', 'metric-tool'])
const HOME_HREF = '/'

// The pages show the words as text, so markup would show as typed.
const plainText = text.pattern(/[<>]/, { invert: true, name: 'no HTML' })

const pageLine = plainText.custom((line, helpers) => {
  const { target } = splitLink(line)
  return target === undefined || PAGE_LINK_TARGETS.includes(target)
    ? line
    : helpers.message(`links to "${target}", which is not a page link target`)
})

// A page of pages: its heading, the tab's title, its paragraphs, and a button
// with the lines under it, for a page whose template has one.
const errorPage = Joi.object({
  wording: shownWordingField,
  title: plainText,
  // The browser tab's title, where it is not the heading.
  tabTitle: plainText,
  body: Joi.array().items(pageLine).min(1),
  // A page that offers one action, such as signing in again, as a button
  // after its body, and the lines that follow the button.
  button: plainText,
  afterButton: Joi.array().items(pageLine).min(1)
})
  .or('title', 'body')
  .with('afterButton', 'button')

// Common text is what other entries fall back to, and a file check message
// is the upload page's only words for what went wrong, so each always has
// words: alone, or as `text` beside a `wording` field.
const shownText = Joi.alternatives().conditional(Joi.string(), {
  then: plainText,
  otherwise: Joi.object({
    wording: shownWordingField,
    text: plainText.required()
  })
})

const errorTextSchema = Joi.object({
  common: Joi.object({
    summaryTitle: shownText.required(),
    unworded: shownText.required()
  }).required(),
  fileCheck: Joi.object().pattern(Joi.string(), shownText).required(),
  upload: Joi.object().required(),
  // Chosen by shape, so a slip names the field it is in: "inline is
  // required" rather than "matches none of the allowed types".
  edit: Joi.object()
    .pattern(
      code,
      Joi.alternatives().conditional(
        Joi.object({ summaryOnly: Joi.exist() }).unknown(),
        { then: summaryOnlyMessage, otherwise: message }
      )
    )
    .required(),
  forms: Joi.object()
    .pattern(Joi.string(), Joi.object().pattern(Joi.string(), formMessage))
    .required(),
  pages: Joi.object({
    // Its template always shows the button, so the page cannot lose it.
    sessionExpired: errorPage.keys({ button: plainText.required() })
  })
    .pattern(Joi.string(), errorPage)
    .required(),
  habitat: Joi.object()
    .pattern(
      Joi.string(),
      Joi.object({
        wording: shownWordingField,
        heading: plainText.required(),
        text: plainText.required()
      })
    )
    .required(),
  actions: Joi.object()
    .pattern(
      Joi.string(),
      Joi.object({
        wording: shownWordingField,
        description: plainText.required(),
        linkText: plainText.required()
      })
    )
    .required()
})

/**
 * Read and check an error text file. Exported so a test can feed it a broken
 * one.
 *
 * @param {string} source - YAML text
 */
export function parseErrorText(source) {
  const { value, error, warning } = errorTextSchema.validate(load(source), {
    abortEarly: false
  })
  if (error) {
    throw new Error(`error-text.yaml is not valid: ${error.message}`)
  }
  logErrorTextWarnings(warning)
  return value
}

/**
 * The words of an entry given as words alone, or as `text` beside a
 * `wording` field.
 *
 * @param {string | { text?: string }} entry
 */
function wordsOf(entry) {
  return typeof entry === 'string' ? entry : entry.text
}

export const errorText = parseErrorText(readFileSync(ERROR_TEXT_FILE, 'utf8'))

/**
 * The wording for an edit the backend refused with `errorCode`, or null when
 * it has none yet: an entry with no words, or no entry. A refusal no one field
 * can put right has `summaryOnly` in place of `summary` and `inline`.
 *
 * @param {string} errorCode
 * @returns {{ summary: string, inline: string } | { summaryOnly: string } | null}
 */
export function editErrorText(errorCode) {
  const entry = Object.hasOwn(errorText.edit, errorCode ?? '')
    ? errorText.edit[errorCode]
    : null
  if (entry?.summaryOnly) {
    return { summaryOnly: entry.summaryOnly }
  }
  return entry?.summary
    ? { summary: entry.summary, inline: entry.inline }
    : null
}

/**
 * Fill each {name} in `template` from `values`. Throws when one has no value,
 * so a page that forgets one fails as it loads, not when a user meets it.
 *
 * @param {string} template
 * @param {Record<string, string | number>} values
 * @returns {string}
 */
export function fillErrorText(template, values) {
  return template.replaceAll(BRACES, (_, name) => {
    if (!Object.hasOwn(values, name)) {
      throw new Error(
        `error-text.yaml: no value for {${name}} in "${template}"`
      )
    }
    return `${values[name]}`
  })
}

/**
 * A form rule's summary and inline wording: the same words for both when it
 * has one text, and common.unworded when it has no wording yet.
 *
 * @param {string | { text?: string, summary?: string, inline?: string }} entry
 */
function formWords(entry) {
  if (typeof entry === 'string' || entry.text) {
    const words = wordsOf(entry)
    return { summary: words, inline: words }
  }
  if (entry.summary) {
    return { summary: entry.summary, inline: entry.inline }
  }
  const unworded = commonErrorText('unworded')
  return { summary: unworded, inline: unworded }
}

/**
 * A form field's validation wording, with any {braces} filled in from
 * `values`. Throws when the file has no such rule, so a page that names a
 * missing one fails as it loads, not when a user meets it.
 *
 * @param {string} field
 * @param {string} rule
 * @param {Record<string, string | number>} [values]
 * @returns {{ summary: string, inline: string }}
 */
export function formErrorText(field, rule, values = {}) {
  const entry = errorText.forms[field]?.[rule]
  if (!entry) {
    throw new Error(`error-text.yaml has no forms.${field}.${rule}`)
  }
  const { summary, inline } = formWords(entry)
  return {
    summary: fillErrorText(summary, values),
    inline: fillErrorText(inline, values)
  }
}

/**
 * The upload page's message for a file check the service could not start or
 * finish. Throws when the file has no such rule, so a page that names a
 * missing one fails as it loads, not when a user meets it.
 *
 * @param {string} rule
 * @returns {string}
 */
export function fileCheckErrorText(rule) {
  if (!Object.hasOwn(errorText.fileCheck, rule)) {
    throw new Error(`error-text.yaml has no fileCheck.${rule}`)
  }
  return wordsOf(errorText.fileCheck[rule])
}

/**
 * Text error-text.yaml's common section holds, shared by every page.
 *
 * @param {'summaryTitle' | 'unworded'} key
 * @returns {string}
 */
export function commonErrorText(key) {
  return wordsOf(errorText.common[key])
}

/**
 * Words for an error saved against a habitat, by the field the backend saves
 * it in: the heading of the Errors panel that lists it, and the error itself.
 * Throws when the file has no such entry, so a page that names a missing one
 * fails as it loads, not when a user meets it.
 *
 * @param {string} key
 * @returns {{ heading: string, text: string }}
 */
export function habitatErrorText(key) {
  if (!Object.hasOwn(errorText.habitat, key)) {
    throw new Error(`error-text.yaml has no habitat.${key}`)
  }
  const entry = errorText.habitat[key]
  return { heading: entry.heading, text: entry.text }
}

/**
 * The Project Summary's Actions row for a habitat with an error saved
 * against it, by the field the backend saves the error in, with its {braces}
 * filled in from `values`. Throws when the file has no such row, so a page
 * that names a missing one fails as it loads, not when a user meets it.
 *
 * @param {string} key
 * @param {Record<string, string | number>} [values]
 * @returns {{ description: string, linkText: string }}
 */
export function actionErrorText(key, values = {}) {
  if (!Object.hasOwn(errorText.actions, key)) {
    throw new Error(`error-text.yaml has no actions.${key}`)
  }
  const { description, linkText } = errorText.actions[key]
  return {
    description: fillErrorText(description, values),
    linkText: fillErrorText(linkText, values)
  }
}

/**
 * A page of pages, with its {braces} filled in from `values`: its title, its
 * tab's title (its own, or else the title), each
 * body line as the text before its link, the link, and the text after, and its
 * button, with the lines after it, where it has one. Throws when the file has
 * no such page, so a page that names a missing one fails as it loads, not when
 * a user meets it.
 *
 * @param {string} key
 * @param {Record<string, string | number>} [values]
 * @returns {{ title?: string, tabTitle?: string, body: PageLine[], button?: string, afterButton?: PageLine[] }}
 */
export function pageErrorText(key, values = {}) {
  const page = errorText.pages[key]
  if (!page) {
    throw new Error(`error-text.yaml has no pages.${key}`)
  }
  return fillPage(page, values)
}

/**
 * @typedef {{ before: string, link?: { text: string, href: string }, after?: string }} PageLine
 */

/**
 * pageErrorText's work on one page. A line is split at its link before it is
 * filled in, so a value holding "[" or "](" stays text. Exported so a test can
 * give it a page whose values hold link syntax, which no page in the file has.
 *
 * @param {{ title?: string, tabTitle?: string, body?: string[], button?: string, afterButton?: string[] }} page
 * @param {Record<string, string | number>} values
 */
export function fillPage(page, values) {
  return {
    ...(page.title ? { title: fillErrorText(page.title, values) } : {}),
    // The tab's title: the page's own, or its heading. Every page that shows
    // one takes it from here, so a tabTitle in the file is never ignored.
    ...(page.tabTitle || page.title
      ? { tabTitle: fillErrorText(page.tabTitle ?? page.title, values) }
      : {}),
    body: fillLines(page.body, values),
    ...(page.button ? { button: fillErrorText(page.button, values) } : {}),
    ...(page.afterButton
      ? { afterButton: fillLines(page.afterButton, values) }
      : {})
  }
}

/**
 * @param {string[] | undefined} lines
 * @param {Record<string, string | number>} values
 * @returns {PageLine[]}
 */
function fillLines(lines, values) {
  return (lines ?? []).map((line) => {
    const { before, linkText, target, after } = splitLink(line)
    return target === undefined
      ? { before: fillErrorText(before, values) }
      : {
          before: fillErrorText(before, values),
          link: {
            text: fillErrorText(linkText, values),
            href: target === 'home' ? HOME_HREF : errorText.upload.links[target]
          },
          after: fillErrorText(after, values)
        }
  })
}
