import { readFileSync } from 'node:fs'

import { describe, expect, test } from 'vitest'

import {
  ERROR_TEXT_FILE,
  actionErrorText,
  commonErrorText,
  pageErrorText,
  editErrorText,
  errorText,
  fileCheckErrorText,
  fillErrorText,
  formErrorText,
  habitatErrorText,
  parseErrorText
} from './error-text.js'

import { WORDING_STATUS, wordingStatus } from './wording.js'

const { mockWarn } = vi.hoisted(() => ({ mockWarn: vi.fn() }))
vi.mock('../helpers/logging/logger.js', () => ({
  createLogger: () => ({ warn: mockWarn })
}))

const SOURCE = readFileSync(ERROR_TEXT_FILE, 'utf8')

/**
 * Run `check` with `entries` in place of those in `section`, then put the
 * section back: so a reader can be given entries parseErrorText has read.
 */
function withEntries(section, entries, check) {
  const saved = Object.fromEntries(
    Object.keys(entries).map((key) => [key, section[key]])
  )
  Object.assign(section, entries)
  try {
    check()
  } finally {
    for (const [key, entry] of Object.entries(saved)) {
      if (entry === undefined) {
        delete section[key]
      } else {
        section[key] = entry
      }
    }
  }
}

describe('error-text.yaml', () => {
  test('holds the common, fileCheck, upload, edit, forms, pages, habitat and actions sections', () => {
    expect(Object.keys(errorText)).toEqual([
      'common',
      'fileCheck',
      'upload',
      'edit',
      'forms',
      'pages',
      'habitat',
      'actions'
    ])
  })

  test('words every edit refusal with a summary and an inline message, or a summary-only message, or says it has no wording yet', () => {
    for (const [code, entry] of Object.entries(errorText.edit)) {
      if (wordingStatus(entry) === WORDING_STATUS.NONE) {
        continue
      }
      if (Object.hasOwn(entry, 'summaryOnly')) {
        expect(entry.summaryOnly, code).toMatch(/\S/)
        continue
      }
      expect(entry.summary, code).toMatch(/\S/)
      expect(entry.inline, code).toMatch(/\S/)
    }
  })

  test('marks unfinished wording only with a wording field', () => {
    expect(SOURCE).not.toMatch(/AWAITING UCD/)
    expect(SOURCE).not.toMatch(/:\s*placeholder\s*$/m)
  })
})

describe('parseErrorText', () => {
  test('reads the committed file', () => {
    expect(parseErrorText(SOURCE).edit.ENHANCEMENT_NOT_VALID).toBeDefined()
  })

  test('refuses a file with no edit section', () => {
    const { upload, forms } = parseErrorText(SOURCE)
    expect(() => parseErrorText(JSON.stringify({ upload, forms }))).toThrow(
      /not valid.*edit.*required/
    )
  })

  test('refuses an edit entry with no inline message', () => {
    const text = parseErrorText(SOURCE)
    text.edit.ENHANCEMENT_NOT_VALID = {
      wording: 'interim',
      summary: 'A summary.'
    }
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(
      /ENHANCEMENT_NOT_VALID.*inline/
    )
  })

  test('refuses a summary-only edit entry that also has field wording', () => {
    const text = parseErrorText(SOURCE)
    text.edit.STORED_VALUE_NOT_ALLOWED.inline = 'Inline.'
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(
      /STORED_VALUE_NOT_ALLOWED.*inline.*not allowed/
    )
  })

  test('refuses a form message that is blank', () => {
    const text = parseErrorText(SOURCE)
    text.forms.projectName.required = ' '
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(
      /projectName\.required/
    )
  })

  test('refuses HTML in a page', () => {
    const text = parseErrorText(SOURCE)
    text.pages.accessDenied.body[1] = 'An <strong>approved</strong> role'
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(/no HTML/)
  })

  test('refuses a page link to somewhere it does not know', () => {
    const text = parseErrorText(SOURCE)
    text.pages.accessDenied.body[2] = '[Return](upload)'
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(
      /links to "upload"/
    )
  })

  test('refuses lines after a button on a page with no button', () => {
    const text = parseErrorText(SOURCE)
    delete text.pages.sessionExpired.button
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(
      /afterButton.*button/
    )
  })

  test('refuses a session-expired page with no button, as its template always shows one', () => {
    const text = parseErrorText(SOURCE)
    delete text.pages.sessionExpired.button
    delete text.pages.sessionExpired.afterButton
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(
      /sessionExpired\.button.*required/
    )
  })

  test('refuses a link after a button to somewhere it does not know', () => {
    const text = parseErrorText(SOURCE)
    text.pages.sessionExpired.afterButton[0] = '[Return](upload)'
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(
      /links to "upload"/
    )
  })

  test('refuses a page with neither a title nor a body', () => {
    const text = parseErrorText(SOURCE)
    text.pages.notFound = {}
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(/notFound/)
  })

  test('refuses a habitat error with no Errors panel heading', () => {
    const text = parseErrorText(SOURCE)
    delete text.habitat.enhancementUnitLoss.heading
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(
      /habitat\.enhancementUnitLoss\.heading.*required/
    )
  })

  test('refuses a habitat error with no words, as the panel has no other', () => {
    const text = parseErrorText(SOURCE)
    text.habitat.enhancementUnitLoss = { wording: 'none' }
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(
      /enhancementUnitLoss/
    )
  })

  test('refuses HTML in a habitat error', () => {
    const text = parseErrorText(SOURCE)
    text.habitat.enhancementUnitLoss.text = 'Units <strong>lost</strong>'
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(/no HTML/)
  })

  test('refuses HTML in a habitat error heading', () => {
    const text = parseErrorText(SOURCE)
    text.habitat.enhancementUnitLoss.heading = '<em>Invalid</em> enhancement'
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(/no HTML/)
  })

  test('refuses an Actions row with no link text', () => {
    const text = parseErrorText(SOURCE)
    delete text.actions.enhancementUnitLoss.linkText
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(
      /enhancementUnitLoss\.linkText.*required/
    )
  })

  test('refuses HTML in an Actions row', () => {
    const text = parseErrorText(SOURCE)
    text.actions.enhancementUnitLoss.description = 'Units <em>lost</em>'
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(/no HTML/)
  })

  test('refuses an edit entry given as a word, as "placeholder" once was', () => {
    const text = parseErrorText(SOURCE)
    text.edit.ENHANCEMENT_NOT_VALID = 'placeholder'
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(
      /ENHANCEMENT_NOT_VALID/
    )
  })
})

describe("error-text.yaml's wording field", () => {
  beforeEach(() => {
    mockWarn.mockClear()
  })

  test('reads it in every section', () => {
    const text = parseErrorText(SOURCE)
    expect(wordingStatus(text.common.unworded)).toBe(WORDING_STATUS.INTERIM)
    expect(wordingStatus(text.edit.STORED_VALUE_NOT_ALLOWED)).toBe(
      WORDING_STATUS.INTERIM
    )
    expect(wordingStatus(text.edit.ENHANCEMENT_NOT_VALID)).toBe(
      WORDING_STATUS.NONE
    )
    expect(wordingStatus(text.forms.applicant.tooLong)).toBe(
      WORDING_STATUS.INTERIM
    )
    expect(wordingStatus(text.forms.projectName.required)).toBe(
      WORDING_STATUS.FINAL
    )
    expect(wordingStatus(text.pages.forbidden)).toBe(WORDING_STATUS.INTERIM)
    expect(wordingStatus(text.pages.notFound)).toBe(WORDING_STATUS.FINAL)
    expect(wordingStatus(text.habitat.enhancementUnitLoss)).toBe(
      WORDING_STATUS.FINAL
    )
    expect(wordingStatus(text.actions.enhancementUnitLoss)).toBe(
      WORDING_STATUS.FINAL
    )
  })

  test('gives no warning for the committed file', () => {
    parseErrorText(SOURCE)
    expect(mockWarn).not.toHaveBeenCalled()
  })

  test('warns of a value it does not know, rather than refusing the file', () => {
    const text = parseErrorText(SOURCE)
    text.pages.forbidden.wording = 'interm'
    const parsed = parseErrorText(JSON.stringify(text))
    expect(wordingStatus(parsed.pages.forbidden)).toBe(WORDING_STATUS.NONE)
    expect(mockWarn).toHaveBeenCalledWith(
      expect.stringMatching(
        /^error-text\.yaml: pages\.forbidden\.wording is "interm"/
      )
    )
  })

  test('refuses interim wording with no words', () => {
    const text = parseErrorText(SOURCE)
    text.edit.ENHANCEMENT_NOT_VALID = { wording: 'interim' }
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(
      /ENHANCEMENT_NOT_VALID\.summary.*required/
    )
  })

  test('refuses a form rule with interim wording and no words', () => {
    const text = parseErrorText(SOURCE)
    text.forms.applicant.tooLong = { wording: 'interim' }
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(
      /applicant\.tooLong/
    )
  })

  test.each([
    [
      'an edit entry',
      (text) => (text.edit.ENHANCEMENT_NOT_VALID = { wording: 'nnoe' }),
      /ENHANCEMENT_NOT_VALID\.summary.*required/
    ],
    [
      'a form rule',
      (text) => (text.forms.applicant.tooLong = { wording: 'nnoe' }),
      /applicant\.tooLong/
    ]
  ])(
    'refuses %s whose wording it does not know and that has no words',
    (_, change, message) => {
      const text = parseErrorText(SOURCE)
      change(text)
      expect(() => parseErrorText(JSON.stringify(text))).toThrow(message)
    }
  )

  test("shows an entry's words whatever its wording field says", () => {
    const text = parseErrorText(SOURCE)
    text.edit.ENHANCEMENT_NOT_VALID = {
      wording: 'pending',
      summary: 'A summary.',
      inline: 'An inline.'
    }
    text.forms.applicant.tooLong.wording = 'pending'
    text.pages.forbidden.wording = 'pending'
    const parsed = parseErrorText(JSON.stringify(text))

    withEntries(errorText.edit, parsed.edit, () => {
      expect(editErrorText('ENHANCEMENT_NOT_VALID')).toEqual({
        summary: 'A summary.',
        inline: 'An inline.'
      })
    })
    withEntries(errorText.forms.applicant, parsed.forms.applicant, () => {
      expect(formErrorText('applicant', 'tooLong', { max: 5 })).toEqual({
        summary:
          'Planning permission applicant name must be 5 characters or fewer',
        inline:
          'Planning permission applicant name must be 5 characters or fewer'
      })
    })
    withEntries(errorText.pages, parsed.pages, () => {
      expect(pageErrorText('forbidden')).toEqual({
        title: 'Forbidden',
        tabTitle: 'Forbidden',
        body: []
      })
    })
  })

  test('refuses a form rule with both one text and a pair', () => {
    const text = parseErrorText(SOURCE)
    text.forms.applicant.tooLong.summary = 'One'
    text.forms.applicant.tooLong.inline = 'Two'
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(
      /applicant\.tooLong/
    )
  })

  test.each([
    [
      'an edit entry',
      (text) =>
        (text.edit.ENHANCEMENT_NOT_VALID = {
          wording: 'none',
          summary: 'A summary.',
          inline: 'An inline.'
        }),
      /ENHANCEMENT_NOT_VALID\.summary.*not allowed/
    ],
    [
      'a form rule',
      (text) => (text.forms.applicant.tooLong.wording = 'none'),
      /applicant\.tooLong\.text.*not allowed/
    ]
  ])('refuses %s with no wording yet that has words', (_, change, message) => {
    const text = parseErrorText(SOURCE)
    change(text)
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(message)
  })

  test.each([
    [
      'common text',
      (text) => (text.common.unworded.wording = 'none'),
      /unworded\.wording/
    ],
    [
      'a page',
      (text) => (text.pages.forbidden.wording = 'none'),
      /forbidden\.wording/
    ]
  ])(
    'refuses "none" on %s, which is shown all the same',
    (_, change, message) => {
      const text = parseErrorText(SOURCE)
      change(text)
      expect(() => parseErrorText(JSON.stringify(text))).toThrow(message)
    }
  )

  test('refuses common text with no words, which other entries fall back to', () => {
    const text = parseErrorText(SOURCE)
    text.common.unworded = { wording: 'none' }
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(
      /unworded\.text.*required/
    )
  })

  test('refuses a file check message with no words, as the upload page has no other', () => {
    const text = parseErrorText(SOURCE)
    text.fileCheck.timedOut = { wording: 'none' }
    expect(() => parseErrorText(JSON.stringify(text))).toThrow(
      /timedOut\.text.*required/
    )
  })
})

describe('editErrorText', () => {
  test('gives the wording for an edit code that has some', () => {
    const parsed = parseErrorText(
      JSON.stringify({
        ...parseErrorText(SOURCE),
        edit: {
          ...parseErrorText(SOURCE).edit,
          ENHANCEMENT_NOT_VALID: {
            wording: 'interim',
            summary: 'A summary.',
            inline: 'An inline.'
          }
        }
      })
    )
    withEntries(errorText.edit, parsed.edit, () => {
      expect(editErrorText('ENHANCEMENT_NOT_VALID')).toEqual({
        summary: 'A summary.',
        inline: 'An inline.'
      })
    })
  })

  test('gives the summary-only wording for an edit code no one field can put right', () => {
    expect(editErrorText('STORED_VALUE_NOT_ALLOWED')).toEqual({
      summaryOnly: expect.stringContaining('{fields}')
    })
  })

  test.each([['ENHANCEMENT_NOT_VALID'], ['NOT_A_CODE'], [undefined]])(
    'gives null for %s, which has no wording yet',
    (errorCode) => {
      expect(editErrorText(errorCode)).toBeNull()
    }
  )
})

describe('fillErrorText', () => {
  test('fills each {name} from the values', () => {
    expect(
      fillErrorText('{what} must be {max} or fewer', { what: 'It', max: 3 })
    ).toBe('It must be 3 or fewer')
  })

  test('throws for a {name} with no value', () => {
    expect(() => fillErrorText('Must be {max} or fewer', {})).toThrow(
      /no value for \{max\}/
    )
  })
})

describe('formErrorText', () => {
  test("gives a field's wording for a rule", () => {
    expect(formErrorText('habitatRef', 'invalid')).toEqual({
      summary: 'You have entered an invalid habitat reference.',
      inline: 'Enter a valid habitat reference.'
    })
  })

  test('gives a rule worded in one line as both the summary and inline message', () => {
    expect(formErrorText('projectName', 'required')).toEqual({
      summary: 'Enter a project name',
      inline: 'Enter a project name'
    })
  })

  test('fills in the values a rule names', () => {
    expect(formErrorText('projectName', 'tooLong', { max: 1000 })).toEqual({
      summary: 'Project name must be 1000 characters or fewer',
      inline: 'Project name must be 1000 characters or fewer'
    })
  })

  test('throws for a rule whose values are not given', () => {
    expect(() => formErrorText('projectName', 'tooLong')).toThrow(
      /no value for \{max\}/
    )
  })

  test('gives a rule worded as text beside its wording field as both messages', () => {
    expect(formErrorText('applicant', 'tooLong', { max: 5 })).toEqual({
      summary:
        'Planning permission applicant name must be 5 characters or fewer',
      inline: 'Planning permission applicant name must be 5 characters or fewer'
    })
  })

  test('gives common.unworded for a rule with no wording yet', () => {
    const text = parseErrorText(SOURCE)
    text.forms.applicant.unwritten = { wording: 'none' }
    const { applicant } = parseErrorText(JSON.stringify(text)).forms

    withEntries(errorText.forms.applicant, applicant, () => {
      expect(formErrorText('applicant', 'unwritten')).toEqual({
        summary: 'There is a problem with this answer',
        inline: 'There is a problem with this answer'
      })
    })
  })

  test('throws for a rule the file does not word', () => {
    expect(() => formErrorText('habitatRef', 'notARule')).toThrow(
      /no forms\.habitatRef\.notARule/
    )
  })
})

describe('fileCheckErrorText', () => {
  test('gives the words for a check the service could not finish', () => {
    expect(fileCheckErrorText('timedOut')).toBe(
      'The file check timed out. Please try again.'
    )
  })

  test('gives the words of a message with a wording field', () => {
    withEntries(
      errorText.fileCheck,
      { timedOut: { wording: 'interim', text: 'Try again' } },
      () => expect(fileCheckErrorText('timedOut')).toBe('Try again')
    )
  })

  test('throws for a rule the file does not word', () => {
    expect(() => fileCheckErrorText('notARule')).toThrow(
      /no fileCheck\.notARule/
    )
  })
})

describe('commonErrorText', () => {
  test("gives the error summary's title", () => {
    expect(commonErrorText('summaryTitle')).toBe('There is a problem')
  })

  test('gives the words of text with a wording field', () => {
    expect(commonErrorText('unworded')).toBe(
      'There is a problem with this answer'
    )
  })
})

describe('habitatErrorText', () => {
  test("gives an error saved against a habitat, with its Errors panel's heading", () => {
    expect(habitatErrorText('enhancementUnitLoss')).toEqual({
      heading: 'Invalid enhancement',
      text: 'Post-intervention units for this watercourse are lower than its baseline units, making the enhancement invalid. You must fix this before submitting your metric.'
    })
  })

  test('throws for an error the file does not word', () => {
    expect(() => habitatErrorText('noSuchError')).toThrow(
      'error-text.yaml has no habitat.noSuchError'
    )
  })
})

describe('actionErrorText', () => {
  test("gives an Actions row's description, and link text naming the habitat", () => {
    expect(actionErrorText('enhancementUnitLoss', { ref: 'R006' })).toEqual({
      description: '1 invalid enhancement',
      linkText: 'View habitat R006'
    })
  })

  test('throws when the reference is not given', () => {
    expect(() => actionErrorText('enhancementUnitLoss')).toThrow(
      'no value for {ref}'
    )
  })

  test('throws for a row the file does not word', () => {
    expect(() => actionErrorText('noSuchError', { ref: 'R1' })).toThrow(
      'error-text.yaml has no actions.noSuchError'
    )
  })
})

describe('pageErrorText', () => {
  test("gives a page's title and its body, a line at a time, with its link", () => {
    expect(pageErrorText('accessDenied')).toEqual({
      title: 'Access denied',
      tabTitle: 'Access denied',
      body: [
        { before: 'You do not have permission to view this page.' },
        { before: expect.stringContaining('approved BNG completer role') },
        {
          before: '',
          link: { text: 'Return to the home page', href: '/' },
          after: ''
        }
      ]
    })
  })

  test("links a page to the metric tool at the drop-out page's address", () => {
    expect(pageErrorText('privateBeta').body[1]).toEqual({
      before: 'Use the ',
      link: {
        text: 'metric tool (spreadsheet)',
        href: errorText.upload.links['metric-tool']
      },
      after: ' to calculate biodiversity value.'
    })
  })

  test('gives a page with only a title an empty body', () => {
    expect(pageErrorText('notFound')).toEqual({
      title: 'Page not found',
      tabTitle: 'Page not found',
      body: []
    })
  })

  test('gives a page its button and the lines after it', () => {
    expect(pageErrorText('sessionExpired')).toEqual({
      title: 'You have been signed out',
      tabTitle: 'You have been signed out',
      body: [
        {
          before:
            'Your session has ended, so we signed you out to keep your account secure. Your saved answers are safe.'
        }
      ],
      button: 'Sign in again',
      afterButton: [
        {
          before: '',
          link: { text: 'Return to the home page', href: '/' },
          after: ''
        }
      ]
    })
  })

  test("gives a page's tab its own title where it has one, else the page's title", () => {
    expect(pageErrorText('signedOut')).toMatchObject({
      title: 'You have been signed out',
      tabTitle: 'Signed out'
    })
    expect(pageErrorText('sessionExpired').tabTitle).toBe(
      'You have been signed out'
    )
  })

  test('gives a page with no title no tab title', () => {
    expect(pageErrorText('featureUnsupported')).not.toHaveProperty('tabTitle')
  })

  test('throws for a page the file does not word', () => {
    expect(() => pageErrorText('notAPage')).toThrow(/no pages\.notAPage/)
  })
})
