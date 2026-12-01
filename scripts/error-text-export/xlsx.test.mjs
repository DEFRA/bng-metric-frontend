import ExcelJS from 'exceljs'

import { CHECK } from './content-design.mjs'
import { SHOWN, STATUS } from './rows.mjs'
import { toSheetLayoutXlsx, toXlsx } from './xlsx.mjs'

const meta = {
  date: '2026-11-10',
  branch: 'main',
  commit: '39a95e5',
  commitUrl: 'https://github.com/DEFRA/bng-metric-frontend/commit/39a95e5'
}

const columns = [
  { key: 'id', header: 'Error ID', width: 30 },
  { key: 'status', header: 'Status', width: 14 },
  { key: 'source', header: 'Source', width: 40 }
]

const rows = [
  { id: 'A', status: STATUS.FINAL, source: 'https://x/f#L1\nhttps://x/f#L9' },
  { id: 'B', status: STATUS.AWAITING_UCD, source: 'https://x/f#L2' }
]

async function read(buffer) {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(buffer)
  return workbook
}

describe('toXlsx', async () => {
  const workbook = await read(await toXlsx(rows, meta, columns))
  const sheet = workbook.getWorksheet('Error messages')

  test('has a header row, then a row for each error ID', () => {
    expect(sheet.getRow(1).values.slice(1)).toEqual([
      'Error ID',
      'Status',
      'Source'
    ])
    expect(sheet.getRow(2).getCell(1).value).toBe('A')
    expect(sheet.getRow(3).getCell(2).value).toBe(STATUS.AWAITING_UCD)
    expect(sheet.rowCount).toBe(3)
  })

  test('freezes the header row and the error IDs, and filters on every column', () => {
    expect(sheet.views[0]).toMatchObject({
      state: 'frozen',
      xSplit: 1,
      ySplit: 1
    })
    expect(sheet.autoFilter).toBe('A1:C1')
  })

  test('links each row to its first source', () => {
    expect(sheet.getRow(2).getCell(3).value).toEqual({
      text: 'https://x/f#L1\nhttps://x/f#L9',
      hyperlink: 'https://x/f#L1'
    })
  })

  test('says when, and from which commit, it was made', () => {
    const about = workbook.getWorksheet('About')
    expect(about.getRow(1).values.slice(1)).toEqual(['Generated', '2026-11-10'])
    expect(about.getRow(2).values.slice(1)).toEqual(['Branch', 'main'])
    expect(about.getRow(3).getCell(2).value).toEqual({
      text: '39a95e5',
      hyperlink: meta.commitUrl
    })
  })

  test('counts the error IDs, and those with each status', () => {
    const about = workbook.getWorksheet('About')
    const counts = [4, 5, 6, 7].map((n) => about.getRow(n).values.slice(1))
    expect(counts).toEqual([
      ['Error IDs', 2],
      [STATUS.NEEDS_CONTENT, 0],
      [STATUS.AWAITING_UCD, 1],
      [STATUS.FINAL, 1]
    ])
  })
})

describe('toSheetLayoutXlsx', async () => {
  const serviceRows = [
    {
      id: 'NO_REDLINE',
      shown: SHOWN.UPLOAD,
      status: STATUS.FINAL,
      body: 'Gone',
      source: 'https://x/f#L1'
    },
    {
      id: 'forms.name.required',
      shown: SHOWN.FORM,
      status: STATUS.FINAL,
      summary: 'Name it',
      source: 'https://x/f#L2'
    },
    {
      id: 'pages.notFound',
      shown: SHOWN.PAGE,
      status: STATUS.AWAITING_UCD,
      pageHeading: 'Not found',
      source: 'https://x/f#L3'
    }
  ]
  const results = [
    {
      tab: 'codes',
      row: '2',
      problem: 'No boundary',
      id: 'NO_REDLINE',
      check: CHECK.DIFFERS_FROM_FINAL,
      status: STATUS.FINAL,
      source: 'https://x/f#L1',
      parts: [{ label: 'Body', sheet: 'Missing', service: 'Gone' }]
    },
    {
      tab: 'forms',
      row: '2',
      problem: 'Blank',
      id: 'forms.name.required',
      check: CHECK.MATCHES,
      status: STATUS.FINAL,
      source: 'https://x/f#L2',
      parts: []
    },
    {
      tab: 'pages',
      row: '',
      problem: '',
      id: 'pages.notFound',
      check: CHECK.NOT_IN_SHEET,
      status: STATUS.AWAITING_UCD,
      source: 'https://x/f#L3',
      parts: []
    }
  ]
  const workbook = await read(
    await toSheetLayoutXlsx(results, serviceRows, meta)
  )
  const fillOf = (cell) => cell.fill?.fgColor?.argb
  const columnOf = (sheet, header) => sheet.getRow(1).values.indexOf(header)

  test('has a tab for each of the sheet’s tabs, then the key', () => {
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      'Service error codes',
      'Form errors',
      'Page errors',
      'Key'
    ])
  })

  test('puts each result in its tab, with its check to filter on', () => {
    const codes = workbook.getWorksheet('Service error codes')
    const row = codes.getRow(2)
    expect(row.getCell(columnOf(codes, 'Code')).value).toBe('NO_REDLINE')
    expect(row.getCell(columnOf(codes, 'Check')).value).toBe(
      CHECK.DIFFERS_FROM_FINAL
    )
    expect(row.getCell(columnOf(codes, 'Parts that differ')).value).toBe('Body')
    expect(codes.autoFilter).toBe('A1:P2')
    expect(codes.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 })
    const forms = workbook.getWorksheet('Form errors')
    expect(
      forms.getRow(2).getCell(columnOf(forms, 'Error summary')).value
    ).toBe('Name it')
  })

  test('filters over every row of a tab, to its last', async () => {
    const many = Array.from({ length: 4 }, (_, index) => ({
      ...results[0],
      row: String(index + 2),
      id: `CODE_${index}`
    }))
    const book = await read(await toSheetLayoutXlsx(many, serviceRows, meta))
    const codes = book.getWorksheet('Service error codes')
    expect(codes.rowCount).toBe(5)
    expect(codes.autoFilter).toBe('A1:P5')
    expect(codes.getCell('C5').value).toBe('CODE_3')
  })

  test('fills every cell of a row in its check’s Confluence colour', () => {
    const fills = ['Service error codes', 'Form errors', 'Page errors'].map(
      (name) => {
        const sheet = workbook.getWorksheet(name)
        const row = sheet.getRow(2)
        const cells = sheet.getRow(1).cellCount
        const each = new Set(
          Array.from({ length: cells }, (_, index) =>
            fillOf(row.getCell(index + 1))
          )
        )
        expect(each.size).toBe(1)
        return [...each][0]
      }
    )
    // Red, green and red, as Confluence's lozenges are.
    expect(fills).toEqual(['FFFFEBE6', 'FFE3FCEF', 'FFFFEBE6'])
    expect(
      fillOf(workbook.getWorksheet('Service error codes').getCell('A1'))
    ).toBeUndefined()
  })

  test('keys each check to its colour and count, and says where it came from', () => {
    const key = workbook.getWorksheet('Key')
    const rows = key
      .getSheetValues()
      .slice(1)
      .map((values) => values?.slice(1))
    expect(rows.slice(0, 4)).toEqual([
      ['Check', 'Rows', 'Tabs'],
      [CHECK.DIFFERS_FROM_FINAL, 1, 'Service error codes'],
      [CHECK.NOT_IN_SHEET, 1, 'Page errors'],
      [CHECK.MATCHES, 1, 'Form errors']
    ])
    expect(fillOf(key.getCell('A3'))).toBe('FFFFEBE6')
    expect(rows.at(-1)).toEqual([
      'Commit',
      { text: meta.commit, hyperlink: meta.commitUrl }
    ])
  })
})
