import { readFileSync } from 'node:fs'

import { ERROR_TEXT_FILE } from '../../src/server/common/error-text/error-text.js'
import {
  errorTextFields,
  linkProblem,
  setAt,
  snippet
} from './error-text-fields.mjs'

const { page, lines } = errorTextFields(readFileSync(ERROR_TEXT_FILE, 'utf8'))

describe('#errorTextFields', () => {
  test('has a field for the words of every section', () => {
    const sections = new Set(
      Object.keys(page.fields).map((key) => key.split('__')[0])
    )

    expect([...sections].sort()).toEqual([
      'actions',
      'common',
      'edit',
      'fileCheck',
      'forms',
      'habitat',
      'pages',
      'upload'
    ])
  })

  test('has separate fields for the error summary and beside the field', () => {
    expect(page.fields.forms__advanceOrDelay__both__summary.label).toBe(
      'Both: in the error summary'
    )
    expect(page.fields.forms__advanceOrDelay__both__inline.label).toBe(
      'Both: beside the field'
    )
  })

  test('has no field for notes on the words', () => {
    const keys = Object.keys(page.fields)

    expect(keys.filter((key) => /__(wording|kind|links)/.test(key))).toEqual([])
  })

  test('joins a section heading its problems repeat into one field', () => {
    const headings = Object.entries(page.fields).filter(
      ([, { group }]) => group === 'Section headings'
    )
    const texts = headings.map(([, { text }]) => text)

    expect(new Set(texts).size).toBe(texts.length)
    const [key] = headings.find(([name]) => lines.get(name).paths.length > 1)
    expect(lines.get(key).written).toEqual(lines.get(key).paths)
    expect(page.fields[key].hint).toContain('changing it changes each of them')
  })

  test('says when words are interim, and where a link can go', () => {
    const hints = Object.values(page.fields).map(({ hint = '' }) => hint)

    expect(hints.some((hint) => hint.includes('UCD has not reviewed'))).toBe(
      true
    )
    expect(page.fields.upload__page__noErrorsBody.links).toBe(true)
    expect(page.fields.upload__page__noErrorsBody.hint).toContain('metric-tool')
  })
})

describe('entries that point to another', () => {
  const source = [
    'forms:',
    '  a:',
    '    first: &words Same {max}',
    '    second: *words',
    'upload: { errors: {} }'
  ].join('\n')

  test('are one field, written once and used in each place', () => {
    const { page: small, lines: where } = errorTextFields(source)

    expect(Object.keys(small.fields)).toEqual(['forms__a__first'])
    expect(small.fields.forms__a__first.placeholders).toEqual(['max'])
    expect(where.get('forms__a__first')).toMatchObject({
      paths: [
        ['forms', 'a', 'first'],
        ['forms', 'a', 'second']
      ],
      written: [['forms', 'a', 'first']]
    })
  })
})

describe('#linkProblem', () => {
  test.each([
    ['upload', 'No link', null],
    ['upload', '[Try again](upload)', null],
    ['pages', '[Home](home)', null],
    ['pages', '[Try again](upload)', 'it can go only to (home)']
  ])('checks a link in %s: %s', (section, words, problem) => {
    const found = linkProblem(section, words)

    if (problem) {
      expect(found).toContain(problem)
    } else {
      expect(found).toBeNull()
    }
  })
})

test('a snippet is the start of some words, without a link’s address', () => {
  expect(snippet('See [this](home) now')).toBe('See this now')
  expect(snippet('word '.repeat(20))).toMatch(/word…$/)
})

test('setAt puts a value at a path', () => {
  const object = { a: [{ b: 1 }] }
  setAt(object, ['a', 0, 'b'], 2)

  expect(object).toEqual({ a: [{ b: 2 }] })
})
