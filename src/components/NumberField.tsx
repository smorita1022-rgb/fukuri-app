import { useId, useState } from 'react'
import { parseNumericInput } from '../lib/format'

type NumberFieldProps = {
  label: string
  unit: string
  value: number
  min: number
  max: number
  step: number
  sliderMax?: number
  integer?: boolean
  onChange: (value: number) => void
}

function clamp(value: number, min: number, max: number, integer: boolean): number {
  const bounded = Math.min(max, Math.max(min, value))
  return integer ? Math.round(bounded) : bounded
}

function formatValue(value: number, integer: boolean): string {
  return integer ? String(Math.round(value)) : String(value)
}

export function NumberField({
  label,
  unit,
  value,
  min,
  max,
  step,
  sliderMax,
  integer = false,
  onChange,
}: NumberFieldProps) {
  const id = useId()
  const [focused, setFocused] = useState(false)
  const [draft, setDraft] = useState(formatValue(value, integer))
  const rangeMax = sliderMax ?? max
  const display = focused ? draft : formatValue(value, integer)

  const commit = (next: number) => {
    onChange(clamp(next, min, max, integer))
  }

  return (
    <div className="field">
      <div className="field-head">
        <label htmlFor={id}>{label}</label>
        <span className="field-unit">{unit}</span>
      </div>
      <div className="field-controls">
        <button
          type="button"
          className="stepper"
          aria-label={`${label}を減らす`}
          onClick={() => commit(value - step)}
        >
          −
        </button>
        <input
          id={id}
          className="field-input"
          inputMode={integer ? 'numeric' : 'decimal'}
          value={display}
          onFocus={() => {
            setFocused(true)
            setDraft(formatValue(value, integer))
          }}
          onChange={(event) => {
            const raw = event.target.value
            setDraft(raw)
            const parsed = parseNumericInput(raw)
            if (parsed !== null) commit(parsed)
          }}
          onBlur={() => {
            const parsed = parseNumericInput(draft)
            if (parsed !== null) commit(parsed)
            setFocused(false)
          }}
        />
        <button
          type="button"
          className="stepper"
          aria-label={`${label}を増やす`}
          onClick={() => commit(value + step)}
        >
          ＋
        </button>
      </div>
      <input
        className="slider"
        type="range"
        min={min}
        max={rangeMax}
        step={step}
        value={Math.min(rangeMax, Math.max(min, value))}
        aria-label={`${label}のスライダー`}
        onChange={(event) => commit(Number(event.target.value))}
      />
    </div>
  )
}
