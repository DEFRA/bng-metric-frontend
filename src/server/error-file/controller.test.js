import { vi, describe, test, beforeAll, afterAll, expect } from 'vitest'
import { load } from 'cheerio'

import { createServer } from '../server.js'
import { statusCodes } from '../common/constants.js'
import { dropoutPage, invalidFileController, newTabText } from './controller.js'
import { dropoutCopy, errorCopy } from './dropout-copy.js'

const authedAuth = {
  strategy: 'session',
  credentials: {
    sub: 'test-user-123',
    email: 'test@example.com',
    roles: ['aaa-bbb:bng completer:3']
  }
}

const UPLOAD_HREF = '/projects/p-1/upload-baseline'
const { page } = dropoutCopy

describe('#invalidFileController', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('serves the page at /error-file', async () => {
    const { statusCode } = await server.inject({
      method: 'GET',
      url: '/error-file',
      auth: authedAuth
    })

    expect(statusCode).toBe(statusCodes.ok)
  })

  test('says there was a problem when the page has no problems to show, as after a refresh', async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: '/error-file',
      auth: authedAuth
    })

    expect(result).toMatch(
      /<title>\s*There is a problem with your file - Biodiversity Net Gain\s*<\/title>/
    )
    // The copy is escaped as any text is, so read it as the user does.
    expect(load(result)('main').text()).toContain("couldn't accept your file")
  })

  test('redirects unauthenticated requests', async () => {
    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: '/error-file'
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/auth/forbidden')
  })
})

describe('invalidFileController.handler', () => {
  const makeRequest = (sessionData) => {
    const store = { ...sessionData }
    return {
      yar: {
        get: vi.fn((key) => store[key] ?? null),
        set: vi.fn(),
        clear: vi.fn((key) => {
          delete store[key]
        })
      }
    }
  }
  const makeH = () => ({ view: vi.fn().mockReturnThis() })

  test('shows the baseline problems, going back to its upload page, and clears them', async () => {
    const request = makeRequest({
      baselineValidationErrors: [{ code: 'NO_REDLINE', message: 'x' }],
      baselineValidationErrorsProjectId: 'proj-456'
    })
    const h = makeH()

    await invalidFileController.handler(request, h)

    const [name, view] = h.view.mock.calls[0]
    expect(name).toBe('error-file/index')
    expect(view.pageTitle).toBe(page.title)
    expect(view.backHref).toBe('/projects/proj-456/upload-baseline-file')
    expect(view.dropout.sections[0].heading).toBe('Red line boundary')
    expect(request.yar.clear).toHaveBeenCalledWith('baselineValidationErrors')
    expect(request.yar.clear).toHaveBeenCalledWith(
      'baselineValidationErrorsProjectId'
    )
  })

  test('goes back to the post-intervention upload page for a post-intervention file', async () => {
    const request = makeRequest({
      validationUploadType: 'postIntervention',
      postInterventionValidationErrors: [{ code: 'NO_REDLINE', message: 'x' }],
      postInterventionValidationErrorsProjectId: 'proj-100'
    })
    const h = makeH()

    await invalidFileController.handler(request, h)

    const view = h.view.mock.calls[0][1]
    expect(view.backHref).toBe(
      '/projects/proj-100/upload-post-intervention-file'
    )
    expect(view.dropout.intro.link.href).toBe(view.backHref)
  })

  test('shows no problems, and goes back to the start, when the session has none', async () => {
    const h = makeH()

    await invalidFileController.handler(makeRequest({}), h)

    expect(h.view).toHaveBeenCalledWith(
      'error-file/index',
      expect.objectContaining({
        dropout: null,
        backHref: '/',
        pageTitle: page.noErrorsHeading
      })
    )
  })
})

const sample = (code, refs, extra = {}) => ({
  code,
  details: {
    count: refs.length,
    sample: refs.map((ref) => ({ feature_ref: ref, ...extra })),
    ...extra.details
  }
})

const problems = (view) => view.sections.flatMap((section) => section.problems)
const words = (parts) =>
  `${parts.before}${parts.link?.text ?? ''}${parts.after ?? ''}`

describe('newTabText', () => {
  test('says a new tab inside a link text’s own brackets, after a dash', () => {
    expect(newTabText('metric tool (spreadsheet)')).toBe(
      'metric tool (spreadsheet - opens in new tab)'
    )
  })

  test('says a new tab in brackets of its own after any other link text', () => {
    expect(newTabText('metric tool')).toBe('metric tool (opens in new tab)')
  })
})

describe('dropoutPage', () => {
  test('words a problem about one habitat with its name, and lists none', () => {
    const view = dropoutPage(
      [sample('AREA_PARCELS_TOO_SMALL', ['P5'])],
      UPLOAD_HREF
    )

    expect(problems(view)).toEqual([
      {
        text: { before: 'P5 is smaller than 1 square metre.' },
        items: [],
        more: null
      }
    ])
    expect(words(view.intro)).toBe(
      'You will need to fix the error below and upload a new file to proceed.'
    )
  })

  test('words a problem about several with the words for several, and lists each', () => {
    const view = dropoutPage(
      [sample('HEDGEROWS_OUTSIDE_REDLINE', ['H1', 'H2'])],
      UPLOAD_HREF
    )

    expect(problems(view)).toEqual([
      {
        text: { before: 'These hedgerows are outside the red line boundary.' },
        items: ['H1', 'H2'],
        more: null
      }
    ])
    // One problem, however many habitats it names.
    expect(view.intro.before).toContain('the error below')
  })

  // BMD-1109: a watercourse may lie outside the red line, by a distance set
  // by its type, so the words say it is too far outside for its type.
  test.each([
    [
      ['R001'],
      'R001 extends further beyond the red line boundary than is allowed for this watercourse type.',
      []
    ],
    [
      ['R001', 'R002'],
      'These watercourses extend further beyond the red line boundary than is allowed for their watercourse type.',
      ['R001', 'R002']
    ]
  ])(
    'words watercourses %j as too far outside the red line for their type',
    (refs, before, items) => {
      const view = dropoutPage(
        [sample('WATERCOURSES_OUTSIDE_REDLINE', refs)],
        UPLOAD_HREF
      )

      expect(problems(view)).toEqual([{ text: { before }, items, more: null }])
    }
  )

  test('tells apart habitats in different layers that share a fid', () => {
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'BASELINE_HABITATS_INCOMPLETE',
            details: {
              count: 2,
              sample: [
                { fid: 3, layer: 'habitats' },
                { fid: 3, layer: 'hedgerows' }
              ]
            }
          },
          // The same habitat reported again, at another stage.
          {
            code: 'BASELINE_HABITATS_INCOMPLETE',
            details: { count: 1, sample: [{ fid: 3, layer: 'habitats' }] }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem.text.before).toBe(
      'These baseline habitats cannot be processed by the service due to missing or incompatible values.'
    )
    expect(problem.items).toEqual([
      'fid 3 (Habitat parcels)',
      'fid 3 (Hedgerows)'
    ])
  })

  test('tells apart habitats in one layer that share a ref', () => {
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'AREA_PARCELS_TOO_SMALL',
            details: {
              count: 2,
              sample: [
                { feature_ref: 'H1', fid: 3, layer: 'habitats' },
                { feature_ref: 'H1', fid: 7, layer: 'habitats' }
              ]
            }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem.text.before).toBe(
      'These parcels are smaller than 1 square metre.'
    )
    expect(problem.items).toEqual(['H1 (fid 3)', 'H1 (fid 7)'])
  })

  test('counts habitats it has nothing to name by, rather than merging them', () => {
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'AREA_PARCELS_INVALID_GEOMETRY',
            details: { count: 2, sample: [{}, {}] }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem.text.before).toBe(
      'These parcels are not valid shapes. For example, their outlines cross themselves.'
    )
    expect(problem.items).toEqual([])
  })

  test('says how many more a problem names than the backend sends', () => {
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'AREA_PARCELS_TOO_SMALL',
            details: { count: 12, sample: [{ feature_ref: 'P1' }] }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem.items).toEqual(['P1'])
    expect(problem.more).toBe('… and 11 more')
  })

  test('tells apart habitats of the same ref and fid at the two stages of a BNG Service template upload, and adds the counts of both', () => {
    const atStage = (stage, count) => ({
      code: 'AREA_PARCELS_TOO_SMALL',
      stage,
      details: { count, sample: [{ feature_ref: 'H1', fid: 1 }] }
    })
    const [problem] = problems(
      dropoutPage(
        [atStage('baseline', 60), atStage('post-intervention', 70)],
        UPLOAD_HREF
      )
    )

    expect(problem.items).toEqual(['H1 (baseline)', 'H1 (post-intervention)'])
    expect(problem.more).toBe('… and 128 more')
  })

  test('names one overlapping pair in its sentence, as a pair of parcels', () => {
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'PARCEL_OVERLAPS',
            details: {
              count: 1,
              sample: [
                {
                  feature_ref_a: 'H003',
                  fid_a: 3,
                  feature_ref_b: 'H007',
                  fid_b: 7
                }
              ]
            }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem.text.before).toBe('Parcels H003 and H007 are overlapping.')
    expect(problem.items).toEqual([])
  })

  test('keeps two overlapping pairs whose parcels share refs, told apart by their fids', () => {
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'PARCEL_OVERLAPS',
            details: {
              count: 2,
              sample: [
                { feature_ref_a: 'A', fid_a: 1, feature_ref_b: 'B', fid_b: 2 },
                { feature_ref_a: 'A', fid_a: 3, feature_ref_b: 'B', fid_b: 4 }
              ]
            }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem.items).toEqual([
      'A and B (fids 1 and 2)',
      'A and B (fids 3 and 4)'
    ])
    expect(problem.more).toBeNull()
  })

  test.each([
    ['first', { fid_a: 3, fid_b: 2 }, 'A and B (fids 3 and 2)'],
    ['second', { fid_a: 1, fid_b: 4 }, 'A and B (fids 1 and 4)']
  ])(
    'keeps two overlapping pairs whose %s parcels alone differ by fid',
    (_, other, otherName) => {
      const pair = (fids) => ({
        feature_ref_a: 'A',
        feature_ref_b: 'B',
        ...fids
      })
      const [problem] = problems(
        dropoutPage(
          [
            {
              code: 'PARCEL_OVERLAPS',
              details: {
                count: 2,
                sample: [pair({ fid_a: 1, fid_b: 2 }), pair(other)]
              }
            }
          ],
          UPLOAD_HREF
        )
      )

      expect(problem.items).toEqual(['A and B (fids 1 and 2)', otherName])
    }
  )

  test('names the feature limit the backend applied', () => {
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'GPKG_TOO_MANY_FEATURES',
            details: { featureCount: 10001, maxFeatureCount: 10000 }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem.text.before).toMatch(
      /^Your file contains more than 10,000 features\. /
    )
  })

  test.each([
    ['no limit', { featureCount: 30000 }],
    ['a null limit', { featureCount: 30000, maxFeatureCount: null }],
    ['no details', null]
  ])(
    'says the file has a problem, with no gap in the sentence, for %s',
    (_, details) => {
      const [problem] = problems(
        dropoutPage([{ code: 'GPKG_TOO_MANY_FEATURES', details }], UPLOAD_HREF)
      )

      expect(problem.text).toEqual({
        before: 'Check the habitats in your file and ',
        link: { text: 'upload a new file', href: UPLOAD_HREF },
        after: '.'
      })
    }
  )

  test.each([
    [
      'habitats',
      'AREA_PARCELS_TOO_SMALL',
      (fid) => ({ feature_ref: 'H1', fid }),
      ['H1 (fid 1)', 'H1 (fid 2)']
    ],
    [
      'overlapping pairs',
      'PARCEL_OVERLAPS',
      (fid) => ({
        feature_ref_a: 'A',
        fid_a: fid,
        feature_ref_b: 'B',
        fid_b: fid + 10
      }),
      ['A and B (fids 1 and 11)', 'A and B (fids 2 and 12)']
    ]
  ])(
    'keeps %s of the same name in separate reports apart by their fids',
    (_, code, sampleOf, items) => {
      const report = (fid) => ({
        code,
        details: { count: 1, sample: [sampleOf(fid)] }
      })
      const [problem] = problems(
        dropoutPage([report(1), report(2)], UPLOAD_HREF)
      )

      expect(problem.items).toEqual(items)
    }
  )

  test('adds what separate reports about different habitats cannot name', () => {
    const report = (ref) => ({
      code: 'AREA_PARCELS_TOO_SMALL',
      details: { count: 2, sample: [{ feature_ref: ref }, {}] }
    })
    const [problem] = problems(
      dropoutPage([report('P1'), report('P2')], UPLOAD_HREF)
    )

    expect(problem.items).toEqual(['P1', 'P2'])
    expect(problem.more).toBe('… and 2 more')
  })

  test('keeps two samples of one error apart when nothing tells them apart, as when the backend names neither layer', () => {
    const sameAgain = { feature_ref: 'H1', fid: '1', idx: 0 }
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE',
            details: { count: 2, sample: [sameAgain, { ...sameAgain }] }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem.items).toEqual(['H1 (fid 1)', 'H1 (fid 1)'])
    expect(problem.more).toBeNull()
  })

  test.each([
    ['HABITAT_REF_MISSING', 'These habitats have no habitat reference.'],
    [
      'HABITAT_REF_INVALID_CHARACTERS',
      'These habitat references contain characters that are not allowed.'
    ]
  ])(
    'words %s about several habitats for several, and lists them',
    (code, before) => {
      const [problem] = problems(
        dropoutPage(
          [{ code, details: { count: 2, sample: [{ fid: 1 }, { fid: 4 }] } }],
          UPLOAD_HREF
        )
      )

      expect(problem.text).toEqual({ before })
      expect(problem.items).toEqual(['fid 1', 'fid 4'])
    }
  )

  test.each([
    [
      1,
      'This retained or enhanced habitat does not have a baseline habitat type.'
    ],
    [
      3,
      'These retained or enhanced habitats do not have a baseline habitat type.'
    ]
  ])(
    'words a problem the backend counts in rows, %i of them, by how many, listing none',
    (rowCount, before) => {
      const [problem] = problems(
        dropoutPage(
          [{ code: 'BASELINE_TYPE_MISSING', details: { rowCount } }],
          UPLOAD_HREF
        )
      )

      expect(problem).toEqual({ text: { before }, items: [], more: null })
    }
  )

  test('BMD-847 names the one habitat with no valid intervention type in its sentence', () => {
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'INTERVENTION_TYPE_INVALID',
            details: {
              count: 1,
              sample: [{ layer: 'habitats', feature_ref: 'H2' }]
            }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem).toEqual({
      text: { before: 'H2 does not have a valid intervention type.' },
      items: [],
      more: null
    })
  })

  test('BMD-847 lists every habitat with no valid intervention type, across layers', () => {
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'INTERVENTION_TYPE_INVALID',
            details: {
              count: 4,
              sample: [
                { layer: 'habitats', feature_ref: 'H2' },
                { layer: 'hedgerows', feature_ref: 'HG1' },
                { layer: 'watercourses', feature_ref: 'R3' },
                { layer: 'trees', feature_ref: 'T1' }
              ]
            }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem.text.before).toBe(
      'These habitats do not have a valid intervention type.'
    )
    expect(problem.items).toEqual(['H2', 'HG1', 'R3', 'T1'])
  })

  test.each([
    [3, 5],
    [5, 3]
  ])(
    'counts the most it leaves out when the same habitat is reported again with %i, then %i, in all',
    (first, second) => {
      const reported = (count) => ({
        code: 'AREA_PARCELS_TOO_SMALL',
        details: { count, sample: [{ feature_ref: 'P1' }] }
      })
      const [problem] = problems(
        dropoutPage([reported(first), reported(second)], UPLOAD_HREF)
      )

      expect(problem.items).toEqual(['P1'])
      expect(problem.more).toBe('… and 4 more')
    }
  )

  test.each([
    [1, 2],
    [2, 1]
  ])(
    'counts the most it cannot name when the same habitat is reported again with %i, then %i, it cannot name',
    (first, second) => {
      const reported = (unnamed) => ({
        code: 'AREA_PARCELS_TOO_SMALL',
        details: {
          count: 1 + unnamed,
          sample: [{ feature_ref: 'P1' }, ...Array(unnamed).fill({})]
        }
      })
      const [problem] = problems(
        dropoutPage([reported(first), reported(second)], UPLOAD_HREF)
      )

      expect(problem.items).toEqual(['P1'])
      expect(problem.more).toBe('… and 2 more')
    }
  )

  test('counts the ones it leaves out once when one code is reported at each stage', () => {
    const atStage = {
      code: 'AREA_PARCELS_TOO_SMALL',
      details: {
        count: 3,
        sample: [{ feature_ref: 'P1' }, { feature_ref: 'P2' }]
      }
    }
    const [problem] = problems(dropoutPage([atStage, atStage], UPLOAD_HREF))

    expect(problem.items).toEqual(['P1', 'P2'])
    expect(problem.more).toBe('… and 1 more')
  })

  test('adds the ones it leaves out when each error names other habitats', () => {
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'AREA_PARCELS_TOO_SMALL',
            details: { count: 3, sample: [{ feature_ref: 'P1' }] }
          },
          {
            code: 'AREA_PARCELS_TOO_SMALL',
            details: { count: 3, sample: [{ feature_ref: 'P2' }] }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem.items).toEqual(['P1', 'P2'])
    expect(problem.more).toBe('… and 4 more')
  })

  test('names two overlapping parcels as a pair', () => {
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'PARCEL_OVERLAPS',
            details: {
              count: 2,
              sample: [
                { feature_ref_a: 'P3', feature_ref_b: 'P7' },
                { fid_a: 12, feature_ref_b: 'P31' }
              ]
            }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem.text.before).toBe('These parcels are overlapping.')
    expect(problem.items).toEqual(['P3 and P7', 'fid 12 and P31'])
  })

  test.each([
    [{ feature_ref: 'P1' }, 'P1'],
    [{ ref: 'H-9' }, 'H-9'],
    [{ refs: ['H1', 'H2'] }, 'H1, H2'],
    [{ fid: 4 }, 'fid 4'],
    [{ idx: 3 }, 'feature #3']
  ])('names a habitat by the first thing the backend gives (%o)', (s, name) => {
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'STAGED_PARENT_LINK_MISSING',
            details: { count: 1, sample: [s] }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem.text.before).toBe(
      `${name} is not correctly linked to a baseline habitat.`
    )
  })

  test('counts overlapping pairs it has nothing to name by, rather than merging them', () => {
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'PARCEL_OVERLAPS',
            details: {
              count: 3,
              sample: [{}, {}, { feature_ref_a: 'P3', feature_ref_b: 'P7' }]
            }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem).toMatchObject({
      text: { before: 'These parcels are overlapping.' },
      items: ['P3 and P7'],
      more: '… and 2 more'
    })
  })

  test('words a habitat it has nothing to name by for several, naming none', () => {
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'STAGED_PARENT_LINK_MISSING',
            details: { count: 1, sample: [{}] }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem.text.before).toBe(
      'These habitats are not correctly linked to a baseline habitat.'
    )
    expect(problem.items).toEqual([])
  })

  test('names a tree by its Habitat Ref, and counts one it cannot name', () => {
    const view = dropoutPage(
      [
        {
          code: 'TREES_OUTSIDE_REDLINE',
          details: { count: 2, sample: [{ feature_ref: 'T1' }, {}] }
        }
      ],
      UPLOAD_HREF
    )

    expect(problems(view)[0]).toMatchObject({
      items: ['T1'],
      more: '… and 1 more'
    })
  })

  test('names a layer problem by its layer, and lists each layer the backend reports it for', () => {
    const one = dropoutPage(
      [{ code: 'GPKG_BASELINE_SRS_ID', details: { layer: 'habitats' } }],
      UPLOAD_HREF
    )
    const several = dropoutPage(
      [
        { code: 'GPKG_BASELINE_SRS_ID', details: { layer: 'habitats' } },
        { code: 'GPKG_BASELINE_SRS_ID', details: { layer: 'hedgerows' } }
      ],
      UPLOAD_HREF
    )

    expect(problems(one)[0].text.before).toBe(
      'The layer Habitat parcels uses the wrong map projection.'
    )
    expect(problems(several)).toEqual([
      {
        text: { before: 'These layers use the wrong map projection.' },
        items: ['Habitat parcels', 'Hedgerows'],
        more: null
      }
    ])
  })

  test('words a layer problem the backend names no layer for, naming its layer', () => {
    const [problem] = problems(
      dropoutPage([{ code: 'GPKG_HABITATS_NO_GEOMETRY_COLUMN' }], UPLOAD_HREF)
    )

    expect(problem.text.before).toBe(
      'The layer Habitat parcels has a shape column that is missing, misnamed, duplicated or of the wrong type.'
    )
    expect(problem.items).toEqual([])
  })

  test('lists what a problem is about even when its words name none of it', () => {
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'TEXT_TOO_LONG',
            details: {
              count: 2,
              sample: [{ ref: 'H1', column: 'comment' }, { fid: 7 }]
            }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem.text.before).toBe(errorCopy('TEXT_TOO_LONG').body)
    expect(problem.items).toEqual(['H1', 'fid 7'])
  })

  test('shows a problem reported at each stage once, naming each habitat once', () => {
    const view = dropoutPage(
      [
        sample('BASELINE_HABITATS_INCOMPLETE', ['B1']),
        sample('BASELINE_HABITATS_INCOMPLETE', ['B1', 'B2'])
      ],
      UPLOAD_HREF
    )

    expect(problems(view)).toEqual([
      expect.objectContaining({ items: ['B1', 'B2'] })
    ])
  })

  test('words a problem about a sliver of land, which has no name, without a list', () => {
    const [problem] = problems(
      dropoutPage(
        [
          {
            code: 'SLIVERS_OUTSIDE_REDLINE',
            details: { count: 1, sample: [{ area_sqm: 2 }] }
          }
        ],
        UPLOAD_HREF
      )
    )

    expect(problem.text.before).toBe(errorCopy('SLIVERS_OUTSIDE_REDLINE').body)
    expect(problem.items).toEqual([])
  })

  test('names the parcel, not its slivers, when a parcel escapes the red line', () => {
    const view = dropoutPage(
      [
        sample('AREA_PARCELS_OUTSIDE_REDLINE', ['P1']),
        { code: 'SLIVERS_OUTSIDE_REDLINE', details: { count: 1, sample: [{}] } }
      ],
      UPLOAD_HREF
    )

    expect(problems(view).map((p) => p.text.before)).toEqual([
      'P1 is outside the red line boundary.'
    ])
  })

  test('groups problems under their subheadings, in the order found, and says each once', () => {
    const view = dropoutPage(
      [
        { code: 'GPKG_BASELINE_MISSING_COLUMN', details: {} },
        { code: 'GPKG_MISSING_LAYER', details: {} },
        { code: 'GPKG_BASELINE_COLUMN_NOT_NULL', details: {} }
      ],
      UPLOAD_HREF
    )

    expect(view.sections.map((s) => [s.heading, s.problems.length])).toEqual([
      ['Template', 1],
      ['Geopackage layers', 1]
    ])
    expect(words(view.intro)).toContain('the errors below')
  })

  test('shows only the eligibility problems when the file has one, with no intro', () => {
    const view = dropoutPage(
      [
        { code: 'NO_REDLINE' },
        sample('HABITAT_DISTINCTIVENESS_NOT_IN_SCOPE', ['P1', 'P2']),
        { code: 'REDLINE_OUTSIDE_ENGLAND' }
      ],
      UPLOAD_HREF
    )

    expect(view.sections.map((s) => s.heading)).toEqual(['Service eligibility'])
    expect(problems(view)).toHaveLength(2)
    expect(view.intro).toBeNull()
    const [distinctiveness] = problems(view)
    expect(distinctiveness.text.link).toEqual({
      text: 'metric tool (spreadsheet - opens in new tab)',
      href: dropoutCopy.links['metric-tool'],
      newTab: true
    })
    // The service's words name no habitat, but the page lists them.
    expect(distinctiveness.items).toEqual(['P1', 'P2'])
  })

  test('titles a fault in the service as the service’s, with no intro', () => {
    const view = dropoutPage([{ code: 'VALIDATION_BUSY' }], UPLOAD_HREF)

    expect(view.h1).toBe(errorCopy('VALIDATION_BUSY').title)
    expect(view.intro).toBeNull()
  })

  test('shows a code the copy does not have under no subheading, with the file problem’s words', () => {
    const view = dropoutPage([{ code: 'NOT_A_CODE' }], UPLOAD_HREF)

    expect(view.sections).toEqual([
      {
        heading: null,
        problems: [
          {
            text: {
              before: 'Check the habitats in your file and ',
              link: { text: 'upload a new file', href: UPLOAD_HREF },
              after: '.'
            },
            items: [],
            more: null
          }
        ]
      }
    ])
  })

  test('says a link back to upload as words when there is nowhere to upload to', () => {
    const view = dropoutPage([{ code: 'NO_REDLINE' }], null)

    expect(view.intro).toEqual({
      before:
        'You will need to fix the error below and upload a new file to proceed.'
    })
  })

  test('is null for no problems', () => {
    expect(dropoutPage([], UPLOAD_HREF)).toBeNull()
  })

  test.each(Object.keys(dropoutCopy.errors))(
    'words %s alone, and about several, with no {value} left unfilled',
    (code) => {
      for (const details of [
        {},
        { count: 1, sample: [{ feature_ref: 'R1' }] },
        { count: 3, sample: [{ feature_ref: 'R1' }, { feature_ref: 'R2' }] }
      ]) {
        const view = dropoutPage([{ code, details }], UPLOAD_HREF)
        for (const problem of problems(view)) {
          expect(words(problem.text)).not.toMatch(/[{}]/)
          expect(words(problem.text).trim()).not.toBe('')
        }
      }
    }
  )
})
