// Contrôle des exports Word et PDF (src/lib/exportDocx.ts, src/lib/exportPdf.ts).
//   npm run check:export [dossier]
// Avec un dossier en argument, les deux fichiers y sont écrits pour les ouvrir.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { exportContent } from '../src/lib/exportModel.ts';
import { buildDocx } from '../src/lib/exportDocx.ts';
import { buildPdf } from '../src/lib/exportPdf.ts';
import type { Capture } from '../src/lib/types.ts';

let n = 0;
const cap = (docId: string, page: number, text: string, extra: Partial<Capture> = {}): Capture => ({
  id: `c${n}`, docId, docName: `${docId}.pdf`, page, status: 'texte', text, createdAt: n++, ...extra,
});

const long = Array.from({ length: 60 }, (_, i) =>
  `Alinéa ${i + 1}. Le vendeur déclare que le bien est libre de toute location, occupation ou réquisition, ` +
  'et qu’il n’existe à sa connaissance aucun obstacle à la vente — ce que l’acquéreur reconnaît.').join('\n');

const captures: Capture[] = [
  cap('titre', 3, 'Me DUPONT, notaire à Paris (5ᵉ), le 1er mars 2019 — prix : 450 000,00 €', { label: 'Origine de propriété' }),
  cap('titre', 1, 'Lot n° 12 : un appartement « traversant » & ses <dépendances>\n\nSecond alinéa\tavec tabulation.'),
  // Caractères hors du jeu des polices standard : ligature, espace fine, flèche, idéogramme, émoji.
  cap('etat-date', 2, 'ﬁnancement → 1 234,56 € ; œuvre ; 中文 ; 😀 ; x² ; ǎ', { status: 'ocr', confidence: 87, label: 'Fonds de travaux' }),
  cap('etat-date', 4, 'A'.repeat(400)), // « mot » plus large que la ligne
  cap('etat-date', 5, long),
  cap('etat-date', 6, '', { status: 'erreur' }), // sans texte : non exporté
];
const docs = [{ id: 'titre', name: 'titre.pdf' }, { id: 'etat-date', name: 'etat-date.pdf' }];
const content = exportContent(captures, docs, { titre: 'Titre de propriété' });

let failed = 0;
const check = (label: string, ok: boolean) => {
  if (!ok) failed++;
  console.log(`${ok ? '✓' : '✗'} ${label}`);
};

// --- Word
const docx = buildDocx(content);
const raw = new TextDecoder().decode(docx); // ZIP non compressé : le XML y est lisible
check('docx : signature ZIP', docx[0] === 0x50 && docx[1] === 0x4b && docx[2] === 3 && docx[3] === 4);
check('docx : pièces présentes', ['[Content_Types].xml', 'word/document.xml', 'word/styles.xml'].every((f) => raw.includes(f)));
check('docx : texte échappé', raw.includes('« traversant » &amp; ses &lt;dépendances&gt;'));
check('docx : étiquette et nature', raw.includes('Origine de propriété') && raw.includes('Titre de propriété'));
check('docx : pages triées (p. 1 avant p. 3)', raw.indexOf('Lot n° 12') < raw.indexOf('Me DUPONT'));
check('docx : extraction vide écartée', !raw.includes('Page 6'));
check('docx : tabulation', raw.includes('<w:tab/>'));

// --- PDF
const pdf = await buildPdf(content);
const loaded = await PDFDocument.load(pdf);
check('pdf : se recharge', loaded.getPageCount() > 0);
check('pdf : plusieurs pages pour un long relevé', loaded.getPageCount() >= 3);
check('pdf : format A4', Math.round(loaded.getPage(0).getWidth()) === 595);

// Relevé sans étiquette ni nature : pas de préambule.
const bare = exportContent([cap('x', 1, 'Texte seul')], [], {});
check('sans étiquette : pas de préambule', !bare.withNote && !new TextDecoder().decode(buildDocx(bare)).includes('posées par le notaire'));

const dir = process.argv[2];
if (dir) {
  writeFileSync(join(dir, 'extractions.docx'), docx);
  writeFileSync(join(dir, 'extractions.pdf'), pdf);
  console.log(`Fichiers écrits dans ${dir}`);
}

if (failed) {
  console.error(`\n${failed} contrôle(s) en échec`);
  process.exit(1);
}
console.log('\nExports Word et PDF : conformes');
