import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { LitMark } from './lit-mark'

describe('LitMark', () => {
  it('is decoration: assistive technology never meets it', () => {
    const { container } = render(<LitMark />)
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
  })

  it('stands the mark on a lit shelf', () => {
    const { container } = render(<LitMark />)
    expect(container.querySelector('.bay-items svg')).toBeInTheDocument()
    expect(container.querySelector('.bay-glow')).toBeInTheDocument()
  })
})
