import { cookiesGetController, cookiesPostController } from './controller.js'
import { COOKIES_PAGE_PATH } from '../common/helpers/cookie-preferences.js'

// 'try' keeps the page public but runs the session scheme, so an expired
// session is refreshed, or cleared, before the shared header shows a
// signed-in user (as the about page, BMD-829).
const PUBLIC_PAGE_AUTH = { strategy: 'session', mode: 'try' }

/**
 * The Cookies page (BMD-1145): the cookies the service sets, and a form to
 * change the analytics cookie choice, which saves the same choice as the
 * cookie banner (BMD-568).
 *
 * @openapi
 * /cookies:
 *   get:
 *     tags:
 *       - Pages
 *     summary: Cookies page
 *     responses:
 *       200:
 *         description: Renders the cookies page
 *   post:
 *     tags:
 *       - Pages
 *     summary: Save the analytics cookie choice made on the cookies page
 *     responses:
 *       302:
 *         description: Returns to the cookies page, which confirms the choice
 *       400:
 *         description: Renders the cookies page with an error, as no choice was made
 */
export const cookies = {
  plugin: {
    name: 'cookies',
    register(server) {
      server.route([
        {
          method: 'GET',
          path: COOKIES_PAGE_PATH,
          ...cookiesGetController,
          options: { auth: PUBLIC_PAGE_AUTH }
        },
        {
          method: 'POST',
          path: COOKIES_PAGE_PATH,
          handler: cookiesPostController.handler,
          // The page re-renders on an error, so its header needs the session
          // as much as the GET's does.
          options: { ...cookiesPostController.options, auth: PUBLIC_PAGE_AUTH }
        }
      ])
    }
  }
}
