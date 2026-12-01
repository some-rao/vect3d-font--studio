/** Labelled range input with the current value on the right. */
export default function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  disabled = false,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  format?: (value: number) => string;
}) {
  return (
    <label className={`block text-sm ${disabled ? "opacity-40" : ""}`}>
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-slate-600">{label}</span>
        <span className="tabular-nums text-xs font-medium text-slate-900">
          {format ? format(value) : String(value)}
        </span>
      </span>
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full accent-slate-900"
      />
    </label>
  );
}
