import { fileURLToPath } from 'node:url'
import path from 'node:path'
import nunjucks from 'nunjucks'
import { load } from 'cheerio'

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
  return load(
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

const main = ($) => $('.govuk-grid-column-two-thirds')
const textOf = ($, selector) =>
  main($)
    .find(selector)
    .map((_, el) => $(el).text().replaceAll(/\s+/g, ' ').trim())
    .get()

describe('error-file page', () => {
  test('1A: one problem naming nothing — the H1, the intro with its upload link, the H2 and the body', () => {
    const $ = render([{ code: 'GPKG_MISSING_LAYER', details: {} }])

    expect(textOf($, 'h1')).toEqual(['There is a problem with your file'])
    expect(textOf($, 'p').at(0)).toBe(
      'You will need to fix the error below and upload a new file to proceed.'
    )
    expect(main($).find('p a').first().attr('href')).toBe(UPLOAD_HREF)
    expect(textOf($, 'h2')).toEqual(['Geopackage layers'])
    expect(textOf($, 'p').at(1)).toBe(
      'A required feature layer is missing from your Geopackage file.'
    )
    expect(main($).find('hr')).toHaveLength(0)
  })

  test('1A: an eligibility problem has no intro, and links to the metric tool in a new tab', () => {
    const $ = render([{ code: 'REDLINE_OUTSIDE_ENGLAND' }])

    expect(textOf($, 'h2')).toEqual(['Service eligibility'])
    expect(textOf($, 'p')).toEqual([
      'The red line boundary is outside of England. Use the metric tool (spreadsheet - opens in new tab) to calculate biodiversity value.'
    ])
    const link = main($).find('p a')
    expect(link.attr('href')).toBe(METRIC_TOOL)
    expect(link.attr('target')).toBe('_blank')
  })

  test('a legacy Natural England file: says the service takes the BNG service template and that its QGIS plugin converts the file', () => {
    const $ = render([{ code: 'LEGACY_TEMPLATE_NOT_ACCEPTED', details: {} }])

    expect(textOf($, 'h2')).toEqual(['Template'])
    expect(textOf($, 'p').at(1)).toBe(
      "Your file is using the legacy Natural England template. The service only takes files made with the BNG service template. Use the BNG service template's QGIS plugin to convert your file, then upload the converted file."
    )
    const link = main($).find('p').eq(1).find('a')
    expect(link.text()).toBe('upload the converted file')
    expect(link.attr('href')).toBe(UPLOAD_HREF)
  })

  test('1B: one problem about one parcel names it in the body', () => {
    const $ = render([parcels('AREA_PARCELS_OUTSIDE_REDLINE', 'P1')])

    expect(textOf($, 'h2')).toEqual(['Habitat parcels'])
    expect(textOf($, 'p').at(1)).toBe('P1 is outside the red line boundary.')
    expect(main($).find('ul')).toHaveLength(0)
  })

  test.each([
    ['in the body for one parcel', [], 'p'],
    ['in the list for several parcels', ['P2'], 'li']
  ])(
    'shows HTML and link syntax in a ref as text, %s',
    (_, others, selector) => {
      const ref = '<b>x</b>[y](upload)'
      const $ = render([
        parcels('AREA_PARCELS_OUTSIDE_REDLINE', ref, ...others)
      ])

      expect(main($).find(selector).text()).toContain(ref)
      expect(main($).find('b')).toHaveLength(0)
      const links = main($).find('a')
      expect(links).toHaveLength(1)
      expect(links.text()).toBe('upload a new file')
      expect(links.attr('href')).toBe(UPLOAD_HREF)
      expect(links.closest('p').text()).toContain('fix the error below')
    }
  )

  test('1C: one problem about several parcels lists them under the words for several', () => {
    const $ = render([
      parcels('AREA_PARCELS_OUTSIDE_REDLINE', 'P15', 'P16', 'P17')
    ])

    expect(textOf($, 'p').at(1)).toBe(
      'These parcels are outside the red line boundary.'
    )
    expect(textOf($, 'ul.govuk-list--bullet li')).toEqual(['P15', 'P16', 'P17'])
  })

  test('1C: a sample the backend cut short lists its habitats, then how many more as the last item', () => {
    const refs = Array.from({ length: 50 }, (_, i) => `P${i + 1}`)
    const truncated = parcels('AREA_PARCELS_OUTSIDE_REDLINE', ...refs)
    truncated.details.count = 51
    const $ = render([truncated])

    expect(textOf($, 'ul.govuk-list--bullet li')).toEqual([
      ...refs,
      '… and 1 more'
    ])
  })

  test('1D: problems sharing an H2 are under it once, overlaps listed as pairs', () => {
    const $ = render([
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

    expect(textOf($, 'p').at(0)).toBe(
      'You will need to fix the errors below and upload a new file to proceed.'
    )
    expect(textOf($, 'h2')).toEqual(['Habitat parcels'])
    expect(textOf($, 'p').slice(1)).toEqual([
      'P5 is smaller than 1 square metre.',
      'These parcels are overlapping.'
    ])
    expect(textOf($, 'li')).toEqual(['P3 and P7', 'P12 and P31'])
    expect(main($).find('hr')).toHaveLength(0)
  })

  test('2: problems under different H2s are in sections divided by a line', () => {
    const $ = render([
      { code: 'GPKG_MISSING_LAYER', details: {} },
      { code: 'GPKG_BASELINE_SRS_ID', details: { layer: 'habitats' } },
      { code: 'GPKG_BASELINE_MISSING_COLUMN', details: {} }
    ])

    expect(textOf($, 'h2')).toEqual(['Geopackage layers', 'Template'])
    expect(main($).find('hr.govuk-section-break--visible')).toHaveLength(1)
    expect(textOf($, '.app-dropout-section:first-of-type p')).toEqual([
      'A required feature layer is missing from your Geopackage file.',
      'The layer Habitat parcels uses the wrong map projection.'
    ])
  })

  test('has a Back link to the upload page above the H1, and nothing the design does not', () => {
    const $ = render([{ code: 'NO_REDLINE' }])

    expect($('.govuk-back-link').attr('href')).toBe(UPLOAD_HREF)
    expect($('.govuk-back-link').text().trim()).toBe('Back')
    expect($('.govuk-error-summary')).toHaveLength(0)
    expect($('.govuk-button')).toHaveLength(0)
  })

  test('with nowhere to upload to, says the intro without a link and goes back to the start', () => {
    const $ = render([{ code: 'NO_REDLINE' }], null)

    expect(textOf($, 'p').at(0)).toBe(
      'You will need to fix the error below and upload a new file to proceed.'
    )
    expect(main($).find('p a')).toHaveLength(0)
    expect($('.govuk-back-link').attr('href')).toBe('/')
  })

  test('shows the page for no problems after a refresh', () => {
    const $ = render([])

    expect(textOf($, 'h1')).toEqual([dropoutCopy.page.noErrorsHeading])
  })
})
