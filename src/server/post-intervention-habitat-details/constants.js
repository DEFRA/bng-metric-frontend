// Shared by the controller and the view-model builder so the page heading and
// the habitat-type destination stays in step across every render path.
import { pageText, pageTextOf } from '../common/page-content/page-content.js'

const postInterventionHabitatDetailsText = pageTextOf(
  'post-intervention-habitat-details'
)

export const PI_DETAILS_HEADING =
  postInterventionHabitatDetailsText('detailsHeading')
// The area habitat details page with its time to target / difficulty section,
// which area habitats and individual trees share.
export const AREA_SECTIONS_TEMPLATE =
  'habitat-details/pi-habitat-details-enhanced'
export const AREA_SIZE_LABEL = pageText('habitat-details', 'sizeHectares')
export const TIME_DIFFICULTY_SECTION_HEADING =
  postInterventionHabitatDetailsText('timeHeading')
export const HABITAT_UNITS_DELIVERED_LABEL =
  postInterventionHabitatDetailsText('unitsDelivered')
export const STANDARD_TIME_TO_TARGET_SUFFIX = ' years'
// bng-library/metric's time-to-target key for "more than 30 years", which the
// metric words "30+" (BMD-1040). Every "30+" habitat has it as its standard.
export const OVER_MAX_YEARS = '>30'
export const OVER_MAX_YEARS_DISPLAY = '30+'
// Created / "to be created" parcels in the GeoPackage store these as the
// Baseline Condition sentinel — there is no real prior condition to show.
export const ABSENT_BASELINE_CONDITION = 'N/A'
export const ABSENT_BASELINE_CONDITION_PREFIX = 'N/A -'
export const AREAS_TAB_ANCHOR = '#area-habitats'
export const HEDGEROWS_TAB_ANCHOR = '#hedgerows'
export const WATERCOURSES_TAB_ANCHOR = '#watercourses'

// Match the backend habitat-reference limit, measured in Unicode characters.
export { MAX_HABITAT_REF_LENGTH as MAX_REF_LENGTH } from '../common/helpers/habitat-ref.js'

// A Retained habitat's supporting information is its baseline habitat's
// comment, shown read-only (BMD-1187), or this when none is saved.
export { NO_SUPPORTING_INFORMATION } from '../common/helpers/supporting-information.js'

// The hint under the supporting information box on a Created habitat's edit
// page (BMD-1153), and an Enhanced area's, tree's or hedgerow's (BMD-1190).
// The baseline details page keeps its own wording (habitat-details.njk).
export const EDIT_SUPPORTING_INFORMATION_HINT =
  postInterventionHabitatDetailsText('supportingInformationHint')
