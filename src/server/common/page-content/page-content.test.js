import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

import {
  checkField,
  checkPage,
  loadPages,
  pageContent,
  pageText,
  pageTextOf,
  resolvePage
} from './page-content.js'

const serverDir = path.resolve(import.meta.dirname, '..', '..')

function filesUnder(dir, extension) {
  return readdirSync(dir, { recursive: true })
    .filter((file) => file.endsWith(extension) && !file.endsWith('.test.js'))
    .map((file) => path.join(dir, file))
}

const PAGE_CONTENT = /set (\w+) = pageContent\('([\w-]+)'/g

// Each content file a template reads, and the fields it uses: a template
// names a file's words with {% set content = pageContent('home') %} and uses
// content.<field>.
function templateUses() {
  return filesUnder(serverDir, '.njk').flatMap((file) => {
    const source = readFileSync(file, 'utf8')
    return [...source.matchAll(PAGE_CONTENT)].map(([, name, id]) => ({
      file: path.relative(serverDir, file),
      id,
      keys: [
        ...source.matchAll(new RegExp(`(?<![\\w-])${name}\\.(\\w+)`, 'g'))
      ].map(([, key]) => key)
    }))
  })
}

const pages = loadPages()

describe('page content files', () => {
  test('every file keeps the wording rules', () => {
    for (const page of Object.values(pages)) {
      expect(checkPage(page)).toEqual([])
    }
  })

  test.each(templateUses())(
    '$file uses only fields $id has',
    ({ id, keys }) => {
      expect(pages[id]).toBeDefined()
      for (const key of keys) {
        expect(Object.keys(pages[id].fields)).toContain(key)
      }
    }
  )

  // The test above can check only the fields of files a template names itself.
  test('every template names the content files it uses', () => {
    const unnamed = filesUnder(serverDir, '.njk').filter((file) => {
      const source = readFileSync(file, 'utf8')
      return ['content', 'common'].some(
        (name) =>
          new RegExp(`(?<![\\w-])${name}\\.\\w`).test(source) &&
          !source.includes(`set ${name} = pageContent(`)
      )
    })

    expect(unnamed).toEqual([])
  })

  // A file of variants, such as orange flags, is read whole by code that
  // picks a field by a value.
  test('every file of variants is read by code', () => {
    const code = filesUnder(serverDir, '.js')
      .map((file) => readFileSync(file, 'utf8'))
      .join('\n')
    for (const [id, page] of Object.entries(pages)) {
      if (page.chosenBy) {
        expect(code).toContain(`allPages()['${id}']`)
      }
    }
  })
})

describe('#checkPage', () => {
  const page = (entry) => ({
    title: 'Test',
    route: '/test',
    fields: { body: { label: 'Body', ...entry } }
  })

  test('refuses a placeholder the page does not fill in', () => {
    expect(checkPage(page({ text: 'Hello {name}' }))).toEqual([
      'Body: {name} is not a value this page fills in'
    ])
  })

  test('refuses words that drop a placeholder the page needs', () => {
    expect(checkPage(page({ text: 'Hello', placeholders: ['name'] }))).toEqual([
      'Body: {name} has been removed, but the page needs it'
    ])
  })

  test('refuses a link in a text field', () => {
    expect(checkPage(page({ text: 'See [this](https://x)' }))).toEqual([
      'Body: a link cannot go here'
    ])
  })

  test('takes one link in a text field that says it can hold links', () => {
    expect(
      checkField({ label: 'Body', text: 'See [this](https://x).', links: true })
    ).toEqual([])
  })

  test('refuses a second link in a text field that can hold links', () => {
    expect(
      checkField({
        label: 'Body',
        text: 'See [this](/a) and [that](/b)',
        links: true
      })
    ).toEqual(['Body: only one link can go here'])
  })

  test('refuses a second link in a block', () => {
    expect(
      checkPage(
        page({ blocks: [{ bullets: ['One', '[this](/a) [that](/b)'] }] })
      )
    ).toEqual(['Body: only one link can go here'])
  })

  test.each(['https://example.com/a', '/cookies', '/'])(
    'takes a link to %s',
    (target) => {
      expect(
        checkPage(page({ blocks: [{ paragraph: `[this](${target})` }] }))
      ).toEqual([])
    }
  )

  test.each([
    'javascript:alert`1`',
    ' javascript:alert`1`',
    'data:text/html,hello',
    'http://example.com',
    '//example.com',
    String.raw`/\example.com`,
    'example.com',
    '/\t/example.com',
    '/\n\\example.com',
    'https://example.com/a b',
    'https://example.com/\u200Ba',
    '/\u202Ea',
    'https://',
    ''
  ])('refuses a link to "%s"', (target) => {
    expect(
      checkPage(page({ blocks: [{ paragraph: `[this](${target})` }] }))
    ).toEqual([
      'Body: a link must go to an address that starts with https:// or /, with no spaces or hidden characters'
    ])
  })

  test('refuses a block of an unknown type', () => {
    expect(checkPage(page({ blocks: [{ table: 'x' }] }))).not.toEqual([])
  })
})

describe('#resolvePage', () => {
  const page = {
    title: 'Test',
    route: '/test',
    fields: {
      heading: {
        label: 'Heading',
        text: 'Hello {name}',
        placeholders: ['name']
      },
      body: {
        label: 'Body',
        blocks: [
          { paragraph: 'Read [the guide](https://example.com) <b>now</b>' },
          { bullets: ['one', 'two'] }
        ]
      }
    }
  }

  test('fills in and escapes values and words', () => {
    const content = resolvePage(page, { name: '<script>' })
    expect(`${content.heading}`).toBe('Hello &lt;script&gt;')
    expect(`${content.body}`).toBe(
      '<p class="govuk-body">Read <a class="govuk-link" href="https://example.com">the guide</a> &lt;b&gt;now&lt;/b&gt;</p>' +
        '<ul class="govuk-list govuk-list--bullet"><li>one</li><li>two</li></ul>'
    )
  })
})

describe('#pageText', () => {
  test('gives a text field plain', () => {
    expect(pageText('projects', 'pageTitle')).toBe('Projects')
  })

  test('fills in values, plain', () => {
    expect(pageText('common', 'units', { units: '<1>' })).toBe('<1> units')
  })

  test('refuses to leave a value out', () => {
    expect(() => pageText('common', 'units')).toThrow('no value for {units}')
  })

  test('refuses a field the page does not have', () => {
    expect(() => pageText('projects', 'nope')).toThrow('has no text field')
  })
})

describe('#pageTextOf', () => {
  test('gives the fields of one page', () => {
    const commonText = pageTextOf('common')

    expect(commonText('back')).toBe(pageText('common', 'back'))
    expect(commonText('units', { units: 2 })).toBe('2 units')
  })
})

describe('#pageContent', () => {
  test('refuses a page with no file', () => {
    expect(() => pageContent('nope')).toThrow('No content file for page "nope"')
  })
})
