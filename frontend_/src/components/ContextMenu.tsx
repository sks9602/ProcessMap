import { useEffect, useRef } from 'react';

export interface ContextMenuItem { label: string; action?: () => void; danger?: boolean; separator?: boolean; }
interface ContextMenuProps { x: number; y: number; items: ContextMenuItem[]; onClose: () => void; }

/** Renders the prototype-style contextual action menu at a viewport coordinate. */
export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  /** Closes the menu after an outside pointer press. */
  useEffect(function registerOutsideClose() {
    /** Detects pointer presses outside the menu. */
    function handlePointerDown(event: globalThis.PointerEvent): void { if (!menuRef.current?.contains(event.target as Node)) onClose(); }
    document.addEventListener('pointerdown', handlePointerDown);
    /** Removes the global close listener. */
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [onClose]);

  return <div ref={menuRef} className="context-menu" style={{ left: Math.min(x, window.innerWidth - 230), top: Math.min(y, window.innerHeight - items.length * 34 - 12) }}>
    {items.map((item, index) => item.separator ? <div key={`separator-${index}`} className="context-separator"/> : <button key={`${item.label}-${index}`} type="button" data-danger={item.danger} onClick={() => { item.action?.(); onClose(); }}>{item.label}</button>)}
  </div>;
}
