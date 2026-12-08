'use client'

// React Imports
import type { ComponentProps, KeyboardEvent, PointerEvent } from 'react'
import { createContext, useContext, useRef, useState, useSyncExternalStore } from 'react'

// Component Imports
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

// Util Imports
import { cn } from '@/lib/utils'
import { CheckIcon } from 'lucide-react'

type ColorFormat = 'hex' | 'rgb' | 'hsl' | 'hsb' | 'oklch'

type HSVA = { h: number; s: number; v: number; a: number }
type RGBA = { r: number; g: number; b: number; a: number }
type ColorPatch = Partial<HSVA>

const DefaultColor = '#3B82F6'
const ThumbSize = 16
const HueGradient = 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)'

const Checkerboard =
  'bg-[conic-gradient(#d4d4d8_25%,transparent_0_50%,#d4d4d8_0_75%,transparent_0)] bg-[length:8px_8px] dark:bg-[conic-gradient(#3f3f46_25%,transparent_0_50%,#3f3f46_0_75%,transparent_0)]'

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const roundTo = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits
const toHexByte = (value: number) => Math.round(value).toString(16).padStart(2, '0')

function hsvaToRgba({ h, s, v, a }: HSVA): RGBA {
  const saturation = s / 100
  const brightness = v / 100

  const channel = (n: number) => {
    const k = (n + h / 60) % 6

    return brightness - brightness * saturation * Math.max(0, Math.min(k, 4 - k, 1))
  }

  return { r: Math.round(channel(5) * 255), g: Math.round(channel(3) * 255), b: Math.round(channel(1) * 255), a }
}

function rgbaToHsva({ r, g, b, a }: RGBA, fallbackHue = 0): HSVA {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const delta = max - Math.min(rn, gn, bn)

  let h = fallbackHue

  if (delta !== 0) {
    if (max === rn) h = ((gn - bn) / delta + (gn < bn ? 6 : 0)) * 60
    else if (max === gn) h = ((bn - rn) / delta + 2) * 60
    else h = ((rn - gn) / delta + 4) * 60
  }

  return { h, s: max === 0 ? 0 : (delta / max) * 100, v: max * 100, a }
}

function hslToRgba(h: number, s: number, l: number, a: number): RGBA {
  const sat = s / 100
  const light = l / 100
  const amount = sat * Math.min(light, 1 - light)

  const channel = (n: number) => {
    const k = (n + h / 30) % 12

    return Math.round((light - amount * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255)
  }

  return { r: channel(0), g: channel(8), b: channel(4), a }
}

function rgbaToHsl(rgba: RGBA) {
  const { r, g, b, a } = rgba
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  const light = (max + min) / 2
  const delta = max - min
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * light - 1))

  return { h: Math.round(rgbaToHsva(rgba).h), s: Math.round(saturation * 100), l: Math.round(light * 100), a }
}

const toLinear = (value: number) => {
  const channel = value / 255

  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
}

const fromLinear = (value: number) => {
  const channel = value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055

  return clamp(Math.round(channel * 255), 0, 255)
}

function rgbaToOklch({ r, g, b }: RGBA) {
  const lr = toLinear(r)
  const lg = toLinear(g)
  const lb = toLinear(b)

  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)

  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bAxis = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const chroma = Math.hypot(a, bAxis)

  return {
    l: lightness,
    c: chroma,
    h: chroma < 0.0004 ? 0 : ((Math.atan2(bAxis, a) * 180) / Math.PI + 360) % 360
  }
}

function oklchToRgba(lightness: number, chroma: number, hue: number, alpha: number): RGBA {
  const a = chroma * Math.cos((hue * Math.PI) / 180)
  const b = chroma * Math.sin((hue * Math.PI) / 180)

  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3

  return {
    r: fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    a: alpha
  }
}

function hsvaToHex(color: HSVA) {
  const { r, g, b, a } = hsvaToRgba(color)
  const alpha = a < 1 ? toHexByte(a * 255) : ''

  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}${alpha}`.toUpperCase()
}

function formatColor(color: HSVA, format: ColorFormat) {
  const rgba = hsvaToRgba(color)
  const alpha = roundTo(color.a, 2)

  if (format === 'rgb') {
    return alpha < 1 ? `rgba(${rgba.r}, ${rgba.g}, ${rgba.b}, ${alpha})` : `rgb(${rgba.r}, ${rgba.g}, ${rgba.b})`
  }

  if (format === 'hsl') {
    const { h, s, l } = rgbaToHsl(rgba)

    return alpha < 1 ? `hsla(${h}, ${s}%, ${l}%, ${alpha})` : `hsl(${h}, ${s}%, ${l}%)`
  }

  if (format === 'hsb') {
    const h = Math.round(color.h)
    const s = Math.round(color.s)
    const b = Math.round(color.v)

    return alpha < 1 ? `hsba(${h}, ${s}%, ${b}%, ${alpha})` : `hsb(${h}, ${s}%, ${b}%)`
  }

  if (format === 'oklch') {
    const { l, c, h } = rgbaToOklch(rgba)
    const base = `${roundTo(l * 100, 1)}% ${roundTo(c, 3)} ${Math.round(h)}`

    return alpha < 1 ? `oklch(${base} / ${alpha})` : `oklch(${base})`
  }

  return hsvaToHex(color)
}

const parseAlpha = (raw?: string) => {
  if (raw === undefined) return undefined

  const value = raw.endsWith('%') ? Number.parseFloat(raw) / 100 : Number.parseFloat(raw)

  return Number.isNaN(value) ? undefined : clamp(value, 0, 1)
}

// Alpha stays undefined when the input carries none, so editing a color never resets the current opacity.
function parseColor(input: string, fallbackHue = 0): ColorPatch | null {
  const text = input.trim().toLowerCase()

  const hex = text.match(/^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/)

  if (hex) {
    const digits = hex[1].length <= 4 ? [...hex[1]].map(char => char + char).join('') : hex[1]
    const alpha = digits.length === 8 ? parseInt(digits.slice(6, 8), 16) / 255 : undefined

    const { h, s, v } = rgbaToHsva(
      {
        r: parseInt(digits.slice(0, 2), 16),
        g: parseInt(digits.slice(2, 4), 16),
        b: parseInt(digits.slice(4, 6), 16),
        a: 1
      },
      fallbackHue
    )

    return alpha === undefined ? { h, s, v } : { h, s, v, a: alpha }
  }

  const rgb = text.match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+([\d.]+%?))?\s*\)$/)

  if (rgb) {
    const alpha = parseAlpha(rgb[4])

    const { h, s, v } = rgbaToHsva(
      { r: clamp(+rgb[1], 0, 255), g: clamp(+rgb[2], 0, 255), b: clamp(+rgb[3], 0, 255), a: 1 },
      fallbackHue
    )

    return alpha === undefined ? { h, s, v } : { h, s, v, a: alpha }
  }

  const hsl = text.match(/^hsla?\(\s*(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%?[\s,]+([\d.]+)%?(?:[\s,/]+([\d.]+%?))?\s*\)$/)

  if (hsl) {
    const alpha = parseAlpha(hsl[4])

    const { h, s, v } = rgbaToHsva(
      hslToRgba(((+hsl[1] % 360) + 360) % 360, clamp(+hsl[2], 0, 100), clamp(+hsl[3], 0, 100), 1),
      fallbackHue
    )

    return alpha === undefined ? { h, s, v } : { h, s, v, a: alpha }
  }

  const hsb = text.match(/^hsba?\(\s*(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%?[\s,]+([\d.]+)%?(?:[\s,/]+([\d.]+%?))?\s*\)$/)

  if (hsb) {
    const alpha = parseAlpha(hsb[4])
    const h = ((+hsb[1] % 360) + 360) % 360
    const s = clamp(+hsb[2], 0, 100)
    const v = clamp(+hsb[3], 0, 100)

    return alpha === undefined ? { h, s, v } : { h, s, v, a: alpha }
  }

  const oklch = text.match(/^oklch\(\s*([\d.]+)(%?)[\s,]+([\d.]+)[\s,]+(-?[\d.]+)(?:deg)?(?:\s*\/\s*([\d.]+%?))?\s*\)$/)

  if (oklch) {
    const alpha = parseAlpha(oklch[5])
    const lightness = clamp(oklch[2] ? +oklch[1] / 100 : +oklch[1], 0, 1)

    const { h, s, v } = rgbaToHsva(
      oklchToRgba(lightness, clamp(+oklch[3], 0, 0.5), ((+oklch[4] % 360) + 360) % 360, 1),
      fallbackHue
    )

    return alpha === undefined ? { h, s, v } : { h, s, v, a: alpha }
  }

  return null
}

function toHsva(input: string, fallbackHue = 0): HSVA {
  const parsed = parseColor(input, fallbackHue) ?? parseColor(DefaultColor) ?? { h: 217, s: 76, v: 96 }

  return { h: parsed.h ?? 0, s: parsed.s ?? 0, v: parsed.v ?? 0, a: parsed.a ?? 1 }
}

type ColorPickerContextValue = {
  color: HSVA
  hex: string
  update: (patch: ColorPatch) => void
}

const ColorPickerContext = createContext<ColorPickerContextValue | null>(null)

function useColorPicker() {
  const context = useContext(ColorPickerContext)

  if (!context) {
    throw new Error('useColorPicker must be used within <ColorPicker />')
  }

  return context
}

function ColorPicker({
  value,
  defaultValue = DefaultColor,
  onValueChange,
  className,
  ...props
}: Omit<ComponentProps<'div'>, 'defaultValue' | 'onChange'> & {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
}) {
  // States
  const [color, setColor] = useState<HSVA>(() => toHsva(value ?? defaultValue))
  const [previousValue, setPreviousValue] = useState(value)

  // Keeps the internal HSV state (and its hue) when a controlled value round-trips through hex.
  if (value !== previousValue) {
    setPreviousValue(value)

    if (value !== undefined) {
      const next = toHsva(value, color.h)

      if (hsvaToHex(next) !== hsvaToHex(color)) setColor(next)
    }
  }

  const update = (patch: ColorPatch) => {
    const next = { ...color, ...patch }

    setColor(next)
    onValueChange?.(hsvaToHex(next))
  }

  return (
    <ColorPickerContext.Provider value={{ color, hex: hsvaToHex(color), update }}>
      <div data-slot='color-picker' className={cn('flex w-full flex-col gap-3', className)} {...props} />
    </ColorPickerContext.Provider>
  )
}

function ColorPickerArea({ className, ...props }: Omit<ComponentProps<'div'>, 'children'>) {
  // Refs
  const areaRef = useRef<HTMLDivElement>(null)

  // Hooks
  const { color, update } = useColorPicker()

  // Vars
  const { r, g, b } = hsvaToRgba({ ...color, a: 1 })

  const moveThumb = (event: PointerEvent<HTMLDivElement>) => {
    const rect = areaRef.current?.getBoundingClientRect()

    if (!rect) return

    update({
      s: clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100),
      v: clamp((1 - (event.clientY - rect.top) / rect.height) * 100, 0, 100)
    })
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 10 : 1

    const moves: Record<string, ColorPatch> = {
      ArrowLeft: { s: clamp(color.s - step, 0, 100) },
      ArrowRight: { s: clamp(color.s + step, 0, 100) },
      ArrowUp: { v: clamp(color.v + step, 0, 100) },
      ArrowDown: { v: clamp(color.v - step, 0, 100) }
    }

    if (moves[event.key]) {
      event.preventDefault()
      update(moves[event.key])
    }
  }

  return (
    <div
      ref={areaRef}
      data-slot='color-picker-area'
      role='slider'
      tabIndex={0}
      aria-label='Color saturation and brightness'
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(color.s)}
      aria-valuetext={`Saturation ${Math.round(color.s)}%, brightness ${Math.round(color.v)}%`}
      className={cn(
        'focus-visible:ring-ring/50 relative h-40 w-full cursor-crosshair touch-none rounded-md outline-none select-none focus-visible:ring-[3px]',
        className
      )}
      style={{
        backgroundImage: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${color.h} 100% 50%))`
      }}
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId)
        moveThumb(event)
      }}
      onPointerMove={event => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) moveThumb(event)
      }}
      onKeyDown={handleKeyDown}
      {...props}
    >
      <span
        className='pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md ring-1 ring-black/20'
        style={{ left: `${color.s}%`, top: `${100 - color.v}%`, backgroundColor: `rgb(${r} ${g} ${b})` }}
      />
    </div>
  )
}

function ColorSlider({
  label,
  value,
  max,
  step,
  valueText,
  track,
  thumbColor,
  className,
  onValueChange
}: {
  label: string
  value: number
  max: number
  step: number
  valueText: string
  track: string
  thumbColor: string
  className?: string
  onValueChange: (value: number) => void
}) {
  // Refs
  const sliderRef = useRef<HTMLDivElement>(null)

  const moveThumb = (event: PointerEvent<HTMLDivElement>) => {
    const rect = sliderRef.current?.getBoundingClientRect()

    if (!rect) return

    const fraction = clamp((event.clientX - rect.left - ThumbSize / 2) / (rect.width - ThumbSize), 0, 1)

    onValueChange(fraction * max)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = {
      ArrowRight: value + step,
      ArrowUp: value + step,
      ArrowLeft: value - step,
      ArrowDown: value - step,
      PageUp: value + step * 10,
      PageDown: value - step * 10,
      Home: 0,
      End: max
    }

    if (event.key in moves) {
      event.preventDefault()
      onValueChange(clamp(moves[event.key], 0, max))
    }
  }

  return (
    <div
      ref={sliderRef}
      role='slider'
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={roundTo(value, 2)}
      aria-valuetext={valueText}
      className={cn(
        'focus-visible:ring-ring/50 relative h-4 w-full cursor-pointer touch-none rounded-full outline-none select-none focus-visible:ring-[3px]',
        className
      )}
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId)
        moveThumb(event)
      }}
      onPointerMove={event => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) moveThumb(event)
      }}
      onKeyDown={handleKeyDown}
    >
      <div className='absolute inset-x-0 top-1/2 h-3 -translate-y-1/2 overflow-hidden rounded-full border'>
        <div className='absolute inset-0' style={{ background: track }} />
      </div>
      <span
        className='pointer-events-none absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md ring-1 ring-black/20'
        style={{
          left: `calc(${ThumbSize / 2}px + (100% - ${ThumbSize}px) * ${value / max})`,
          backgroundColor: thumbColor
        }}
      />
    </div>
  )
}

function ColorPickerHue({ className }: { className?: string }) {
  // Hooks
  const { color, update } = useColorPicker()

  return (
    <ColorSlider
      label='Hue'
      value={color.h}
      max={360}
      step={1}
      valueText={`${Math.round(color.h)} degrees`}
      track={HueGradient}
      thumbColor={`hsl(${color.h} 100% 50%)`}
      className={className}
      onValueChange={h => update({ h: Math.round(h) })}
    />
  )
}

function ColorPickerSwatch({ className, ...props }: Omit<ComponentProps<'div'>, 'children' | 'style'>) {
  // Hooks
  const { color, hex } = useColorPicker()

  // Vars
  const { r, g, b, a } = hsvaToRgba(color)

  return (
    <div
      data-slot='color-picker-swatch'
      role='img'
      aria-label={`Selected color ${hex}`}
      className={cn('relative size-9 shrink-0 overflow-hidden rounded-md border', className)}
      {...props}
    >
      <span className={cn('absolute inset-0', Checkerboard)} />
      <span className='absolute inset-0' style={{ backgroundColor: `rgb(${r} ${g} ${b} / ${a})` }} />
    </div>
  )
}

function ColorPickerSwatches({
  colors,
  columns = 6,
  className,
  ...props
}: Omit<ComponentProps<'div'>, 'children'> & {
  colors: { value: string; label?: string }[]
  columns?: number
}) {
  // Hooks
  const { color, update } = useColorPicker()

  // Vars
  const current = hsvaToHex({ ...color, a: 1 })

  return (
    <div
      data-slot='color-picker-swatches'
      role='group'
      aria-label='Color swatches'
      className={cn('grid gap-2', className)}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      {...props}
    >
      {colors.map(({ value, label }) => {
        const selected = hsvaToHex(toHsva(value)) === current
        const { r, g, b } = hsvaToRgba(toHsva(value))

        return (
          <Button
            key={value}
            type='button'
            variant='outline'
            size='icon'
            aria-pressed={selected}
            aria-label={label ?? value}
            className='aspect-square size-auto w-full p-0 transition-transform hover:scale-105'
            style={{ backgroundColor: value }}
            onClick={() => {
              const { h, s, v } = toHsva(value, color.h)

              update({ h, s, v })
            }}
          >
            {selected && (
              <CheckIcon className={cn('size-4', r * 0.299 + g * 0.587 + b * 0.114 > 150 ? 'text-black' : 'text-white')} />
            )}
          </Button>
        )
      })}
    </div>
  )
}

function ColorPickerInput({
  format = 'hex',
  className,
  ...props
}: Omit<ComponentProps<'input'>, 'value' | 'defaultValue' | 'onChange'> & { format?: ColorFormat }) {
  // States
  const [draft, setDraft] = useState<string | null>(null)

  // Hooks
  const { color, update } = useColorPicker()

  return (
    <Input
      data-slot='color-picker-input'
      aria-label={`Color value in ${format.toUpperCase()}`}
      spellCheck={false}
      autoComplete='off'
      className={cn('font-mono text-sm', className)}
      value={draft ?? formatColor(color, format)}
      onChange={event => {
        setDraft(event.target.value)

        const parsed = parseColor(event.target.value, color.h)

        if (parsed) update(parsed)
      }}
      onBlur={() => setDraft(null)}
      {...props}
    />
  )
}

type EyeDropperApi = { open: () => Promise<{ sRGBHex: string }> }
type EyeDropperConstructor = new () => EyeDropperApi

const getEyeDropper = () =>
  typeof window === 'undefined' ? undefined : (window as unknown as { EyeDropper?: EyeDropperConstructor }).EyeDropper

const subscribeNothing = () => () => {}

function useColorPickerEyeDropper() {
  // Hooks
  const { color, update } = useColorPicker()

  const supported = useSyncExternalStore(
    subscribeNothing,
    () => Boolean(getEyeDropper()),
    () => false
  )

  const pick = async () => {
    const EyeDropper = getEyeDropper()

    if (!EyeDropper) return

    try {
      const { sRGBHex } = await new EyeDropper().open()
      const parsed = parseColor(sRGBHex, color.h)

      if (parsed) update(parsed)
    } catch {
      // open() rejects when the user dismisses the eyedropper, which is not an error worth surfacing.
    }
  }

  return { supported, pick }
}

export {
  ColorSlider,
  ColorPicker,
  ColorPickerArea,
  ColorPickerHue,
  ColorPickerInput,
  ColorPickerSwatch,
  ColorPickerSwatches,
  formatColor,
  hsvaToHex,
  parseColor,
  hsvaToRgba,
  toHsva,
  useColorPicker,
  useColorPickerEyeDropper
}
export type { ColorFormat, HSVA }
