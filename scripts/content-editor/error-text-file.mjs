// SPIKE: writing edited words back into error-text.yaml. Only the words of
// each changed entry are replaced, where they are in the file, so its
// comments, order and line breaks are kept; a folded entry (">-") stays
// folded. The file's own checks must accept the result, or nothing is
// written.

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { load } from 'js-yaml'
import { isScalar, parseDocument, Scalar, stringify } from 'yaml'

import {
  ERROR_TEXT_FILE,
  parseErrorText
} from '../../src/server/common/error-text/error-text.js'
import { checkDropoutCopy } from '../../src/server/error-file/dropout-copy.js'

// The file folds its long entries at this column.
const FOLD_AT = 80

/** The file's sections, as read. */
export const readErrorText = () => load(readFileSync(ERROR_TEXT_FILE, 'utf8'))

/** Words folded over lines of the file, indented as the entry was. */
function folded(text, header, indent) {
  const lines = []
  let line = ''
  for (const word of text.split(' ')) {
    if (line && indent.length + line.length + 1 + word.length > FOLD_AT) {
      lines.push(line)
      line = word
    } else {
      line = line ? `${line} ${word}` : word
    }
  }
  lines.push(line)
  return `${header}\n${lines.map((l) => indent + l).join('\n')}\n`
}

// Words a folded entry cannot hold as typed.
const UNFOLDABLE = /[\n#]|: |^\s|\s$/

/**
 * What goes where the scalar was, for these words: folded, as the entry was
 * or when the words run past the fold, or on one line.
 */
function replacement(source, node, text) {
  const was = source.slice(node.range[0], node.range[1])
  // A block scalar's range takes in its last line break; keep it.
  const ending = was.endsWith('\n') ? '\n' : ''
  const lineStart = source.lastIndexOf('\n', node.range[0]) + 1
  const value = stringify(text, { lineWidth: 0 }).trimEnd()
  const column = node.range[0] - lineStart
  if (!UNFOLDABLE.test(text)) {
    if (node.type === Scalar.BLOCK_FOLDED) {
      const [header, first] = was.split('\n')
      return folded(text, header, /^\s*/.exec(first)[0])
    }
    if (column + value.length > FOLD_AT) {
      const keyIndent = /^\s*/.exec(source.slice(lineStart))[0]
      return folded(text, '>-', `${keyIndent}  `).slice(
        0,
        ending ? undefined : -1
      )
    }
  }
  return value + ending
}

/**
 * Write words into error-text.yaml.
 *
 * @param {Array<{ path: Array<string>, text: string }>} entries - every
 *   entry the editor shows: each path is a scalar in the file, or a mapping
 *   with the words in its `text`
 * @param {string} root - the project, to name the file written
 * @returns {string} the file written, relative to root
 */
export function writeErrorText(entries, root) {
  const source = readFileSync(ERROR_TEXT_FILE, 'utf8')
  const doc = parseDocument(source)
  const edits = []
  for (const { path: at, text } of entries) {
    const found = doc.getIn(at, true)
    const node = isScalar(found) ? found : doc.getIn([...at, 'text'], true)
    if (node.value !== text) {
      edits.push({
        from: node.range[0],
        to: node.range[1],
        text: replacement(source, node, text)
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
  checkDropoutCopy(load(updated).upload)
  writeFileSync(ERROR_TEXT_FILE, updated)
  return path.relative(root, ERROR_TEXT_FILE)
}
