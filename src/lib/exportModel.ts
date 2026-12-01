// Modèle commun à tous les formats d'export : les extractions regroupées par
// document puis par page. Sans dépendance au navigateur (contrôlable sous Node).
import type { Capture } from './types.ts';

export interface DocRef {
  id: string;
  name: string;
}

/** Nature des documents (« Titre de propriété »…), par identifiant de document. */
export type DocLabels = Record<string, string>;

export interface ExportGroup {
  /** Nom du document source. */
  name: string;
  /** Nature du document, posée par le notaire ('' si aucune). */
  label: string;
  caps: Capture[];
}

/** Préambule à l'intention de l'IA (ou du lecteur) qui lira le fichier. */
export const LABEL_NOTE =
  'Les mentions « Nature du document » et « Étiquette » ont été posées par le notaire : ' +
  'elles qualifient l\'information extraite et priment sur toute déduction.';

export const METHOD_LABEL: Record<string, string> = {
  texte: 'texte natif',
  ocr: 'OCR',
  erreur: 'erreur',
  'en-cours': 'en cours',
};

/** « Page 3 · OCR 92 % » — la ligne de provenance d'une extraction. */
export function sourceLine(c: Capture): string {
  const conf = c.status === 'ocr' && c.confidence != null ? ` ${c.confidence} %` : '';
  return `Page ${c.page} · ${METHOD_LABEL[c.status] ?? c.status}${conf}`;
}

/**
 * Regroupe les extractions par document (ordre d'ouverture), puis par page.
 * Les documents fermés mais dont des extractions subsistent sont conservés,
 * placés après les documents encore ouverts.
 */
export function grouped(captures: Capture[], docs: DocRef[], labels: DocLabels): ExportGroup[] {
  const order = new Map<string, number>();
  const names = new Map<string, string>();
  docs.forEach((d, i) => {
    order.set(d.id, i);
    names.set(d.id, d.name);
  });
  let extra = docs.length;
  for (const c of captures) {
    if (!order.has(c.docId)) {
      order.set(c.docId, extra++);
      names.set(c.docId, c.docName);
    }
  }

  const byDoc = new Map<string, Capture[]>();
  for (const c of captures) {
    if (!c.text) continue; // on n'exporte que les extractions abouties
    const arr = byDoc.get(c.docId) ?? [];
    arr.push(c);
    byDoc.set(c.docId, arr);
  }

  return [...byDoc.entries()]
    .sort((a, b) => (order.get(a[0])! - order.get(b[0])!))
    .map(([docId, caps]) => ({
      name: names.get(docId) ?? caps[0]?.docName ?? 'Document',
      label: labels[docId]?.trim() || '',
      caps: caps.sort((a, b) => a.page - b.page || a.createdAt - b.createdAt),
    }));
}

/** Date et heure de génération, « 01/12/2026 14:05 ». */
export function stamp(): string {
  const fmt = new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  return fmt.format(new Date());
}

export function hasLabels(captures: Capture[], labels: DocLabels): boolean {
  return captures.some((c) => c.text && c.label?.trim()) || Object.values(labels).some((l) => l.trim());
}

/** Tout ce dont un format a besoin pour se construire. */
export interface ExportContent {
  groups: ExportGroup[];
  /** Date de génération, déjà mise en forme. */
  date: string;
  /** Vrai si le préambule sur les étiquettes doit figurer. */
  withNote: boolean;
}

export function exportContent(captures: Capture[], docs: DocRef[], labels: DocLabels = {}): ExportContent {
  return { groups: grouped(captures, docs, labels), date: stamp(), withNote: hasLabels(captures, labels) };
}
