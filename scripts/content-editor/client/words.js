// The words panel: which fields a page has, and how they are gathered.

import { element } from './element.js'
import { isHere } from './fields.js'

export const ERROR_TEXT = 'error-text'

export const fileOf = (id) => id.split(':')[0]

/** A field, by "page:field". */
export const entryOf = (model, id) => {
  const [file, key] = id.split(':')
  return model.files[file].fields[key]
}

/** Whether a page has a field, as its own or as words it shares. */
export const hasField = ({ id: view, contents, extra }, shown, id) =>
  contents.includes(fileOf(id)) ||
  Boolean(shown[id]?.[view]) ||
  Object.hasOwn(extra, id)

const folded = (title, note, cards) =>
  element(
    'details',
    {},
    element('summary', {}, title),
    note && element('p', { className: 'hint' }, note),
    ...cards
  )

/**
 * The page's own words, all of them.
 *
 * @param {object} model
 * @param {(id: string) => HTMLElement} card a field's card
 * @returns {HTMLElement[]}
 */
export function ownWords(model, card) {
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

/** The words of other files that this page shows. */
function otherIds({ files, shown, view: { id: view, contents, extra } }) {
  return Object.keys(files)
    .filter((file) => !contents.includes(file))
    .flatMap((file) =>
      Object.keys(files[file].fields).map((key) => `${file}:${key}`)
    )
    .filter((id) => shown[id]?.[view] || Object.hasOwn(extra, id))
}

/** The words of other files that this page shows, folded. */
export function otherWords(model, card) {
  const ids = otherIds(model)
  const errors = Map.groupBy(
    ids.filter((id) => fileOf(id) === ERROR_TEXT),
    (id) => entryOf(model, id).group
  )
  const shared = Map.groupBy(
    ids.filter((id) => fileOf(id) !== ERROR_TEXT),
    fileOf
  )
  return [
    errors.size > 0 && element('h3', {}, 'Error messages'),
    ...[...errors].map(([title, inGroup]) =>
      folded(
        title,
        null,
        inGroup.map((id) => card(id))
      )
    ),
    shared.size > 0 && element('h3', {}, 'Shared with other pages'),
    ...[...shared].map(([file, inFile]) =>
      folded(
        model.files[file].title,
        'A change here changes every page that shows these words.',
        inFile.map((id) => card(id))
      )
    )
  ].filter(Boolean)
}

/** Unfold the error messages the page shows now, and the field edited. */
export function unfold(panel, model) {
  for (const details of panel.querySelectorAll('details')) {
    const ids = [...details.querySelectorAll('.field')].map(
      ({ dataset }) => dataset.id
    )
    details.open =
      ids.includes(model.field) ||
      ids.some((id) => fileOf(id) === ERROR_TEXT && isHere(model, id))
  }
}
