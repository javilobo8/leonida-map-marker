import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMap } from 'react-map-gl/maplibre';
import { CheckIcon, CopyIcon, CrosshairIcon, EditIcon, PinPlusIcon, TrashIcon, ZoomHereIcon } from './icons';
import { formatCoords } from './format';
import { useUi } from '../state/ui';
import { useAnnotation } from '../annotations/query';
import {
  copyCoords,
  createDraftAt,
  deleteAnnotation,
  editAnnotation,
  focusAnnotation,
  toggleCompleted,
} from '../annotations/actions';
import { MAX_ZOOM } from '../map/config';
import { prefersReducedMotion } from '../map/camera';
import { useT } from '../i18n';

interface Item {
  label: string;
  icon: React.ReactNode;
  run: () => void;
  danger?: boolean;
}

function ContextMenuImpl() {
  const t = useT();
  const menu = useUi((s) => s.menu);
  const closeMenu = useUi((s) => s.closeMenu);
  const annotation = useAnnotation(menu?.annotationId ?? null);
  const { main } = useMap();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  // Keep the menu inside the viewport, then focus the first item.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!menu || !el) return;
    const { width, height } = el.getBoundingClientRect();
    const margin = 12;
    setPos({
      left: Math.max(margin, Math.min(menu.x, window.innerWidth - width - margin)),
      top: Math.max(margin, Math.min(menu.y, window.innerHeight - height - margin)),
    });
    el.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeMenu();
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        const next = (index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items[next]?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) closeMenu();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPointer, true);
    };
  }, [menu, closeMenu]);

  useEffect(() => {
    if (!menu) setPos(null);
  }, [menu]);

  if (!menu) return null;
  const map = main?.getMap();
  const { lng, lat } = menu;
  // While an annotation is being edited, starting another would discard it.
  const editing = useUi.getState().draft !== null;

  const items: Item[] = annotation
    ? [
        {
          label: annotation.completed ? t('menu.markPending') : t('menu.markDone'),
          icon: <CheckIcon width={17} height={17} />,
          run: () => toggleCompleted(annotation.id),
        },
        { label: t('menu.details'), icon: <CrosshairIcon width={17} height={17} />, run: () => focusAnnotation(annotation.id, { fly: false }) },
        { label: t('menu.edit'), icon: <EditIcon width={17} height={17} />, run: () => editAnnotation(annotation.id) },
        {
          label: t('menu.copyCoords'),
          icon: <CopyIcon width={17} height={17} />,
          run: () => copyCoords(annotation.lng, annotation.lat),
        },
        { label: t('menu.delete'), icon: <TrashIcon width={17} height={17} />, run: () => deleteAnnotation(annotation.id), danger: true },
      ]
    : [
        ...(editing
          ? [{ label: t('menu.moveHere'), icon: <PinPlusIcon width={17} height={17} />, run: () => useUi.getState().moveDraft(lng, lat) }]
          : [{ label: t('menu.addHere'), icon: <PinPlusIcon width={17} height={17} />, run: () => createDraftAt(lng, lat) }]),
        { label: t('menu.copyCoords'), icon: <CopyIcon width={17} height={17} />, run: () => copyCoords(lng, lat) },
        {
          label: t('menu.centerHere'),
          icon: <CrosshairIcon width={17} height={17} />,
          run: () => map?.easeTo({ center: [lng, lat], duration: prefersReducedMotion() ? 0 : 450 }),
        },
        {
          label: t('menu.zoomHere'),
          icon: <ZoomHereIcon width={17} height={17} />,
          run: () =>
            map?.easeTo({
              center: [lng, lat],
              zoom: Math.min(MAX_ZOOM, map.getZoom() + 2),
              duration: prefersReducedMotion() ? 0 : 500,
            }),
        },
      ];

  return (
    <div
      ref={ref}
      className="ctx glass"
      role="menu"
      aria-label={annotation ? annotation.title : t('menu.mapOptions')}
      style={{ left: pos?.left ?? menu.x, top: pos?.top ?? menu.y, visibility: pos ? 'visible' : 'hidden' }}
    >
      <div className="ctx__head">{annotation ? annotation.title : formatCoords(menu)}</div>
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          className={item.danger ? 'ctx__item is-danger' : 'ctx__item'}
          onClick={() => {
            closeMenu();
            item.run();
          }}
        >
          {item.icon}
          {item.label}
        </button>
      ))}
    </div>
  );
}

export const ContextMenu = memo(ContextMenuImpl);
