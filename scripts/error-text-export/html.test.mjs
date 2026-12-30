import { Window } from 'happy-dom'

import { toHtml } from './html.mjs'
import { STATUS } from './rows.mjs'

const meta = {
  date: '2026-11-10',
  branch: 'main',
  commit: '39a95e5aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  commitUrl: 'https://github.com/DEFRA/bng-metric-frontend/commit/39a95e5'
}

const columns = [
  { key: 'id', header: 'Error ID' },
  { key: 'status', header: 'Status' },
  { key: 'listHeading', header: 'List heading' },
  { key: 'source', header: 'Source' }
]

const row = {
  id: 'GPKG_UNEXPECTED_FEATURE_LAYER',
  status: STATUS.FINAL,
  listHeading: 'Unexpected feature layer "{layer}" <b>& more</b>',
  source: 'https://x/error-text.yaml#L311\nhttps://x/error-text.yaml#L1133'
}

describe('toHtml', () => {
  const html = toHtml([row], meta, columns)
  const window = new Window({
    settings: { disableJavaScriptEvaluation: true }
  })
  const document = new window.DOMParser().parseFromString(html, 'text/html')
  const all = (selector) => Array.from(document.querySelectorAll(selector))
  const text = (selector) =>
    all(selector)
      .map((element) => element.textContent)
      .join('')

  test('renders a row, escaping its text', () => {
    expect(document.querySelector('tbody tr').innerHTML).toMatchInlineSnapshot(
      `"<td>GPKG_UNEXPECTED_FEATURE_LAYER</td><td>Final</td><td>Unexpected feature layer "{layer}" &lt;b&gt;&amp; more&lt;/b&gt;</td><td><a href="https://x/error-text.yaml#L311">Line 311</a><br><a href="https://x/error-text.yaml#L1133">Line 1133</a></td>"`
    )
    expect(all('tbody b')).toHaveLength(0)
  })

  test('has a header for each column', () => {
    expect(all('thead th').map((th) => th.textContent)).toEqual([
      'Error ID',
      'Status',
      'List heading',
      'Source'
    ])
  })

  test('says when, and from which commit, it was made, and counts each status', () => {
    const intro = text('h1 + p')
    expect(intro).toContain(
      'generated 2026-11-10 from branch main, commit 39a95e5'
    )
    expect(intro).toContain(
      '1 error IDs: 0 Needs content, 0 Awaiting UCD, 1 Final'
    )
    expect(document.querySelector('h1 + p a').getAttribute('href')).toBe(
      meta.commitUrl
    )
  })

  test('is self-contained, with a search box that filters the rows', () => {
    expect(all('link, script[src]')).toHaveLength(0)
    expect(all('input#search').length).toBe(1)
    expect(text('label[for="search"]')).toBe('Search')
    expect(text('script')).toContain('row.hidden = !match')
  })
})
