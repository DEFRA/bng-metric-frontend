import {
  YEAR_OPTIONS,
  selectedHabitat
} from '../../shared/created-area-details.js'
import { pageText } from '../common/page-content/page-content.js'

export const ENCROACHMENT_FIELDS = [
  'watercourseEncroachment',
  'riparianEncroachment'
]

export const FIELD_ORDER = [
  'ref',
  'broadHabitat',
  'habitatType',
  'strategicSignificance',
  'watercourseEncroachment',
  'riparianEncroachment',
  'condition',
  'advanceYears',
  'delayYears'
]

function selectItems(options, value, firstChoice) {
  return [
    {
      value: '',
      text: firstChoice,
      selected: !options.some((o) => o.value === value)
    },
    ...options.map((option) => ({
      ...option,
      selected: option.value === value
    }))
  ]
}

const SIGNIFICANCE_HINT = pageText(
  'post-intervention-habitat-details',
  'strategicSignificanceHint'
)

// The first choice of each list, which chooses nothing.
const FIRST_CHOICES = {
  broadHabitat: pageText('habitat-details', 'chooseBroadHabitat'),
  habitatType: pageText('habitat-details', 'chooseHabitatType'),
  condition: pageText(
    'post-intervention-habitat-details',
    'chooseTargetCondition'
  ),
  strategicSignificance: pageText(
    'post-intervention-habitat-details',
    'chooseStrategicSignificance'
  ),
  watercourseEncroachment: pageText(
    'habitat-details',
    'chooseWatercourseEncroachment'
  ),
  riparianEncroachment: pageText(
    'habitat-details',
    'chooseRiparianEncroachment'
  ),
  advanceYears: pageText('post-intervention-habitat-details', 'chooseAdvance'),
  delayYears: pageText('post-intervention-habitat-details', 'chooseDelay')
}

function choiceHint(id) {
  return id === 'strategicSignificance' ? SIGNIFICANCE_HINT : null
}

function createdFieldChoices(reference, values, type, kind) {
  const options = (list) => list.map((value) => ({ value, text: value }))
  return [
    [
      'broadHabitat',
      pageText('habitat-details', 'broadHabitat'),
      options(
        [...new Set(reference.habitatTypes.map((t) => t.broad))].sort((a, b) =>
          a.localeCompare(b)
        )
      )
    ],
    [
      'habitatType',
      pageText('habitat-details', 'habitatType'),
      options(
        reference.habitatTypes
          .filter(
            (t) => !kind.hasBroadHabitat || t.broad === values.broadHabitat
          )
          .map((t) => t.name)
      )
    ],
    [
      'condition',
      pageText(
        'post-intervention-habitat-details',
        'targetConditionMultiplier'
      ),
      (type?.conditions ?? []).map((c) => ({
        value: c.condition,
        text: `${c.condition} (${c.score})`
      }))
    ],
    [
      'strategicSignificance',
      pageText(
        'post-intervention-habitat-details',
        'strategicSignificanceMultiplier'
      ),
      reference.strategicSignificance.map((s) => ({
        value: s.value,
        text: `${s.value} (${s.score})`
      }))
    ],
    [
      'advanceYears',
      kind.timingLabels?.advanceYears ??
        pageText('post-intervention-habitat-details', 'createdInAdvance'),
      options(YEAR_OPTIONS)
    ],
    [
      'delayYears',
      kind.timingLabels?.delayYears ??
        pageText('post-intervention-habitat-details', 'creationDelay'),
      options(YEAR_OPTIONS)
    ]
  ]
}

function createdAreaFields(reference, values, kind) {
  const type = selectedHabitat(reference, values)
  const fields = createdFieldChoices(reference, values, type, kind)
  if (kind.hasEncroachments) {
    fields.push(
      ...ENCROACHMENT_FIELDS.map((field) => [
        field,
        field === 'watercourseEncroachment'
          ? pageText('habitat-details', 'watercourseEncroachment')
          : pageText('habitat-details', 'riparianEncroachment'),
        reference[field].map((value) => ({ value, text: value }))
      ])
    )
  }
  return fields
    .filter(
      ([id]) =>
        id !== 'broadHabitat' ||
        (kind.hasBroadHabitat && !kind.fixedBroadHabitat)
    )
    .map(([id, label, items]) => ({
      id,
      label,
      hint: choiceHint(id),
      items: withoutRequiredBlank(
        selectItems(items, values[id], FIRST_CHOICES[id]),
        { id, items, value: values[id], kind }
      )
    }))
}

// A tree with a habitat type has no blank choice for it, as on the baseline
// page: a tree is always an Urban tree or a Rural tree. One saved
// without a valid type keeps the blank, so the user is asked to choose.
function withoutRequiredBlank(selectItemList, { id, items, value, kind }) {
  if (
    id !== 'habitatType' ||
    !kind.habitatTypeRequired ||
    !items.some((item) => item.value === value)
  ) {
    return selectItemList
  }
  return selectItemList.filter((item) => item.value !== '')
}

export function buildCreatedEditFields(reference, values, kind) {
  return Object.fromEntries(
    createdAreaFields(reference, values, kind).map((field) => [field.id, field])
  )
}
