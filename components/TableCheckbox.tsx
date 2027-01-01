"use client";

import { useEffect, useRef, type ChangeEvent } from "react";

/** A small, quiet checkbox: a hairline square until it's ticked. */
export function TableCheckbox({
  checked,
  indeterminate = false,
  onChange,
  label,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      className="table-check"
      checked={checked}
      onChange={onChange}
      aria-label={label}
    />
  );
}
