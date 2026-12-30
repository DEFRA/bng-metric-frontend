import { describe, expect, test } from 'vitest'
import { all, cellUnder, parseHtml, text } from './parse-html.js'

describe('parseHtml', () => {
  test('keeps the page in <body> when an inline script compares with <', () => {
    const document = parseHtml(
      '<!DOCTYPE html><html><head><script>for (var i=0;i<p.length;i++){}</script></head>' +
        '<body><main><p>Page</p></main></body></html>'
    )

    expect(text(document, 'body main p')).toBe('Page')
    expect(text(document, 'head script')).toContain('i<p.length')
  })

  test('gives a select the value of its selected option, wherever it is', () => {
    const document = parseHtml(
      '<select><option value="">Choose</option><option value="High">High</option>' +
        '<option value="Low" selected>Low</option></select>'
    )

    expect(document.querySelector('select').value).toBe('Low')
  })
})

describe('all', () => {
  test('lists every match', () => {
    expect(all(parseHtml('<p>one</p><p>two</p>'), 'p')).toHaveLength(2)
  })
})

describe('text', () => {
  test('joins the text of every match', () => {
    const document = parseHtml('<p>one</p><p>two</p>')

    expect(text(document, 'p')).toBe('onetwo')
  })

  test('is empty when nothing matches', () => {
    expect(text(parseHtml('<p>one</p>'), 'h1')).toBe('')
  })
})

describe('cellUnder', () => {
  const table = parseHtml(
    '<table><thead><tr><th>Ref</th><th> Standard difficulty </th></tr></thead>' +
      '<tbody><tr><th>H002</th><td> Medium </td></tr>' +
      '<tr><th>H001</th><td>Low</td></tr></tbody></table>'
  )

  test("reads the first row's cell under the heading, trimmed", () => {
    expect(cellUnder(table, 'Standard difficulty')).toBe('Medium')
  })

  test('throws, naming the heading, when no column has it', () => {
    expect(() => cellUnder(table, 'Applied difficulty')).toThrow(
      'No column headed "Applied difficulty"'
    )
  })
})
