// The list of pages, and the lists above a page that choose what it shows.

import { element } from './element.js'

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

/**
 * The lists that choose what a page shows: its state, and its toggle.
 *
 * @param {object} view
 * @param {(chosen: { state?: string, toggle?: string }) => void} onChoose
 * @returns {HTMLElement[]}
 */
export function stateControls({ states, stateLabel, toggle }, onChoose) {
  const controls = []
  if (states.length > 1) {
    controls.push(
      chooser('state', stateLabel, stateOptions(states), (state) =>
        onChoose({ state })
      )
    )
  }
  if (toggle) {
    const options = toggle.values.map((value) =>
      element('option', { value }, value)
    )
    controls.push(
      chooser('toggle', toggle.label, options, (value) =>
        onChoose({ toggle: value })
      )
    )
  }
  return controls
}

/** An item of the list of pages. */
export const viewItem = (title, onclick) =>
  element(
    'li',
    {},
    element(
      'button',
      { type: 'button', onclick },
      title,
      element('span', { className: 'unsaved', hidden: true }, ' Not saved')
    )
  )
