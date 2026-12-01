import type { Capture } from './types';
import { pickSaveLocation, writeToHandle, downloadFile } from './save';
import {
  grouped, stamp, hasLabels, exportContent, LABEL_NOTE, METHOD_LABEL,
  type DocRef, type DocLabels,
} from './exportModel';

export type { DocRef, DocLabels };

export type ExportFormat = 'txt' | 'md' | 'docx' | 'pdf';

/** Libellé de chaque format, tel qu'il s'affiche (bouton, message). */
export const FORMAT_LABEL: Record<ExportFormat, string> = {
  txt: '.txt',
  md: '.md',
  docx: 'Word',
  pdf: 'PDF',
};

export function buildText(captures: Capture[], docs: DocRef[], labels: DocLabels = {}): string {
  const groups = grouped(captures, docs, labels);
  const out: string[] = [`Simone — Extractions`, `Généré le ${stamp()}`];
  if (hasLabels(captures, labels)) out.push(LABEL_NOTE);
  out.push('='.repeat(48), '');
  for (const g of groups) {
    out.push(`## ${g.name}`);
    if (g.label) out.push(`Nature du document : ${g.label}`);
    out.push('');
    for (const c of g.caps) {
      const conf = c.status === 'ocr' && c.confidence != null ? ` ${c.confidence}%` : '';
      out.push(`[Page ${c.page} · ${METHOD_LABEL[c.status] ?? c.status}${conf}]`);
      if (c.label?.trim()) out.push(`Étiquette : ${c.label.trim()}`);
      out.push(c.text, '');
    }
  }
  return out.join('\n').trimEnd() + '\n';
}

export function buildMarkdown(captures: Capture[], docs: DocRef[], labels: DocLabels = {}): string {
  const groups = grouped(captures, docs, labels);
  const out: string[] = [`# Simone — Extractions`, '', `*Généré le ${stamp()}*`, ''];
  if (hasLabels(captures, labels)) out.push(`> ${LABEL_NOTE}`, '');
  for (const g of groups) {
    out.push(`## ${g.name}`, '');
    if (g.label) out.push(`**Nature du document :** ${g.label}`, '');
    for (const c of g.caps) {
      const conf = c.status === 'ocr' && c.confidence != null ? ` (${c.confidence} %)` : '';
      out.push(`### Page ${c.page} — ${METHOD_LABEL[c.status] ?? c.status}${conf}`, '');
      if (c.label?.trim()) out.push(`**Étiquette :** ${c.label.trim()}`, '');
      // Le texte tel quel ; les sauts de ligne sont préservés.
      out.push(c.text, '');
    }
  }
  return out.join('\n').trimEnd() + '\n';
}

function fileStamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

export type ExportResult = 'saved' | 'downloaded' | 'cancelled' | 'empty';

const FILE_TYPES: Record<ExportFormat, { mime: string; ext: string }> = {
  txt: { mime: 'text/plain', ext: '.txt' },
  md: { mime: 'text/markdown', ext: '.md' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: '.docx' },
  pdf: { mime: 'application/pdf', ext: '.pdf' },
};

/**
 * Génère le fichier d'export et l'enregistre (boîte « Enregistrer sous… » si
 * disponible, sinon téléchargement). Retourne 'empty' s'il n'y a rien à exporter.
 *
 * .txt et .md sont destinés à être relus par une IA ; Word et PDF sont la
 * version à lire, imprimer ou verser au dossier. Même contenu, même ordre.
 */
export async function exportCaptures(
  format: ExportFormat,
  captures: Capture[],
  docs: DocRef[],
  labels: DocLabels = {},
): Promise<ExportResult> {
  const hasContent = captures.some((c) => c.text);
  if (!hasContent) return 'empty';
  const { mime, ext } = FILE_TYPES[format];
  const name = `simone-extractions-${fileStamp()}${ext}`;

  // Choix de l'emplacement PENDANT le clic, avant de composer le fichier (les
  // modules Word et PDF sont chargés à la demande) : sinon l'activation
  // utilisateur expire et le sélecteur ne s'ouvre plus.
  const handle = await pickSaveLocation(name, mime, { [mime]: [ext] });
  if (handle === 'cancelled') return 'cancelled';

  let data: string | Uint8Array;
  if (format === 'md') data = buildMarkdown(captures, docs, labels);
  else if (format === 'txt') data = buildText(captures, docs, labels);
  else if (format === 'docx') {
    const { buildDocx } = await import('./exportDocx');
    data = buildDocx(exportContent(captures, docs, labels));
  } else {
    const { buildPdf } = await import('./exportPdf');
    data = await buildPdf(exportContent(captures, docs, labels));
  }

  if (handle) {
    await writeToHandle(handle, data);
    return 'saved';
  }
  downloadFile(name, data, typeof data === 'string' ? `${mime};charset=utf-8` : mime);
  return 'downloaded';
}
