import {
  createAll,
  Button,
  Checkboxes,
  ErrorSummary,
  FileUpload,
  Radios,
  ServiceNavigation,
  SkipLink,
  Tabs
} from 'govuk-frontend'

import { initFileUploadValidation } from './file-upload-validation.js'
import { HabitatDetailsSortableTable } from './habitat-details-sortable-table.js'
import { initBaselineHabitatDetails } from './baseline-habitat-details.js'
import { initCreatedAreaDetails } from './created-area-details.js'
import { initCookieBanner } from './cookie-banner.js'
import { initColumnFilters } from './column-filter.js'
import { initReturnToHabitatRow } from './return-to-habitat-row.js'

createAll(Button)
createAll(Checkboxes)
createAll(ErrorSummary)
createAll(FileUpload)
createAll(Radios)
createAll(ServiceNavigation)
createAll(SkipLink)
const tabs = createAll(Tabs)
createAll(HabitatDetailsSortableTable)

initCookieBanner()
initFileUploadValidation()
initBaselineHabitatDetails()
initCreatedAreaDetails()
initColumnFilters()
initReturnToHabitatRow(tabs)
