import {
  formatBaselineTotalLengthSize,
  formatLengthKmDisplay
} from './format-habitat-values.js'
import {
  createHabitatBaselineColumnsController,
  createHabitatBaselineController
} from './create-habitat-baseline-controller.js'

function linearPage(config) {
  return {
    ...config,
    collectFeatures: (project) => project?.baseline?.[config.habitatKey] ?? [],
    baselineUnits: (project) => project?.baseline?.units?.[config.unitsKey],
    readSize: (feature) => feature.sizeMetres,
    formatSize: formatLengthKmDisplay,
    formatSizeTotal: formatBaselineTotalLengthSize
  }
}

function createLinearHabitatBaselineController(config) {
  return createHabitatBaselineController(linearPage(config))
}

function createLinearHabitatBaselineColumnsController(config) {
  return createHabitatBaselineColumnsController(linearPage(config))
}

export {
  createLinearHabitatBaselineColumnsController,
  createLinearHabitatBaselineController
}
