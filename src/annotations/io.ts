import { parseDocument } from './schema';
import { useAnnotations } from './store';
import { useUi } from '../state/ui';
import type { AnnotationsDocument } from './types';
import { t } from '../i18n';

export function exportAnnotations() {
  const { annotations, eggs, updatedAt } = useAnnotations.getState();
  const doc: AnnotationsDocument = { version: 1, updatedAt: updatedAt || Date.now(), annotations, eggs };
  const blob = new Blob([`${JSON.stringify(doc, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${t('export.filename')}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  useUi.getState().showToast(t('toast.exported', { n: annotations.length }));
}

export async function importAnnotations(file: File) {
  const ui = useUi.getState();
  try {
    const doc = parseDocument(JSON.parse(await file.text()));
    if (!doc) throw new Error('format');
    if (doc.annotations.length === 0 && Object.keys(doc.eggs).length === 0) {
      ui.showToast(t('toast.importEmpty'));
      return;
    }
    const { added, updated } = useAnnotations.getState().importMany(doc.annotations, doc.eggs);
    ui.showToast(t('toast.imported', { added, updated }));
  } catch {
    ui.showToast(t('toast.importFailed'));
  }
}
