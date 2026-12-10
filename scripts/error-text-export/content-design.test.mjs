import ExcelJS from 'exceljs'

import {
  CHECK,
  SHEET_TABS,
  checkCounts,
  checkRecord,
  codesIn,
  compareWithSheet,
  fetchSheet,
  normalise,
  notCompared,
  readSheet,
  sheetLayoutColumns,
  sheetLayoutRecords,
  sheetXlsxUrl,
  tabsFor
} from './content-design.mjs'
import { SHOWN, STATUS, isUploadText } from './rows.mjs'

const HEADERS = {
  codes:
    'Error category,Problem,Code,When checked,Dropout page title (H1),Dropout error subheading (H2),Bodytext,Bodytext (Plural),Candidate for user testing?,Original Jira',
  forms:
    'Error category (page),Problem,Code,When checked,Error summary,Inline message,Candidate for user testing?,Original Jira',
  pages:
    'Error category,Problem,Code,When checked,Page title (H1),Bodytext,Error summary,Inline message,Candidate for user testing?,Original Jira'
}

/** A line of comma-separated cells, as a CSV writes it: quotes hold commas and line breaks. */
function cellsOf(line) {
  const cells = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < line.length; index++) {
    const char = line[index]
    if (quoted && char === '"' && line[index + 1] === '"') {
      cell += '"'
      index++
    } else if (char === '"') {
      quoted = !quoted
    } else if (char === ',' && !quoted) {
      cells.push(cell)
      cell = ''
    } else {
      cell += char
    }
  }
  return [...cells, cell]
}

/** A workbook of tabs, each a header line then its rows' lines, as .xlsx. */
async function xlsxOf(tabs) {
  const workbook = new ExcelJS.Workbook()
  for (const [name, lines] of Object.entries(tabs)) {
    const sheet = workbook.addWorksheet(name)
    for (const line of lines) {
      sheet.addRow(cellsOf(line))
    }
  }
  return Buffer.from(await workbook.xlsx.writeBuffer())
}

/** The sheet as readSheet reads it, from each tab's rows, under its usual headers. */
async function sheetOf({ codes = [], forms = [], pages = [] } = {}) {
  const lines = { codes, forms, pages }
  return readSheet(
    await xlsxOf(
      Object.fromEntries(
        SHEET_TABS.map((tab) => [
          tab.name,
          [HEADERS[tab.key], ...lines[tab.key]]
        ])
      )
    )
  )
}

/** An export row, with only the columns the comparison reads. */
function row(id, cells = {}) {
  return {
    id,
    shown: SHOWN.UPLOAD,
    status: STATUS.FINAL,
    source: `https://x/blob/abc/error-text.yaml#L${id.length}`,
    summary: '',
    inline: '',
    pageHeading: '',
    pageHeadingSeveral: '',
    subheading: '',
    subheadingSeveral: '',
    body: '',
    bodySeveral: '',
    listHeading: '',
    ...cells
  }
}

const ROWS = [
  row('upload.page.title', { body: 'There is a problem with your file' }),
  row('upload.page.listHeading', {
    body: 'We couldn’t accept your {fileLabel} file'
  }),
  row('upload.fileProblem', {
    shown: SHOWN.FALLBACK,
    status: STATUS.AWAITING_UCD,
    pageHeading: 'Your file contains an error',
    body: 'Check your file and [upload a new file](upload).'
  }),
  row('HABITAT_REF_MISSING', {
    subheading: 'Habitat parcels',
    body: 'Your file contains a habitat with no habitat reference.'
  }),
  row('NO_REDLINE', {
    pageHeading: 'Your Geopackage (.gpkg) file contains an error',
    body: 'The redline boundary is missing. Draw it and [upload a new file](upload).',
    listHeading: 'Baseline file contains no redline boundary polygon'
  }),
  row('TREES_OUTSIDE_REDLINE', {
    status: STATUS.AWAITING_UCD,
    listHeading:
      'One or more trees are not entirely within the redline boundary'
  }),
  row('PARCEL_OVERLAPS', {
    body: 'If {refA} and {refB} are known: These parcels are overlapping.\nOtherwise: Some parcels overlap.'
  }),
  row('GPKG_RIVERS_NO_GEOMETRY', { listHeading: 'Rivers have no geometry' }),
  row('GPKG_RIVERS_WRONG_TYPE', { listHeading: 'Rivers are the wrong type' }),
  row('NOT_IN_SHEET_CODE', { status: STATUS.AWAITING_UCD }),
  row('FEATURE_NOT_EDITABLE', {
    shown: SHOWN.EDIT,
    status: STATUS.AWAITING_UCD,
    summary: 'This habitat cannot be changed in that way.'
  }),
  row('forms.projectName.required', {
    shown: SHOWN.FORM,
    summary: 'Enter a project name',
    inline: 'Enter a project name'
  }),
  row('pages.notFound', {
    shown: SHOWN.PAGE,
    pageHeading: 'Page not found',
    body: 'If you typed the web address, check it is correct.'
  })
]

describe('readSheet', () => {
  test('reads each tab’s rows by their column headers, trimmed, with their row numbers, and skips blank rows', async () => {
    const sheet = await sheetOf({
      codes: [
        'Cat,No boundary,NO_REDLINE,x,H1 ,H2,Body ,n/a,N,BMD-1',
        ',,,,,,,,,',
        'Cat,After a gap,NO_HABITATS,x,,,Words,,N,'
      ],
      forms: [
        'Name page,Blank,forms.projectName.required,On save,Enter a name,Name it,N,BMD-2'
      ],
      pages: [
        'Whole page,Missing,pages.notFound,Any time,Page not found,Check it,,,N,BMD-3'
      ]
    })
    expect(sheet.codes).toEqual([
      {
        row: '2',
        category: 'Cat',
        problem: 'No boundary',
        code: 'NO_REDLINE',
        h1: 'H1',
        h2: 'H2',
        body: 'Body',
        plural: 'n/a',
        whenChecked: 'x',
        candidate: 'N',
        jira: 'BMD-1'
      },
      {
        row: '4',
        category: 'Cat',
        problem: 'After a gap',
        code: 'NO_HABITATS',
        h1: '',
        h2: '',
        body: 'Words',
        plural: '',
        whenChecked: 'x',
        candidate: 'N',
        jira: ''
      }
    ])
    expect(sheet.forms).toEqual([
      {
        row: '2',
        category: 'Name page',
        problem: 'Blank',
        code: 'forms.projectName.required',
        summary: 'Enter a name',
        inline: 'Name it',
        whenChecked: 'On save',
        candidate: 'N',
        jira: 'BMD-2'
      }
    ])
    expect(sheet.pages[0]).toMatchObject({
      row: '2',
      code: 'pages.notFound',
      h1: 'Page not found',
      body: 'Check it',
      summary: '',
      inline: ''
    })
  })

  test('reads a formula by its result and a date as YYYY-MM-DD', async () => {
    const workbook = new ExcelJS.Workbook()
    for (const tab of SHEET_TABS) {
      workbook.addWorksheet(tab.name).addRow(cellsOf(HEADERS[tab.key]))
    }
    workbook
      .getWorksheet('Page errors')
      .addRow([
        'Whole page',
        { formula: 'CONCAT("Page ","gone")', result: 'Page gone' },
        'pages.notFound',
        new Date(Date.UTC(2026, 11, 1))
      ])
    const sheet = await readSheet(
      Buffer.from(await workbook.xlsx.writeBuffer())
    )
    expect(sheet.pages[0]).toMatchObject({
      problem: 'Page gone',
      whenChecked: '2026-12-01'
    })
  })

  test('reads rich text and links by their words', async () => {
    const workbook = new ExcelJS.Workbook()
    for (const tab of SHEET_TABS) {
      workbook.addWorksheet(tab.name).addRow(cellsOf(HEADERS[tab.key]))
    }
    workbook.getWorksheet('Page errors').addRow([
      'Whole page',
      {
        richText: [{ text: 'Page ' }, { text: 'gone', font: { bold: true } }]
      },
      { text: 'pages.notFound', hyperlink: 'https://x' },
      7
    ])
    const sheet = await readSheet(
      Buffer.from(await workbook.xlsx.writeBuffer())
    )
    expect(sheet.pages[0]).toMatchObject({
      problem: 'Page gone',
      code: 'pages.notFound',
      whenChecked: '7'
    })
  })

  test('leaves a tab’s other columns blank when it has none', async () => {
    const sheet = await readSheet(
      await xlsxOf({
        'Service error codes': [
          'Problem,Code,Dropout page title (H1),Dropout error subheading (H2),Bodytext,Bodytext (Plural)',
          'P,A_B,,,Words,'
        ],
        'Form errors': ['Problem,Code,Error summary,Inline message'],
        'Page errors': [
          'Problem,Code,Page title (H1),Bodytext,Error summary,Inline message'
        ]
      })
    )
    expect(sheet.codes[0]).toMatchObject({
      category: '',
      whenChecked: '',
      candidate: '',
      jira: ''
    })
    expect(sheet.forms).toEqual([])
  })

  test('refuses a tab without a column it compares', async () => {
    await expect(
      readSheet(
        await xlsxOf({
          'Service error codes': [HEADERS.codes],
          'Form errors': ['Problem,Code,Error summary'],
          'Page errors': [HEADERS.pages]
        })
      )
    ).rejects.toThrow(
      'The content design sheet\'s "Form errors" tab has no "Inline message" column'
    )
  })

  test('refuses a sheet without one of its tabs', async () => {
    await expect(
      readSheet(await xlsxOf({ 'Service error codes': [HEADERS.codes] }))
    ).rejects.toThrow('The content design sheet has no "Form errors" tab')
  })
})

describe('sheetXlsxUrl', () => {
  test('gives the .xlsx download of every tab, whichever tab the sheet is opened at', () => {
    expect(
      sheetXlsxUrl(
        'https://docs.google.com/spreadsheets/d/abc_1/edit?gid=42#gid=42'
      )
    ).toBe('https://docs.google.com/spreadsheets/d/abc_1/export?format=xlsx')
  })

  test('turns a CSV download into the .xlsx download', () => {
    expect(
      sheetXlsxUrl(
        'https://docs.google.com/spreadsheets/d/abc/export?format=csv&gid=7'
      )
    ).toBe('https://docs.google.com/spreadsheets/d/abc/export?format=xlsx')
  })

  test('reads a URL copied while more than one Google account is signed in', () => {
    expect(
      sheetXlsxUrl(
        'https://docs.google.com/spreadsheets/u/1/d/abc/edit?gid=42#gid=42'
      )
    ).toBe('https://docs.google.com/spreadsheets/d/abc/export?format=xlsx')
  })

  test('keeps a URL that is not a Google Sheet’s', () => {
    expect(sheetXlsxUrl('https://x/sheet.xlsx')).toBe('https://x/sheet.xlsx')
  })
})

describe('fetchSheet', () => {
  const XLSX =
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  const respond = (status, type, body) => (url) => {
    respond.url = url
    return Promise.resolve(
      new Response(body, { status, headers: { 'content-type': type } })
    )
  }

  test('gives the whole sheet as .xlsx', async () => {
    const fetched = await fetchSheet(
      'https://x/spreadsheets/d/a/edit',
      respond(200, XLSX, 'PK')
    )
    expect(fetched.toString()).toBe('PK')
    expect(respond.url).toBe('https://x/spreadsheets/d/a/export?format=xlsx')
  })

  test('says the sheet may not be shared when Google sends a page', async () => {
    await expect(
      fetchSheet(
        'https://x/spreadsheets/d/a/edit',
        respond(200, 'text/html', '<html>')
      )
    ).rejects.toThrow('may no longer be shared with anyone with the link')
  })

  test('names the HTTP status of a failure', async () => {
    await expect(
      fetchSheet(
        'https://x/spreadsheets/d/a/edit',
        respond(404, 'text/html', '')
      )
    ).rejects.toThrow('HTTP 404')
  })
})

describe('normalise', () => {
  test('reads links by their text and any {value} alike', () => {
    expect(normalise('[Upload a file](upload) for {Parcel ref}')).toBe(
      normalise('Upload a file for {ref}')
    )
  })

  test('ignores quotes, spacing and a full stop at the end', () => {
    expect(normalise(' The file’s  “name”. ')).toBe('The file\'s "name"')
  })

  test('keeps capitals and spelling', () => {
    expect(normalise('Red line')).not.toBe(normalise('red line'))
    expect(normalise('redline')).not.toBe(normalise('red line'))
  })
})

describe('codesIn', () => {
  const known = ['GPKG_RIVERS_B', 'GPKG_RIVERS_A', 'NO_REDLINE']

  test('finds each code, ignoring notes beside them', () => {
    expect(codesIn('NO_REDLINE\nDuplicated (see Ref 20)', known)).toEqual([
      'NO_REDLINE'
    ])
    expect(codesIn('A_ONE\nB_TWO', known)).toEqual(['A_ONE', 'B_TWO'])
  })

  test('gives every known code a wildcard begins, in order', () => {
    expect(codesIn('GPKG_RIVERS_* (3 each)', known)).toEqual([
      'GPKG_RIVERS_A',
      'GPKG_RIVERS_B'
    ])
  })

  test('keeps a wildcard that begins no known code, as a code the service lacks', async () => {
    expect(codesIn('VALIDATION_FOO_*', ['NO_REDLINE'])).toEqual([
      'VALIDATION_FOO_*'
    ])
    const [result] = compareWithSheet(
      await sheetOf({ codes: ['C,Gone,VALIDATION_FOO_*,x,,,Words,,N,'] }),
      ROWS
    )
    expect(result).toMatchObject({
      id: 'VALIDATION_FOO_*',
      check: CHECK.NOT_IN_SERVICE
    })
  })

  test('finds a wildcard whose prefix is one word', () => {
    expect(codesIn('GPKG_*', ['GPKG_B', 'GPKG_A', 'NO_REDLINE'])).toEqual([
      'GPKG_A',
      'GPKG_B'
    ])
  })

  test('finds a shared page by its key, and nothing in a note', () => {
    expect(codesIn('upload.fileProblem', known)).toEqual(['upload.fileProblem'])
    expect(codesIn('BMD-1099 will implement this', known)).toEqual([])
  })

  test('finds a file check and a dotted key in full', () => {
    expect(codesIn('fileCheck.serviceBusy', known)).toEqual([
      'fileCheck.serviceBusy'
    ])
    expect(codesIn('upload.page.listHeading.', known)).toEqual([
      'upload.page.listHeading'
    ])
  })

  test('finds a whole page by its key', () => {
    expect(codesIn('pages.privateBeta', known)).toEqual(['pages.privateBeta'])
  })

  test('finds a habitat’s Errors panel and its Actions row by their keys', () => {
    expect(
      codesIn('habitat.enhancementUnitLoss\nactions.enhancementUnitLoss', known)
    ).toEqual(['habitat.enhancementUnitLoss', 'actions.enhancementUnitLoss'])
  })

  test('finds a form’s error and the words every page shares, digits and all', () => {
    expect(
      codesIn(
        'forms.advanceOrDelay.habitatDegradeNot30Plus\ncommon.unworded',
        known
      )
    ).toEqual([
      'forms.advanceOrDelay.habitatDegradeNot30Plus',
      'common.unworded'
    ])
  })
})

describe('tabsFor', () => {
  test('puts error codes and shared pages in the service sheet, forms in the form sheet, and the rest in the page sheet', () => {
    expect(
      Object.fromEntries(ROWS.map((one) => [one.id, tabsFor(one)]))
    ).toEqual({
      'upload.page.title': [],
      'upload.page.listHeading': [],
      'upload.fileProblem': ['codes'],
      HABITAT_REF_MISSING: ['codes'],
      NO_REDLINE: ['codes'],
      TREES_OUTSIDE_REDLINE: ['codes'],
      PARCEL_OVERLAPS: ['codes'],
      GPKG_RIVERS_NO_GEOMETRY: ['codes'],
      GPKG_RIVERS_WRONG_TYPE: ['codes'],
      NOT_IN_SHEET_CODE: ['codes'],
      FEATURE_NOT_EDITABLE: ['codes', 'forms'],
      'forms.projectName.required': ['forms'],
      'pages.notFound': ['pages']
    })
    expect(
      tabsFor(row('fileCheck.serviceBusy', { shown: SHOWN.FILE_CHECK }))
    ).toEqual(['pages'])
    expect(
      tabsFor(row('common.summaryTitle', { shown: SHOWN.COMMON }))
    ).toEqual(['pages'])
  })

  test('puts an edit made on screen in the form sheet too only when it has words there', () => {
    expect(
      tabsFor(row('ENHANCEMENT_NOT_VALID', { shown: SHOWN.EDIT }))
    ).toEqual(['codes'])
    expect(
      tabsFor(
        row('BOTH_PLACES', {
          shown: `${SHOWN.UPLOAD}; ${SHOWN.EDIT}`,
          inline: 'Choose another'
        })
      )
    ).toEqual(['codes', 'forms'])
  })
})

describe('compareWithSheet', () => {
  let results
  const byRowAndId = (tab, sheetRow, id) =>
    results.find(
      (result) =>
        result.tab === tab && result.row === sheetRow && result.id === id
    )

  beforeAll(async () => {
    const sheet = await sheetOf({
      codes: [
        'C,Missing ref,HABITAT_REF_MISSING,x,We couldn’t accept your {file} file,Habitat parcels,Your file contains a habitat with no habitat reference. ,n/a,N,',
        'C,No boundary,NO_REDLINE,x,There is a problem with your file,Red line boundary,The red line boundary is missing. ,n/a,N,',
        'C,Trees,TREES_OUTSIDE_REDLINE,x,,,{Habitat ref} is outside the red line boundary.,These trees are outside.,N,',
        'C,Overlap,PARCEL_OVERLAPS,x,,,These parcels are overlapping.,,N,',
        'C,Rivers,GPKG_RIVERS_*,x,,,Rivers have no geometry,,N,',
        'C,Again,"NO_REDLINE\nDuplicated (see row 3)",x,,,Anything,,N,',
        'C,Gone,OLD_CODE,x,,,Old words,,N,',
        'C,Shared,upload.fileProblem,x,,,,,N,',
        'C,Later,BMD-1099 will implement this,x,,,Irreplaceable habitats,,N,',
        'Edits,Not editable,FEATURE_NOT_EDITABLE,x,n/a,n/a,n/a,n/a,N,'
      ],
      forms: [
        'Name,Blank,forms.projectName.required,On save,Enter a project name,Enter a project name,N,',
        'Edit,Not editable,FEATURE_NOT_EDITABLE,On save,This habitat cannot be changed that way.,,N,'
      ]
    })
    results = compareWithSheet(sheet, ROWS)
  })

  test('matches the sheet’s H1 to the problems list’s heading', () => {
    expect(byRowAndId('codes', '2', 'HABITAT_REF_MISSING')).toMatchObject({
      check: CHECK.MATCHES,
      parts: []
    })
  })

  test('gives a matching row the service’s words, and the sheet side none', () => {
    const result = byRowAndId('codes', '2', 'HABITAT_REF_MISSING')
    const words = [
      'Where it is shown: Drop-out page',
      'Subheading: Habitat parcels',
      'Body: Your file contains a habitat with no habitat reference.'
    ].join('\n')
    expect(result.serviceWords).toBe(words)
    const record = checkRecord(result)
    expect(record.service).toBe(words)
    expect(record.sheet).toBe('')
  })

  test('marks a difference from Final wording, giving each part’s two texts', () => {
    expect(byRowAndId('codes', '3', 'NO_REDLINE')).toMatchObject({
      check: CHECK.DIFFERS_FROM_FINAL,
      status: STATUS.FINAL,
      parts: [
        {
          label: 'H1',
          sheet: 'There is a problem with your file',
          service: 'Your Geopackage (.gpkg) file contains an error'
        },
        { label: 'H2', sheet: 'Red line boundary', service: '(none)' },
        {
          label: 'Body',
          sheet: 'The red line boundary is missing.',
          service:
            'The redline boundary is missing. Draw it and [upload a new file](upload).\nList heading: Baseline file contains no redline boundary polygon'
        }
      ]
    })
  })

  test('marks a difference from wording awaiting UCD as Differs', () => {
    const result = byRowAndId('codes', '4', 'TREES_OUTSIDE_REDLINE')
    expect(result.check).toBe(CHECK.DIFFERS)
    expect(result.parts.map((part) => part.label)).toEqual(['Body', 'Plural'])
  })

  test('matches any case a cell is shown in', () => {
    expect(byRowAndId('codes', '5', 'PARCEL_OVERLAPS').check).toBe(
      CHECK.MATCHES
    )
  })

  test('compares each code a wildcard stands for', () => {
    expect(byRowAndId('codes', '6', 'GPKG_RIVERS_NO_GEOMETRY').check).toBe(
      CHECK.MATCHES
    )
    expect(byRowAndId('codes', '6', 'GPKG_RIVERS_WRONG_TYPE').check).toBe(
      CHECK.DIFFERS_FROM_FINAL
    )
  })

  test('marks a code a tab has twice as a duplicate of its first row', () => {
    expect(byRowAndId('codes', '7', 'NO_REDLINE')).toMatchObject({
      check: CHECK.DUPLICATE,
      duplicateOf: '3'
    })
  })

  test('compares a code in two tabs in each, as no duplicate', () => {
    expect(byRowAndId('codes', '11', 'FEATURE_NOT_EDITABLE').check).toBe(
      CHECK.MATCHES
    )
    expect(byRowAndId('forms', '3', 'FEATURE_NOT_EDITABLE')).toMatchObject({
      check: CHECK.DIFFERS,
      parts: [
        {
          label: 'Summary',
          sheet: 'This habitat cannot be changed that way.',
          service: 'This habitat cannot be changed in that way.'
        }
      ]
    })
  })

  test('flags a code the service does not have, with the sheet’s words', () => {
    expect(byRowAndId('codes', '8', 'OLD_CODE')).toMatchObject({
      check: CHECK.NOT_IN_SERVICE,
      parts: [{ label: 'Body', sheet: 'Old words', service: '' }]
    })
  })

  test('says when the sheet gives no words, and the service has some', () => {
    expect(byRowAndId('codes', '9', 'upload.fileProblem').check).toBe(
      CHECK.NO_WORDING
    )
  })

  test('says when a row names no code', () => {
    expect(
      byRowAndId('codes', '10', 'BMD-1099 will implement this').check
    ).toBe(CHECK.NO_CODE)
  })

  test('compares a form’s error by its error summary and inline message', () => {
    expect(byRowAndId('forms', '2', 'forms.projectName.required').check).toBe(
      CHECK.MATCHES
    )
  })

  test('flags each message a tab does not have, after its rows, with its words', () => {
    const missing = results.filter(
      (result) => result.check === CHECK.NOT_IN_SHEET
    )
    expect(missing.map(({ tab, id }) => [tab, id])).toEqual([
      ['codes', 'NOT_IN_SHEET_CODE'],
      ['pages', 'pages.notFound']
    ])
    expect(checkRecord(missing[0]).service).toBe(
      `Where it is shown: ${SHOWN.UPLOAD}`
    )
    expect(results.at(-1)).toBe(missing[1])
  })

  test('flags an edit made on screen that the form sheet does not have', async () => {
    const missing = compareWithSheet(
      await sheetOf({
        codes: ['Edits,Not editable,FEATURE_NOT_EDITABLE,x,n/a,n/a,n/a,n/a,N,']
      }),
      ROWS
    ).filter((result) => result.id === 'FEATURE_NOT_EDITABLE')
    expect(missing.map(({ tab, check }) => [tab, check])).toEqual([
      ['codes', CHECK.MATCHES],
      ['forms', CHECK.NOT_IN_SHEET]
    ])
  })

  test('flags a form’s error whose inline message alone differs', async () => {
    const [result] = compareWithSheet(
      await sheetOf({
        forms: [
          'Name,Blank,forms.projectName.required,On save,Enter a project name,Give the project a name,N,'
        ]
      }),
      ROWS
    ).filter((one) => one.id === 'forms.projectName.required')
    expect(result).toMatchObject({
      check: CHECK.DIFFERS_FROM_FINAL,
      parts: [
        {
          label: 'Inline',
          sheet: 'Give the project a name',
          service: 'Enter a project name'
        }
      ]
    })
  })

  test('says a row of n/a has no wording when the service has words there', async () => {
    const [result] = compareWithSheet(
      await sheetOf({
        codes: ['C,No boundary,NO_REDLINE,x,n/a,n/a,n/a,n/a,N,']
      }),
      ROWS
    )
    expect(result).toMatchObject({ id: 'NO_REDLINE', check: CHECK.NO_WORDING })
  })

  test('says a row with blank wording has none, though the service has none there either', async () => {
    const results = compareWithSheet(
      await sheetOf({
        codes: [
          'Edits,Not editable,FEATURE_NOT_EDITABLE,x,,,,,N,',
          'Edits,Not editable,FEATURE_NOT_EDITABLE,x,n/a,,n/a,n/a,N,'
        ]
      }),
      ROWS
    ).filter((one) => one.tab === 'codes' && one.id === 'FEATURE_NOT_EDITABLE')
    expect(results.map(({ row: at, check }) => [at, check])).toEqual([
      ['2', CHECK.NO_WORDING],
      ['3', CHECK.DUPLICATE]
    ])
    const [mixed] = compareWithSheet(
      await sheetOf({
        codes: ['Edits,Not editable,FEATURE_NOT_EDITABLE,x,n/a,,n/a,n/a,N,']
      }),
      ROWS
    )
    expect(mixed.check).toBe(CHECK.NO_WORDING)
  })

  test('gives the tabs in the sheet’s order', () => {
    expect([...new Set(results.map((result) => result.tab))]).toEqual([
      'codes',
      'forms',
      'pages'
    ])
  })

  test('has a result for every error, and none for the drop-out page’s building blocks', () => {
    const ids = new Set(results.map((result) => result.id))
    expect(ROWS.filter((one) => !ids.has(one.id)).map((one) => one.id)).toEqual(
      ['upload.page.title', 'upload.page.listHeading']
    )
  })

  test('leaves the building blocks out when the sheet was not read too, and gives each its tab', () => {
    const notRead = notCompared(ROWS)
    const ids = notRead.map((result) => result.id)
    expect(ids).not.toContain('upload.page.title')
    expect(notRead.map(({ tab, id }) => [tab, id]).slice(-2)).toEqual([
      ['forms', 'forms.projectName.required'],
      ['pages', 'pages.notFound']
    ])
    expect(sheetLayoutRecords(notRead, ROWS).map(({ code }) => code)).toEqual(
      ids
    )
  })

  test('lists a worded edit in both its tabs when the sheet was not read', () => {
    const both = row('BOTH_PLACES', {
      shown: `${SHOWN.UPLOAD}; ${SHOWN.EDIT}`,
      body: 'Fix it in the file.',
      inline: 'Choose another'
    })
    const notRead = notCompared([...ROWS, both])
    for (const id of ['FEATURE_NOT_EDITABLE', 'BOTH_PLACES']) {
      expect(
        notRead
          .filter((result) => result.id === id)
          .map(({ tab, check }) => [tab, check])
      ).toEqual([
        ['codes', CHECK.NOT_COMPARED],
        ['forms', CHECK.NOT_COMPARED]
      ])
    }
  })

  test('counts each check, most in need of a fix first', () => {
    expect(checkCounts(results)).toEqual([
      [CHECK.DIFFERS_FROM_FINAL, 2],
      [CHECK.NOT_IN_SERVICE, 1],
      [CHECK.NOT_IN_SHEET, 2],
      [CHECK.DIFFERS, 2],
      [CHECK.NO_CODE, 1],
      [CHECK.DUPLICATE, 1],
      [CHECK.NO_WORDING, 1],
      [CHECK.MATCHES, 5]
    ])
  })
})

describe('compareWithSheet, the page sheet', () => {
  const rows = [
    ...ROWS,
    row('fileCheck.serviceBusy', {
      shown: SHOWN.FILE_CHECK,
      summary: 'The service is busy.',
      inline: 'The service is busy.'
    }),
    row('pages.privateBeta', {
      shown: SHOWN.PAGE,
      pageHeading: 'You cannot use this service yet',
      body: 'Only invited users can use it.\nUse the [metric tool](metric-tool).'
    }),
    row('habitat.enhancementUnitLoss', {
      shown: SHOWN.HABITAT,
      status: STATUS.AWAITING_UCD,
      body: 'Units are lost.'
    }),
    row('actions.enhancementUnitLoss', {
      shown: SHOWN.ACTION,
      status: STATUS.AWAITING_UCD,
      body: '{ref} loses units.\nLink: View {ref}'
    })
  ]

  test('compares a file check by its error summary and inline message', async () => {
    const found = compareWithSheet(
      await sheetOf({
        pages: [
          'Upload,Busy,fileCheck.serviceBusy,On upload,,,Busy now,The service is busy,N,'
        ]
      }),
      rows
    ).filter((result) => result.id === 'fileCheck.serviceBusy')
    expect(found).toMatchObject([
      {
        tab: 'pages',
        row: '2',
        check: CHECK.DIFFERS_FROM_FINAL,
        parts: [{ label: 'Summary', sheet: 'Busy now' }]
      }
    ])
    expect(sheetLayoutRecords(found, rows)).toMatchObject([
      { summary: 'The service is busy.', inline: 'The service is busy.' }
    ])
  })

  test('flags a file check whose inline message alone differs', async () => {
    const [result] = compareWithSheet(
      await sheetOf({
        pages: [
          'Upload,Busy,fileCheck.serviceBusy,On upload,,,The service is busy.,Try again soon,N,'
        ]
      }),
      rows
    ).filter((one) => one.id === 'fileCheck.serviceBusy')
    expect(result).toMatchObject({
      check: CHECK.DIFFERS_FROM_FINAL,
      parts: [
        {
          label: 'Inline',
          sheet: 'Try again soon',
          service: 'The service is busy.'
        }
      ]
    })
  })

  test('compares a whole page’s paragraphs as one text, and lists it once', async () => {
    const found = compareWithSheet(
      await sheetOf({
        pages: [
          'Whole page,Not on the list,pages.privateBeta,On login,You cannot use this service yet,"Only invited users can use it.\n\nUse the metric tool.",,,,'
        ]
      }),
      rows
    ).filter((result) => result.id === 'pages.privateBeta')
    expect(found).toMatchObject([
      { check: CHECK.MATCHES, status: STATUS.FINAL }
    ])
  })

  test('matches a habitat’s Errors panel by its key', async () => {
    const found = compareWithSheet(
      await sheetOf({
        pages: [
          'Habitat details,Unit loss,habitat.enhancementUnitLoss,On a details page,,Units are lost.,,,,'
        ]
      }),
      rows
    ).filter((result) => result.id === 'habitat.enhancementUnitLoss')
    expect(found).toMatchObject([{ tab: 'pages', check: CHECK.MATCHES }])
  })

  test('matches an Actions row’s description and link as one text, as the export writes them', async () => {
    const [action] = rows.filter(
      ({ id }) => id === 'actions.enhancementUnitLoss'
    )
    const found = compareWithSheet(
      await sheetOf({
        pages: [
          `Project summary,Unit loss,actions.enhancementUnitLoss,In the Actions table,,"${action.body}",,,,`
        ]
      }),
      rows
    ).filter((result) => result.id === 'actions.enhancementUnitLoss')
    expect(found).toMatchObject([{ tab: 'pages', check: CHECK.MATCHES }])
  })

  test('flags an Actions row whose link alone differs', async () => {
    const [result] = compareWithSheet(
      await sheetOf({
        pages: [
          'Project summary,Unit loss,actions.enhancementUnitLoss,In the Actions table,,"{ref} loses units.\nLink: Open {ref}",,,,'
        ]
      }),
      rows
    ).filter((one) => one.id === 'actions.enhancementUnitLoss')
    expect(result).toMatchObject({
      check: CHECK.DIFFERS,
      parts: [{ label: 'Body' }]
    })
  })
})

describe('checkRecord', () => {
  test('gives each differing part a line on each side', () => {
    const record = checkRecord({
      tab: 'codes',
      row: '2',
      id: 'NO_REDLINE',
      problem: 'No boundary',
      check: CHECK.DIFFERS,
      status: STATUS.AWAITING_UCD,
      source: 'https://x#L1',
      parts: [
        { label: 'H2', sheet: 'Red line boundary', service: '(none)' },
        { label: 'Body', sheet: 'Missing.', service: 'Gone.' }
      ]
    })
    expect(record).toEqual({
      row: '2',
      id: 'NO_REDLINE',
      check: CHECK.DIFFERS,
      status: STATUS.AWAITING_UCD,
      problem: 'No boundary',
      differs: 'H2, Body',
      sheet: 'H2: Red line boundary\nBody: Missing.',
      service: 'H2: (none)\nBody: Gone.',
      source: 'https://x#L1'
    })
  })

  test('names the row a duplicate repeats', () => {
    expect(
      checkRecord({
        row: '6',
        id: 'A_B',
        problem: '',
        check: CHECK.DUPLICATE,
        duplicateOf: '2',
        status: '',
        source: '',
        parts: []
      }).check
    ).toBe('Duplicate row of row 2')
  })
})

describe('compareWithSheet, part by part', () => {
  const VARIANT_ROW = row('GPKG_LAYER_MISMATCH', {
    listHeading:
      'Layer "{layer}" baseline mismatch\nbng-service variant: Layer "{layer}" does not match the BNG Service template'
  })
  const SEVERAL_ROW = row('PARCELS_SEVERAL', {
    pageHeading: 'This parcel {ref} contains an error',
    pageHeadingSeveral: 'These parcels contain an error',
    subheading: 'Habitat parcels',
    subheadingSeveral: 'Your habitat parcels',
    body: 'This parcel is too small.',
    bodySeveral: 'These parcels are too small.',
    listHeading: 'Parcels are smaller than 1 square metre'
  })
  const rows = [VARIANT_ROW, SEVERAL_ROW]
  const compare = async (line) =>
    compareWithSheet(await sheetOf({ codes: [line] }), rows)[0]

  test('matches a variant’s words without its label', async () => {
    expect(
      (
        await compare(
          'C,Layer,GPKG_LAYER_MISMATCH,x,,,"Layer ""{name}"" does not match the BNG Service template",,N,'
        )
      ).check
    ).toBe(CHECK.MATCHES)
  })

  test('matches the wording for several habitats in each of its columns', async () => {
    expect(
      (
        await compare(
          'C,Small,PARCELS_SEVERAL,x,These parcels contain an error,Your habitat parcels,This parcel is too small.,These parcels are too small.,N,'
        )
      ).check
    ).toBe(CHECK.MATCHES)
  })

  test('matches the Plural part to the problems list heading', async () => {
    expect(
      (
        await compare(
          'C,Small,PARCELS_SEVERAL,x,,,,Parcels are smaller than 1 square metre,N,'
        )
      ).check
    ).toBe(CHECK.MATCHES)
  })

  test('gives the service’s words for several habitats when they differ', async () => {
    const result = await compare(
      'C,Small,PARCELS_SEVERAL,x,Those parcels have errors,Parcels,,Those parcels are tiny.,N,'
    )
    expect(result.check).toBe(CHECK.DIFFERS_FROM_FINAL)
    expect(result.parts).toEqual([
      {
        label: 'H1',
        sheet: 'Those parcels have errors',
        service:
          'This parcel {ref} contains an error\nPage heading (several): These parcels contain an error'
      },
      {
        label: 'H2',
        sheet: 'Parcels',
        service: 'Habitat parcels\nSubheading (several): Your habitat parcels'
      },
      {
        label: 'Plural',
        sheet: 'Those parcels are tiny.',
        service:
          'These parcels are too small.\nList heading: Parcels are smaller than 1 square metre'
      }
    ])
  })
})

describe('sheetLayoutRecords', () => {
  let results
  let records
  const byCode = (code) => records.find((record) => record.code === code)

  beforeAll(async () => {
    results = compareWithSheet(
      await sheetOf({
        codes: [
          'Area,No boundary,NO_REDLINE,On upload,There is a problem with your file,Red line boundary,The red line boundary is missing.,n/a,Y,BMD-9',
          'Area,Gone,OLD_CODE,On upload,,,Old words,Old plural,N,BMD-8'
        ],
        forms: [
          'Name,Blank,forms.projectName.required,On save,Name it,,N,BMD-7'
        ]
      }),
      ROWS
    )
    records = sheetLayoutRecords(results, ROWS)
  })

  test('puts each tab’s own columns first, in its order, then the check', () => {
    for (const tab of SHEET_TABS) {
      const headers = sheetLayoutColumns(tab).map(({ header }) => header)
      const own = HEADERS[tab.key].split(',')
      expect(headers.slice(0, own.length)).toEqual(own)
      expect(headers.slice(own.length)).toEqual([
        'Row in sheet',
        'Check',
        'Parts that differ',
        'Status in service',
        'Where it is shown',
        'Source'
      ])
    }
  })

  test('gives the service’s current wording in full, with the sheet’s other columns', () => {
    expect(byCode('NO_REDLINE')).toEqual({
      tab: 'codes',
      category: 'Area',
      row: '2',
      problem: 'No boundary',
      code: 'NO_REDLINE',
      whenChecked: 'On upload',
      h1: 'Your Geopackage (.gpkg) file contains an error',
      h2: '',
      body: 'The redline boundary is missing. Draw it and [upload a new file](upload).',
      plural: 'n/a',
      candidate: 'Y',
      jira: 'BMD-9',
      check: CHECK.DIFFERS_FROM_FINAL,
      checkName: CHECK.DIFFERS_FROM_FINAL,
      differs: 'H1, H2, Body',
      status: STATUS.FINAL,
      shown: SHOWN.UPLOAD,
      source: ROWS.find((one) => one.id === 'NO_REDLINE').source
    })
  })

  test('lays a form’s error out in the form sheet’s columns', () => {
    expect(byCode('forms.projectName.required')).toMatchObject({
      tab: 'forms',
      row: '2',
      summary: 'Enter a project name',
      inline: 'Enter a project name',
      jira: 'BMD-7',
      check: CHECK.DIFFERS_FROM_FINAL,
      differs: 'Summary'
    })
  })

  test('finds the problems list’s heading by its full key', async () => {
    const [result] = compareWithSheet(
      await sheetOf({
        codes: [
          'Area,List,upload.page.listHeading,On upload,,,We couldn’t accept your {file} file,,N,'
        ]
      }),
      ROWS
    )
    expect(result).toMatchObject({
      id: 'upload.page.listHeading',
      check: CHECK.MATCHES
    })
  })

  test('keeps a part the sheet says has no words, so a row copied back still matches', async () => {
    const line = 'Edits,Not editable,FEATURE_NOT_EDITABLE,x,n/a,N/A,-,none,N,'
    const [first] = compareWithSheet(await sheetOf({ codes: [line] }), ROWS)
    expect(first.check).toBe(CHECK.MATCHES)
    const [record] = sheetLayoutRecords([first], ROWS)
    expect([record.h1, record.h2, record.body, record.plural]).toEqual([
      'n/a',
      'N/A',
      '-',
      'none'
    ])
    const copied = [
      record.category,
      record.problem,
      record.code,
      record.whenChecked,
      record.h1,
      record.h2,
      record.body,
      record.plural,
      record.candidate,
      record.jira
    ].join(',')
    const [again] = compareWithSheet(await sheetOf({ codes: [copied] }), ROWS)
    expect(again.check).toBe(CHECK.MATCHES)
  })

  test('fills the plural part from the service’s words for several habitats', async () => {
    const rows = [
      row('PARCELS_SEVERAL', {
        body: 'This parcel is too small.',
        bodySeveral: 'These parcels are too small.',
        listHeading: 'Parcels are smaller than 1 square metre'
      })
    ]
    const found = compareWithSheet(
      await sheetOf({
        codes: ['C,Small,PARCELS_SEVERAL,x,,,Small,Smaller,N,']
      }),
      rows
    )
    expect(sheetLayoutRecords(found, rows)[0]).toMatchObject({
      body: 'This parcel is too small.',
      plural: 'These parcels are too small.'
    })
  })

  test('gives each record its own check, by name, as well as its label', async () => {
    const found = compareWithSheet(
      await sheetOf({
        codes: [
          'C,No boundary,NO_REDLINE,x,,,Gone,,N,',
          'C,Again,NO_REDLINE,x,,,Gone,,N,'
        ]
      }),
      ROWS
    )
    const records = sheetLayoutRecords(found, ROWS)
    expect(
      records.map(({ check, checkName }) => [check, checkName]).slice(0, 2)
    ).toEqual([
      [CHECK.DIFFERS_FROM_FINAL, CHECK.DIFFERS_FROM_FINAL],
      ['Duplicate row of row 2', CHECK.DUPLICATE]
    ])
  })

  test('keeps the sheet’s words for a code the service does not have', () => {
    expect(byCode('OLD_CODE')).toMatchObject({
      row: '3',
      body: 'Old words',
      plural: 'Old plural',
      check: CHECK.NOT_IN_SERVICE,
      status: ''
    })
  })

  test('lists every message, each tab’s rows first, each with the service’s words', () => {
    expect(records.map((record) => record.code)).toEqual(
      results.map((result) => result.id)
    )
    expect(byCode('pages.notFound')).toMatchObject({
      tab: 'pages',
      row: '',
      h1: 'Page not found',
      body: 'If you typed the web address, check it is correct.',
      check: CHECK.NOT_IN_SHEET,
      shown: SHOWN.PAGE
    })
  })
})

describe('isUploadText', () => {
  test('is true for the drop-out page’s building blocks alone', () => {
    for (const id of [
      'upload.page.opensInNewTab',
      'upload.names.feature',
      'upload.unknown.blank',
      'upload.distinctiveness.High',
      'upload.layers.habitats',
      'upload.stages.post-intervention'
    ]) {
      expect(isUploadText({ id })).toBe(true)
    }
    for (const id of [
      'upload.catchAll',
      'upload.fileProblem',
      'NO_REDLINE',
      'forms.projectName.required',
      'pages.notFound'
    ]) {
      expect(isUploadText({ id })).toBe(false)
    }
  })
})
