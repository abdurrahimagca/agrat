import { createRootRoute, createRoute, createRouter, Navigate, Outlet } from '@tanstack/react-router'
import { App } from './App'
import { Recover, SignIn, SignUp } from './Auth'
import { Root } from './Root'
import { useSession } from './session'
import { ChangePassword, DeleteAccount, ReplaceKit, Settings } from './settings'

const root = createRootRoute({ component: Root, notFoundComponent: () => <Navigate to="/" replace /> })

// Both groups follow the session, so signing in or out moves to the other one.
const signedOut = createRoute({
  getParentRoute: () => root,
  id: 'signed-out',
  component: () => useSession().data ? <Navigate to="/" replace /> : <Outlet />,
})
const signedIn = createRoute({
  getParentRoute: () => root,
  id: 'signed-in',
  component: () => useSession().data ? <Outlet /> : <Navigate to="/sign-in" replace />,
})

const app = createRoute({ getParentRoute: () => signedIn, id: 'app', component: App })

// Password, recovery kit and authenticator are steps inside one page. What they hold is
// secret, so it stays out of the URL and is gone after a refresh.
const routeTree = root.addChildren([
  signedOut.addChildren([
    createRoute({ getParentRoute: () => signedOut, path: 'sign-in', component: SignIn }),
    createRoute({ getParentRoute: () => signedOut, path: 'sign-up', component: SignUp }),
    createRoute({ getParentRoute: () => signedOut, path: 'recover', component: Recover }),
  ]),
  signedIn.addChildren([
    // App shows the open file itself, so its sidebar stays put between files.
    app.addChildren([
      createRoute({ getParentRoute: () => app, path: '/' }),
      createRoute({ getParentRoute: () => app, path: 'files/$id' }),
      createRoute({ getParentRoute: () => app, path: 'settings', component: Settings }),
    ]),
    createRoute({ getParentRoute: () => signedIn, path: 'settings/password', component: ChangePassword }),
    createRoute({ getParentRoute: () => signedIn, path: 'settings/recovery-kit', component: ReplaceKit }),
    createRoute({ getParentRoute: () => signedIn, path: 'settings/delete', component: DeleteAccount }),
  ]),
])

export const router = createRouter({ routeTree })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
