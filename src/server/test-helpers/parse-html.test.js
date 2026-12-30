import { describe, expect, test } from 'vitest'
import { all, fieldValue, parseHtml, text } from './parse-html.js'

describe('parseHtml', () => {
  test('keeps the page in <body> when an inline script compares with <', () => {
    const document = parseHtml(
      '<!DOCTYPE html><html><head><script>for (var i=0;i<p.length;i++){}</script></head>' +
        '<body><main><p>Page</p></main></body></html>'
    )

    expect(text(document, 'body main p')).toBe('Page')
    expect(all(document, 'head script')).toHaveLength(1)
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

describe('fieldValue', () => {
  const select = (options) =>
    parseHtml(`<select>${options}</select>`).querySelector('select')

  test('reads the selected option, wherever it is', () => {
    expect(
      fieldValue(
        select(
          '<option value="">Choose</option><option value="High">High</option>' +
            '<option value="Low" selected>Low</option>'
        )
      )
    ).toBe('Low')
  })

  test('reads the first option when none is selected', () => {
    expect(
      fieldValue(
        select(
          '<option value="">Choose</option><option value="High">High</option>'
        )
      )
    ).toBe('')
  })

  test('reads an input or textarea as rendered', () => {
    const document = parseHtml(
      '<input id="i" value="typed"><textarea id="t">note</textarea>'
    )

    expect(fieldValue(document.getElementById('i'))).toBe('typed')
    expect(fieldValue(document.getElementById('t'))).toBe('note')
  })
})
