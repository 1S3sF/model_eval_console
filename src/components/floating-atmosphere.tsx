'use client';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { GripHorizontal, Sparkles, X } from 'lucide-react';
import { ChatAtmosphere } from './chat-atmosphere';
import f from './floating-atmosphere.module.css';

const EDGE_GAP = 12;
const KEYBOARD_STEP = 24;
type Position = { left: number; top: number };
type DragOrigin = Position & { x: number; y: number; pointerId: number };

function constrainPosition(position: Position, element: HTMLElement): Position {
  return {
    left: Math.max(EDGE_GAP, Math.min(position.left, window.innerWidth - element.offsetWidth - EDGE_GAP)),
    top: Math.max(EDGE_GAP, Math.min(position.top, window.innerHeight - element.offsetHeight - EDGE_GAP)),
  };
}

function useFloatingPosition(open: boolean) {
  const frameRef = useRef<HTMLElement>(null);
  const dragRef = useRef<DragOrigin | null>(null);
  const [position, setPosition] = useState<Position>();
  useEffect(() => {
    const keepVisible = () => {
      const frame = frameRef.current;
      if (!frame) return;
      const bounds = frame.getBoundingClientRect();
      setPosition(constrainPosition(bounds, frame));
    };
    keepVisible();
    window.addEventListener('resize', keepVisible);
    return () => window.removeEventListener('resize', keepVisible);
  }, [open]);
  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !frameRef.current) return;
    const bounds = frameRef.current.getBoundingClientRect();
    dragRef.current = { left: bounds.left, top: bounds.top, x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const origin = dragRef.current;
    if (!origin || origin.pointerId !== event.pointerId || !frameRef.current) return;
    setPosition(constrainPosition({ left: origin.left + event.clientX - origin.x, top: origin.top + event.clientY - origin.y }, frameRef.current));
  }
  function moveWithKeys(event: KeyboardEvent<HTMLButtonElement>) {
    const movement: Record<string, Position> = { ArrowLeft: { left: -KEYBOARD_STEP, top: 0 }, ArrowRight: { left: KEYBOARD_STEP, top: 0 }, ArrowUp: { left: 0, top: -KEYBOARD_STEP }, ArrowDown: { left: 0, top: KEYBOARD_STEP } };
    if (!movement[event.key] || !frameRef.current) return;
    event.preventDefault();
    const bounds = frameRef.current.getBoundingClientRect(), delta = movement[event.key];
    setPosition(constrainPosition({ left: bounds.left + delta.left, top: bounds.top + delta.top }, frameRef.current));
  }
  return { frameRef, position, startDrag, moveDrag, moveWithKeys, stopDrag: () => { dragRef.current = null; } };
}

export function FloatingAtmosphere({ open, onOpenChange, onDivination }: { open: boolean; onOpenChange: (open: boolean) => void; onDivination: () => void }) {
  const launcherRef = useRef<HTMLButtonElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  const floating = useFloatingPosition(open);
  useEffect(() => { if (open) handleRef.current?.focus(); }, [open]);
  function closeWindow() { onOpenChange(false); launcherRef.current?.focus(); }
  return <>
    <button ref={launcherRef} className={f.launcher} aria-label="打开聊天氛围" aria-expanded={open} aria-controls="floating-atmosphere" onClick={() => onOpenChange(!open)}><Sparkles size={22} /><span>聊天氛围</span></button>
    {open && <aside ref={floating.frameRef} id="floating-atmosphere" className={f.window} style={floating.position} aria-label="聊天氛围悬浮窗" onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); closeWindow(); } }}>
      <header className={f.header}><button ref={handleRef} className={f.handle} aria-label="拖动聊天氛围窗口，方向键移动" onPointerDown={floating.startDrag} onPointerMove={floating.moveDrag} onPointerUp={floating.stopDrag} onPointerCancel={floating.stopDrag} onLostPointerCapture={floating.stopDrag} onKeyDown={floating.moveWithKeys}><GripHorizontal size={19} /><span>聊天氛围<small>拖动到你喜欢的位置</small></span></button><button className={f.close} aria-label="收起聊天氛围" onClick={closeWindow}><X size={18} /></button></header>
      <ChatAtmosphere onDivination={onDivination} />
    </aside>}
  </>;
}
