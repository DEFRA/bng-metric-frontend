// The words the content editor edits: every page's content file, and
// error-text.yaml. It holds each as it is in its file and as the content
// designer has it now, checks what is typed, and saves it.
//
// Importing this module puts a token in place of every field's words where
// the service reads them (tokens.mjs), so it has to be imported before any of
// the service's code that keeps words as it loads. Only the editor runs with
// the tokens: nothing here is part of the deployed service.

import './service-env.mjs'

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { parseDocument } from 'yaml'

import {
  ERROR_TEXT_FILE,
  errorText,
  parseErrorText
} from '../../src/server/common/error-text/error-text.js'
import {
  PAGES_DIR,
  allPages,
  checkField,
  checkPage,
  fieldWords,
  loadPages
} from '../../src/server/common/page-content/page-content.js'
import {
  ERROR_TEXT_ID,
  errorTextFields,
  linkProblem,
  setAt
} from './error-text-fields.mjs'
import { linkedToken, namesIn, token } from './tokens.mjs'

const HOME = 'home'
const UPLOAD = 'upload'

const readSource = () => readFileSync(ERROR_TEXT_FILE, 'utf8')

function loadAll() {
  const errors = errorTextFields(readSource())
  return {
    files: { ...loadPages(), [ERROR_TEXT_ID]: errors.page },
    lines: errors.lines
  }
}

let { files: saved, lines } = loadAll()
let drafts = structuredClone(saved)

/** What is wrong with words not taken into the drafts, by "page:field". */
const refused = new Map()

const idOf = (page, key) => `${page}:${key}`

/** A field as it is now, by "page:field". */
export function draftOf(id) {
  const [page, key] = id.split(':')
  return drafts[page].fields[key]
}

// ------------------------------------------------------------------- tokens

/** Whether the service lays the link of a line of words out itself. */
const isUploadLine = ({ paths: [[section]] }) => section === UPLOAD

/** Put the tokens where the service reads the pages' words. */
function giveServicePages() {
  for (const [page, { fields }] of Object.entries(allPages())) {
    for (const [key, entry] of Object.entries(fields)) {
      const names = namesIn(fieldWords(entry).join(' '))
      fields[key] = { label: entry.label, text: token(idOf(page, key), names) }
    }
  }
}

/** Put the tokens where the service reads error-text.yaml's words. */
function giveServiceErrorText() {
  for (const [key, line] of lines) {
    const id = idOf(ERROR_TEXT_ID, key)
    const { text } = draftOf(id)
    const words = isUploadLine(line)
      ? linkedToken(id, text)
      : token(id, namesIn(text))
    for (const at of line.paths) {
      setAt(errorText, at, words)
    }
  }
}

giveServicePages()
giveServiceErrorText()

// Loaded only now, as they check and copy their section of the error text.
const { checkDropoutCopy, dropoutCopy } =
  await import('../../src/server/error-file/dropout-copy.js')
const { writeErrorText } = await import('./error-text-file.mjs')

/** The drop-out page's sentences again, as a draft can move their links. */
function giveServiceUploadText() {
  for (const [key, line] of lines) {
    if (isUploadLine(line)) {
      const id = idOf(ERROR_TEXT_ID, key)
      const words = linkedToken(id, draftOf(id).text)
      for (const [, ...at] of line.paths) {
        setAt(dropoutCopy, at, words)
      }
    }
  }
}

/** Where a link an error page's words hold goes. */
export const linkHref = (target) =>
  target === HOME ? '/' : (dropoutCopy.links[target] ?? target)

// ------------------------------------------------------------------ editing

/** Error-text.yaml's sections, with some fields as they are now. */
export function draftErrorText(fields = drafts[ERROR_TEXT_ID].fields) {
  const sections = parseDocument(readSource()).toJS()
  for (const [key, { paths }] of lines) {
    paths.forEach((at) => setAt(sections, at, fields[key].text))
  }
  return sections
}

/** What error-text.yaml's own checks say about some fields. */
function errorTextProblems(fields) {
  try {
    const sections = draftErrorText(fields)
    checkDropoutCopy(sections.upload)
    parseErrorText(JSON.stringify(sections))
    return []
  } catch (error) {
    return [error.message]
  }
}

/** Whether a field, or one of its blocks, has been left with no words. */
function hasNoWords(entry) {
  const parts = entry.blocks
    ? entry.blocks.map((block) => Object.values(block).flat().join(''))
    : [entry.text]
  return parts.length === 0 || parts.some((words) => !words?.trim())
}

function problemsWith(page, key, entry) {
  if (hasNoWords(entry)) {
    return [`${entry.label}: enter some words`]
  }
  const fields = { ...drafts[page].fields, [key]: entry }
  if (page !== ERROR_TEXT_ID) {
    return checkPage({ ...drafts[page], fields })
  }
  const [[section]] = lines.get(key).paths
  const problems = checkField(entry, (target) => linkProblem(section, target))
  return problems.length > 0 ? problems : errorTextProblems(fields)
}

/**
 * Take the words typed for a field. Words with a problem are not taken: the
 * pages go on showing the last ones without any.
 *
 * @param {string} id "page:field"
 * @param {{ text?: string, blocks?: object[] }} words
 * @returns {string[]} the problems
 */
export function edit(id, { text, blocks }) {
  const [page, key] = id.split(':')
  const current = draftOf(id)
  // A field stays a line of text, or stays blocks: the file cannot hold both.
  const entry = current.blocks
    ? { ...current, blocks: blocks ?? [] }
    : { ...current, text: text ?? '' }
  const problems = problemsWith(page, key, entry)
  if (problems.length > 0) {
    refused.set(id, problems)
    return problems
  }
  refused.delete(id)
  drafts[page].fields[key] = entry
  if (page === ERROR_TEXT_ID) {
    giveServiceUploadText()
  }
  return []
}

/** Whether there is a field with this "page:field". */
export function hasField(id) {
  const [page, key] = id.split(':')
  return (
    Object.hasOwn(drafts, page) && Object.hasOwn(drafts[page].fields, key ?? '')
  )
}

const wordsOf = ({ text, blocks }) => JSON.stringify(text ?? blocks)

/** The fields of a file whose words are not saved yet. */
const changedKeys = (page) =>
  Object.keys(drafts[page].fields).filter(
    (key) =>
      wordsOf(drafts[page].fields[key]) !== wordsOf(saved[page].fields[key])
  )

/** Every field whose words are not saved yet, as "page:field". */
export const changedFields = () =>
  Object.keys(drafts).flatMap((page) =>
    changedKeys(page).map((key) => idOf(page, key))
  )

/** Every file of words, as it is now. */
export const currentFiles = () => drafts

/** Every problem with what has been typed. */
export const allProblems = () => [...refused.values()].flat()

/** Put a field back to its saved words. */
export function undo(id) {
  const [page, key] = id.split(':')
  refused.delete(id)
  drafts[page].fields[key] = structuredClone(saved[page].fields[key])
  giveServiceUploadText()
}

/** Forget everything typed since the last save. */
export function discard() {
  refused.clear()
  drafts = structuredClone(saved)
  giveServiceUploadText()
}

/** Forget words that were not taken. */
export const forgetRefused = () => refused.clear()

// ------------------------------------------------------------------- saving

/** Write a page's changed fields into its file, keeping its comments. */
export function writePage(file, fields) {
  const doc = parseDocument(readFileSync(file, 'utf8'))
  for (const [key, { text, blocks }] of Object.entries(fields)) {
    if (blocks) {
      doc.setIn(['fields', key, 'blocks'], doc.createNode(blocks))
    } else {
      doc.setIn(['fields', key, 'text'], text)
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
}

/** Write the changed fields of one file. Returns the file's path. */
function saveFile(page, keys) {
  const { fields } = drafts[page]
  if (page === ERROR_TEXT_ID) {
    writeErrorText(
      keys.flatMap((key) =>
        lines
          .get(key)
          .written.map((at) => ({ path: at, text: fields[key].text }))
      )
    )
    return ERROR_TEXT_FILE
  }
  const file = path.join(PAGES_DIR, `${page}.yaml`)
  writePage(file, Object.fromEntries(keys.map((key) => [key, fields[key]])))
  return file
}

/**
 * Write every changed file.
 *
 * @returns {{ files: string[], moved: boolean }} the files, and whether some
 *   words are now under another field, as when a heading is made the same as
 *   another
 */
export function save() {
  const files = Object.keys(drafts)
    .map((page) => [page, changedKeys(page)])
    .filter(([, keys]) => keys.length > 0)
    .map(([page, keys]) => saveFile(page, keys))
  const before = [...lines.keys()].join()
  ;({ files: saved, lines } = loadAll())
  drafts = structuredClone(saved)
  giveServiceUploadText()
  return { files, moved: [...lines.keys()].join() !== before }
}
