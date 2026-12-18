// SPIKE: what the content editor shows each page with. A page's template
// needs data the service gets from the backend or the session; here it is
// made up, so a content designer can see each state of the page (signed in
// or out, with projects or none, trading rules met or not, an error) without
// signing in.
//
// Each key is a view in the editor, named for a content page: a file's name in
// src/server/common/page-content/pages. A view shows that page's fields, and
// with `include` the fields of another file that show on the page too, such as
// a form's error messages from error-text.yaml, so a content designer edits
// all of a page's words in one place. `stateLabel` names the choice the state
// buttons make. A state's data is an object, or a function given the drafts,
// for data made from content, such as the error a page shows; it is given
// the toggle's value too, when the view has a `toggle`. `describeState` gives
// a state's label and group, for a view with too many states for buttons. The editor finds
// which fields each state shows, so a content designer can see where to find
// each variant.

import { buildTradingSections } from '../../src/server/area-trading-summary/controller.js'
import { WORKED_EXAMPLE_TRADING_RULES } from '../../src/server/area-trading-summary/worked-example.fixture.js'
import { MAX_PROJECT_NAME_LENGTH } from '../../src/server/common/helpers/project-name.js'
import { dropoutCopy } from '../../src/server/error-file/dropout-copy.js'
import { FORM_ERRORS_ID } from './form-errors.mjs'
import {
  UPLOAD_ERRORS_ID,
  fileRefusedData,
  headingOf,
  sampleError,
  snippet,
  uploadCodes
} from './upload-errors.mjs'

const signedIn = {
  isAuthenticated: true,
  user: { email: 'sam.ecologist@example.com' },
  navigation: [{ text: 'Projects', href: '/manage-projects', current: false }]
}

/** The project-name page, showing one of its form errors. */
const projectNameError =
  (rule) =>
  ({ errorText }) => {
    const text = errorText('projectName', rule, {
      max: MAX_PROJECT_NAME_LENGTH
    })
    return {
      ...signedIn,
      projectName: rule === 'required' ? '' : 'Riverside housing',
      errors: [{ text, href: '#project-name' }],
      errorMessage: { text }
    }
  }

/** The area trading summary for the published worked example. */
const tradingSummary = (statuses, { calculated = true } = {}) => {
  const project = {
    tradingRuleStatuses: { areaHabitats: statuses },
    postIntervention: {
      tradingRules: { areaHabitats: WORKED_EXAMPLE_TRADING_RULES }
    }
  }
  return {
    ...signedIn,
    projectName: 'Worked example',
    heading: 'Area habitats trading summary',
    uploadHref: '#',
    navigationItems: [],
    trading: calculated ? buildTradingSections(project) : null
  }
}

/** The flags panel, with these flags saved against the habitat. */
const flagsPanel =
  (codes) =>
  ({ content }) => {
    const words = content('orange-flags')
    return {
      ...signedIn,
      flags: (codes ?? Object.keys(words)).map((code) => words[code])
    }
  }

/** The drop-out page, showing these problems. */
const fileRefused =
  (codes) =>
  ({ draft, toggle }) =>
    fileRefusedData(
      draft(UPLOAD_ERRORS_ID),
      codes().map((code) => sampleError(code, toggle === 'Several'))
    )

const PAGE_LAYOUTS = 'How the page is laid out'
const SEVERAL_SECTIONS = 3
const codesWhere = (test) =>
  uploadCodes().filter((code) => test(dropoutCopy.errors[code]))

/**
 * One problem about habitats from each of the first few sections, so the
 * page shows sections, each naming the habitats it is about.
 */
const fromSeveralSections = () => {
  const seen = new Set()
  return codesWhere((copy) => !copy.kind && copy.bodySeveral)
    .filter((code) => !seen.has(headingOf(code)) && seen.add(headingOf(code)))
    .slice(0, SEVERAL_SECTIONS)
}

const fileRefusedLayouts = {
  'Several problems': fileRefused(fromSeveralSections),
  'A problem that makes the project ineligible': fileRefused(() =>
    codesWhere((copy) => copy.kind === 'eligibility').slice(0, 1)
  ),
  'A problem with the service': fileRefused(() =>
    codesWhere((copy) => copy.title).slice(0, 1)
  ),
  'A problem with no words yet': fileRefused(() => ['A_NEW_BACKEND_CODE']),
  'Opened with no problems to show': fileRefused(() => [])
}

export const scenarios = {
  home: {
    template: 'home/index.njk',
    stateLabel: 'Visitor',
    states: {
      'Signed out': {},
      'Signed in': {
        ...signedIn,
        orgName: 'Example Ecology Ltd',
        relationshipType: 'Employee'
      }
    }
  },
  projects: {
    template: 'projects/index.njk',
    stateLabel: 'Projects',
    states: {
      'With projects': {
        ...signedIn,
        projects: [
          {
            href: '#',
            project: { name: 'Riverside housing, Phase 2' },
            updatedAt: '2026-12-10T14:32:00Z',
            createdAt: '2026-11-02T09:00:00Z'
          },
          {
            href: '#',
            project: { name: 'Northfield school extension' },
            updatedAt: '2026-12-01T09:05:00Z',
            createdAt: '2026-10-21T09:00:00Z'
          }
        ]
      },
      'No projects': { ...signedIn, projects: [] }
    }
  },
  'project-name': {
    template: 'project-name/index.njk',
    include: [{ page: FORM_ERRORS_ID, field: 'projectName' }],
    stateLabel: 'Error shown',
    states: {
      'No error': { ...signedIn },
      'Left blank': projectNameError('required'),
      'Too long': projectNameError('tooLong'),
      'Invalid characters': projectNameError('invalidCharacters')
    }
  },
  about: {
    template: 'about/index.njk',
    states: { Page: {} }
  },
  'trading-summary': {
    template: 'area-trading-summary/index.njk',
    stateLabel: 'Result',
    states: {
      'Trading rules not met': tradingSummary({
        medium: 'Not met',
        low: 'Met',
        overall: 'Not met'
      }),
      'Trading rules met': tradingSummary({
        medium: 'Met',
        low: 'Met',
        overall: 'Met'
      }),
      'Not calculated': tradingSummary(null, { calculated: false })
    }
  },
  'orange-flags': {
    template: 'previews/orange-flags.njk',
    stateLabel: 'Flags shown',
    states: {
      'One flag': flagsPanel(['FLAG1']),
      'Several flags': flagsPanel(['FLAG2', 'FLAG6', 'FLAG9']),
      'Every flag': flagsPanel()
    }
  },
  [UPLOAD_ERRORS_ID]: {
    template: 'error-file/index.njk',
    stateLabel: 'Problem shown',
    toggle: { label: 'Habitats affected', values: ['One', 'Several'] },
    states: {
      ...fileRefusedLayouts,
      ...Object.fromEntries(
        Object.keys(dropoutCopy.errors).map((code) => [
          code,
          fileRefused(() => [code])
        ])
      )
    },
    // Each problem under its section heading, named by its words.
    describeState: (name, { draft }) => {
      if (Object.hasOwn(fileRefusedLayouts, name)) {
        return { label: name, group: PAGE_LAYOUTS }
      }
      const { fields } = draft(UPLOAD_ERRORS_ID)
      return {
        label: `${snippet(fields[`${name}__body`].text)} (${name})`,
        group: fields[headingOf(name)].text
      }
    }
  }
}
