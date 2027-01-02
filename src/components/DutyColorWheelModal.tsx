import { useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Modal, Button, inputClass } from './ui';
import {
  getDutyColorStyle,
  isCustomDutyColor,
  normalizeHexColor,
} from '../constants';

interface Props {
  dutyName: string;
  initialColor: string;
  onSave: (hex: string) => void;
  onClose: () => void;
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const normalized = normalizeHexColor(hex) ?? '#64748B';
  const r = parseInt(normalized.slice(1, 3), 16) / 255;
  const g = parseInt(normalized.slice(3, 5), 16) / 255;
  const b = parseInt(normalized.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }

  return {
    h,
    s: max === 0 ? 0 : (delta / max) * 100,
    v: max * 100,
  };
}

function hsvToHex(h: number, s: number, v: number): string {
  const hue = ((h % 360) + 360) % 360;
  const saturation = Math.max(0, Math.min(100, s)) / 100;
  const value = Math.max(0, Math.min(100, v)) / 100;
  const c = value * saturation;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = value - c;

  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (channel: number) =>
    Math.round((channel + m) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export default function DutyColorWheelModal({
  dutyName,
  initialColor,
  onSave,
  onClose,
}: Props) {
  const initialHsv = hexToHsv(getDutyColorStyle(initialColor).hex);
  const initialVal = isCustomDutyColor(initialColor)
    ? initialHsv.v
    : Math.max(initialHsv.v, 85);
  const [hue, setHue] = useState(initialHsv.h);
  const [sat, setSat] = useState(initialHsv.s);
  const [val, setVal] = useState(initialVal);
  const [hexInput, setHexInput] = useState(hsvToHex(initialHsv.h, initialHsv.s, initialVal));
  const [error, setError] = useState<string | null>(null);

  const wheelRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const previewHex = hsvToHex(hue, sat, val);
  const previewStyle = getDutyColorStyle(previewHex);

  const applyHsv = (nextHue: number, nextSat: number, nextVal: number) => {
    setHue(nextHue);
    setSat(nextSat);
    setVal(nextVal);
    setHexInput(hsvToHex(nextHue, nextSat, nextVal));
    setError(null);
  };

  const pickFromPointer = (clientX: number, clientY: number) => {
    const wheel = wheelRef.current;
    if (!wheel) return;
    const rect = wheel.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const radius = rect.width / 2;
    const distance = Math.min(Math.hypot(dx, dy), radius);
    const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    applyHsv(angle, (distance / radius) * 100, val);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    draggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    pickFromPointer(event.clientX, event.clientY);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    pickFromPointer(event.clientX, event.clientY);
  };

  const stopDragging = (event: ReactPointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const onHexChange = (value: string) => {
    setHexInput(value);
    const withHash = value.trim().startsWith('#') ? value.trim() : `#${value.trim()}`;
    const normalized = normalizeHexColor(withHash);
    if (normalized) {
      const next = hexToHsv(normalized);
      setHue(next.h);
      setSat(next.s);
      setVal(next.v);
    }
    setError(null);
  };

  const save = () => {
    const normalized =
      normalizeHexColor(hexInput) ??
      normalizeHexColor(hexInput.startsWith('#') ? hexInput : `#${hexInput}`);
    const finalHex = normalized ?? previewHex;
    if (!normalized && hexInput.trim() !== '') {
      setError('קוד הצבע חייב להיות בפורמט #RRGGBB');
      return;
    }
    onSave(finalHex);
  };

  const markerX = 50 + (Math.cos((hue * Math.PI) / 180) * sat) / 2;
  const markerY = 50 + (Math.sin((hue * Math.PI) / 180) * sat) / 2;

  return (
    <Modal
      title="גלגלת צבעים"
      subtitle={dutyName}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>ביטול</Button>
          <Button variant="primary" onClick={save}>
            שמירת צבע
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-center">
          <div className="relative shrink-0">
            <div
              ref={wheelRef}
              role="slider"
              aria-label="גלגלת צבעים"
              aria-valuemin={0}
              aria-valuemax={360}
              aria-valuenow={Math.round(hue)}
              tabIndex={0}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={stopDragging}
              onPointerCancel={stopDragging}
              onKeyDown={(event) => {
                if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                  event.preventDefault();
                  const step = event.key === 'ArrowRight' ? 10 : -10;
                  applyHsv((hue + step + 360) % 360, sat, val);
                }
              }}
              className="relative h-48 w-48 cursor-crosshair touch-none select-none rounded-full border border-slate-200 shadow-inner outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 dark:border-slate-700"
            >
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    'conic-gradient(from 90deg, #FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)',
                }}
              />
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, #FFFFFF 0%, rgba(255,255,255,0.88) 16%, rgba(255,255,255,0) 70%)',
                }}
              />
              <div
                className="absolute inset-0 rounded-full"
                style={{ backgroundColor: `rgba(0,0,0,${(100 - val) / 100})` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md ring-1 ring-slate-900/30"
                style={{
                  left: `${markerX}%`,
                  top: `${markerY}%`,
                  backgroundColor: previewHex,
                }}
              />
            </div>
          </div>

          <div className="w-full max-w-xs space-y-3">
            <div className={`rounded-xl border px-3 py-2 ${previewStyle.soft}`} style={previewStyle.vars}>
              <p className="text-[11px] font-medium opacity-75">תצוגה מקדימה</p>
              <p className="truncate text-sm font-bold">{dutyName}</p>
            </div>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                בהירות
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(val)}
                onChange={(event) => applyHsv(hue, sat, Number(event.target.value))}
                className="w-full accent-indigo-600"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
                קוד צבע (Hex)
              </span>
              <div className="flex items-center gap-2">
                <input
                  dir="ltr"
                  className={`${inputClass} text-left font-mono`}
                  value={hexInput}
                  maxLength={7}
                  placeholder="#RRGGBB"
                  onChange={(event) => onHexChange(event.target.value)}
                  onBlur={() => {
                    const normalized = normalizeHexColor(hexInput);
                    if (normalized) setHexInput(normalized);
                  }}
                />
                <span
                  className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 shadow-sm dark:border-slate-700"
                  style={{ backgroundColor: previewHex }}
                />
              </div>
            </label>
          </div>
        </div>

        {error && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200">
            {error}
          </p>
        )}
        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          לוחצים על הגלגלת לבחירת גוון ועוצמת צבע, ואפשר לכוונן בהירות או להקליד קוד צבע.
        </p>
      </div>
    </Modal>
  );
}
