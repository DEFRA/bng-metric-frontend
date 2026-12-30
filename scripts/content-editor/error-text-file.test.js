import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { load } from 'js-yaml'
import { parseDocument } from 'yaml'

import { ERROR_TEXT_FILE } from '../../src/server/common/error-text/error-text.js'
import { errorTextFields, setAt } from './error-text-fields.mjs'
import { writeErrorText } from './error-text-file.mjs'

const source = readFileSync(ERROR_TEXT_FILE, 'utf8')
const { page, lines } = errorTextFields(source)

describe('#writeErrorText', () => {
  let folder
  let file

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'error-text-'))
    file = path.join(folder, 'error-text.yaml')
    writeFileSync(file, source)
  })

  afterEach(() => rmSync(folder, { recursive: true }))

  const saved = () => readFileSync(file, 'utf8')

  /** Every line of words in the file, changed. */
  const changeAll = (change) =>
    [...lines].flatMap(([key, { written, paths }]) => {
      const text = change(page.fields[key].text)
      return written.map((at) => ({ path: at, text, paths }))
    })

  test.each([
    ['a few more words', (text) => `${text} now`],
    ['words YAML would read as something else', (text) => `# ${text}: "x"`],
    ['a long sentence', (text) => `${text} ${'and more '.repeat(20)}end`]
  ])('writes every line of words: %s', (_name, change) => {
    const entries = changeAll(change)
    const expected = load(source)
    for (const { paths, text } of entries) {
      paths.forEach((at) => setAt(expected, at, text))
    }

    writeErrorText(entries, file)

    expect(load(saved())).toEqual(expected)
  })

  test('keeps every comment', () => {
    const comments = (yaml) => yaml.match(/^\s*#.*$/gm)

    writeErrorText(
      changeAll((text) => `${text} now`),
      file
    )

    expect(comments(saved())).toEqual(comments(source))
  })

  test('keeps folded words folded, and changes no other line', () => {
    const folded = [...lines].find(
      ([
        ,
        {
          written: [at]
        }
      ]) => {
        const node = parseDocument(source).getIn(at, true)
        return node.type === 'BLOCK_FOLDED'
      }
    )
    const [key, { written }] = folded
    const text = `${page.fields[key].text} ${'and more '.repeat(20)}end`

    writeErrorText(
      written.map((at) => ({ path: at, text })),
      file
    )

    const node = parseDocument(saved()).getIn(written[0], true)
    expect(node.type).toBe('BLOCK_FOLDED')
    expect(node.value).toBe(text)
    const [start, end] = parseDocument(source).getIn(written[0], true).range
    const [newStart, newEnd] = node.range
    expect(saved().slice(0, newStart)).toBe(source.slice(0, start))
    expect(saved().slice(newEnd)).toBe(source.slice(end))
    const longest = saved()
      .slice(newStart, newEnd)
      .split('\n')
      .map((line) => line.length)
    expect(Math.max(...longest)).toBeLessThanOrEqual(80)
  })

  test('writes nothing when the file’s own checks refuse the result', () => {
    const at = ['upload', 'errors', 'PARCEL_OVERLAPS', 'body']

    expect(() =>
      writeErrorText([{ path: at, text: '{nothing} here' }], file)
    ).toThrow()
    expect(saved()).toBe(source)
  })
})
