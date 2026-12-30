"use client";

import { useState, type ReactNode } from "react";
import { EyeIcon, EyeOffIcon, ICON_SIZE } from "@/components/icons";

/** A password box with a button that shows or hides what's typed. */
export function PasswordField({
  id,
  label,
  placeholder,
  value,
  onChange,
  kind,
  autoFocus = false,
  error,
  hint,
}: {
  id: string;
  label: ReactNode;
  /** Shown in the box instead of the label above it, which stays for screen readers. */
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  /** `new` asks the browser to suggest and save one, `current` to fill it in. */
  kind: "new" | "current";
  autoFocus?: boolean;
  error?: string | null;
  hint?: string;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <label className={placeholder ? "sr-only" : "field-label"} htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={kind === "new" ? "new-password" : "password"}
          className="field pr-12"
          type={shown ? "text" : "password"}
          autoComplete={kind === "new" ? "new-password" : "current-password"}
          autoFocus={autoFocus}
          placeholder={placeholder}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
        {/* Keeps the caret in the field (no focus change on press), so typing
            carries on either way. */}
        <button
          type="button"
          className="absolute right-1 top-1/2 -translate-y-1/2 grid h-10 w-10 place-items-center rounded text-ink-soft hover:text-ink"
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
          aria-controls={id}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setShown((value) => !value)}
        >
          {shown ? <EyeOffIcon size={ICON_SIZE.lg} /> : <EyeIcon size={ICON_SIZE.lg} />}
        </button>
      </div>
      {error ? (
        <p id={`${id}-note`} className="field-error" role="alert">{error}</p>
      ) : hint ? (
        <p id={`${id}-note`} className="mt-1 text-cp-caption leading-4 text-ink-soft">{hint}</p>
      ) : null}
    </div>
  );
}
