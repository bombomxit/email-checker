import { useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type SyntheticEvent } from 'react';
import { moveItem } from '@/accounts/account-order';

/** Nhích ít hơn mức này vẫn tính là bấm. */
const DRAG_AFTER_PX = 5;
const SETTLE_MS = 140;

type Row = { top: number; bottom: number };
type Drag = { id: string; from: number; to: number; offset: number; size: number };

/** Vị trí mới khi hàng from bị kéo đi offset px. Đổi chỗ khi mép hàng đang kéo qua giữa hàng kế bên. */
export function dropIndex(rows: Row[], from: number, offset: number): number {
  const middle = (index: number) => (rows[index].top + rows[index].bottom) / 2;
  let to = from;
  if (offset > 0) while (to < rows.length - 1 && rows[from].bottom + offset > middle(to + 1)) to++;
  else while (to > 0 && rows[from].top + offset < middle(to - 1)) to--;
  return to;
}

/** Kéo để đổi thứ tự các hàng trong một danh sách dọc. Bàn phím dùng Alt cùng mũi tên lên, xuống. */
export function useReorder(ids: string[], onReorder: (ids: string[]) => void) {
  const listRef = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<Drag>();
  const justDragged = useRef(false);
  const settling = useRef<{ id: string; top?: number }>(undefined);
  const rowOf = (id: string) => listRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`);

  useLayoutEffect(() => { if (drag) rowOf(drag.id)?.scrollIntoView({ block: 'nearest' }); }, [drag]);

  // Sau khi đổi chỗ: thả chuột thì trượt nốt vào vị trí mới, dùng phím thì giữ focus ở hàng vừa chuyển.
  useLayoutEffect(() => {
    const moved = settling.current;
    settling.current = undefined;
    const row = moved && rowOf(moved.id);
    if (!row) return;
    if (moved.top === undefined) row.querySelector('button')?.focus();
    else if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      row.animate([{ transform: `translateY(${moved.top - row.getBoundingClientRect().top}px)` }, { transform: 'none' }], { duration: SETTLE_MS, easing: 'ease-out' });
    }
  });

  const onPointerDown = (event: PointerEvent, id: string) => {
    const scroller = listRef.current?.parentElement;
    if (event.button !== 0 || ids.length < 2 || !scroller || !(event.target as Element).closest('.box')) return;
    const from = ids.indexOf(id);
    const rows = ids.map((item) => rowOf(item)?.getBoundingClientRect() ?? new DOMRect());
    const own = rows[from];
    const start = event.clientY + scroller.scrollTop;
    const listeners = new AbortController();
    let current: Drag | undefined;
    let cancelled = false;
    const release = () => {
      settling.current = { id, top: rowOf(id)?.getBoundingClientRect().top };
      setDrag(undefined);
    };
    const end = (drop: boolean) => {
      listeners.abort();
      if (!current) return;
      // Thả chuột xong trình duyệt vẫn bắn click vào chính hàng đó, bỏ qua để không mở nhầm hộp thư.
      justDragged.current = true;
      setTimeout(() => { justDragged.current = false; });
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      if (cancelled) return;
      release();
      if (drop && current.to !== from) onReorder(moveItem(ids, from, current.to));
    };
    const options = { signal: listeners.signal, capture: true };
    window.addEventListener('pointermove', (move) => {
      const distance = move.clientY + scroller.scrollTop - start;
      if (cancelled || (!current && Math.abs(distance) < DRAG_AFTER_PX)) return;
      const offset = Math.min(Math.max(distance, rows[0].top - own.top), rows[rows.length - 1].bottom - own.bottom);
      current = { id, from, to: dropIndex(rows, from, offset), offset, size: own.height };
      setDrag(current);
    }, options);
    window.addEventListener('pointerup', () => end(true), options);
    window.addEventListener('pointercancel', () => end(false), options);
    window.addEventListener('keydown', (key) => {
      if (key.key !== 'Escape' || !current || cancelled) return;
      // Esc lúc đang kéo chỉ hủy kéo, không đóng popup.
      key.preventDefault();
      key.stopPropagation();
      cancelled = true;
      release();
    }, options);
  };

  const onKeyDown = (event: KeyboardEvent, id: string) => {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const from = ids.indexOf(id);
    const to = from + (event.key === 'ArrowUp' ? -1 : 1);
    if (to < 0 || to >= ids.length) return;
    settling.current = { id };
    onReorder(moveItem(ids, from, to));
  };

  const shiftOf = (index: number) => {
    if (!drag) return 0;
    if (index === drag.from) return drag.offset;
    if (index > drag.from && index <= drag.to) return -drag.size;
    return index < drag.from && index >= drag.to ? drag.size : 0;
  };

  return {
    listProps: {
      ref: listRef,
      'data-sorting': drag ? '' : undefined,
      onDragStart: (event: SyntheticEvent) => event.preventDefault(),
      onClickCapture: (event: MouseEvent) => { if (justDragged.current) event.stopPropagation(); },
    },
    rowProps: (id: string, index: number) => ({
      'data-row': id,
      'data-dragging': drag?.id === id ? '' : undefined,
      style: drag ? { transform: `translateY(${shiftOf(index)}px)` } : undefined,
      onPointerDown: (event: PointerEvent) => onPointerDown(event, id),
      onKeyDown: (event: KeyboardEvent) => onKeyDown(event, id),
    }),
  };
}
