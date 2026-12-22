/** A UUIDv7: a random UUID that starts with the time, so ids sort by when they were created. */
export function uuidv7(now = Date.now()): string {
  const time = now.toString(16).padStart(12, '0')
  const random = crypto.randomUUID().slice(15) // Everything after the version digit.
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random}`
}
