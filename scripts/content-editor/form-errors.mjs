// SPIKE: the forms section of error-text.yaml, as one more page of fields in
// the content editor. Each rule of each form field (projectName.required, say)
// is a field. The file keeps its own shape and checks: the editor writes only
// the words of a rule back, and the file's own parser must accept the result.

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { load } from 'js-yaml'
import { isScalar, parseDocument, stringify } from 'yaml'

import {
  ERROR_TEXT_FILE,
  parseErrorText
} from '../../src/server/common/error-text/error-text.js'

export const FORM_ERRORS_ID = 'form-errors'

const SEPARATOR = '__'
const BRACES = /\{(\w+)\}/g

/** projectName → Project name, tooLong → too long */
function words(name) {
  const spaced = name.replaceAll(/([A-Z])/g, ' $1').toLowerCase()
  return spaced.trim()
}

const sentence = (name) => {
  const text = words(name)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** The words of a rule, given alone or as `text` beside `wording`. */
function rulesText(value) {
  return typeof value === 'string' ? value : value?.text
}

/**
 * The forms section as a content page: one text field for each rule with
 * words. A rule with a summary and an inline message is left out of the
 * spike.
 */
export function loadFormErrors() {
  const { forms } = load(readFileSync(ERROR_TEXT_FILE, 'utf8'))
  const fields = {}
  for (const [field, rules] of Object.entries(forms)) {
    for (const [rule, value] of Object.entries(rules)) {
      const text = rulesText(value)
      if (!text) {
        continue
      }
      const placeholders = [
        ...new Set([...text.matchAll(BRACES)].map((m) => m[1]))
      ]
      fields[`${field}${SEPARATOR}${rule}`] = {
        label: `${sentence(field)}: ${words(rule)}${value?.wording ? ` (${value.wording} wording)` : ''}`,
        text,
        ...(placeholders.length ? { placeholders } : {})
      }
    }
  }
  return {
    title: 'Form error messages',
    route: 'Any form field, when what is typed is refused',
    chosenBy: 'the form field and the rule what was typed breaks',
    fields
  }
}

/**
 * Write the edited words into error-text.yaml, and only if the file's own
 * checks accept the result. Only the words of each changed rule are replaced,
 * where they are in the file, so its comments and line breaks are kept.
 *
 * @returns {string} the file written, relative to root
 */
export function saveFormErrors(page, root) {
  const source = readFileSync(ERROR_TEXT_FILE, 'utf8')
  const doc = parseDocument(source)
  const edits = []
  for (const [key, entry] of Object.entries(page.fields)) {
    const [field, rule] = key.split(SEPARATOR)
    const existing = doc.getIn(['forms', field, rule], true)
    const node = isScalar(existing)
      ? existing
      : doc.getIn(['forms', field, rule, 'text'], true)
    if (node.value !== entry.text) {
      edits.push({
        from: node.range[0],
        to: node.range[1],
        text: stringify(entry.text, { lineWidth: 0 }).trimEnd()
      })
    }
  }
  const updated = edits
    .sort((a, b) => b.from - a.from)
    .reduce(
      (text, edit) =>
        text.slice(0, edit.from) + edit.text + text.slice(edit.to),
      source
    )
  parseErrorText(updated)
  writeFileSync(ERROR_TEXT_FILE, updated)
  return path.relative(root, ERROR_TEXT_FILE)
}

/** The key of a form rule's field on the form errors page. */
export const formErrorKey = (field, rule) => `${field}${SEPARATOR}${rule}`
