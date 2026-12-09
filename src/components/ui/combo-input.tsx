"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Invulveld mét uitklaplijst: kies een bestaande waarde of typ een nieuwe.
 * Werkt ook op touchscreens (een <datalist> doet dat daar slecht).
 *
 * - value/onChange: gewoon gecontroleerd veld.
 * - onCommit: aangeroepen bij kiezen uit de lijst, Enter of verlaten van
 *   het veld — handig om direct op te slaan.
 */
export function ComboInput({
  value,
  onChange,
  onCommit,
  options,
  placeholder,
  className,
  inputClassName,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  onCommit?: (v: string) => void;
  options: string[];
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  autoFocus?: boolean;
}) {
  const [open, setOpen] = useState(false);
  // Via het pijltje geopend: alles tonen; via typen: filteren.
  const [showAll, setShowAll] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const q = value.trim().toLowerCase();
  const seen = new Set<string>();
  const list = options.filter((o) => {
    const k = o.trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return showAll || !q || k.includes(q);
  });

  function pick(v: string) {
    onChange(v);
    setOpen(false);
    onCommit?.(v);
  }

  return (
    <div ref={wrapRef} className={cn("relative", className)}>
      <input
        value={value}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={(e) => {
          onChange(e.target.value);
          setShowAll(false);
          setOpen(true);
        }}
        onFocus={() => {
          setShowAll(true);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            setOpen(false);
            onCommit?.(value);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        onBlur={(e) => {
          // Niet committen als de klik in de eigen lijst valt; dat doet pick.
          if (wrapRef.current?.contains(e.relatedTarget as Node)) return;
          onCommit?.(value);
        }}
        className={cn("w-full pr-7", inputClassName)}
      />
      <button
        type="button"
        tabIndex={-1}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          setShowAll(true);
          setOpen((o) => !o);
        }}
        className="absolute inset-y-0 right-0 flex items-center px-1.5 text-muted hover:text-teal"
        aria-label="Kies uit de lijst"
      >
        <ChevronDown className="h-4 w-4" />
      </button>
      {open && list.length > 0 && (
        <ul className="absolute left-0 right-0 top-full z-50 mt-1 max-h-60 min-w-40 overflow-y-auto rounded-md border border-border bg-surface py-1 text-sm text-foreground shadow-lg">
          {list.map((o) => (
            <li key={o}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(o)}
                className={cn(
                  "block w-full px-3 py-2 text-left hover:bg-teal/10",
                  o.trim().toLowerCase() === q && "font-medium text-teal",
                )}
              >
                {o}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
