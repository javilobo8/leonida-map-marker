import { memo } from 'react';
import { useAnnotations } from '../../annotations/store';
import { AlertIcon, CloudCheckIcon } from '../icons';

function SaveStatusImpl() {
  const storage = useAnnotations((s) => s.storage);
  const saveState = useAnnotations((s) => s.saveState);
  const loaded = useAnnotations((s) => s.loaded);

  if (!loaded) return <span className="save-status">Cargando…</span>;

  if (saveState === 'error') {
    return (
      <span className="save-status is-error" title="Se reintentará automáticamente. Hay copia en este navegador.">
        <AlertIcon width={15} height={15} />
        No se pudo guardar en el disco; reintentando
      </span>
    );
  }
  if (saveState === 'saving') return <span className="save-status">Guardando…</span>;

  return storage === 'file' ? (
    <span className="save-status" title="data/annotations.json">
      <CloudCheckIcon width={15} height={15} />
      Guardado en el disco
    </span>
  ) : (
    <span
      className="save-status is-warn"
      title="Sin servidor local: se guarda solo en este navegador. Exporta un JSON para tener copia."
    >
      <AlertIcon width={15} height={15} />
      Guardado solo en este navegador
    </span>
  );
}

export const SaveStatus = memo(SaveStatusImpl);
