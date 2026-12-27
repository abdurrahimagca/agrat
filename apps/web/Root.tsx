import { Outlet } from '@tanstack/react-router'
import { useSession } from './session'

/** Waits until it's known whether someone is signed in. */
export function Root() {
  const { data, isPending, isFetching, refetch } = useSession()
  // Losing the connection later keeps the last answer.
  if (data !== undefined) return <Outlet />
  if (isPending) return null
  return <main>
    <div className="offline" role="alert">Can't reach the server
      <button className="primary" disabled={isFetching} onClick={() => refetch()}>Try again</button>
    </div>
  </main>
}
