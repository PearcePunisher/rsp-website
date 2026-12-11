"use client";

import { useId } from "react";

interface TagComboInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  presets: string[];
  placeholder?: string;
  helperText?: string;
  optional?: boolean;
}

export default function TagComboInput({
  label,
  value,
  onChange,
  presets,
  placeholder,
  helperText,
  optional = true,
}: TagComboInputProps) {
  const inputId = useId();
  const listId = useId();

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <label
          htmlFor={inputId}
          className="text-xs tracking-wider uppercase text-cyan-300"
        >
          {label}
          {!optional && <span className="text-red-400 ml-0.5">*</span>}
        </label>
        {optional && (
          <span className="text-[11px] text-slate-500">Optional</span>
        )}
      </div>

      <input
        id={inputId}
        list={presets.length > 0 ? listId : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="bg-[#0b1419] border border-cyan-500/30 rounded-md px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-400"
      />

      {presets.length > 0 && (
        <>
          <datalist id={listId}>
            {presets.map((preset) => (
              <option key={preset} value={preset} />
            ))}
          </datalist>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {presets.map((preset) => {
              const selected = value.trim().toLowerCase() === preset.toLowerCase();
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onChange(selected ? "" : preset)}
                  className={`rounded-full px-2.5 py-0.5 text-xs border transition-colors cursor-pointer ${
                    selected
                      ? "bg-cyan-400/20 border-cyan-400 text-cyan-200"
                      : "bg-[#091015] border-slate-700/80 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200"
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
        </>
      )}

      {helperText && (
        <p className="text-xs text-slate-400">{helperText}</p>
      )}
    </div>
  );
}
