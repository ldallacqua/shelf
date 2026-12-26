/**
 * An adult game's tab, on a device that hides those (spec 3.13), says there is no such game from
 * the start: the server titles the page for everyone, and `UnlessHidden` can only change that once
 * the page runs. The attribute is the preference script's, set before this. From a server component.
 */
export function HiddenTitleScript({ title }: { title: string }) {
  const said = JSON.stringify(`${title} · Save State`).replace(/</g, '\\u003c')
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `if(document.documentElement.dataset.adult==='hidden')document.title=${said}`,
      }}
    />
  )
}
