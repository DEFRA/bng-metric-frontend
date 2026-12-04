import { readFileSync } from 'node:fs'
import { dump } from 'js-yaml'

import { ERROR_TEXT_FILE, errorText } from '../common/error-text/error-text.js'
import {
  LINK_TARGETS,
  PROBLEM_KIND,
  dropoutCopy,
  errorCopy,
  fill,
  firstKnown,
  hasValues,
  namesRef,
  parseDropoutCopy,
  splitLink
} from './dropout-copy.js'
import { WORDING_STATUS, wordingStatus } from '../common/error-text/wording.js'

const { mockWarn } = vi.hoisted(() => ({ mockWarn: vi.fn() }))
vi.mock('../common/helpers/logging/logger.js', () => ({
  createLogger: () => ({ warn: mockWarn, info: vi.fn(), error: vi.fn() })
}))

// The drop-out page's copy: error-text.yaml's upload section, as YAML.
const COPY_SOURCE = dump(errorText.upload)
const entries = Object.entries(dropoutCopy.errors)

/** Every sentence of the copy, by where it is. */
const sentences = [
  ['page.intro', dropoutCopy.page.intro],
  ['page.introSeveral', dropoutCopy.page.introSeveral],
  ['fileProblem.body', dropoutCopy.fileProblem.body],
  ...entries.flatMap(([code, entry]) =>
    ['body', 'bodySeveral']
      .filter((key) => entry[key])
      .map((key) => [`${code}.${key}`, entry[key]])
  )
]

/** A copy with one change, read back as the server would read it. */
function withChange(change) {
  const copy = parseDropoutCopy(COPY_SOURCE)
  change(copy)
  return () => parseDropoutCopy(JSON.stringify(copy))
}

describe("error-text.yaml's upload section", () => {
  // The header lists the wording that repeats what the backend defines. A code
  // renamed or removed would leave it pointing at nothing.
  test('names only codes it has, in its list of wording the backend defines', () => {
    const named = [
      ...readFileSync(ERROR_TEXT_FILE, 'utf8').matchAll(
        /^# {5}([A-Z][A-Z0-9_]*[A-Z0-9]) /gm
      )
    ].map(([, code]) => code)
    expect(named.length).toBeGreaterThan(0)
    expect(named.filter((code) => !errorCopy(code))).toEqual([])
  })

  test('words every error with a subheading and a body', () => {
    for (const [code, entry] of entries) {
      expect(entry.subheading, code).toMatch(/\S/)
      expect(entry.body, code).toMatch(/\S/)
    }
  })

  test('links only to the upload page or the metric tool', () => {
    for (const [where, sentence] of sentences) {
      const { target } = splitLink(sentence)
      if (target !== undefined) {
        expect(Object.values(LINK_TARGETS), where).toContain(target)
      }
    }
  })

  test('links every "metric tool (spreadsheet)" to the metric tool', () => {
    for (const [where, sentence] of sentences) {
      if (sentence.includes('metric tool (spreadsheet)')) {
        expect(sentence, where).toContain(
          '[metric tool (spreadsheet)](metric-tool)'
        )
      }
    }
  })

  test('marks each problem the user cannot fix in the file by its kind', () => {
    const byKind = (kind) =>
      entries.filter(([, entry]) => entry.kind === kind).map(([code]) => code)

    expect(byKind(PROBLEM_KIND.ELIGIBILITY).sort()).toEqual([
      'BASELINE_NOT_ENHANCEABLE',
      'GPKG_TOO_MANY_FEATURES',
      'HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE',
      'IRREPLACEABLE_HABITAT',
      'REDLINE_AREA_TOO_LARGE',
      'REDLINE_OUTSIDE_ENGLAND'
    ])
    expect(byKind(PROBLEM_KIND.SERVICE_FAULT).sort()).toEqual([
      'SIZING_FAILED',
      'VALIDATION_BUSY',
      'VALIDATION_FAILED',
      'VALIDATION_UNAVAILABLE'
    ])
  })

  test('titles only the service’s own faults otherwise than the page', () => {
    const titled = entries.filter(([, entry]) => entry.title)
    expect(titled.map(([code]) => code).sort()).toEqual([
      'SIZING_FAILED',
      'VALIDATION_BUSY',
      'VALIDATION_FAILED',
      'VALIDATION_UNAVAILABLE'
    ])
  })

  test('words a problem about one habitat for several too', () => {
    for (const [code, entry] of entries) {
      if (namesRef(entry.body)) {
        expect(entry.bodySeveral, code).toMatch(/\S/)
      }
    }
  })
})

describe('parseDropoutCopy', () => {
  test('reads the committed copy', () => {
    expect(parseDropoutCopy(COPY_SOURCE).errors.NO_REDLINE).toBeDefined()
  })

  test("reads an error's and the file problem's wording field", () => {
    const copy = parseDropoutCopy(COPY_SOURCE)
    expect(wordingStatus(copy.errors.TEXT_TOO_LONG)).toBe(
      WORDING_STATUS.INTERIM
    )
    expect(wordingStatus(copy.fileProblem)).toBe(WORDING_STATUS.INTERIM)
    expect(wordingStatus(copy.errors.NO_REDLINE)).toBe(WORDING_STATUS.FINAL)
  })

  test('refuses "none", as every error’s words are shown', () => {
    expect(
      withChange((copy) => {
        copy.errors.NO_REDLINE.wording = 'none'
      })
    ).toThrow(/NO_REDLINE\.wording/)
  })

  test('warns of a wording it does not know, rather than refusing the copy', () => {
    mockWarn.mockClear()

    expect(
      withChange((copy) => {
        copy.errors.NO_REDLINE.wording = 'pending'
      })
    ).not.toThrow()
    expect(mockWarn).toHaveBeenCalledWith(
      expect.stringMatching(
        /^error-text\.yaml: upload\.errors\.NO_REDLINE\.wording is "pending"/
      )
    )
  })

  test.each([
    ['no subheading', (e) => delete e.subheading, /subheading/],
    ['no body', (e) => delete e.body, /body/],
    ['a kind it does not know', (e) => (e.kind = 'other'), /kind/],
    [
      'a body naming {ref} with no words for several',
      (e) => {
        e.body = '{ref} is gone.'
        delete e.bodySeveral
      },
      /NO_REDLINE/
    ],
    [
      'a body naming a value other than {ref}',
      (e) => (e.body = '{refA}.'),
      /body/
    ],
    [
      'words for several naming a value',
      (e) => (e.bodySeveral = '{ref} and others.'),
      /bodySeveral/
    ],
    [
      'a key it does not know',
      (e) => (e.problemsList = 'catch-all'),
      /problemsList/
    ]
  ])('refuses an error with %s', (_, change, message) => {
    expect(
      withChange((copy) => {
        change(copy.errors.NO_REDLINE)
      })
    ).toThrow(message)
  })

  test('refuses a page without a string the template reads', () => {
    expect(
      withChange((copy) => {
        delete copy.page.introSeveral
      })
    ).toThrow(/introSeveral/)
  })
})

describe('fill, firstKnown and hasValues', () => {
  test('fill puts each value in its place, and nothing for one not given', () => {
    expect(fill('{a} and {b}', { a: 'P1' })).toBe('P1 and ')
  })

  test('firstKnown takes the first option whose values are all known', () => {
    expect(firstKnown(['{a}', 'fid {b}', 'a feature'], { b: 0 })).toBe('fid 0')
    expect(firstKnown(['{a}', 'a feature'], {})).toBe('a feature')
  })

  test('hasValues says whether every value is known', () => {
    expect(hasValues('{a} {b}', { a: 1, b: '' })).toBe(false)
    expect(hasValues('{a}', { a: 1 })).toBe(true)
  })
})

describe('splitLink', () => {
  test('splits a sentence at its link, whose text can hold brackets', () => {
    expect(
      splitLink('Use the [metric tool (spreadsheet)](metric-tool) instead.')
    ).toEqual({
      before: 'Use the ',
      linkText: 'metric tool (spreadsheet)',
      target: 'metric-tool',
      after: ' instead.'
    })
  })

  test('gives a sentence with no link whole', () => {
    expect(splitLink('No link here.')).toEqual({ before: 'No link here.' })
  })
})

describe('errorCopy', () => {
  test('gives nothing for a code the copy does not know', () => {
    expect(errorCopy('NOT_A_CODE')).toBeNull()
    expect(errorCopy(undefined)).toBeNull()
  })
})
