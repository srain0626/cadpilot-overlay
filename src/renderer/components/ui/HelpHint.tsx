import React from 'react'
import * as Tooltip from '@radix-ui/react-tooltip'

interface HelpHintProps {
  text: string
  side?: 'top' | 'bottom' | 'left' | 'right'
}

export function HelpHint({ text, side = 'top' }: HelpHintProps): React.ReactElement {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <span
          role="button"
          tabIndex={0}
          data-slot="help-hint"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-current/25 bg-current/[0.06] font-mono text-[10px] font-semibold leading-none opacity-65 hover:opacity-100 cursor-help select-none align-middle"
        >
          ?
        </span>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side={side}
          sideOffset={8}
          className="z-50 max-w-[248px] rounded-[10px] border border-oled-border bg-oled px-3 py-2 text-[11.5px] leading-relaxed text-oled-foreground shadow-xl whitespace-pre-line nr-popover-anim"
        >
          {text}
          <Tooltip.Arrow className="fill-oled" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
