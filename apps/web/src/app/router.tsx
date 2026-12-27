import { createRootRoute, createRoute, createRouter, Navigate, Outlet } from '@tanstack/react-router'
import { Recover } from '@/features/auth/Recover'
import { useSession } from '@/features/auth/session'
import { SignIn } from '@/features/auth/SignIn'
import { SignUp } from '@/features/auth/SignUp'
import { ChangePassword } from '@/features/settings/ChangePassword'
import { DeleteAccount } from '@/features/settings/DeleteAccount'
import { ReplaceKit } from '@/features/settings/ReplaceKit'
import { Settings } from '@/features/settings/Settings'
import { Root } from './Root'
import { Shell } from './Shell'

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

const shell = createRoute({ getParentRoute: () => signedIn, id: 'shell', component: Shell })

// Password, recovery kit and authenticator are steps inside one page. What they hold is
// secret, so it stays out of the URL and is gone after a refresh.
const routeTree = root.addChildren([
  signedOut.addChildren([
    createRoute({ getParentRoute: () => signedOut, path: 'sign-in', component: SignIn }),
    createRoute({ getParentRoute: () => signedOut, path: 'sign-up', component: SignUp }),
    createRoute({ getParentRoute: () => signedOut, path: 'recover', component: Recover }),
  ]),
  signedIn.addChildren([
    // Shell shows the open file itself, so its sidebar stays put between files.
    shell.addChildren([
      createRoute({ getParentRoute: () => shell, path: '/' }),
      createRoute({ getParentRoute: () => shell, path: 'files/$id' }),
      createRoute({ getParentRoute: () => shell, path: 'settings', component: Settings }),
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
