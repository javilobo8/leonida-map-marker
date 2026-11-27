import { parseDocument } from './schema';
import { useAnnotations } from './store';
import { useUi } from '../state/ui';
import type { AnnotationsDocument } from './types';
import { plural } from '../components/format';

export function exportAnnotations() {
  const { annotations, updatedAt } = useAnnotations.getState();
  const doc: AnnotationsDocument = { version: 1, updatedAt: updatedAt || Date.now(), annotations };
  const blob = new Blob([`${JSON.stringify(doc, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `leonida-anotaciones-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  useUi.getState().showToast(`${plural(annotations.length, 'anotación exportada', 'anotaciones exportadas')}`);
}

export async function importAnnotations(file: File) {
  const ui = useUi.getState();
  try {
    const doc = parseDocument(JSON.parse(await file.text()));
    if (!doc) throw new Error('format');
    if (doc.annotations.length === 0) {
      ui.showToast('El archivo no contiene anotaciones válidas.');
      return;
    }
    const { added, updated } = useAnnotations.getState().importMany(doc.annotations);
    ui.showToast(
      `Importadas: ${plural(added, 'nueva', 'nuevas')}${updated ? `, ${plural(updated, 'actualizada', 'actualizadas')}` : ''}`,
    );
  } catch {
    ui.showToast('No se pudo leer el archivo. Debe ser un JSON exportado desde este mapa.');
  }
}
