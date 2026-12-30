// The content editor's page: a list of the service's pages, the page being
// edited as the service draws it, and the words on it.

import { stateControls, viewItem } from './controls.js'
import { cardId, fieldCard, updateState, updateWhere } from './fields.js'
import { outline, preparePage } from './preview.js'
import {
  ERROR_TEXT,
  entryOf,
  fileOf,
  hasField,
  otherWords,
  ownWords,
  unfold
} from './words.js'

const TYPING_PAUSE_MS = 250

async function request(name, body = {}) {
  const response = await fetch(`/api/${name}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  })
  const answer = await response.json()
  if (!response.ok) {
    throw new Error(answer.error)
  }
  return answer
}

const firstToggle = (view) => view.toggle?.values[0] ?? null

class EditorPage {
  /** What the server has, and what is shown now. */
  model = {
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
      problems: this.model.problems.get(id) ?? [],
      changed: this.model.changed.has(id)
    })
  }

  /** What a field's card can do. */
  actions = {
    show: (place) => this.show(place),
    focus: (id) => this.setActive(id),
    change: (id, entry) => this.typed(id, entry),
    undo: (id) => this.undo(id).catch((error) => this.sayDidNotWork(error))
  }

  /** Fields typed in, not sent yet. */
  waiting = new Map()
  timer = null
  sending = Promise.resolve()

  /** Whether the fields are held, while the server's words replace theirs. */
  isHeld = false

  constructor(root) {
    this.root = root
    this.frame = this.at('preview')
    this.at('save').onclick = () => this.report(this.saveAll())
    this.at('discard').onclick = () => this.report(this.discardAll())
  }

  at(id) {
    return this.root.getElementById(id)
  }

  // -------------------------------------------------------------- messages

  say(text) {
    this.at('status').replaceChildren(text)
  }

  complain(text) {
    this.at('message').replaceChildren(text)
  }

  sayDidNotWork(error) {
    this.complain(`That did not work: ${error.message}`)
  }

  report(done) {
    return done.catch((error) => this.sayDidNotWork(error))
  }

  sayWhatIsUnsaved() {
    this.complain('')
    const { size } = this.model.changed
    const problems = this.model.problems.size
    if (problems > 0) {
      this.say(`Not saved. Problems to fix first: ${problems}.`)
    } else {
      this.say(
        size > 0 ? `Not saved. Changes: ${size}.` : 'No changes to save.'
      )
    }
  }

  // ------------------------------------------------------------------ page

  drawPage() {
    const { frame, model } = this
    const query = new URLSearchParams({ state: model.state })
    if (model.toggle) {
      query.set('toggle', model.toggle)
    }
    const url = `/preview/${model.view.id}?${query}`
    const same = frame.dataset.url === url
    const scrolled = same ? (frame.contentWindow?.scrollY ?? 0) : 0
    frame.dataset.url = url
    frame.onload = () => {
      preparePage(frame, (id) => this.selectWords(id))
      frame.contentWindow.scrollTo(0, scrolled)
      if (model.field) {
        outline(frame, model.field)
      }
    }
    frame.contentWindow.location.replace(url)
  }

  /** Words selected in the page: go to their field. */
  selectWords(id) {
    this.model.field = id
    this.focusField(id)
  }

  focusField(id) {
    const card = this.at(cardId(id))
    if (!card) {
      return
    }
    const details = card.closest('details')
    if (details) {
      details.open = true
    }
    card.scrollIntoView({ block: 'center' })
    card.querySelector('textarea').focus({ preventScroll: true })
  }

  // --------------------------------------------------------- pages and words

  isUnsaved(view) {
    const { changed, problems, shown } = this.model
    return [...changed, ...problems.keys()].some(
      (id) =>
        view.contents.includes(fileOf(id)) ||
        Object.hasOwn(view.extra, id) ||
        (fileOf(id) === ERROR_TEXT && shown[id]?.[view.id])
    )
  }

  updateViews() {
    this.model.views.forEach((view, index) => {
      const button = this.at('pages').children[index].firstElementChild
      const isCurrent = view.id === this.model.view.id
      button.setAttribute('aria-current', String(isCurrent))
      button.querySelector('.unsaved').hidden = !this.isUnsaved(view)
    })
  }

  card(id) {
    return fieldCard(this.model, id, entryOf(this.model, id), this.actions)
  }

  cards() {
    return this.at('fields').querySelectorAll('.field')
  }

  setActive(id) {
    this.model.field = id
    for (const card of this.cards()) {
      card.classList.toggle('active', card.dataset.id === id)
    }
    outline(this.frame, id)
  }

  // ---------------------------------------------------------------- moving

  showState({ state, toggle }) {
    const { model } = this
    model.state = state
    model.toggle = toggle ?? firstToggle(model.view)
    for (const name of ['state', 'toggle']) {
      const select = this.at(name)
      if (select) {
        select.value = model[name]
      }
    }
    const { note } = model.view.states.find(({ name }) => name === state)
    this.at('state-note').replaceChildren(note ?? '')
    this.cards().forEach((card) => updateWhere(card, model, this.actions))
    unfold(this.at('fields'), model)
    this.drawPage()
  }

  showView(id) {
    const { model } = this
    const view = model.views.find((other) => other.id === id)
    const card = (field) => this.card(field)
    model.view = view
    model.state = view.states[0].name
    model.toggle = firstToggle(view)
    this.at('page-heading').replaceChildren(view.title)
    this.at('route').replaceChildren(view.route)
    this.at('states').replaceChildren(
      ...stateControls(view, (chosen) =>
        this.showState({ state: model.state, toggle: model.toggle, ...chosen })
      )
    )
    this.at('fields').replaceChildren(
      ...ownWords(model, card),
      ...otherWords(model, card)
    )
    this.at('words').scrollTop = 0
    this.updateViews()
  }

  /** Show a page, in one of its states, and go to one of its fields. */
  show({ view: id, state, toggle, field }) {
    const { model } = this
    model.field = field ?? null
    if (id !== model.view?.id) {
      this.showView(id)
    }
    this.showState({ state: state ?? model.view.states[0].name, toggle })
    if (field) {
      this.focusField(field)
    }
  }

  /** Go to a field, on another page if this one does not have it. */
  goTo(id) {
    if (this.at(cardId(id))) {
      this.focusField(id)
      return
    }
    const { shown, views } = this.model
    const view = views.find((other) => hasField(other, shown, id))
    const [state, toggle] = shown[id]?.[view.id]?.states[0] ?? []
    this.show({ view: view.id, state, toggle, field: id })
  }

  // --------------------------------------------------------------- editing

  /** Take what the server says of a field sent to it. */
  take(id, { problems = [], changed }) {
    const { model } = this
    model.changed = new Set(changed)
    if (problems.length > 0) {
      model.problems.set(id, problems)
    } else {
      model.problems.delete(id)
    }
    const card = this.at(cardId(id))
    if (card) {
      updateState(card, model.stateOf(id))
    }
    this.updateViews()
    this.sayWhatIsUnsaved()
  }

  typed(id, entry) {
    this.waiting.set(id, entry)
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.sendWaiting(), TYPING_PAUSE_MS)
  }

  /** Send what has been typed, one field after another. */
  sendWaiting() {
    clearTimeout(this.timer)
    const edits = [...this.waiting]
    this.waiting.clear()
    if (edits.length > 0) {
      this.sending = this.sending
        .then(() => this.send(edits))
        .catch((error) =>
          this.complain(
            `The editor did not take your last change. Check that it is still running, then select Save changes to try again. (${error.message})`
          )
        )
    }
    return this.sending
  }

  async send(edits) {
    const unsent = new Map(edits)
    try {
      for (const [id, { text, blocks }] of edits) {
        const answer = await request('draft', { id, text, blocks })
        unsent.delete(id)
        this.take(id, answer)
      }
    } finally {
      // Keep what was not taken, to send again, but not over newer words.
      this.waiting = new Map([...unsent, ...this.waiting])
    }
    this.drawPage()
  }

  /**
   * Hold the fields while some work replaces their words, so that nothing
   * typed meanwhile is lost. A second save or discard waits to be asked for
   * again.
   */
  async hold(work) {
    if (this.isHeld) {
      return undefined
    }
    this.isHeld = true
    this.at('fields').toggleAttribute('inert', true)
    try {
      return await work()
    } finally {
      this.isHeld = false
      this.at('fields').toggleAttribute('inert', false)
    }
  }

  async undo(id) {
    try {
      await this.hold(() => this.putBack(id))
    } finally {
      // Held fields lose the focus, so give it back.
      this.focusField(id)
    }
  }

  async putBack(id) {
    this.waiting.delete(id)
    await this.sendWaiting()
    // It is back if it was being sent, and was not taken.
    this.waiting.delete(id)
    const { entry, changed } = await request('undo', { id })
    const [file, key] = id.split(':')
    this.model.files[file].fields[key] = entry
    // Its field is gone if another page was chosen meanwhile.
    this.at(cardId(id))?.replaceWith(this.card(id))
    this.take(id, { changed })
    this.drawPage()
  }

  // ---------------------------------------------------------------- saving

  /** Take everything from the server afresh, and stay on the same page. */
  async load() {
    const { model } = this
    const { changed, ...contents } = await request('load')
    Object.assign(model, contents, { changed: new Set(changed) })
    model.problems.clear()
    const { view, state, toggle } = model
    this.at('pages').replaceChildren(
      ...model.views.map(({ id, title }) =>
        viewItem(title, () => this.show({ view: id }))
      )
    )
    model.view = null
    this.show({
      view: view?.id ?? model.views[0].id,
      state: state ?? undefined,
      toggle: toggle ?? undefined
    })
    this.sayWhatIsUnsaved()
  }

  async saveAll() {
    const wrong = await this.hold(() => this.save())
    if (wrong) {
      this.goTo(wrong)
    }
  }

  /** Save, or give the field whose problem is to be fixed first. */
  async save() {
    await this.sendWaiting()
    if (this.waiting.size > 0) {
      this.say('Not saved. Your last change has not been taken.')
      return null
    }
    const { changed, problems } = this.model
    const [wrong] = problems.keys()
    if (wrong) {
      this.sayWhatIsUnsaved()
      this.complain(
        `Not saved. There is a problem to fix: ${problems.get(wrong).join(' ')}`
      )
      return wrong
    }
    if (changed.size === 0) {
      this.say('There is nothing to save.')
      return null
    }
    const { files } = await request('save')
    await this.load()
    this.say(
      `Saved to ${files.join(' and ')}. Ask Claude to open a pull request with your changes.`
    )
    return null
  }

  discardAll() {
    return this.hold(() => this.discard())
  }

  async discard() {
    await this.sendWaiting()
    const { changed, problems } = this.model
    if (changed.size + problems.size + this.waiting.size === 0) {
      this.say('There are no changes to discard.')
      return
    }
    const sure = this.root.defaultView.confirm(
      'Discard every change you have not saved, on every page?'
    )
    if (sure) {
      await request('discard')
      this.waiting.clear()
      await this.load()
      this.say('Your changes are discarded.')
    }
  }
}

/** Start the editor in its page. */
export const startEditor = (root) => new EditorPage(root).load()
