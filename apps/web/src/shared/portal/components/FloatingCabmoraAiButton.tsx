import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bot, GripVertical, Sparkles } from 'lucide-react';

const STORAGE_KEY = 'cabmora_ai_fab_pos_v1';
const EDGE_PADDING = 14;
const DRAG_THRESHOLD_PX = 6;

interface Position {
  x: number;
  y: number;
}

function clampPosition(x: number, y: number, width: number, height: number): Position {
  const maxX = Math.max(EDGE_PADDING, window.innerWidth - width - EDGE_PADDING);
  const maxY = Math.max(EDGE_PADDING, window.innerHeight - height - EDGE_PADDING);
  return {
    x: Math.min(Math.max(EDGE_PADDING, x), maxX),
    y: Math.min(Math.max(EDGE_PADDING, y), maxY),
  };
}

function getDefaultPosition(width: number, height: number): Position {
  return clampPosition(
    window.innerWidth - width - 24,
    window.innerHeight - height - 28,
    width,
    height,
  );
}

/**
 * Floating, cursor-draggable "Cabmora AI" chat launcher button.
 *
 * Defaults to the bottom-right side of the screen, can be dragged anywhere
 * inside the viewport (mouse or touch), remembers its placed position across
 * portal pages, and opens `/ai` on click without firing after a drag.
 */
export function FloatingCabmoraAiButton() {
  const location = useLocation();
  const navigate = useNavigate();
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  const [pos, setPos] = useState<Position | null>(null);
  const [dragging, setDragging] = useState(false);
  const latestPosRef = useRef<Position | null>(null);

  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  // Already on the Cabmora AI screen — no floating launcher needed here.
  const hidden = location.pathname === '/ai' || location.pathname.startsWith('/ai/');

  // Hydrate initial position (saved or bottom-right default) and keep clamped on resize.
  useEffect(() => {
    if (hidden) return;
    const syncPosition = (initial: boolean) => {
      const rect = buttonRef.current?.getBoundingClientRect();
      const width = rect?.width || 168;
      const height = rect?.height || 52;

      setPos((prev) => {
        if (prev && !initial) {
          return clampPosition(prev.x, prev.y, width, height);
        }
        try {
          const raw = window.localStorage.getItem(STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as Partial<Position>;
            if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
              return clampPosition(parsed.x, parsed.y, width, height);
            }
          }
        } catch {
          // Ignore storage read errors
        }
        return getDefaultPosition(width, height);
      });
    };

    syncPosition(true);
    const onResize = () => syncPosition(false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [hidden]);

  if (hidden) return null;

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    // Only primary mouse button or touch/pen
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = buttonRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const currentX = pos?.x ?? rect.left;
    const currentY = pos?.y ?? rect.top;

    dragStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: currentX,
      originY: currentY,
      moved: false,
    };
    el.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;

    const dx = e.clientX - state.startClientX;
    const dy = e.clientY - state.startClientY;

    if (!state.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
      state.moved = true;
      setDragging(true);
    }

    if (state.moved) {
      const rect = buttonRef.current?.getBoundingClientRect();
      const width = rect?.width || 168;
      const height = rect?.height || 52;
      const clamped = clampPosition(state.originX + dx, state.originY + dy, width, height);
      latestPosRef.current = clamped;
      setPos(clamped);
    }
  };

  const finishDrag = (e: PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;

    const el = buttonRef.current;
    if (el && el.hasPointerCapture(e.pointerId)) {
      el.releasePointerCapture(e.pointerId);
    }

    const wasDragged = state.moved;
    dragStateRef.current = null;
    setDragging(false);

    if (wasDragged) {
      const toSave = latestPosRef.current ?? pos;
      if (toSave) {
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
        } catch {
          // Ignore storage write errors
        }
      }
      return;
    }

    if (!cancelled) {
      navigate('/ai');
    }
  };

  const style = pos
    ? { left: `${pos.x}px`, top: `${pos.y}px` }
    : { right: '24px', bottom: '28px' };

  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label="Cabmora AI — Drag to move or click to open"
      title="Drag to move anywhere · Click to open Cabmora AI"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishDrag(e, false)}
      onPointerCancel={(e) => finishDrag(e, true)}
      style={style}
      className={`fixed z-40 touch-none select-none group inline-flex items-center gap-2.5 pl-3 pr-4 py-2.5 rounded-full bg-gradient-to-br from-[#0F271E] via-[#133226] to-[#0B1C15] text-white border border-gold/65 shadow-[0_14px_34px_rgba(0,0,0,0.34)] hover:border-gold hover:shadow-[0_18px_40px_rgba(0,0,0,0.42)] transition-shadow ${
        dragging ? 'cursor-grabbing scale-[1.04] ring-2 ring-gold/50' : 'cursor-grab hover:-translate-y-0.5 transition-transform'
      }`}
    >
      <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-gold/20 border border-gold/45 text-gold shrink-0">
        <Bot size={16} />
        <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400 border border-[#0F271E]" />
        </span>
      </span>

      <span className="flex flex-col items-start leading-tight">
        <span className="inline-flex items-center gap-1 text-[13px] font-bold tracking-tight text-white">
          <span>Cabmora AI</span>
          <Sparkles size={11} className="text-gold" />
        </span>
        <span className="text-[10px] font-medium text-gold/85">Ask · Drag to move</span>
      </span>

      <GripVertical
        size={14}
        className="text-white/35 group-hover:text-gold/80 transition-colors -mr-1 shrink-0"
      />
    </button>
  );
}
