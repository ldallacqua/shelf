/** Saving a setting of the account's, and saying how it went: shared by its settings pages. */

/** Said after an action, in the section it belongs to. */
export type Said = { tone: 'done' | 'trouble'; text: string }

export const post = async (path: string, body: unknown, method = 'POST') => {
  const response = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  })
  const json = (await response.json().catch(() => undefined)) as
    { code?: string; error?: { code?: string } } | undefined
  return { response, code: json?.error?.code ?? json?.code, json }
}

export function Message({ said }: { said?: Said }) {
  if (!said) return null
  return (
    <p
      role={said.tone === 'trouble' ? 'alert' : 'status'}
      className={
        said.tone === 'trouble'
          ? 'rounded-control border border-line-strong px-4 py-3'
          : 'text-sm text-muted'
      }
    >
      {said.text}
    </p>
  )
}
