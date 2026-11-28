import { useEffect } from 'react';
import { useUi } from '../state/ui';
import { getMap } from '../annotations/actions';

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

/**
 * Global keyboard shortcuts. Ignored while typing in a field.
 *   N  new annotation      /  search      L  show/hide panel      Z  zones
 *   Esc cancel placing, close the open annotation
 */
export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTyping(e.target)) return;
      const ui = useUi.getState();

      switch (e.key) {
        case 'n':
        case 'N':
          if (!ui.draft) {
            e.preventDefault();
            if (ui.placing) ui.cancelPlacing();
            else ui.startPlacing();
          }
          break;
        case '/':
          // Never discard an open editor.
          if (ui.draft) return;
          e.preventDefault();
          ui.focusSearch();
          break;
        case 'l':
        case 'L':
          if (ui.draft) return;
          e.preventDefault();
          ui.setPanelOpen(!ui.panelOpen);
          break;
        case 'z':
        case 'Z':
          e.preventDefault();
          ui.setRegionsOnMap(!ui.regionsOnMap);
          break;
        case 'Escape':
          if (ui.menu) return;
          if (ui.placing) ui.cancelPlacing();
          else if (ui.selectedId && !ui.draft) ui.select(null);
          else if (ui.selectedEggId) ui.selectEgg(null);
          getMap()?.getCanvas().focus({ preventScroll: true });
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
