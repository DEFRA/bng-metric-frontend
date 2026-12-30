import { SHOWN, linkedToken, showWords, token } from './tokens.mjs'

const FIELDS = {
  'home:heading': { text: 'Fish & "chips"' },
  'home:greeting': { text: 'Hello {name}, {day}' },
  'home:day': { text: 'on <Monday>' },
  'home:body': {
    blocks: [
      { paragraph: 'See [the list](https://example.com/a?b&c)' },
      { bullets: ['One', '{name}'] }
    ]
  },
  'home:linked': { text: 'Use the [tool (sheet)](metric-tool) for {name}.' },
  'home:onlyLink': { text: '[Go home](home)' }
}
const entryOf = (id) => FIELDS[id]
const heading = token('home:heading', [])

const show = (html, options) => showWords(html, { entryOf, ...options })
const plain = (html) => show(html, { mark: false }).html

/** Fill a token's {names} in, as the service does. */
const fill = (text, values) =>
  text.replaceAll(/\{(\w+)\}/g, (_, name) => values[name])

describe('#showWords', () => {
  test('puts the words where the service put their token, escaped', () => {
    expect(plain(`<h1>${heading}</h1>`)).toBe(
      '<h1>Fish &amp; &quot;chips&quot;</h1>'
    )
  })

  test('marks the words and the values in them for the editor', () => {
    const greeting = fill(token('home:greeting', ['name', 'day']), {
      name: 'Sam',
      day: token('home:day', [])
    })

    const { html, shown } = show(`<p>${greeting}</p>`)

    expect(html).toContain('<span class="ce-field" data-ce="home:greeting">')
    expect(html).toMatch(/<span class="ce-var"[^>]*>Sam<\/span>/)
    expect(html).toContain(
      '<span class="ce-field" data-ce="home:day">on &lt;Monday&gt;</span>'
    )
    expect([...shown]).toEqual([
      ['home:greeting', SHOWN.ON_PAGE],
      ['home:day', SHOWN.ON_PAGE]
    ])
  })

  test('shows a placeholder the service has not filled in as it is', () => {
    expect(plain(token('home:greeting', []))).toBe('Hello {name}, {day}')
  })

  test('lays blocks out as GOV.UK markup', () => {
    const body = fill(token('home:body', ['name']), { name: 'a&amp;b' })

    expect(plain(body)).toBe(
      '<p class="govuk-body">See <a class="govuk-link" href="https://example.com/a?b&amp;c">the list</a></p>' +
        '<ul class="govuk-list govuk-list--bullet"><li>One</li><li>a&amp;b</li></ul>'
    )
    expect(show(body).html).toMatch(
      /^<div class="ce-field" data-ce="home:body">/
    )
  })

  test('puts words with no markup where a page can hold none', () => {
    const { html, shown } = show(
      `<title>${heading}</title><input aria-label="${heading}">` +
        `<option value="1">${heading}</option>` +
        `<i data-words="{&quot;a&quot;:&quot;${heading}&quot;}"></i>` +
        `<script>{"a":"${heading}"}</script>`
    )

    expect(html).toBe(
      '<title>Fish &amp; &quot;chips&quot;</title>' +
        '<input aria-label="Fish &amp; &quot;chips&quot;">' +
        '<option value="1">Fish &amp; &quot;chips&quot;</option>' +
        '<i data-words="{&quot;a&quot;:&quot;Fish &amp; &#92;&quot;chips&#92;&quot;&quot;}"></i>' +
        String.raw`<script>{"a":"Fish & \"chips\""}</script>`
    )
    expect(shown.get('home:heading')).toBe(SHOWN.IN_TAB)
  })

  test.each([
    [`<p>${heading}</p>`, SHOWN.ON_PAGE],
    [`<title>${heading}</title><p>${heading}</p>`, SHOWN.ON_PAGE],
    [`<b class="govuk-visually-hidden">${heading}</b>`, SHOWN.HIDDEN],
    [`<b title="${heading}"></b>`, SHOWN.HIDDEN],
    [`<option>${heading}</option>`, SHOWN.IN_LIST],
    [`<script>"${heading}"</script>`, SHOWN.IN_CODE]
  ])('says how %s shows its words', (html, how) => {
    expect(show(html).shown.get('home:heading')).toBe(how)
  })

  test('gives the plain words, for what the page’s scripts add', () => {
    expect([...show(`<p>${heading}</p>`).plain]).toEqual([
      ['Fish & "chips"', 'home:heading']
    ])
  })

  test('leaves a page with no tokens alone', () => {
    const html = '<!-- a --><p title="b">c</p><script>d < e</script>'

    expect(plain(html)).toBe(html)
  })
})

describe('words with a link', () => {
  const linkHref = (target) => `/${target}`

  test('has the editor lay the link out when the service does not', () => {
    const html = fill(token('home:linked', ['name']), { name: 'Sam' })

    expect(show(html, { linkHref, mark: false }).html).toBe(
      'Use the <a class="govuk-link" href="/metric-tool">tool (sheet)</a> for Sam.'
    )
    expect(show(`<title>${html}</title>`).html).toBe(
      '<title>Use the tool (sheet) for Sam.</title>'
    )
  })

  test('gives the service each part of the sentence round the real link', () => {
    const sentence = linkedToken('home:linked', FIELDS['home:linked'].text)
    const [, before, text, target, after] = /^(.*)\[(.*)\]\((.*)\)(.*)$/.exec(
      sentence
    )

    expect(target).toBe('metric-tool')
    // The bracket stays, as the service adds words inside it.
    expect(text.endsWith(')')).toBe(true)
    expect(plain(before)).toBe('Use the ')
    expect(plain(text)).toBe('tool (sheet)')
    expect(plain(fill(after, { name: 'Sam' }))).toBe(' for Sam.')
  })

  test('has no token for words a link does not have round it', () => {
    const sentence = linkedToken('home:onlyLink', FIELDS['home:onlyLink'].text)

    expect(sentence).toMatch(/^\[.*\]\(home\)$/)
    expect(plain(sentence)).toBe('[Go home](home)')
  })

  test('is one token for a sentence with no link', () => {
    expect(linkedToken('home:heading', FIELDS['home:heading'].text)).toBe(
      heading
    )
  })
})
