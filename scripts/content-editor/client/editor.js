// The content editor's page: a list of the service's pages, the page being
// edited as the service draws it, and the words on it.

import { element } from './element.js'
import {
  cardId,
  fieldCard,
  isHere,
  updateState,
  updateWhere
} from './fields.js'
import { outline, preparePage } from './preview.js'

const TYPING_PAUSE_MS = 250
const ERROR_TEXT = 'error-text'

async function request(name, body) {
  const response = await fetch(
    `/api/${name}`,
    body && {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    }
  )
  const answer = await response.json()
  if (!response.ok) {
    throw new Error(answer.error)
  }
  return answer
}

const fileOf = (id) => id.split(':')[0]

export async function startEditor(root) {
  const at = (id) => root.getElementById(id)
  const frame = at('preview')

  // What the server has, and what is shown now.
  const model = {
    files: {},
    views: [],
    shown: {},
    changed: new Set(),
    problems: new Map(),
    view: null,
    state: null,
    toggle: null,
    field: null,
    stateOf: (id) => ({
      problems: model.problems.get(id) ?? [],
      changed: model.changed.has(id)
    })
  }

  const entryOf = (id) => {
    const [file, key] = id.split(':')
    return model.files[file].fields[key]
  }

  // -------------------------------------------------------------- messages

  const say = (text) => at('status').replaceChildren(text)
  const complain = (text) => at('message').replaceChildren(text)

  function sayWhatIsUnsaved() {
    complain('')
    const { size } = model.changed
    const problems = model.problems.size
    if (problems > 0) {
      say(`Not saved. Problems to fix first: ${problems}.`)
    } else {
      say(size > 0 ? `Not saved. Changes: ${size}.` : 'No changes to save.')
    }
  }

  // ------------------------------------------------------------------ page

  function drawPage() {
    const query = new URLSearchParams({ state: model.state })
    if (model.toggle) {
      query.set('toggle', model.toggle)
    }
    const url = `/preview/${model.view.id}?${query}`
    const same = frame.dataset.url === url
    const top = same ? (frame.contentWindow?.scrollY ?? 0) : 0
    frame.dataset.url = url
    frame.onload = () => {
      preparePage(frame, selectWords)
      frame.contentWindow.scrollTo(0, top)
      if (model.field) {
        outline(frame, model.field)
      }
    }
    frame.contentWindow.location.replace(url)
  }

  /** Words selected in the page: go to their field. */
  function selectWords(id) {
    model.field = id
    focusField(id)
  }

  function focusField(id) {
    const card = root.getElementById(cardId(id))
    if (!card) {
      return
    }
    const folded = card.closest('details')
    if (folded) {
      folded.open = true
    }
    card.scrollIntoView({ block: 'center' })
    card.querySelector('textarea').focus({ preventScroll: true })
  }

  // -------------------------------------------------------------- controls

  function drawViews() {
    const unsaved = new Set([...model.changed, ...model.problems.keys()])
    const isUnsaved = (view) =>
      [...unsaved].some(
        (id) =>
          view.contents.includes(fileOf(id)) ||
          Object.hasOwn(view.extra, id) ||
          (fileOf(id) === ERROR_TEXT && model.shown[id]?.[view.id])
      )
    model.views.forEach((view, index) => {
      const button = at('pages').children[index].firstElementChild
      button.setAttribute('aria-current', String(view.id === model.view.id))
      button.querySelector('.unsaved').hidden = !isUnsaved(view)
    })
  }

  function makeViewList() {
    at('pages').replaceChildren(
      ...model.views.map(({ id, title }) =>
        element(
          'li',
          {},
          element(
            'button',
            { type: 'button', onclick: () => show({ view: id }) },
            title,
            element(
              'span',
              { className: 'unsaved', hidden: true },
              ' Not saved'
            )
          )
        )
      )
    )
  }

  /** A labelled list to choose from. */
  function chooser(id, label, options, onChoose) {
    const select = element(
      'select',
      { id, onchange: () => onChoose(select.value) },
      ...options
    )
    return element('div', {}, element('label', { htmlFor: id }, label), select)
  }

  /** The states, gathered under their headings. */
  function stateOptions(states) {
    const groups = Map.groupBy(states, (state) => state.group ?? '')
    return [...groups].flatMap(([label, inGroup]) => {
      const options = inGroup.map((state) =>
        element('option', { value: state.name }, state.label)
      )
      return label ? [element('optgroup', { label }, ...options)] : options
    })
  }

  function makeStateControls() {
    const { states, stateLabel, toggle } = model.view
    const controls = []
    if (states.length > 1) {
      controls.push(
        chooser('state', stateLabel, stateOptions(states), (state) =>
          showState({ state, toggle: model.toggle })
        )
      )
    }
    if (toggle) {
      const options = toggle.values.map((value) =>
        element('option', { value }, value)
      )
      controls.push(
        chooser('toggle', toggle.label, options, (value) =>
          showState({ state: model.state, toggle: value })
        )
      )
    }
    at('states').replaceChildren(...controls)
  }

  // ----------------------------------------------------------------- words

  const card = (id) => fieldCard(model, id, entryOf(id), actions)

  function group(title, ids, note) {
    return element(
      'details',
      {},
      element('summary', {}, title),
      note && element('p', { className: 'hint' }, note),
      ...ids.map(card)
    )
  }

  /** The page's own words, all of them. */
  function ownWords() {
    const { contents } = model.view
    return contents.flatMap((file) => {
      const { title, chosenBy, fields } = model.files[file]
      return [
        contents.length > 1 && element('h3', {}, title),
        chosenBy &&
          element(
            'p',
            { className: 'hint' },
            `The service picks which of these to show by ${chosenBy}.`
          ),
        ...Object.keys(fields).map((key) => card(`${file}:${key}`))
      ].filter(Boolean)
    })
  }

  /** The words of other files that this page shows, folded. */
  function otherWords() {
    const { id: view, contents, extra } = model.view
    const ids = Object.keys(model.files)
      .filter((file) => !contents.includes(file))
      .flatMap((file) =>
        Object.keys(model.files[file].fields).map((key) => `${file}:${key}`)
      )
      .filter((id) => model.shown[id]?.[view] || Object.hasOwn(extra, id))
    const errors = Map.groupBy(
      ids.filter((id) => fileOf(id) === ERROR_TEXT),
      (id) => entryOf(id).group
    )
    const shared = Map.groupBy(
      ids.filter((id) => fileOf(id) !== ERROR_TEXT),
      fileOf
    )
    return [
      errors.size > 0 && element('h3', {}, 'Error messages'),
      ...[...errors].map(([title, inGroup]) => group(title, inGroup)),
      shared.size > 0 && element('h3', {}, 'Shared with other pages'),
      ...[...shared].map(([file, inFile]) =>
        group(
          model.files[file].title,
          inFile,
          'A change here changes every page that shows these words.'
        )
      )
    ].filter(Boolean)
  }

  /** Unfold the error messages the page shows now. */
  function unfold() {
    for (const details of at('fields').querySelectorAll('details')) {
      const ids = [...details.querySelectorAll('.field')].map(
        ({ dataset }) => dataset.id
      )
      details.open =
        ids.includes(model.field) ||
        ids.some((id) => fileOf(id) === ERROR_TEXT && isHere(model, id))
    }
  }

  const cards = () => at('fields').querySelectorAll('.field')

  // ---------------------------------------------------------------- moving

  function showState({ state, toggle }) {
    model.state = state
    model.toggle = toggle ?? model.view.toggle?.values[0] ?? null
    for (const name of ['state', 'toggle']) {
      const select = at(name)
      if (select) {
        select.value = model[name]
      }
    }
    const { note } = model.view.states.find(({ name }) => name === state)
    at('state-note').replaceChildren(note ?? '')
    cards().forEach((shown) => updateWhere(shown, model, actions))
    unfold()
    drawPage()
  }

  /** Show a page, in one of its states, and go to one of its fields. */
  function show({ view: id, state, toggle, field }) {
    model.field = field ?? null
    if (id !== model.view?.id) {
      model.view = model.views.find((view) => view.id === id)
      at('page-heading').replaceChildren(model.view.title)
      at('route').replaceChildren(model.view.route)
      makeStateControls()
      model.state = model.view.states[0].name
      model.toggle = model.view.toggle?.values[0] ?? null
      at('fields').replaceChildren(...ownWords(), ...otherWords())
      at('words').scrollTop = 0
      drawViews()
    }
    showState({ state: state ?? model.view.states[0].name, toggle })
    if (field) {
      focusField(field)
    }
  }

  // --------------------------------------------------------------- editing

  const waiting = new Map()
  let timer = null
  let sending = Promise.resolve()

  function take(id, { problems = [], changed }) {
    model.changed = new Set(changed)
    if (problems.length > 0) {
      model.problems.set(id, problems)
    } else {
      model.problems.delete(id)
    }
    const shown = root.getElementById(cardId(id))
    if (shown) {
      updateState(shown, model.stateOf(id))
    }
    drawViews()
    sayWhatIsUnsaved()
  }

  /** Send what has been typed, one field after another. */
  function sendWaiting() {
    clearTimeout(timer)
    const edits = [...waiting]
    waiting.clear()
    if (edits.length > 0) {
      sending = sending
        .then(async () => {
          for (const [id, { text, blocks }] of edits) {
            take(id, await request('draft', { id, text, blocks }))
          }
          drawPage()
        })
        .catch(cannotReach)
    }
    return sending
  }

  function cannotReach(error) {
    complain(
      `The editor did not answer, so your last change may not be kept. Check that it is still running, then reload this page. (${error.message})`
    )
  }

  const actions = {
    show,
    focus(id) {
      model.field = id
      for (const shown of cards()) {
        shown.classList.toggle('active', shown.dataset.id === id)
      }
      outline(frame, id)
    },
    change(id, entry) {
      waiting.set(id, entry)
      clearTimeout(timer)
      timer = setTimeout(sendWaiting, TYPING_PAUSE_MS)
    },
    async undo(id) {
      waiting.delete(id)
      await sendWaiting()
      const { entry, changed } = await request('undo', { id })
      const [file, key] = id.split(':')
      model.files[file].fields[key] = entry
      root.getElementById(cardId(id)).replaceWith(card(id))
      take(id, { changed })
      drawPage()
      focusField(id)
    }
  }

  // ---------------------------------------------------------------- saving

  /** Take everything from the server afresh, and stay on the same page. */
  async function reload() {
    const { changed, ...contents } = await request('contents')
    Object.assign(model, contents, { changed: new Set(changed) })
    model.problems.clear()
    const { view, state, toggle } = model
    makeViewList()
    model.view = null
    show({
      view: view?.id ?? model.views[0].id,
      state: state ?? undefined,
      toggle: toggle ?? undefined
    })
    sayWhatIsUnsaved()
  }

  async function saveAll() {
    await sendWaiting()
    const [wrong] = model.problems.keys()
    if (wrong) {
      sayWhatIsUnsaved()
      complain(
        `Not saved. There is a problem to fix: ${model.problems.get(wrong).join(' ')}`
      )
      if (root.getElementById(cardId(wrong))) {
        focusField(wrong)
      }
      return
    }
    if (model.changed.size === 0) {
      say('There is nothing to save.')
      return
    }
    const { files } = await request('save', {})
    await reload()
    say(
      `Saved to ${files.join(' and ')}. Ask Claude to open a pull request with your changes.`
    )
  }

  async function discardAll() {
    await sendWaiting()
    if (model.changed.size + model.problems.size === 0) {
      say('There are no changes to discard.')
      return
    }
    const sure = root.defaultView.confirm(
      'Discard every change you have not saved, on every page?'
    )
    if (sure) {
      await request('discard', {})
      await reload()
      say('Your changes are discarded.')
    }
  }

  const reporting = (action) => () =>
    action().catch((error) => complain(`That did not work: ${error.message}`))

  at('save').onclick = reporting(saveAll)
  at('discard').onclick = reporting(discardAll)
  await reload()
}
