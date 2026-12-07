'use client'

// shadcn studio "Color Picker 1" (color-picker-01), adapted for the CRF toolbar:
// it opens from a swatch button in a popover, the colour is controlled by the
// caller, and the opacity slider is left out because annotation colours are
// stored without alpha.

// React Imports
import { useState } from 'react'
import type { KeyboardEvent } from 'react'

// Component Imports
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerHue,
  ColorPickerInput,
  ColorPickerSwatch,
  ColorPickerSwatches,
  formatColor,
  useColorPicker,
  useColorPickerEyeDropper
} from '@/components/ui/color-picker'
import type { ColorFormat } from '@/components/ui/color-picker'
import { PipetteIcon, CheckIcon, CopyIcon, PlusIcon } from 'lucide-react'

const formats: { value: ColorFormat; label: string }[] = [
  { value: 'hex', label: 'HEX' },
  { value: 'rgb', label: 'RGB' },
  { value: 'hsl', label: 'HSL' },
  { value: 'hsb', label: 'HSB' },
  { value: 'oklch', label: 'OKLCH' }
]

const defaultSaved = ['#F43F5E', '#F59E0B', '#10B981', '#0EA5E9', '#8B5CF6', '#EC4899', '#64748B', '#18181B']
const maxSaved = 8

const EyeDropperButton = () => {
  // Hooks
  const { supported, pick } = useColorPickerEyeDropper()

  return (
    <Button
      type='button'
      variant='outline'
      size='icon-sm'
      disabled={!supported}
      title={supported ? 'Pick a color from the screen' : 'Eyedropper is not supported in this browser'}
      onClick={pick}
    >
      <PipetteIcon />
      <span className='sr-only'>Pick a color from the screen</span>
    </Button>
  )
}

const CopyButton = ({ format }: { format: ColorFormat }) => {
  // States
  const [copied, setCopied] = useState(false)

  // Hooks
  const { color } = useColorPicker()

  const copy = async () => {
    await navigator.clipboard.writeText(formatColor(color, format))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <Button type='button' variant='outline' size='icon-sm' onClick={copy}>
      {copied ? <CheckIcon /> : <CopyIcon />}
      <span className='sr-only'>Copy color value</span>
    </Button>
  )
}

const SaveColorButton = ({ onSave }: { onSave: (hex: string) => void }) => {
  // Hooks
  const { hex } = useColorPicker()

  return (
    <Button type='button' variant='ghost' size='xs' onClick={() => onSave(hex.slice(0, 7))}>
      <PlusIcon />
      Save color
    </Button>
  )
}

const ColorPicker01 = ({
  label,
  text,
  value,
  onValueChange,
  initialSaved = defaultSaved,
  onKeyDown
}: {
  /** Accessible name of the trigger button, e.g. "Fill colour". */
  label: string
  /** Visible text shown in the trigger card next to the colour, e.g. "Fill". */
  text: string
  /** "#RRGGBB" */
  value: string
  onValueChange: (hex: string) => void
  initialSaved?: string[]
  /** Runs on the trigger and the popup, like the toolbar's Border style Select. */
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void
}) => {
  // States
  const [format, setFormat] = useState<ColorFormat>('hex')
  const [saved, setSaved] = useState(initialSaved)

  const save = (hex: string) => setSaved(previous => [hex, ...previous.filter(item => item !== hex)].slice(0, maxSaved))

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button type='button' variant='outline' aria-label={label} title={label} className='gap-2 pr-1 font-normal' />
        }
        onKeyDown={onKeyDown}
      >
        <span>{text}</span>
        <span className='size-5 rounded-sm border' style={{ backgroundColor: value }} />
      </PopoverTrigger>
      <PopoverContent align='start' className='w-80 p-4' onKeyDown={onKeyDown}>
        <ColorPicker value={value} onValueChange={hex => onValueChange(hex.slice(0, 7))} className='gap-4'>
          <ColorPickerArea className='h-36 rounded-lg' />

          <div className='flex items-center gap-3'>
            <EyeDropperButton />
            <div className='flex flex-1 flex-col gap-3'>
              <ColorPickerHue />
            </div>
          </div>

          <div className='flex flex-col gap-2.5'>
            <Tabs value={format} onValueChange={value => setFormat(value as ColorFormat)}>
              <TabsList className='w-full' aria-label='Color format'>
                {formats.map(item => (
                  <TabsTrigger key={item.value} value={item.value}>
                    {item.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <div className='flex items-center gap-2'>
              <ColorPickerSwatch className='size-8 rounded-md' />
              <ColorPickerInput format={format} />
              <CopyButton format={format} />
            </div>
          </div>

          <Separator />

          <div className='flex flex-col gap-2'>
            <div className='flex items-center justify-between'>
              <span className='text-muted-foreground text-xs font-medium'>Saved colors</span>
              <SaveColorButton onSave={save} />
            </div>
            <ColorPickerSwatches colors={saved.map(value => ({ value }))} columns={maxSaved} className='gap-1' />
          </div>
        </ColorPicker>
      </PopoverContent>
    </Popover>
  )
}

export default ColorPicker01
