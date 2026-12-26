import type { ComponentProps } from 'react'

import { cn } from '@/ui/cn'
import { Ledge } from '@/ui/ledge'
import { LogoMark } from '@/ui/logo'

/**
 * The mark standing on a lit shelf, 240 by 120: the picture the desktop app opens with. The welcome
 * page draws it with this; the splash and the installer show pictures of it (`pnpm desktop:art`),
 * so all three are one drawing. Its light fades out before the box's edges, and no text may sit in
 * it. Decoration: the name is always written beside it.
 */
function LitMark({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div aria-hidden="true" data-slot="lit-mark" className={cn('lit-mark', className)} {...props}>
      <Ledge itemsClassName="justify-center">
        <LogoMark className="h-16 text-text" />
      </Ledge>
    </div>
  )
}

export { LitMark }
