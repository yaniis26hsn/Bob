import { useEffect, useMemo, useRef } from "react";
import { getCurrentWindow, primaryMonitor } from "@tauri-apps/api/window";
import { PhysicalPosition } from "@tauri-apps/api/dpi";

import { showMain } from "../lib/windows";

const SIZE = 88; // window size; the visible button is smaller, for its shadow
const MARGIN = 20;
const POS_KEY = "bob.button.position";
const DRAG_THRESHOLD = 4;

/**
 * The floating desktop button. Clicking it opens the widget; dragging it
 * repositions the window. Its position is remembered across launches.
 */
export default function FloatingButton() {
  const win = useMemo(() => getCurrentWindow(), []);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let active = true;

    (async () => {
      const saved = localStorage.getItem(POS_KEY);
      if (saved) {
        try {
          const pos = JSON.parse(saved) as { x: number; y: number };
          await win.setPosition(new PhysicalPosition(pos.x, pos.y));
        } catch {
          // Ignore malformed stored position.
        }
      } else {
        // First run: park it in the bottom-right corner of the primary monitor.
        const monitor = await primaryMonitor();
        if (monitor) {
          const s = monitor.scaleFactor;
          const x = monitor.position.x + monitor.size.width - (SIZE + MARGIN) * s;
          const y = monitor.position.y + monitor.size.height - (SIZE + MARGIN) * s;
          await win.setPosition(
            new PhysicalPosition(Math.round(x), Math.round(y)),
          );
        }
      }

      const stop = await win.onMoved(({ payload }) => {
        localStorage.setItem(
          POS_KEY,
          JSON.stringify({ x: payload.x, y: payload.y }),
        );
      });

      if (active) {
        unlisten = stop;
      } else {
        stop();
      }
    })();

    return () => {
      active = false;
      unlisten?.();
    };
  }, [win]);

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.button !== 0) return;
    dragStart.current = { x: event.clientX, y: event.clientY };
    dragged.current = false;
  };

  const onPointerMove = async (event: React.PointerEvent) => {
    if (!dragStart.current || dragged.current) return;
    const dx = Math.abs(event.clientX - dragStart.current.x);
    const dy = Math.abs(event.clientY - dragStart.current.y);
    if (dx > DRAG_THRESHOLD || dy > DRAG_THRESHOLD) {
      dragged.current = true;
      await win.startDragging();
    }
  };

  const onClick = async () => {
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    await showMain();
  };

  return (
    <div
      className="floating-button"
      role="button"
      aria-label="Open Bob"
      title="Open Bob"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onClick={onClick}
    >
      <img src="/bob-logo.png" alt="Bob" draggable={false} />
    </div>
  );
}
