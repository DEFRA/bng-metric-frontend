import Joi from 'joi'

import { requireBngCompleterRole } from './auth/verify-role.js'
import { columnChoicePayload } from './table-columns.js'

/**
 * A project page's route. A page whose tables let the user choose their
 * columns (BMD-1253) also gives a columnsController, which its filter panels
 * post to at the page's own path.
 */
function createProjectGetPlugin({
  name,
  path,
  getController,
  columnsController
}) {
  const routePath = `/projects/{id}/${path}`
  const access = { auth: 'session', pre: [requireBngCompleterRole] }
  const params = Joi.object({
    id: Joi.string().guid({ version: 'uuidv4' }).required()
  })

  return {
    plugin: {
      name,
      register(server) {
        server.route({
          method: 'GET',
          path: routePath,
          ...getController,
          options: {
            ...getController.options,
            ...access,
            validate: { params }
          }
        })

        if (columnsController) {
          server.route({
            method: 'POST',
            path: routePath,
            ...columnsController,
            options: {
              ...access,
              validate: { params, payload: columnChoicePayload }
            }
          })
        }
      }
    }
  }
}

export { createProjectGetPlugin }
