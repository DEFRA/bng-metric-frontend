// The projects the editor's pages show: the ones the service's own tests use,
// uploaded in the BNG Service template, and changes to them that bring out
// the words a page shows only sometimes.

import {
  asIncomplete,
  serviceTemplateProject
} from '../../src/server/common/test-helpers/service-template-projects/index.js'

const DETAILS = Object.freeze({
  surveyCompleters: 'Sam Ecologist',
  surveyCompletionDate: '01/06/2026',
  applicant: 'Example Homes Ltd',
  localPlanningAuthorityReference: 'E60000001'
})

/** A project, with changes made to its document. */
function project(name, change = () => {}) {
  const body = serviceTemplateProject(name)
  body.project.name = 'Riverside housing, Phase 2'
  change(body.project, body)
  return body
}

const ALL_LAYERS = [
  'habitats',
  'verticalHabitats',
  'trees',
  'hedgerows',
  'watercourses'
]

function eachHabitat(document, change) {
  for (const layer of ALL_LAYERS) {
    for (const habitat of document?.[layer] ?? []) {
      change(habitat, layer)
    }
  }
}

const COUNTED_LAYERS = ['habitats', 'hedgerows', 'watercourses']
const COUNTED_INTERVENTIONS = ['Enhanced', 'Created']

/** Make `count` habitats of each kind the Actions table counts incomplete. */
function makeIncomplete(document, count) {
  for (const layer of COUNTED_LAYERS) {
    for (const intervention of COUNTED_INTERVENTIONS) {
      document[layer]
        .filter((habitat) => habitat.retentionCategory === intervention)
        .slice(0, count)
        .forEach(asIncomplete)
    }
  }
}

const withoutFlags = (habitat) => {
  habitat.orangeFlags = []
}

export const bothStages = () => project('twoStages')
export const baselineOnly = () => project('baselineOnly')

/** A new project, with nothing uploaded. */
export const nothingUploaded = () =>
  project('baselineOnly', (document) => {
    delete document.baseline
  })

/** Everything done: the details filled in, and no flags. */
export const nothingToDo = () =>
  project('twoStages', (document) => {
    document.details = { ...DETAILS }
    eachHabitat(document.baseline, withoutFlags)
    eachHabitat(document.postIntervention, withoutFlags)
  })

/** `count` incomplete habitats of each kind the service counts. */
export const incompleteAfter = (count) =>
  project('twoStages', (document) =>
    makeIncomplete(document.postIntervention, count)
  )

/** `count` incomplete baseline habitats of each kind. */
export const incompleteBefore = (count) =>
  project('baselineOnly', (document) => {
    for (const layer of COUNTED_LAYERS) {
      for (const habitat of document.baseline[layer].slice(0, count)) {
        habitat.status = 'Incomplete'
        habitat.units = null
      }
    }
  })

/** One flag, and nothing else. */
export const oneFlag = () =>
  project('twoStages', (document) => {
    eachHabitat(document.baseline, withoutFlags)
    eachHabitat(document.postIntervention, withoutFlags)
    document.baseline.habitats[0].orangeFlags = ['FLAG1']
  })

/** Flags worked out for no habitat, as for a file uploaded long ago. */
export const flagsNotChecked = () =>
  project('twoStages', (document) => {
    const unchecked = (habitat) => {
      delete habitat.orangeFlags
    }
    eachHabitat(document.baseline, unchecked)
    eachHabitat(document.postIntervention, unchecked)
  })

/** A baseline habitat with these flags saved against it. */
export const withFlags = (codes) =>
  project('baselineOnly', (document) => {
    eachHabitat(document.baseline, withoutFlags)
    document.baseline.habitats[0].orangeFlags = codes
  })

const UNIT_TYPES = ['areaHabitats', 'hedgerows', 'watercourses']

/** Trading rules met, not met, or never worked out. */
export const withTradingRules = (status) =>
  project('twoStages', (document, body) => {
    if (status === null) {
      delete body.tradingRuleStatuses
      delete document.tradingRules
      delete document.postIntervention.tradingRules
      return
    }
    for (const unitType of UNIT_TYPES) {
      const bands = body.tradingRuleStatuses[unitType]
      for (const band of Object.keys(bands)) {
        bands[band] = status
      }
    }
  })

/** An Enhanced watercourse worth less than before. */
export const enhancementLoss = () =>
  project('twoStages', (document) => {
    document.postIntervention.watercourses.find(
      (habitat) => habitat.retentionCategory === 'Enhanced'
    ).enhancementUnitLoss = true
  })

/** Details saved before the list of planning authorities existed. */
export const oldAuthority = () =>
  project('twoStages', (document) => {
    const { localPlanningAuthorityReference: _reference, ...details } = DETAILS
    document.details = {
      ...details,
      localPlanningAuthority: 'Old Town District Council'
    }
  })

/** A project saved with no name. */
export const noName = () =>
  project('twoStages', (document) => {
    delete document.name
  })

/** Habitats after the development, and none before. */
export const nothingBefore = () =>
  project('twoStages', (document) => {
    for (const layer of ALL_LAYERS) {
      document.baseline[layer] = []
    }
  })

/** Both stages, with no change in units worked out. */
export const notCalculated = () =>
  project('twoStages', (document) => {
    for (const figure of Object.keys(document.postIntervention.units)) {
      document.postIntervention.units[figure] = null
    }
  })

const INTERTIDAL = 'Intertidal sediment and hard structures'

/** Intertidal habitats, which the trading rules take together. */
export const intertidal = () =>
  project('twoStages', (document) => {
    const { medium, habitatTypes } =
      document.postIntervention.tradingRules.areaHabitats
    medium.broadHabitats.push({ broadHabitat: INTERTIDAL, netUnitChange: 2 })
    habitatTypes.push({
      habitatType: 'Intertidal sediment - Littoral mud',
      broadHabitat: 'Intertidal sediment',
      tradingBroadHabitat: INTERTIDAL,
      distinctiveness: 'Medium',
      netUnitChange: 2
    })
  })

/** The first habitat of a layer that passes a test. */
export function habitatIn(body, stage, layer, test = () => true) {
  const habitat = (body.project[stage][layer] ?? []).find(test)
  if (!habitat) {
    throw new Error(`The example project has no such habitat in ${layer}`)
  }
  return habitat
}
