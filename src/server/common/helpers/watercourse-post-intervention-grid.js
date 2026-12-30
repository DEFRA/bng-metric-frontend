import { formatLabelAndScore, textCell, columnHeading } from './habitat-grid.js'
import {
  descriptiveSource,
  sourceValue
} from './post-intervention-habitat-grid.js'

function encroachmentColumn({ valueKey, multiplierKey, interventionType }) {
  return {
    ...columnHeading(valueKey),
    cell: (feature) => {
      const source = descriptiveSource(feature, interventionType)
      return textCell(
        formatLabelAndScore(
          sourceValue(feature, source, valueKey),
          sourceValue(feature, source, multiplierKey)
        )
      )
    }
  }
}

function buildWatercourseExtraColumns(interventionType) {
  return [
    encroachmentColumn({
      valueKey: 'watercourseEncroachment',
      multiplierKey: 'waterEncroachmentMultiplier',
      interventionType
    }),
    encroachmentColumn({
      valueKey: 'riparianEncroachment',
      multiplierKey: 'riparianEncroachmentMultiplier',
      interventionType
    })
  ]
}

export { buildWatercourseExtraColumns }
