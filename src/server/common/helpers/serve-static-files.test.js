import { config } from '../../../config/config.js'
import { createServer } from '../../server.js'
import { statusCodes } from '../constants.js'

describe('#serveStaticFiles', () => {
  let server

  describe('When secure context is disabled', () => {
    beforeEach(async () => {
      server = await createServer()
      await server.initialize()
    })

    afterEach(async () => {
      await server.stop({ timeout: 0 })
    })

    test('Should serve favicon as expected', async () => {
      const { statusCode } = await server.inject({
        method: 'GET',
        url: '/favicon.ico'
      })

      expect(statusCode).toBe(statusCodes.noContent)
    })

    test('Should serve assets as expected', async () => {
      // Note npm run build is ran in the postinstall hook in package.json to make sure there is always a file
      // available for this test. Remove as you see fit
      const { statusCode } = await server.inject({
        method: 'GET',
        url: '/public/assets/images/govuk-crest.svg'
      })

      expect(statusCode).toBe(statusCodes.ok)
    })

    test('lets a browser keep an asset for a week by default', async () => {
      const { headers } = await server.inject({
        method: 'GET',
        url: '/public/assets/images/govuk-crest.svg'
      })

      expect(headers['cache-control']).toBe(
        'max-age=604800, must-revalidate, private'
      )
    })
  })

  // The dev scripts set STATIC_CACHE_TIMEOUT=0: development asset names carry
  // no content hash, so a cached stylesheet would outlive a change to it.
  describe('When the static cache timeout is 0', () => {
    const originalTimeout = config.get('staticCacheTimeout')

    beforeEach(async () => {
      config.set('staticCacheTimeout', 0)
      server = await createServer()
      await server.initialize()
    })

    afterEach(async () => {
      await server.stop({ timeout: 0 })
      config.set('staticCacheTimeout', originalTimeout)
    })

    test('makes the browser check an asset with the server on every load', async () => {
      const { statusCode, headers } = await server.inject({
        method: 'GET',
        url: '/public/assets/images/govuk-crest.svg'
      })

      expect(statusCode).toBe(statusCodes.ok)
      expect(headers['cache-control']).toBe('no-cache')
    })
  })
})
