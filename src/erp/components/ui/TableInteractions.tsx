import { useEffect } from 'react';

const controls = 'a, button, input, select, textarea, label, summary, [contenteditable], [role="button"]';

function horizontalContainer(target: Element) {
  for (let node = target.parentElement; node && node !== document.body; node = node.parentElement) {
    if (node.scrollWidth > node.clientWidth && /^(auto|scroll)$/.test(getComputedStyle(node).overflowX)) return node;
  }
  return null;
}

export function TableInteractions() {
  useEffect(() => {
    let drag: { container: HTMLElement; id: number; x: number; y: number; scroll: number; active: boolean } | undefined;
    let suppressClick = false;

    function start(event: PointerEvent) {
      suppressClick = false;
      if (event.pointerType !== 'mouse' || event.button !== 0 || !(event.target instanceof Element)) return;
      if (event.target.closest(controls)) return;
      if (!event.target.closest('table, .erp-workspace')) return;
      const container = horizontalContainer(event.target);
      if (!container) return;
      drag = { container, id: event.pointerId, x: event.clientX, y: event.clientY, scroll: container.scrollLeft, active: false };
    }

    function move(event: PointerEvent) {
      if (!drag || event.pointerId !== drag.id) return;
      if (!(event.buttons & 1)) {
        stop();
        return;
      }
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.active) {
        if (Math.abs(dy) > 6 && Math.abs(dy) >= Math.abs(dx)) {
          stop();
          return;
        }
        if (Math.abs(dx) < 6) return;
        drag.active = true;
        drag.container.setPointerCapture(event.pointerId);
        drag.container.classList.add('table-is-dragging');
        window.getSelection()?.removeAllRanges();
      }
      event.preventDefault();
      drag.container.scrollLeft = drag.scroll - dx;
    }

    function stop() {
      if (!drag) return;
      suppressClick = drag.active;
      drag.container.classList.remove('table-is-dragging');
      drag = undefined;
    }

    function click(event: MouseEvent) {
      if (!suppressClick || event.detail === 0) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    }

    document.addEventListener('pointerdown', start, true);
    document.addEventListener('pointermove', move, { capture: true, passive: false });
    document.addEventListener('pointerup', stop, true);
    document.addEventListener('pointercancel', stop, true);
    document.addEventListener('lostpointercapture', stop, true);
    document.addEventListener('click', click, true);
    window.addEventListener('blur', stop);
    return () => {
      stop();
      document.removeEventListener('pointerdown', start, true);
      document.removeEventListener('pointermove', move, true);
      document.removeEventListener('pointerup', stop, true);
      document.removeEventListener('pointercancel', stop, true);
      document.removeEventListener('lostpointercapture', stop, true);
      document.removeEventListener('click', click, true);
      window.removeEventListener('blur', stop);
    };
  }, []);
  return <style>{'.table-is-dragging, .table-is-dragging * { cursor: grabbing !important; user-select: none !important; }'}</style>;
}
