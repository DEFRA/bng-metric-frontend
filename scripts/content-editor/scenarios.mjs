// SPIKE: what the content editor shows each page with. A page's template
// needs data the service gets from the backend or the session; here it is
// made up, so a content designer can see each state of the page (signed in
// or out, with projects or none, with an error) without signing in.
//
// Each page id is a content file's name in
// src/server/common/page-content/pages. A page with no entry here is listed
// in the editor, but cannot be previewed.

const signedIn = {
  isAuthenticated: true,
  user: { email: 'sam.ecologist@example.com' },
  navigation: [{ text: 'Projects', href: '/manage-projects', current: false }]
}

export const scenarios = {
  home: {
    template: 'home/index.njk',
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
    states: {
      Question: { ...signedIn },
      'With an error': {
        ...signedIn,
        errors: [{ text: 'Enter a project name', href: '#project-name' }],
        errorMessage: { text: 'Enter a project name' }
      }
    }
  },
  about: {
    template: 'about/index.njk',
    states: { Page: {} }
  }
}
