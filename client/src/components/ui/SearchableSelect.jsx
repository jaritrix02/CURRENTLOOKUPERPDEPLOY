import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';

const VIEWPORT_GAP = 12;
const MAX_DROPDOWN_HEIGHT = 300;
const COMBOBOX_INTERACTION_GUARD_MS = 650;

const protectModalControls = () => {
  if (typeof window === 'undefined') return;
  window.__nexusComboboxGuardUntil = Date.now() + COMBOBOX_INTERACTION_GUARD_MS;
  if (window.__nexusComboboxGuardTimer) {
    window.clearTimeout(window.__nexusComboboxGuardTimer);
  }
  window.__nexusComboboxGuardTimer = window.setTimeout(() => {
    if (Date.now() >= (window.__nexusComboboxGuardUntil || 0)) {
      window.__nexusComboboxGuardUntil = 0;
    }
  }, COMBOBOX_INTERACTION_GUARD_MS);
};

/**
 * SearchableSelect — Premium combobox component.
 * Features:
 * - Persistent selection display.
 * - Full list reveal on focus/click.
 * - Premium UI with visible scrollbar.
 */
export function SearchableSelect({
  options = [],
  value,
  onChange,
  placeholder = "Search...",
  labelKey = "label",
  valueKey = "value",
  stayCleared = false,
  label,
  minimal = false,
  focusRef,
  openOnFocus = true,
  disabled = false,
  dense = false,
  forceBelow = false,
  onGridKeyDown,
}) {
  // Find selected option
  const selectedOption = options.find(o => o[valueKey] === value);
  
  // Initialize query with selected label if available
  const [query, setQuery]     = useState(selectedOption ? String(selectedOption[labelKey]) : "");
  const [isOpen, setIsOpen]   = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeTouched, setActiveTouched] = useState(false);
  const [dropdownStyle, setDropdownStyle] = useState({ top: 0, left: 0, width: 240, maxHeight: MAX_DROPDOWN_HEIGHT });
  const containerRef          = useRef(null);
  const inputRef              = useRef(null);
  const dropdownRef           = useRef(null);
  const pointerSelectionRef   = useRef(null);
  const closeTimerRef         = useRef(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Update query if value changes from outside
  useEffect(() => {
    if (!isOpen) {
      setQuery(selectedOption ? String(selectedOption[labelKey]) : "");
    }
  }, [value, selectedOption, isOpen]);

  // Filtered list
  const filtered = options.filter(o =>
    String(o[labelKey]).toLowerCase().includes(query.toLowerCase()) ||
    (o.subLabel && String(o.subLabel).toLowerCase().includes(query.toLowerCase()))
  );
  const visibleOptions = query === "" ? options : filtered;

  const getDropdownStyle = (visibleCount = (query === "" ? options : filtered).length) => {
    const trigger = containerRef.current;
    if (!trigger) return dropdownStyle;

    const rect = trigger.getBoundingClientRect();
    const estimatedHeight = Math.min(
      dense ? 360 : MAX_DROPDOWN_HEIGHT,
      Math.max(96, visibleCount * (dense ? 34 : 38) + 12)
    );
    const desiredHeight = Math.min(
      dense ? 360 : MAX_DROPDOWN_HEIGHT,
      dropdownRef.current?.scrollHeight || estimatedHeight
    );
    const spaceAbove = rect.top - VIEWPORT_GAP;
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_GAP;
    const openAbove = !forceBelow && spaceBelow < desiredHeight && spaceAbove > spaceBelow;
    const maxDropdownHeight = dense ? 360 : MAX_DROPDOWN_HEIGHT;
    const availableHeight = forceBelow
      ? Math.max(120, Math.min(maxDropdownHeight, spaceBelow - 8))
      : Math.max(160, Math.min(maxDropdownHeight, openAbove ? spaceAbove - 8 : spaceBelow - 8));

    let top = openAbove ? rect.top - availableHeight - 8 : rect.bottom + 8;
    if (!forceBelow) {
      top = Math.max(VIEWPORT_GAP, Math.min(top, window.innerHeight - availableHeight - VIEWPORT_GAP));
    }

    let left = rect.left;
    left = Math.max(VIEWPORT_GAP, Math.min(left, window.innerWidth - rect.width - VIEWPORT_GAP));

    return { top, left, width: rect.width, maxHeight: availableHeight };
  };

  const openDropdown = (visibleCount, touched = false) => {
    setDropdownStyle(getDropdownStyle(visibleCount));
    setActiveIndex(0);
    setActiveTouched(touched);
    setIsOpen(true);
  };

  // Close on outside click
  useEffect(() => {
    const fn = (e) => {
      const clickedTrigger = containerRef.current && containerRef.current.contains(e.target);
      const clickedDropdown = dropdownRef.current && dropdownRef.current.contains(e.target);
      if (!clickedTrigger && !clickedDropdown) {
        setIsOpen(false);
        // Reset query to selected label if we closed without selecting
        setQuery(selectedOption ? String(selectedOption[labelKey]) : "");
      }
    };
    document.addEventListener("mousedown", fn);
    return () => document.removeEventListener("mousedown", fn);
  }, [selectedOption, labelKey]);

  // Auto-scroll active option into view — getBoundingClientRect for correct coords
  useLayoutEffect(() => {
    if (!isOpen || !dropdownRef.current || activeIndex < 0) return;
    const container = dropdownRef.current.querySelector('.overflow-y-auto');
    const el = dropdownRef.current.querySelector(`[data-index="${activeIndex}"]`);
    if (!container || !el) return;
    const cr = container.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const gap = 6;
    if (er.top < cr.top) {
      container.scrollTop -= (cr.top - er.top + gap);
    } else if (er.bottom > cr.bottom) {
      container.scrollTop += (er.bottom - cr.bottom + gap);
    }
  }, [activeIndex, isOpen]);

  useLayoutEffect(() => {
    if (!isOpen) return;

    const updatePosition = () => {
      setDropdownStyle(getDropdownStyle());
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, filtered.length, query, options.length]);

  useEffect(() => {
    if (!isOpen) return;
    setActiveIndex(index => Math.min(Math.max(index, 0), Math.max(visibleOptions.length - 1, 0)));
  }, [isOpen, visibleOptions.length]);

  const handleInputChange = (e) => {
    if (disabled) return;
    const nextQuery = e.target.value;
    const nextVisibleCount = options.filter(o =>
      String(o[labelKey]).toLowerCase().includes(nextQuery.toLowerCase()) ||
      (o.subLabel && String(o.subLabel).toLowerCase().includes(nextQuery.toLowerCase()))
    ).length;
    setQuery(nextQuery);
    setActiveIndex(0);
    openDropdown(nextVisibleCount, true);
  };

  const handleFocus = () => {
    if (disabled) return;
    setQuery("");
    if (openOnFocus) openDropdown(options.length);
  };

  const closeDropdown = () => {
    setIsOpen(false);
    setQuery(selectedOption ? String(selectedOption[labelKey]) : "");
  };

  const handleBlur = () => {
    window.setTimeout(() => {
      const active = document.activeElement;
      const focusInsideTrigger = containerRef.current?.contains(active);
      const focusInsideDropdown = dropdownRef.current?.contains(active);
      if (!focusInsideTrigger && !focusInsideDropdown) closeDropdown();
    }, 0);
  };

  // Handle clicking specifically to ensure it clears if already open
  const handleClick = (event) => {
    event?.stopPropagation();
    if (disabled) return;
    if (isOpen) {
      setQuery("");
    } else {
      setQuery("");
      openDropdown(options.length);
    }
  };

  const handleSelect = (opt, { closeDelay = 0 } = {}) => {
    if (disabled) return;
    protectModalControls();
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    onChange(opt[valueKey]);
    setQuery(String(opt[labelKey]));
    if (closeDelay > 0) {
      closeTimerRef.current = window.setTimeout(() => {
        setIsOpen(false);
        pointerSelectionRef.current = null;
      }, closeDelay);
      return;
    }
    setIsOpen(false);
    pointerSelectionRef.current = null;
  };

  const stopPortalEvent = (event) => {
    protectModalControls();
    event.stopPropagation();
  };

  const handleKeyDown = (e) => {
    if (disabled) return;
    if (onGridKeyDown?.(e, { isOpen, query })) return;
    if (e.key === 'Tab') {
      let selectedOnTab = false;
      if (isOpen && visibleOptions.length > 0 && (activeTouched || query.trim())) {
        const opt = visibleOptions[activeIndex] || visibleOptions[0];
        if (opt) {
          onChange(opt[valueKey]);
          setQuery(String(opt[labelKey]));
          setIsOpen(false);
          selectedOnTab = true;
        }
      }
      if (!selectedOnTab) closeDropdown();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) openDropdown(options.length, true);
      else setActiveTouched(true);
      if (isOpen) setActiveIndex(index => Math.min(index + 1, Math.max(visibleOptions.length - 1, 0)));
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) openDropdown(options.length, true);
      else {
        setActiveTouched(true);
        setActiveIndex(index => Math.max(index - 1, 0));
      }
      return;
    }

    if (e.key === 'Enter') {
      if (!isOpen) return;
      e.preventDefault();
      const opt = visibleOptions[activeIndex] || visibleOptions[0];
      if (opt) handleSelect(opt);
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      closeDropdown();
    }
  };

  return (
    <div className="relative w-full" ref={containerRef}>
      {!minimal && label && (
        <p className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2 px-1">
          {label}
        </p>
      )}

      <div className="relative group">
        <input
          ref={(node) => {
            inputRef.current = node;
            if (focusRef) focusRef.current = node;
          }}
          type="text"
          className={`w-full rounded-2xl border border-slate-200/80 bg-white/90 text-black shadow-sm outline-none transition-all placeholder-slate-400 group-hover:border-blue-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:border-white/10 dark:bg-[#0d121b] dark:text-white dark:group-hover:border-cyan-300/35 dark:focus:border-cyan-300/50 dark:focus:ring-cyan-300/10 ${
            minimal 
              ? "px-4 py-2.5 pr-10 text-sm font-bold" 
              : "px-3 py-2 pr-10 text-xs font-semibold"
          }`}
          placeholder={placeholder}
          value={isOpen ? query : (selectedOption ? String(selectedOption[labelKey]) : "")}
          onFocus={handleFocus}
          onClick={handleClick}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          autoComplete="off"
          disabled={disabled}
        />
        
        <div
          className={`absolute right-4 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-blue-500 ${minimal ? 'hidden' : ''}`}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (disabled) return;
            if (isOpen) {
               setIsOpen(false);
               setQuery(selectedOption ? String(selectedOption[labelKey]) : "");
            } else {
               openDropdown(options.length);
               inputRef.current?.focus();
            }
          }}
        >
          <svg className={`w-5 h-5 ${isOpen ? 'text-blue-500' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path d="M19 9l-7 7-7-7" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>

      {isOpen && typeof document !== 'undefined' && createPortal(
        <div
          ref={dropdownRef}
          className="fixed z-[9999999] overflow-hidden rounded-xl border border-slate-200/80 bg-white/95 p-1 shadow-[0_50px_100px_-20px_rgba(0,0,0,0.45)] ring-1 ring-black/5 backdrop-blur-2xl dark:border-white/10 dark:bg-[#141922]/95 dark:ring-white/10"
          style={{ top: dropdownStyle.top, left: dropdownStyle.left, width: dropdownStyle.width }}
          onPointerDown={stopPortalEvent}
          onPointerUp={stopPortalEvent}
          onMouseDown={stopPortalEvent}
          onMouseUp={stopPortalEvent}
          onClick={stopPortalEvent}
          onKeyDown={(e) => {
            if (e.key === 'Tab') {
              setIsOpen(false);
            }
          }}
        >
          <div className="overflow-y-auto custom-scrollbar" style={{ maxHeight: dropdownStyle.maxHeight }}>
            {visibleOptions.length > 0 ? (
              visibleOptions.map((opt, index) => {
                const isSelected = value === opt[valueKey];
                const isActive = index === activeIndex;
                
                // Determine status colors for specific keywords
                const getStatusStyle = (label) => {
                  const l = String(label).toUpperCase();
                  if (l.includes('PRESENT') || l.includes('APPROVED') || l.includes('SUCCESS') || l.includes('CONFIRMED')) 
                    return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
                  if (l.includes('ABSENT') || l.includes('REJECTED') || l.includes('FAILED') || l.includes('CANCELLED') || l.includes('CRITICAL')) 
                    return 'bg-rose-500/10 text-rose-500 border-rose-500/20';
                  if (l.includes('PENDING') || l.includes('ON_HOLD') || l.includes('WAITING') || l.includes('WARNING')) 
                    return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
                  if (l.includes('HALF') || l.includes('PRODUCTION') || l.includes('IN_PROGRESS')) 
                    return 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20';
                  return null;
                };

                const statusStyle = getStatusStyle(opt[labelKey]);

                return (
                  <div
                    key={opt[valueKey]}
                    data-index={index}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      protectModalControls();
                      pointerSelectionRef.current = opt[valueKey];
                      handleSelect(opt, { closeDelay: 220 });
                    }}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      protectModalControls();
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      protectModalControls();
                      if (pointerSelectionRef.current === opt[valueKey]) {
                        pointerSelectionRef.current = null;
                        return;
                      }
                      handleSelect(opt);
                    }}
                    onPointerUp={(e) => e.stopPropagation()}
                    onMouseUp={(e) => e.stopPropagation()}
                    onMouseEnter={() => {
                      setActiveIndex(index);
                      setActiveTouched(true);
                    }}
                    className={`group mb-1 flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 last:mb-0
                      ${isSelected || isActive
                        ? 'bg-blue-600/10 text-blue-500 dark:bg-cyan-300/10 dark:text-cyan-300'
                        : 'hover:bg-slate-50 dark:hover:bg-white/5'
                      }`}
                  >
                    <div className="flex flex-col flex-1">
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-semibold normal-case tracking-normal
                          ${isSelected
                            ? 'text-blue-500 dark:text-cyan-300'
                            : isActive
                              ? 'text-blue-500 dark:text-cyan-300'
                              : 'text-slate-700 dark:text-slate-300 group-hover:text-blue-500 dark:group-hover:text-cyan-300'
                          }`}>
                          {opt[labelKey]}
                        </span>
                        {statusStyle && (
                          <span className={`px-2 py-0.5 rounded-full text-[7px] font-black uppercase tracking-tighter border ${statusStyle}`}>
                            Status
                          </span>
                        )}
                      </div>
                      {opt.subLabel && (
                        <span className={`${dense ? 'text-[8px]' : 'text-[9px]'} font-bold mt-0.5 tracking-tight
                          ${isSelected ? 'text-blue-400/60' : 'text-slate-400 dark:text-slate-500'}`}>
                          {opt.subLabel}
                        </span>
                      )}
                    </div>
                    {(isSelected || isActive) && (
                       <svg className="h-4 w-4 text-blue-500 dark:text-cyan-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path d="M5 13l4 4L19 7" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
                       </svg>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="py-12 text-center flex flex-col items-center gap-3">
                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-full text-slate-300 dark:text-slate-700">
                   <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                     <path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" strokeWidth={2.5} />
                   </svg>
                </div>
                <p className="text-[10px] font-black text-slate-400 dark:text-slate-600 uppercase tracking-[0.2em]">No Matches</p>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
