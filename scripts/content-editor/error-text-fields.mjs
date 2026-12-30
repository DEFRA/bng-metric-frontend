// The words of error-text.yaml, as fields of the content editor: every line
// of words in the file, but for the notes on how far each has got.
//
// Words the file gives once and uses again are one field, so that editing
// them cannot set two places apart: an entry that points to another (*name),
// and a section heading of the drop-out page, which the file repeats on each
// problem under it.

import { isAlias, isMap, isScalar, parseDocument } from 'yaml'

import { splitLink } from '../../src/server/common/error-text/links.js'
import { namesIn } from './tokens.mjs'

export const ERROR_TEXT_ID = 'error-text'

const KEY_SEPARATOR = '__'
const SNIPPET_LENGTH = 60

// Not words, or not shown: how far an entry's words have got, what kind of
// problem it is, and the addresses links go to.
const NOT_WORDS = new Set(['wording', 'kind', 'links'])

const LINK_HINTS = {
  upload:
    'One link can go here: [link text](upload) goes back to the upload page, [link text](metric-tool) to the metric tool.',
  pages:
    'One link can go here: [link text](home) goes to the home page, [link text](metric-tool) to the metric tool.'
}
// Where a link can go, by section.
const LINK_TARGETS = {
  upload: ['upload', 'metric-tool'],
  pages: ['home', 'metric-tool']
}
// The words that can hold a link, by section, by the name of their entry.
const LINKED = {
  upload: new Set([
    'intro',
    'introSeveral',
    'noErrorsBody',
    'body',
    'bodySeveral'
  ]),
  pages: new Set(['body', 'afterButton'])
}

const SECTION_GROUPS = {
  common: 'On more than one page',
  fileCheck: 'Checking an uploaded file'
}

const UPLOAD_GROUPS = {
  page: 'The page',
  fileProblem: 'A problem with no words of its own yet',
  names: 'How a habitat is named',
  layers: 'Names of layers',
  stages: 'Names of stages'
}

const LABELS = {
  summary: 'In the error summary',
  inline: 'Beside the field',
  summaryOnly: 'In the error summary',
  title: 'Page heading',
  tabTitle: 'Browser tab title',
  body: 'Words',
  bodySeveral: 'Words, for several habitats (listed below them)',
  button: 'Button',
  afterButton: 'Below the button',
  heading: 'Heading',
  text: 'Words',
  description: 'Description',
  linkText: 'Link',
  subheading: 'Section heading',
  intro: 'Line above the problems, for one',
  introSeveral: 'Line above the problems, for several',
  more: 'Last bullet, for habitats not listed',
  back: 'Back link',
  opensInNewTab: 'Said in a link that opens in a new tab',
  noErrorsHeading: 'Heading, when opened with no problems to show',
  noErrorsBody: 'Words, when opened with no problems to show'
}

/** surveyCompleters → Survey completers */
function sentence(name) {
  const spaced = name
    .replaceAll(/([A-Z])/g, ' $1')
    .toLowerCase()
    .trim()
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

/**
 * What is wrong with where a link goes, if anything.
 *
 * @param {string} section of error-text.yaml
 * @param {string} target
 * @returns {string | null}
 */
export function linkProblem(section, target) {
  const targets = LINK_TARGETS[section] ?? []
  return targets.includes(target)
    ? null
    : `the link goes to (${target}), but it can go only to (${targets.join(') or (')})`
}

/** The start of some words, to name them in a list. */
export function snippet(text) {
  const { before, linkText = '', after = '' } = splitLink(text)
  const words = `${before}${linkText}${after}`
  return words.length > SNIPPET_LENGTH
    ? `${words.slice(0, SNIPPET_LENGTH).trimEnd()}…`
    : words
}

const keyOf = (path) => path.join(KEY_SEPARATOR).replaceAll('-', '_')

/** What a map or a list in the file holds that can be words, by its name. */
const childrenOf = (node) =>
  node.items
    .map((item, index) =>
      isMap(node) ? [item.key.value, item.value] : [index, item]
    )
    .filter(([name]) => !NOT_WORDS.has(name))

/** Every line of words in the file: where it is, and where it is used. */
function findWords(doc) {
  const found = new Map()
  const walk = (node, path) => {
    if (isAlias(node)) {
      found.get(node.resolve(doc)).paths.push(path)
    } else if (isScalar(node)) {
      const { value } = node
      const text = typeof value === 'string' ? value : JSON.stringify(value)
      found.set(node, { text, paths: [path] })
    } else {
      childrenOf(node).forEach(([name, child]) => walk(child, [...path, name]))
    }
  }
  walk(doc.contents, [])
  return [...found.values()].map(({ text, paths }) => ({
    text,
    paths,
    written: [paths[0]]
  }))
}

const isSubheading = ({ paths: [[section, part, , name]] }) =>
  section === 'upload' && part === 'errors' && name === 'subheading'

/** Make each section heading one line of words, used by all its problems. */
function joinSubheadings(lines) {
  const byText = new Map()
  return lines.filter((line) => {
    if (!isSubheading(line)) {
      return true
    }
    const first = byText.get(line.text)
    if (first) {
      first.paths.push(...line.paths)
      first.written.push(...line.written)
      return false
    }
    byText.set(line.text, line)
    return true
  })
}

/** What gathers a line of words with others in the editor. */
function groupOf([section, part, name], upload) {
  if (section === 'upload' && part === 'errors') {
    return `${snippet(upload.errors[name].body)} (${name})`
  }
  if (section === 'upload') {
    return UPLOAD_GROUPS[part]
  }
  if (section === 'edit') {
    return `A change that is refused (${part})`
  }
  return SECTION_GROUPS[section] ?? sentence(part)
}

function labelOf(path) {
  const [section, part] = path
  const name = path.findLast((step) => typeof step !== 'number')
  const label = LABELS[name] ?? sentence(name)
  if (section === 'forms') {
    const [, , rule, message] = path
    return message && message !== 'text'
      ? `${sentence(rule)}: ${LABELS[message].toLowerCase()}`
      : sentence(rule)
  }
  if (section === 'fileCheck' || section === 'common') {
    return sentence(part)
  }
  return typeof path.at(-1) === 'number'
    ? `${label}, ${path.at(-1) + 1}`
    : label
}

function hintOf({ paths }, entry) {
  const [[section]] = paths
  const hints = []
  if (paths.length > 1) {
    hints.push(
      `Shown in ${paths.length} places: changing it changes each of them.`
    )
  }
  if (entry.links) {
    hints.push(LINK_HINTS[section])
  }
  if (entry.interim) {
    hints.push('Interim wording: UCD has not reviewed it.')
  }
  return hints.join(' ')
}

/** Whether the entry a line of words is in says its words are interim. */
const isInterim = (doc, path) =>
  path.some(
    (_, depth) => doc.getIn([...path.slice(0, depth), 'wording']) === 'interim'
  )

function canLink([section, ...rest]) {
  return rest.some((name) => LINKED[section]?.has(name))
}

function toField(line, doc, upload) {
  const [path] = line.paths
  const placeholders = namesIn(line.text)
  const links = canLink(path)
  const hint = hintOf(line, { links, interim: isInterim(doc, path) })
  return {
    label: labelOf(path),
    group: isSubheading(line) ? 'Section headings' : groupOf(path, upload),
    ...(hint && { hint }),
    ...(placeholders.length > 0 && { placeholders }),
    ...(links && { links }),
    text: line.text
  }
}

/**
 * Error-text.yaml as a file of fields.
 *
 * @param {string} source - the file
 * @returns {{ page: object, lines: Map<string, { paths: Array<Array<string | number>>, written: Array<Array<string | number>> }> }}
 *   the fields, and for each, where its words are used and where they are
 *   written
 */
export function errorTextFields(source) {
  const doc = parseDocument(source)
  const { upload } = doc.toJS()
  const lines = joinSubheadings(findWords(doc))
  return {
    page: {
      title: 'Error messages',
      route: 'Wherever the service refuses something',
      fields: Object.fromEntries(
        lines.map((line) => [keyOf(line.paths[0]), toField(line, doc, upload)])
      )
    },
    lines: new Map(lines.map((line) => [keyOf(line.paths[0]), line]))
  }
}

/** Put a value at a path of a plain object. */
export function setAt(object, path, value) {
  const parent = path.slice(0, -1).reduce((at, name) => at[name], object)
  parent[path.at(-1)] = value
}
