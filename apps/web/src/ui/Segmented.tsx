/** A row of mutually exclusive pill buttons. */
export default function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
}: {
  label?: string;
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      {label && <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>}
      <div
        className={`flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 ${disabled ? "opacity-40" : ""}`}
        role="group"
        aria-label={label}
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onChange(option.value)}
              className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium capitalize transition ${
                active
                  ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
