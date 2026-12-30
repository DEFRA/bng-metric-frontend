import { fileURLToPath } from 'node:url'
import path from 'node:path'
import nunjucks from 'nunjucks'
import { all, parseHtml, text } from '../test-helpers/parse-html.js'

import * as filters from '../../config/nunjucks/filters/filters.js'
import * as globals from '../../config/nunjucks/globals/globals.js'
import { dropoutPage } from './controller.js'
import { dropoutCopy } from './dropout-copy.js'

const dirname = path.dirname(fileURLToPath(import.meta.url))
const env = new nunjucks.Environment(
  new nunjucks.FileSystemLoader([
    path.resolve(dirname, '../../../node_modules/govuk-frontend/dist/'),
    path.resolve(dirname, '../common/templates'),
    path.resolve(dirname, '../common/components'),
    dirname
  ]),
  { trimBlocks: true, lstripBlocks: true }
)
Object.entries(globals).forEach(([name, global]) => env.addGlobal(name, global))
Object.entries(filters).forEach(([name, filter]) => env.addFilter(name, filter))

const UPLOAD_HREF = '/projects/p-1/upload-baseline'
const METRIC_TOOL = dropoutCopy.links['metric-tool']

function render(errors, uploadHref = UPLOAD_HREF) {
  return parseHtml(
    env.render('index.njk', {
      // The layout's asset helper, which the app's context supplies.
      getAssetPath: (asset) => asset,
      page: dropoutCopy.page,
      dropout: dropoutPage(errors, uploadHref),
      backHref: uploadHref ?? '/'
    })
  )
}

const parcels = (code, ...refs) => ({
  code,
  details: {
    count: refs.length,
    sample: refs.map((ref) => ({ feature_ref: ref }))
  }
})

const MAIN = '.govuk-grid-column-two-thirds'
const inMain = (document, selector) => all(document, `${MAIN} ${selector}`)
const textOf = (document, selector) =>
  inMain(document, selector).map((el) =>
    el.textContent.replaceAll(/\s+/g, ' ').trim()
  )

describe('error-file page', () => {
  test('1A: one problem naming nothing — the H1, the intro with its upload link, the H2 and the body', () => {
    const document = render([{ code: 'GPKG_MISSING_LAYER', details: {} }])

    expect(textOf(document, 'h1')).toEqual([
      'There is a problem with your file'
    ])
    expect(textOf(document, 'p').at(0)).toBe(
      'You will need to fix the error below and upload a new file to proceed.'
    )
    expect(inMain(document, 'p a')[0].getAttribute('href')).toBe(UPLOAD_HREF)
    expect(textOf(document, 'h2')).toEqual(['Geopackage layers'])
    expect(textOf(document, 'p').at(1)).toBe(
      'A required feature layer is missing from your Geopackage file.'
    )
    expect(inMain(document, 'hr')).toHaveLength(0)
  })

  test('1A: an eligibility problem has no intro, and links to the metric tool in a new tab', () => {
    const document = render([{ code: 'REDLINE_OUTSIDE_ENGLAND' }])

    expect(textOf(document, 'h2')).toEqual(['Service eligibility'])
    expect(textOf(document, 'p')).toEqual([
      'The red line boundary is outside of England. Use the metric tool (spreadsheet - opens in new tab) to calculate biodiversity value.'
    ])
    const [link] = inMain(document, 'p a')
    expect(link.getAttribute('href')).toBe(METRIC_TOOL)
    expect(link.getAttribute('target')).toBe('_blank')
  })

  test('a legacy Natural England file: says the service takes the BNG service template and that its QGIS plugin converts the file', () => {
    const document = render([
      { code: 'LEGACY_TEMPLATE_NOT_ACCEPTED', details: {} }
    ])

    expect(textOf(document, 'h2')).toEqual(['Template'])
    expect(textOf(document, 'p').at(1)).toBe(
      "Your file is using the legacy Natural England template. The service only takes files made with the BNG service template. Use the BNG service template's QGIS plugin to convert your file, then upload the converted file."
    )
    const paragraph = inMain(document, 'p')[1]
    expect(text(paragraph, 'a')).toBe('upload the converted file')
    expect(paragraph.querySelector('a').getAttribute('href')).toBe(UPLOAD_HREF)
  })

  test('1B: one problem about one parcel names it in the body', () => {
    const document = render([parcels('AREA_PARCELS_OUTSIDE_REDLINE', 'P1')])

    expect(textOf(document, 'h2')).toEqual(['Habitat parcels'])
    expect(textOf(document, 'p').at(1)).toBe(
      'P1 is outside the red line boundary.'
    )
    expect(inMain(document, 'ul')).toHaveLength(0)
  })

  test.each([
    ['in the body for one parcel', [], 'p'],
    ['in the list for several parcels', ['P2'], 'li']
  ])(
    'shows HTML and link syntax in a ref as text, %s',
    (_, others, selector) => {
      const ref = '<b>x</b>[y](upload)'
      const document = render([
        parcels('AREA_PARCELS_OUTSIDE_REDLINE', ref, ...others)
      ])

      expect(text(document, `${MAIN} ${selector}`)).toContain(ref)
      expect(inMain(document, 'b')).toHaveLength(0)
      const links = inMain(document, 'a')
      expect(links).toHaveLength(1)
      expect(text(document, `${MAIN} a`)).toBe('upload a new file')
      expect(links[0].getAttribute('href')).toBe(UPLOAD_HREF)
      expect(links[0].closest('p').textContent).toContain('fix the error below')
    }
  )

  test('1C: one problem about several parcels lists them under the words for several', () => {
    const document = render([
      parcels('AREA_PARCELS_OUTSIDE_REDLINE', 'P15', 'P16', 'P17')
    ])

    expect(textOf(document, 'p').at(1)).toBe(
      'These parcels are outside the red line boundary.'
    )
    expect(textOf(document, 'ul.govuk-list--bullet li')).toEqual([
      'P15',
      'P16',
      'P17'
    ])
  })

  test('1C: a sample the backend cut short lists its habitats, then how many more as the last item', () => {
    const refs = Array.from({ length: 50 }, (_, i) => `P${i + 1}`)
    const truncated = parcels('AREA_PARCELS_OUTSIDE_REDLINE', ...refs)
    truncated.details.count = 51
    const document = render([truncated])

    expect(textOf(document, 'ul.govuk-list--bullet li')).toEqual([
      ...refs,
      '… and 1 more'
    ])
  })

  test('1D: problems sharing an H2 are under it once, overlaps listed as pairs', () => {
    const document = render([
      parcels('AREA_PARCELS_TOO_SMALL', 'P5'),
      {
        code: 'PARCEL_OVERLAPS',
        details: {
          count: 2,
          sample: [
            { feature_ref_a: 'P3', feature_ref_b: 'P7' },
            { feature_ref_a: 'P12', feature_ref_b: 'P31' }
          ]
        }
      }
    ])

    expect(textOf(document, 'p').at(0)).toBe(
      'You will need to fix the errors below and upload a new file to proceed.'
    )
    expect(textOf(document, 'h2')).toEqual(['Habitat parcels'])
    expect(textOf(document, 'p').slice(1)).toEqual([
      'P5 is smaller than 1 square metre.',
      'These parcels are overlapping.'
    ])
    expect(textOf(document, 'li')).toEqual(['P3 and P7', 'P12 and P31'])
    expect(inMain(document, 'hr')).toHaveLength(0)
  })

  test('2: problems under different H2s are in sections divided by a line', () => {
    const document = render([
      { code: 'GPKG_MISSING_LAYER', details: {} },
      { code: 'GPKG_BASELINE_SRS_ID', details: { layer: 'habitats' } },
      { code: 'GPKG_BASELINE_MISSING_COLUMN', details: {} }
    ])

    expect(textOf(document, 'h2')).toEqual(['Geopackage layers', 'Template'])
    expect(inMain(document, 'hr.govuk-section-break--visible')).toHaveLength(1)
    expect(textOf(document, '.app-dropout-section:first-of-type p')).toEqual([
      'A required feature layer is missing from your Geopackage file.',
      'The layer Habitat parcels uses the wrong map projection.'
    ])
  })

  test('has a Back link to the upload page above the H1, and nothing the design does not', () => {
    const document = render([{ code: 'NO_REDLINE' }])

    expect(
      document.querySelector('.govuk-back-link').getAttribute('href')
    ).toBe(UPLOAD_HREF)
    expect(text(document, '.govuk-back-link').trim()).toBe('Back')
    expect(all(document, '.govuk-error-summary')).toHaveLength(0)
    expect(all(document, '.govuk-button')).toHaveLength(0)
  })

  test('with nowhere to upload to, says the intro without a link and goes back to the start', () => {
    const document = render([{ code: 'NO_REDLINE' }], null)

    expect(textOf(document, 'p').at(0)).toBe(
      'You will need to fix the error below and upload a new file to proceed.'
    )
    expect(inMain(document, 'p a')).toHaveLength(0)
    expect(
      document.querySelector('.govuk-back-link').getAttribute('href')
    ).toBe('/')
  })

  test('shows the page for no problems after a refresh', () => {
    const document = render([])

    expect(textOf(document, 'h1')).toEqual([dropoutCopy.page.noErrorsHeading])
  })
})
