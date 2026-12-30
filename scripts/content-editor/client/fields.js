// The cards of the editor's words panel: one for each field.

import { blocksEditor } from './blocks.js'
import { element } from './element.js'

const LISTED = 3
const CHARACTERS_IN_A_ROW = 44
const ON_PAGE = 'page'

// How to say where words are that cannot be seen on the page.
const UNSEEN = {
  tab: "In the browser's tab, not on the page.",
  hidden: 'Read out by screen readers, not seen on the page.',
  list: 'In a list on the page.',
  code: 'Shown by the page as it is used, or when something is changed on it.'
}

export const cardId = (id) => `field-${id}`
const inputId = (id) => `input-${id}`
const problemId = (id) => `problem-${id}`

/** "a, b and 4 more", from nodes. */
function listed(nodes) {
  const some = nodes
    .slice(0, LISTED)
    .flatMap((node, index) => (index > 0 ? [', ', node] : [node]))
  const more = nodes.length - LISTED
  return more > 0 ? [...some, ` and ${more} more`] : some
}

const isState = ([state, toggle], shown) =>
  state === shown.state && (toggle ?? null) === shown.toggle

/** Whether a field is on the page as it is shown now. */
export const isHere = (model, id) =>
  (model.shown[id]?.[model.view.id]?.states ?? []).some((place) =>
    isState(place, model)
  )

const goTo = (actions, id, text, place) =>
  element(
    'button',
    {
      type: 'button',
      className: 'link',
      onclick: () => actions.show({ ...place, field: id })
    },
    text
  )

/** Where in this page's other states a field is. */
function otherStates(model, id, actions, { states }) {
  const { view } = model
  const labels = new Map(view.states.map(({ name, label }) => [name, label]))
  return element(
    'p',
    { className: 'where' },
    'Not on the page as it is shown now. Show it: ',
    ...listed(
      states.map(([state, toggle]) =>
        goTo(
          actions,
          id,
          [labels.get(state), toggle].filter(Boolean).join(', '),
          { view: view.id, state, toggle }
        )
      )
    )
  )
}

/** The other pages a field is on. */
function otherPages(model, id, actions) {
  const places = Object.entries(model.shown[id] ?? {}).filter(
    ([view]) => view !== model.view.id
  )
  return (
    places.length > 0 &&
    element(
      'p',
      { className: 'where' },
      'Also on: ',
      ...listed(
        places.map(([view, { states }]) => {
          const [[state, toggle]] = states
          const { title } = model.views.find((other) => other.id === view)
          return goTo(actions, id, title, { view, state, toggle })
        })
      )
    )
  )
}

/** The lines under a field that say where its words are shown. */
function whereNotes(model, id, actions) {
  const extra = model.view.extra[id]
  if (extra) {
    return [element('p', { className: 'where' }, extra)]
  }
  const place = model.shown[id]?.[model.view.id]
  const notes = []
  if (place && place.how !== ON_PAGE) {
    notes.push(element('p', { className: 'where' }, UNSEEN[place.how]))
  }
  if (place && !isHere(model, id)) {
    notes.push(otherStates(model, id, actions, place))
  }
  if (!model.shown[id]) {
    notes.push(
      element('p', { className: 'where' }, 'No example shows this yet.')
    )
  }
  return [...notes, otherPages(model, id, actions)].filter(Boolean)
}

/** Say again where a card's words are, as when the page's state changes. */
export function updateWhere(card, model, actions) {
  const { id } = card.dataset
  card.classList.toggle('elsewhere', !isHere(model, id))
  card
    .querySelector('.notes')
    .replaceChildren(...whereNotes(model, id, actions))
}

/** Show what is wrong with a field's words, and whether they are saved. */
export function updateState(card, { problems, changed }) {
  const { id } = card.dataset
  card.querySelector('.problem').replaceChildren(problems.join(' '))
  card.querySelector('.undo').hidden = !changed && problems.length === 0
  document
    .getElementById(inputId(id))
    ?.setAttribute('aria-invalid', String(problems.length > 0))
}

function textInput(id, entry, describedBy, onChange) {
  const input = element('textarea', {
    id: inputId(id),
    value: entry.text,
    rows: Math.ceil(entry.text.length / CHARACTERS_IN_A_ROW) || 1,
    'aria-describedby': describedBy,
    oninput: () => {
      entry.text = input.value.replaceAll('\n', ' ')
      onChange(entry)
    }
  })
  return input
}

function hints(entry) {
  const placeholders = (entry.placeholders ?? []).flatMap((name) => [
    ' ',
    element('span', { className: 'placeholder' }, `{${name}}`)
  ])
  return [
    entry.hint && element('p', { className: 'hint' }, entry.hint),
    entry.blocks &&
      element(
        'p',
        { className: 'hint' },
        'A link is written [link text](https://address).'
      ),
    placeholders.length > 0 &&
      element(
        'p',
        { className: 'hint' },
        'Filled in by the page, so keep:',
        ...placeholders
      )
  ].filter(Boolean)
}

/**
 * The card for one field.
 *
 * @param {object} model the editor's state
 * @param {string} id "page:field"
 * @param {object} entry the field
 * @param {{ change: Function, undo: Function, show: Function, focus: Function }} actions
 */
export function fieldCard(model, id, entry, actions) {
  const hintId = `hint-${id}`
  const describedBy = `${hintId} ${problemId(id)}`
  const onChange = (changed) => actions.change(id, changed)
  const hint = element('div', { id: hintId }, ...hints(entry))
  const words = entry.blocks
    ? [element('legend', {}, entry.label), hint, blocksEditor(entry, onChange)]
    : [
        element('label', { htmlFor: inputId(id) }, entry.label),
        hint,
        textInput(id, entry, describedBy, onChange)
      ]
  const card = element(
    entry.blocks ? 'fieldset' : 'div',
    { id: cardId(id), className: 'field' },
    ...words,
    element('p', { id: problemId(id), className: 'problem' }),
    element(
      'button',
      {
        type: 'button',
        className: 'small undo',
        'aria-label': `Undo changes to ${entry.label}`,
        onclick: () => actions.undo(id)
      },
      'Undo'
    ),
    element('div', { className: 'notes' })
  )
  card.dataset.id = id
  if (entry.blocks) {
    card.setAttribute('aria-describedby', describedBy)
  }
  card.addEventListener('focusin', () => actions.focus(id))
  updateWhere(card, model, actions)
  updateState(card, model.stateOf(id))
  return card
}
