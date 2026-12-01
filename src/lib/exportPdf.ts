// Export PDF des extractions : un relevé A4 prêt à imprimer ou à verser au
// dossier, composé avec pdf-lib (déjà utilisé pour l'extraction de pages).
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { LABEL_NOTE, sourceLine, type ExportContent } from './exportModel.ts';

// A4 en points, marges de 2 cm environ.
const W = 595.28;
const H = 841.89;
const MARGIN = 58;
const FOOT = 46; // réserve du pied de page
const TEXT_W = W - 2 * MARGIN;

const INK = rgb(0.1, 0.1, 0.1);
const GREY = rgb(0.4, 0.4, 0.4);
const RULE = rgb(0.6, 0.6, 0.6);

/**
 * Ramène le texte au jeu de caractères de la police (Times, WinAnsi) : les
 * polices standard d'un PDF ne connaissent pas tout Unicode, et pdf-lib lève
 * une erreur sur un caractère inconnu. Les lettres accentuées, « », œ, € et les
 * tirets y figurent ; le reste (ligatures « ﬁ », espaces fines, symboles
 * relevés par l'OCR) est décomposé ou, à défaut, remplacé par « ? ».
 */
function makeSanitizer(font: PDFFont) {
  const known = new Set(font.getCharacterSet());
  const cache = new Map<string, string>();
  const one = (ch: string): string => {
    const cp = ch.codePointAt(0)!;
    if (known.has(cp)) return ch;
    if (/\s/.test(ch)) return ' ';
    const hit = cache.get(ch);
    if (hit != null) return hit;
    // Décomposition de compatibilité : « ﬁ » → « fi », « ² » reste, « ǎ » → « a ».
    const dec = [...ch.normalize('NFKD')]
      .filter((d) => !/\p{M}/u.test(d))
      .map((d) => (known.has(d.codePointAt(0)!) ? d : ''))
      .join('');
    const res = dec || '?';
    cache.set(ch, res);
    return res;
  };
  return (s: string) => [...s.replace(/\t/g, '    ')].map(one).join('');
}

/** Espaces insécables : on ne coupe pas dessus, mais on les dessine comme une espace. */
const NBSP = /[   ]/g;

/** Coupe un paragraphe en lignes tenant dans la largeur donnée. */
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const fits = (s: string) => font.widthOfTextAtSize(s.replace(NBSP, ' '), size) <= width;
  const lines: string[] = [];
  let line = '';
  for (let word of text.split(' ').filter(Boolean)) {
    // Un « mot » plus large que la ligne (référence cadastrale, URL) est coupé net.
    while (!fits(word)) {
      if (line) {
        lines.push(line);
        line = '';
      }
      let n = word.length - 1;
      while (n > 1 && !fits(word.slice(0, n))) n--;
      lines.push(word.slice(0, n));
      word = word.slice(n);
    }
    const next = line ? `${line} ${word}` : word;
    if (fits(next)) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.map((l) => l.replace(NBSP, ' '));
}

/** Construit le PDF et renvoie ses octets. */
export async function buildPdf(content: ExportContent): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Extractions');
  pdf.setCreator('Simone');
  pdf.setProducer('Simone');
  pdf.setLanguage('fr-FR');

  const regular = await pdf.embedFont(StandardFonts.TimesRoman);
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const italic = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const clean = makeSanitizer(regular);

  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - MARGIN;

  const newPage = () => {
    page = pdf.addPage([W, H]);
    y = H - MARGIN;
  };
  /** Garantit `h` points disponibles avant le pied de page. */
  const need = (h: number) => {
    if (y - h < MARGIN + FOOT - 20) newPage();
  };

  interface Style {
    font: PDFFont;
    size: number;
    color?: ReturnType<typeof rgb>;
    /** Interligne, en multiple du corps. */
    leading?: number;
    /** Espace après le paragraphe. */
    after?: number;
    /** Lignes à garder avec ce paragraphe (pour ne pas laisser un titre en bas de page). */
    keepWith?: number;
  }

  /** Écrit un paragraphe, avec retour à la ligne et saut de page automatiques. */
  const write = (text: string, s: Style) => {
    const lh = s.size * (s.leading ?? 1.3);
    const lines = wrap(clean(text), s.font, s.size, TEXT_W);
    if (lines.length === 0) return;
    need(lh * Math.min(lines.length, 2) + (s.keepWith ?? 0) * 15);
    for (const l of lines) {
      need(lh);
      page.drawText(l, { x: MARGIN, y: y - s.size, size: s.size, font: s.font, color: s.color ?? INK });
      y -= lh;
    }
    y -= s.after ?? 0;
  };

  write('Extractions', { font: bold, size: 18, after: 2 });
  write(`Relevé établi avec Simone le ${content.date}`, { font: italic, size: 9, color: GREY, after: 4 });
  if (content.withNote) write(LABEL_NOTE, { font: italic, size: 9, color: GREY, after: 4 });

  for (const g of content.groups) {
    y -= 16;
    write(g.name, { font: bold, size: 13, after: 3, keepWith: 3 });
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: W - MARGIN, y },
      thickness: 0.6,
      color: RULE,
    });
    y -= 8;
    if (g.label) write(`Nature du document : ${g.label}`, { font: italic, size: 11, after: 2 });

    for (const c of g.caps) {
      y -= 8;
      write(sourceLine(c), { font: regular, size: 9, color: GREY, after: 1, keepWith: 2 });
      if (c.label?.trim()) write(c.label.trim(), { font: bold, size: 11, after: 1, keepWith: 1 });
      for (const line of c.text.split('\n')) {
        if (line.trim()) write(line, { font: regular, size: 11, after: 4 });
      }
    }
  }

  // Pied de page : « Simone — Extractions du … » à gauche, « n / N » à droite.
  const pages = pdf.getPages();
  const footLeft = clean(`Simone — Extractions du ${content.date}`);
  pages.forEach((p, i) => {
    const num = `${i + 1} / ${pages.length}`;
    p.drawLine({
      start: { x: MARGIN, y: MARGIN + 6 },
      end: { x: W - MARGIN, y: MARGIN + 6 },
      thickness: 0.4,
      color: RULE,
    });
    p.drawText(footLeft, { x: MARGIN, y: MARGIN - 6, size: 8, font: regular, color: GREY });
    p.drawText(num, {
      x: W - MARGIN - regular.widthOfTextAtSize(num, 8),
      y: MARGIN - 6,
      size: 8,
      font: regular,
      color: GREY,
    });
  });

  return pdf.save();
}
