import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export interface VideoDropdownOption<T extends string | number = string> {
  value: T;
  label: string;
  description?: string;
  badge?: string;
}

interface VideoCustomDropdownProps<T extends string | number = string> {
  value: T;
  options: Array<VideoDropdownOption<T>>;
  onChange: (value: T) => void;
  ariaLabel?: string;
  title?: string;
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  size?: 'xs' | 'sm';
  placement?: 'down' | 'up';
  align?: 'left' | 'right';
  fullWidth?: boolean;
  className?: string;
  menuClassName?: string;
  prefixLabel?: string;
}

export function VideoCustomDropdown<T extends string | number = string>({
  value,
  options,
  onChange,
  ariaLabel,
  title,
  theme,
  uiStyle = 'classic',
  size = 'sm',
  placement = 'down',
  align = 'left',
  fullWidth = false,
  className = '',
  menuClassName = '',
  prefixLabel
}: VideoCustomDropdownProps<T>) {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const selectedOption = options.find((opt) => opt.value === value) || options[0];

  return (
    <div
      ref={rootRef}
      style={{ fontFamily: 'var(--font-main)' }}
      className={`relative ${fullWidth ? 'w-full' : 'inline-block'} ${className}`}
    >
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        title={title}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={`flex items-center justify-between gap-1.5 rounded-xl border transition-all cursor-pointer select-none ${
          fullWidth ? 'w-full' : ''
        } ${
          size === 'xs' ? 'px-2 py-1 text-[11px] font-medium' : 'px-2.5 py-1.5 text-xs font-semibold'
        } ${
          isGlass
            ? isDark
              ? 'bg-white/[0.06] hover:bg-white/[0.11] border-white/[0.12] text-slate-100 backdrop-blur-md'
              : 'bg-white/80 hover:bg-white border-slate-200 text-slate-800 backdrop-blur-md shadow-sm'
            : isDark
              ? 'bg-[#1b1d24] hover:bg-[#232630] border-white/[0.12] text-slate-100'
              : 'bg-slate-100 hover:bg-slate-200/80 border-slate-200 text-slate-800'
        }`}
      >
        <span className="truncate flex items-center gap-1">
          {prefixLabel && <span className="opacity-60 font-normal">{prefixLabel}</span>}
          <span className="truncate">{selectedOption ? selectedOption.label : String(value)}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 opacity-65 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ fontFamily: 'var(--font-main)' }}
          className={`absolute z-[240] min-w-[160px] max-w-[260px] max-h-64 overflow-y-auto custom-scrollbar p-1.5 rounded-2xl border shadow-2xl ${
            placement === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          } ${align === 'right' ? 'right-0' : 'left-0'} ${fullWidth ? 'w-full min-w-full' : ''} ${
            isGlass
              ? isDark
                ? 'bg-[#12141c]/95 border-white/[0.14] text-white backdrop-blur-2xl'
                : 'bg-white/95 border-slate-200 text-slate-900 backdrop-blur-2xl'
              : isDark
                ? 'bg-[#151821] border-white/[0.12] text-white'
                : 'bg-white border-slate-200 text-slate-900'
          } ${menuClassName}`}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  active
                    ? isDark
                      ? 'bg-blue-600/20 text-blue-300 font-semibold'
                      : 'bg-blue-50 text-blue-700 font-semibold'
                    : isDark
                      ? 'hover:bg-white/[0.08] text-slate-200'
                      : 'hover:bg-slate-100 text-slate-800'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs truncate flex items-center gap-1.5">
                    <span className="truncate">{opt.label}</span>
                    {opt.badge && (
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded font-semibold shrink-0 ${
                          isDark ? 'bg-white/[0.08] text-slate-300' : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {opt.badge}
                      </span>
                    )}
                  </div>
                  {opt.description && (
                    <div className={`text-[10px] truncate mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {opt.description}
                    </div>
                  )}
                </div>
                {active && <Check className="w-3.5 h-3.5 text-blue-400 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default VideoCustomDropdown;
