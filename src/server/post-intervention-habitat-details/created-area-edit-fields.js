import {
  YEAR_OPTIONS,
  selectedHabitat
} from '../../shared/created-area-details.js'
import { pageTextOf } from '../common/page-content/page-content.js'

const postInterventionHabitatDetailsText = pageTextOf(
  'post-intervention-habitat-details'
)
const habitatDetailsText = pageTextOf('habitat-details')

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

const SIGNIFICANCE_HINT = postInterventionHabitatDetailsText(
  'strategicSignificanceHint'
)

// The first choice of each list, which chooses nothing.
const FIRST_CHOICES = {
  broadHabitat: habitatDetailsText('chooseBroadHabitat'),
  habitatType: habitatDetailsText('chooseHabitatType'),
  condition: postInterventionHabitatDetailsText('chooseTargetCondition'),
  strategicSignificance: postInterventionHabitatDetailsText(
    'chooseStrategicSignificance'
  ),
  watercourseEncroachment: habitatDetailsText('chooseWatercourseEncroachment'),
  riparianEncroachment: habitatDetailsText('chooseRiparianEncroachment'),
  advanceYears: postInterventionHabitatDetailsText('chooseAdvance'),
  delayYears: postInterventionHabitatDetailsText('chooseDelay')
}

function choiceHint(id) {
  return id === 'strategicSignificance' ? SIGNIFICANCE_HINT : null
}

function createdFieldChoices(reference, values, type, kind) {
  const options = (list) => list.map((value) => ({ value, text: value }))
  return [
    [
      'broadHabitat',
      habitatDetailsText('broadHabitat'),
      options(
        [...new Set(reference.habitatTypes.map((t) => t.broad))].sort((a, b) =>
          a.localeCompare(b)
        )
      )
    ],
    [
      'habitatType',
      habitatDetailsText('habitatType'),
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
      postInterventionHabitatDetailsText('targetConditionMultiplier'),
      (type?.conditions ?? []).map((c) => ({
        value: c.condition,
        text: `${c.condition} (${c.score})`
      }))
    ],
    [
      'strategicSignificance',
      postInterventionHabitatDetailsText('strategicSignificanceMultiplier'),
      reference.strategicSignificance.map((s) => ({
        value: s.value,
        text: `${s.value} (${s.score})`
      }))
    ],
    [
      'advanceYears',
      kind.timingLabels?.advanceYears ??
        postInterventionHabitatDetailsText('createdInAdvance'),
      options(YEAR_OPTIONS)
    ],
    [
      'delayYears',
      kind.timingLabels?.delayYears ??
        postInterventionHabitatDetailsText('creationDelay'),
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
          ? habitatDetailsText('watercourseEncroachment')
          : habitatDetailsText('riparianEncroachment'),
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
