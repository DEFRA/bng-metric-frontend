import Boom from '@hapi/boom'

/**
 * The 404 for a page the service does not have. hapi's own not-found route
 * skips most of the request lifecycle: it parses no cookies and loads no
 * session. So the cookie banner (BMD-568) could not see the user's cookie
 * choice, and asked again, denied analytics consent and removed GA cookies,
 * on every such page. This route runs the full lifecycle, then gives the same
 * 404 page (catchAll). Other methods still get hapi's own 404.
 *
 * @openapi
 * /{path}:
 *   get:
 *     tags:
 *       - Pages
 *     summary: Any page the service does not have
 *     responses:
 *       404:
 *         description: Renders the page not found page
 */
export const notFound = {
  plugin: {
    name: 'not-found',
    register(server) {
      server.route({
        method: 'GET',
        path: '/{path*}',
        options: {
          // As hapi's own not-found route: no sign-in needed to be told a
          // page does not exist.
          auth: false
        },
        handler() {
          throw Boom.notFound()
        }
      })
    }
  }
}
