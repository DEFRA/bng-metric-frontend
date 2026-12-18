// SPIKE: the forms section of error-text.yaml, as one more page of fields in
// the content editor. Each rule of each form field (projectName.required, say)
// is a field. The file keeps its own shape and checks: the editor writes only
// the words of a rule back (error-text-file.mjs).

import { readErrorText, writeErrorText } from './error-text-file.mjs'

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
  const { forms } = readErrorText()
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
 * Write the edited words into error-text.yaml (error-text-file.mjs).
 *
 * @returns {string} the file written, relative to root
 */
export function saveFormErrors(page, root) {
  return writeErrorText(
    Object.entries(page.fields).map(([key, entry]) => ({
      path: ['forms', ...key.split(SEPARATOR)],
      text: entry.text
    })),
    root
  )
}

/** The key of a form rule's field on the form errors page. */
export const formErrorKey = (field, rule) => `${field}${SEPARATOR}${rule}`
