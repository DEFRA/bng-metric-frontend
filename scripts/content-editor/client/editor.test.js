// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { startEditor } from './editor.js'

const html = readFileSync(path.join(import.meta.dirname, 'editor.html'), 'utf8')
const [, markup] = /<body>([\s\S]*)<\/body>/.exec(html)

const HEADING = 'home:heading'
const BODY = 'home:body'
const MESSAGE = 'error-text:forms__name__required'
const SHARED = 'layout:cookies'
const onPage = (...states) => ({ how: 'page', states })

const CONTENTS = {
  files: {
    home: {
      title: 'Home',
      fields: {
        heading: { label: 'Page heading', text: 'Home' },
        tab: {
          label: 'Tab title',
          text: 'Home {name}',
          placeholders: ['name']
        },
        body: {
          label: 'Page body',
          hint: 'Keep it short.',
          blocks: [{ paragraph: 'One' }, { bullets: ['Two', 'Three'] }]
        },
        late: { label: 'Signed in as', text: 'Signed in as' }
      }
    },
    flags: {
      title: 'Each flag',
      chosenBy: 'the flag',
      fields: { one: { label: 'Flag 1', text: 'Flag' } }
    },
    layout: {
      title: 'Every page',
      fields: {
        cookies: { label: 'Cookies link', text: 'Cookies' },
        unused: { label: 'Elsewhere', text: 'Elsewhere' }
      }
    },
    'error-text': {
      title: 'Error messages',
      fields: {
        forms__name__required: {
          label: 'Required',
          group: 'Project name',
          text: 'Enter a name'
        },
        common__unworded: { label: 'Unworded', group: 'Common', text: 'Fix it' }
      }
    }
  },
  views: [
    {
      id: 'home',
      title: 'Home',
      route: '/',
      contents: ['home'],
      extra: {},
      stateLabel: 'Visitor',
      states: [
        { name: 'out', label: 'Signed out' },
        { name: 'in', label: 'Signed in', group: 'Users', note: 'An example' }
      ]
    },
    {
      id: 'name',
      title: 'Name your project',
      route: '/name',
      contents: ['home', 'flags'],
      extra: { 'error-text:common__unworded': 'A safety net.' },
      stateLabel: 'Error shown',
      toggle: { label: 'Habitats', values: ['One', 'Several'] },
      states: [
        { name: 'none', label: 'No error' },
        { name: 'blank', label: 'Left blank' }
      ]
    }
  ],
  shown: {
    [HEADING]: { home: onPage(['out'], ['in']) },
    'home:tab': { home: { how: 'tab', states: [['out'], ['in']] } },
    [BODY]: { home: onPage(['out']) },
    'home:late': { home: onPage(['in']) },
    [SHARED]: {
      home: onPage(['out'], ['in']),
      name: onPage(['none', 'One'])
    },
    [MESSAGE]: { name: onPage(['blank', 'One'], ['blank', 'Several']) }
  },
  changed: []
}

const PAGE = `<body>
  <a href="/x"><span class="ce-field" data-ce="${HEADING}">Home</span></a>
  <button><b data-ce="${SHARED}" class="ce-field">Cookies</b> all</button>
  <form><i id="built">Signed in as</i><i id="plain">Other</i></form>
  <details><summary>More</summary></details>
  <script type="application/json" id="ce-words">{"Signed in as":"home:late"}</script>
</body>`

describe('the content editor’s page', () => {
  let answers
  let requests
  let frame
  let loaded

  const at = (id) => document.getElementById(id)
  const input = (id) => at(`input-${id}`)
  const card = (id) => at(`field-${id}`)
  const button = (text, within = document) =>
    [...within.querySelectorAll('button')].find(
      (node) => node.textContent.trim() === text
    )
  const settle = () => vi.advanceTimersByTimeAsync(300)

  async function type(id, text) {
    input(id).value = text
    input(id).dispatchEvent(new Event('input'))
    await settle()
  }

  async function choose(id, value) {
    at(id).value = value
    at(id).dispatchEvent(new Event('change'))
    await settle()
  }

  const press = async (node) => {
    node.click()
    await settle()
  }

  /** Stand in for the frame, which does not load pages here. */
  function makeFrame() {
    const scrollTo = vi.fn()
    loaded = []
    const view = {
      scrollY: 40,
      scrollTo,
      location: {
        replace(url) {
          loaded.push(url)
          const page = new window.DOMParser().parseFromString(PAGE, 'text/html')
          Object.defineProperty(frame, 'contentDocument', {
            value: page,
            configurable: true
          })
          frame.onload()
        }
      }
    }
    Object.defineProperty(frame, 'contentWindow', { value: view })
  }

  beforeEach(async () => {
    vi.useFakeTimers()
    window.Element.prototype.scrollIntoView = vi.fn()
    document.body.innerHTML = markup
    frame = at('preview')
    makeFrame()
    requests = []
    answers = {
      load: () => structuredClone(CONTENTS),
      draft: ({ id }) => ({ problems: [], changed: [id] }),
      undo: () => ({
        entry: structuredClone(CONTENTS.files.home.fields.heading),
        changed: []
      }),
      save: () => ({ files: ['home.yaml', 'error-text.yaml'] }),
      discard: () => ({})
    }
    vi.stubGlobal('fetch', async (url, options) => {
      const name = url.replace('/api/', '')
      const body = JSON.parse(options.body)
      if (name !== 'load') {
        requests.push([name, body])
      }
      const answer = answers[name](body)
      return { ok: !answer.error, json: async () => answer }
    })
    await startEditor(document)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  test('opens on the first page, with its words', () => {
    expect(at('page-heading').textContent).toBe('Home')
    expect(loaded).toEqual(['/preview/home?state=out'])
    expect(input(HEADING).value).toBe('Home')
    expect(at('status').textContent).toBe('No changes to save.')
    expect(card('home:tab').textContent).toContain("In the browser's tab")
    expect(card('home:tab').textContent).toContain('{name}')
    expect(card(BODY).textContent).toContain('Keep it short.')
  })

  test('folds away the words shared with other pages', () => {
    const group = card(SHARED).closest('details')

    expect(group.open).toBe(false)
    expect(group.textContent).toContain('changes every page')
    expect(card(SHARED).textContent).toContain('Also on: Name your project')
    expect(card('layout:unused')).toBeNull()
  })

  test('sends what is typed, and draws the page again where it was', async () => {
    await type(HEADING, 'Start\nhere')

    expect(requests).toEqual([['draft', { id: HEADING, text: 'Start here' }]])
    expect(loaded).toHaveLength(2)
    expect(frame.contentWindow.scrollTo).toHaveBeenLastCalledWith(0, 40)
    expect(at('status').textContent).toBe('Not saved. Changes: 1.')
    expect(at('pages').textContent).toContain('Not saved')
  })

  test('waits for a pause in the typing', async () => {
    for (const text of ['S', 'St', 'Start']) {
      input(HEADING).value = text
      input(HEADING).dispatchEvent(new Event('input'))
    }
    await settle()

    expect(requests).toEqual([['draft', { id: HEADING, text: 'Start' }]])
  })

  test('shows a problem by its field, and will not save it', async () => {
    answers.draft = () => ({ problems: ['Enter some words'], changed: [] })
    await type(HEADING, '')

    expect(card(HEADING).querySelector('.problem').textContent).toBe(
      'Enter some words'
    )
    expect(input(HEADING).getAttribute('aria-invalid')).toBe('true')
    expect(at('status').textContent).toContain('Problems to fix first: 1')

    await press(at('save'))

    expect(requests.map(([name]) => name)).toEqual(['draft'])
    expect(at('message').textContent).toContain('Enter some words')
    expect(document.activeElement).toBe(input(HEADING))

    answers.draft = ({ id }) => ({ problems: [], changed: [id] })
    await type(HEADING, 'Start')
    expect(at('message').textContent).toBe('')
    expect(input(HEADING).getAttribute('aria-invalid')).toBe('false')
  })

  test.each([
    [HEADING, 'Home', 'Name your project'],
    [MESSAGE, 'Name your project', 'Home']
  ])(
    'goes back to the page of a problem with %s to have it fixed',
    async (id, page, other) => {
      const contents = structuredClone(CONTENTS)
      contents.views[1].contents = ['flags']
      answers.load = () => contents
      answers.draft = () => ({ problems: ['Enter some words'], changed: [] })
      await startEditor(document)
      const goTo = (title) =>
        press(
          [...at('pages').querySelectorAll('button')].find((node) =>
            node.textContent.trim().startsWith(title)
          )
        )
      await goTo(page)
      await type(id, 'Wrong')
      await goTo(other)
      expect(card(id)).toBeNull()

      await press(at('save'))

      expect(at('page-heading').textContent).toBe(page)
      expect(document.activeElement).toBe(input(id))
      expect(input(id).value).toBe('Wrong')
      expect(at('message').textContent).toContain('Enter some words')
    }
  )

  test('saves, after sending the last words typed', async () => {
    input(HEADING).value = 'Start'
    input(HEADING).dispatchEvent(new Event('input'))
    await press(at('save'))

    expect(requests.map(([name]) => name)).toEqual(['draft', 'save'])
    expect(at('status').textContent).toBe(
      'Saved to home.yaml and error-text.yaml. Ask Claude to open a pull request with your changes.'
    )
  })

  test('says when there is nothing to save or discard', async () => {
    await press(at('save'))
    expect(at('status').textContent).toBe('There is nothing to save.')

    await press(at('discard'))
    expect(at('status').textContent).toBe('There are no changes to discard.')
    expect(requests).toEqual([])
  })

  test('says when a save does not work', async () => {
    answers.save = () => ({ error: 'The disk is full' })
    await type(HEADING, 'Start')
    await press(at('save'))

    expect(at('message').textContent).toContain('The disk is full')
  })

  describe('while the server’s words replace those in the fields', () => {
    const isHeld = () => at('fields').hasAttribute('inert')

    /** Hold back the server's answers to one request until told to go on. */
    function delay(name) {
      const send = fetch
      const waiting = []
      vi.stubGlobal('fetch', async (url, options) => {
        if (url === `/api/${name}`) {
          await new Promise((resolve) => waiting.push(resolve))
        }
        return send(url, options)
      })
      return async () => {
        waiting.forEach((resolve) => resolve())
        await settle()
      }
    }

    test.each(['save', 'load'])(
      'takes no typing until a save is done, however slow the %s',
      async (name) => {
        await type(HEADING, 'Start')
        const goOn = delay(name)
        await press(at('save'))

        expect(isHeld()).toBe(true)

        await goOn()
        expect(isHeld()).toBe(false)
        expect(at('status').textContent).toContain('Saved to')
      }
    )

    test('saves once, however often it is asked', async () => {
      await type(HEADING, 'Start')
      const goOn = delay('save')
      await press(at('save'))
      await press(at('save'))
      await goOn()

      expect(requests.filter(([name]) => name === 'save')).toHaveLength(1)
    })

    test('takes typing again when a save does not work', async () => {
      answers.save = () => ({ error: 'The disk is full' })
      await type(HEADING, 'Start')
      await press(at('save'))

      expect(isHeld()).toBe(false)
      expect(input(HEADING).value).toBe('Start')
    })

    test('takes no typing until an undo is done, then goes to its field', async () => {
      await type(HEADING, 'Start')
      const goOn = delay('undo')
      await press(button('Undo', card(HEADING)))

      expect(isHeld()).toBe(true)

      await goOn()
      expect(isHeld()).toBe(false)
      expect(document.activeElement).toBe(input(HEADING))
    })

    test('finishes an undo when another page is chosen meanwhile', async () => {
      const contents = structuredClone(CONTENTS)
      contents.views[1].contents = ['flags']
      answers.load = () => contents
      await startEditor(document)
      await type(HEADING, 'Start')
      const goOn = delay('undo')
      await press(button('Undo', card(HEADING)))
      await press(button('Name your project'))
      expect(card(HEADING)).toBeNull()

      await goOn()
      expect(at('message').textContent).toBe('')
      expect(at('status').textContent).toBe('No changes to save.')
      await press(button('Home'))
      expect(input(HEADING).value).toBe('Home')
    })
  })

  test('says when the editor has stopped', async () => {
    answers.draft = () => {
      throw new Error('No answer')
    }
    await type(HEADING, 'Start')

    expect(at('message').textContent).toContain(
      'Check that it is still running'
    )
  })

  describe('when the editor does not take a change', () => {
    const taken = ({ id }) => ({ problems: [], changed: [id] })
    const failing = () => {
      throw new Error('No answer')
    }
    const names = () => requests.map(([name]) => name)

    beforeEach(async () => {
      await type(HEADING, 'First')
      answers.draft = failing
      await type(HEADING, 'Second')
    })

    test('saves nothing, and keeps the words', async () => {
      await press(at('save'))

      expect(names()).not.toContain('save')
      expect(at('status').textContent).toContain('Not saved')
      expect(at('message').textContent).toContain('did not take')
      expect(input(HEADING).value).toBe('Second')
    })

    test('sends them again before it saves', async () => {
      answers.draft = taken
      await press(at('save'))

      expect(requests.slice(-2)).toEqual([
        ['draft', { id: HEADING, text: 'Second' }],
        ['save', {}]
      ])
    })

    test('sends the newest words, not the ones that failed', async () => {
      answers.draft = taken
      await type(HEADING, 'Third')

      expect(requests.at(-1)).toEqual(['draft', { id: HEADING, text: 'Third' }])
      expect(at('message').textContent).toBe('')
    })

    test('sends them no more once they are undone or discarded', async () => {
      answers.draft = taken
      await press(button('Undo', card(HEADING)))
      const sent = names().length
      await press(at('save'))
      expect(names()).toHaveLength(sent)

      answers.draft = failing
      await type(HEADING, 'Fourth')
      window.confirm = vi.fn(() => true)
      await press(at('discard'))
      answers.draft = taken
      await press(at('save'))
      expect(requests.at(-1)[0]).toBe('discard')
    })
  })

  test('discards every change once the user is sure', async () => {
    await type(HEADING, 'Start')
    window.confirm = vi.fn(() => false)
    await press(at('discard'))
    expect(input(HEADING).value).toBe('Start')

    window.confirm = vi.fn(() => true)
    await press(at('discard'))
    expect(input(HEADING).value).toBe('Home')
    expect(at('status').textContent).toBe('Your changes are discarded.')
  })

  test('undoes one field, and stays on it', async () => {
    const undo = () => button('Undo', card(HEADING))
    expect(undo().hidden).toBe(true)
    await type(HEADING, 'Start')
    expect(undo().hidden).toBe(false)

    await press(undo())

    expect(requests.at(-1)).toEqual(['undo', { id: HEADING }])
    expect(input(HEADING).value).toBe('Home')
    expect(undo().hidden).toBe(true)
    expect(document.activeElement).toBe(input(HEADING))
  })

  describe('moving round', () => {
    test('shows another state, and says which words are not in it', async () => {
      expect(card('home:late').textContent).toContain(
        'Not on the page as it is shown now. Show it: Signed in'
      )

      await choose('state', 'in')

      expect(loaded.at(-1)).toBe('/preview/home?state=in')
      expect(at('state-note').textContent).toBe('An example')
      expect(card('home:late').classList.contains('elsewhere')).toBe(false)
      expect(card(BODY).classList.contains('elsewhere')).toBe(true)
    })

    test('goes to a state that shows a field', async () => {
      await press(button('Signed in', card('home:late')))

      expect(at('state').value).toBe('in')
      expect(document.activeElement).toBe(input('home:late'))
    })

    test('goes to another page that shows a field', async () => {
      await press(button('Name your project', card(SHARED)))

      expect(at('page-heading').textContent).toBe('Name your project')
      expect(loaded.at(-1)).toBe('/preview/name?state=none&toggle=One')
      expect(document.activeElement).toBe(input(SHARED))
      expect(card(SHARED).closest('details').open).toBe(true)
    })

    test('says so when no example shows a field', async () => {
      await press(button('Name your project Not saved'))

      expect(card('flags:one').textContent).toContain(
        'No example shows this yet'
      )
    })

    test('unfolds the error messages a state shows', async () => {
      await press(button('Name your project Not saved'))
      const group = card(MESSAGE).closest('details')
      expect(group.open).toBe(false)

      await choose('state', 'blank')
      expect(group.open).toBe(true)

      await choose('toggle', 'Several')
      expect(loaded.at(-1)).toBe('/preview/name?state=blank&toggle=Several')
      expect(at('fields').textContent).toContain('A safety net.')
      expect(at('fields').textContent).toContain('show by the flag')
    })
  })

  describe('the page being edited', () => {
    const inPage = (selector) => frame.contentDocument.querySelector(selector)
    const select = (node) => {
      const event = new Event('click', { bubbles: true, cancelable: true })
      node.dispatchEvent(event)
      return event.defaultPrevented
    }

    test('goes to the field of the words selected, and follows no link', () => {
      expect(select(inPage('a'))).toBe(true)

      expect(document.activeElement).toBe(input(HEADING))
      expect(card(HEADING).classList.contains('active')).toBe(true)
      expect(inPage('.ce-active').textContent).toBe('Home')
    })

    test('unfolds shared words when they are selected', () => {
      select(inPage('b'))

      expect(card(SHARED).closest('details').open).toBe(true)
      expect(inPage('.ce-active').textContent).toBe('Cookies')
    })

    test('marks words the page’s own scripts added', () => {
      select(inPage('#built'))
      expect(document.activeElement).toBe(input('home:late'))

      expect(inPage('#plain').classList.contains('ce-field')).toBe(false)
    })

    test('sends no form, and still opens what folds', () => {
      const event = new Event('submit', { bubbles: true, cancelable: true })
      inPage('form').dispatchEvent(event)

      expect(event.defaultPrevented).toBe(true)
      expect(select(inPage('summary'))).toBe(false)
    })
  })

  describe('a field made of blocks', () => {
    const areas = () => [...card(BODY).querySelectorAll('.block textarea')]
    const words = () => areas().map(({ value }) => value)
    const sent = () => requests.at(-1)[1].blocks

    test('has each block’s words, one bullet on each line', async () => {
      expect(words()).toEqual(['One', 'Two\nThree'])

      areas()[1].value = 'Two\n\nFour'
      areas()[1].dispatchEvent(new Event('input'))
      await settle()

      expect(sent()).toEqual([
        { paragraph: 'One' },
        { bullets: ['Two', 'Four'] }
      ])
    })

    test('moves a block, and keeps the focus on it', async () => {
      await press(button('Move down', card(BODY)))
      expect(words()).toEqual(['Two\nThree', 'One'])
      expect(document.activeElement).toBe(areas()[1])

      await press(button('Move up', card(BODY)))
      expect(words()).toEqual(['One', 'Two\nThree'])
      expect(document.activeElement).toBe(areas()[0])
    })

    test('adds and removes a block', async () => {
      await press(button('Add a block', card(BODY)))
      expect(sent().at(-1)).toEqual({ paragraph: 'New paragraph' })
      expect(document.activeElement).toBe(areas()[2])

      await press([...card(BODY).querySelectorAll('[data-control^=remove]')][2])
      expect(words()).toHaveLength(2)
      expect(card(BODY).contains(document.activeElement)).toBe(true)
    })

    test('keeps words just typed when a block’s type changes', async () => {
      areas()[0].value = 'New words'
      areas()[0].dispatchEvent(new Event('input'))
      const select = card(BODY).querySelector('select')
      select.value = 'inset'
      select.dispatchEvent(new Event('change'))
      await settle()

      expect(sent()[0]).toEqual({ inset: 'New words' })
    })

    test('changes a block’s type', async () => {
      const select = card(BODY).querySelector('select')
      select.value = 'inset'
      select.dispatchEvent(new Event('change'))
      await settle()

      expect(sent()[0]).toEqual({ inset: 'One' })
    })
  })
})
