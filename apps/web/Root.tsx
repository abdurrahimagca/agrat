import { Outlet } from '@tanstack/react-router'
import { Button } from './components/Button'
import { Alert } from './components/FormScreen'
import { useSession } from './session'
import { strings } from './strings'

/** Waits until it's known whether someone is signed in. */
export function Root() {
  const { data, isPending, isFetching, refetch } = useSession()
  // Losing the connection later keeps the last answer.
  if (data !== undefined) return <Outlet />
  if (isPending) return null
  return <main>
    <div className="offline">
      <Alert>{strings.errors.offline}</Alert>
      <Button main disabled={isFetching} onClick={() => refetch()}>{strings.tryAgain}</Button>
    </div>
  </main>
}
