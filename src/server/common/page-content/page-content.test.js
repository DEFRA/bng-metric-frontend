import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

import { checkPage, loadPages, pageText, resolvePage } from './page-content.js'

const serverDir = path.resolve(import.meta.dirname, '..', '..')

function filesUnder(dir, extension) {
  return readdirSync(dir, { recursive: true })
    .filter((file) => file.endsWith(extension) && !file.endsWith('.test.js'))
    .map((file) => path.join(dir, file))
}

// Each template that reads a page's content, and the fields it uses.
function templateUses() {
  return filesUnder(serverDir, '.njk').flatMap((file) => {
    const source = readFileSync(file, 'utf8')
    const id = /pageContent\('([\w-]+)'/.exec(source)?.[1]
    if (!id) {
      return []
    }
    const keys = [...source.matchAll(/\bcontent\.(\w+)/g)].map((m) => m[1])
    return [{ file: path.relative(serverDir, file), id, keys }]
  })
}

// The fields controllers read with pageText('id', 'key').
function controllerUses() {
  return filesUnder(serverDir, '.js').flatMap((file) =>
    [
      ...readFileSync(file, 'utf8').matchAll(/pageText\('([\w-]+)', '(\w+)'\)/g)
    ].map(([, id, key]) => ({ id, key }))
  )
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

  test('every field is shown by a template or a controller', () => {
    const used = new Set([
      ...templateUses().flatMap(({ id, keys }) =>
        keys.map((k) => `${id}.${k}`)
      ),
      ...controllerUses().map(({ id, key }) => `${id}.${key}`)
    ])
    for (const [id, page] of Object.entries(pages)) {
      for (const key of Object.keys(page.fields)) {
        expect(used, `${id}.yaml field ${key} is not shown`).toContain(
          `${id}.${key}`
        )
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

  test('marks each field and value for the editor', () => {
    const content = resolvePage(page, { name: 'Sam' }, { mark: true })
    expect(`${content.heading}`).toBe(
      '<span class="ce-field" data-ce="heading">Hello <span class="ce-var" title="Filled in by the page: {name}">Sam</span></span>'
    )
  })
})

describe('#pageText', () => {
  test('gives a text field plain', () => {
    expect(pageText('projects', 'pageTitle')).toBe('Projects')
  })

  test('refuses a field the page does not have', () => {
    expect(() => pageText('projects', 'nope')).toThrow('has no text field')
  })
})
