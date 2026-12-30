import { fetchProjectOrThrow } from '../common/helpers/fetch-project.js'
import { hasHabitatsWithoutOrangeFlags } from '../common/helpers/orange-flags.js'
import { hasBaselineData } from '../common/helpers/project-state.js'
import {
  FLAGS_PATH,
  PROJECT_SUMMARY_PATH,
  buildUnitTypeNavigation,
  projectPageHref
} from '../common/helpers/unit-type-navigation.js'
import { uploadFileHref } from '../common/helpers/upload-file-navigation.js'
import { buildFlagsTable } from './flags-table.js'
import { pageText } from '../common/page-content/page-content.js'
import { DEFAULT_PROJECT_NAME } from '../common/helpers/default-project-name.js'

const PAGE_HEADING = pageText('flags', 'heading')

/**
 * The Flags page (BMD-1137): every orange flag in the project, one row per
 * flagged habitat. Display only; nothing here is saved.
 */
const getController = {
  async handler(request, h) {
    const { id } = request.params
    const project = await fetchProjectOrThrow(request, id)

    // No baseline means no habitats to flag: the summary page is where a
    // project without data starts.
    if (!hasBaselineData(project)) {
      return h.redirect(projectPageHref(id, PROJECT_SUMMARY_PATH))
    }

    const flagsHref = projectPageHref(id, FLAGS_PATH)
    const table = buildFlagsTable(project, id)

    return h.view('flags/index', {
      pageTitle: PAGE_HEADING,
      heading: PAGE_HEADING,
      projectName: project?.name ?? DEFAULT_PROJECT_NAME,
      uploadHref: uploadFileHref(id, flagsHref),
      navigationItems: buildUnitTypeNavigation(project, id, flagsHref),
      hasFlags: table.habitatRows.length > 0,
      flagsNotWorkedOut: hasHabitatsWithoutOrangeFlags(project),
      table
    })
  }
}

export { getController }
