# Simone

**Simone** est une visionneuse PDF pensée pour le notariat : on ouvre plusieurs
documents, on **surligne une zone à la souris**, et le logiciel en extrait le
texte.

Le principe de fond : garder l'humain dans la boucle. On lit soi-même le
document ; on ne demande à la machine d'extraire **que** ce qu'on désigne. Aucune
IA ne parcourt seule des centaines de pages.

## Ce qui la distingue

- **Extraction intelligente selon le document.** Si la zone surlignée contient
  une couche texte (acte natif, PDF généré), le texte est lu directement —
  instantané et parfait, sans OCR. Ce n'est que sur une image scannée (pas de
  texte sélectionnable) que l'OCR **Tesseract** prend le relais — ou lorsque la
  couche texte est inexploitable, ce que Simone détecte au lieu de restituer
  une bouillie de lettres.
- **Juste les mots surlignés, même en texte justifié.** Un acte justifié est le
  cas difficile : la couche texte y rend souvent la ligne imprimée entière en
  un seul bloc, et la coupe à chaque exposant ou passage en gras sans dire s'il
  y avait une espace. Simone replace chaque lettre d'après sa chasse pour ne
  garder que les mots réellement sous le trait, et déduit les espaces de
  l'écart mesuré entre les fragments — « Me DUPONT le 1er mars » et non
  « M e DUPONT le 1 er mars ». Les documents justifiés en
  écartant les lettres (« L e p r i x ») sont resserrés.
- **OCR soigné.** La zone n'est pas recadrée depuis l'affichage : elle est
  **re-rendue à ~300 DPI directement depuis le PDF**, prétraitée (niveaux de gris
  + étirement de contraste), et Tesseract est réglé selon la forme de la zone
  (ligne unique ou bloc). Une **vignette** de la zone accompagne chaque
  extraction pour vérification d'un coup d'œil.
- **Texte au fil, sans la mise en page.** Un mot coupé en fin de ligne est
  recollé (« esca- » + « lier » → « escalier », et non « esca lier »), les
  retours à la ligne de justification redeviennent des espaces, les élisions
  coupées (« l' » + « appartement ») sont réunies. Les traits d'union légitimes
  sont préservés (« sous-sol », « rez-de-chaussée », « celui-ci »,
  « Saint-Denis », « article L. 121-1 »). Seuls les alinéas et les énumérations
  survivent ; un bouton **Copier au fil** met le passage sur une seule ligne
  pour les champs qui n'acceptent pas de retour à la ligne.
- **100 % sur le poste.** Le rendu (pdf.js) comme la reconnaissance de texte
  (tesseract.js en WebAssembly, modèles français + anglais) tournent
  entièrement dans le navigateur. **Aucun document n'est envoyé sur Internet** —
  indispensable pour le secret professionnel. Fonctionne hors-ligne.
- **Plusieurs PDF en onglets**, zoom, ordre de lecture reconstitué.
- **Bloc-notes partagé + export.** Les extractions de tous les PDF ouverts
  s'accumulent dans le panneau de droite (chacune étiquetée `document · page`).
  Un export en bas génère un fichier **`.txt` ou `.md`** (pour l'IA qui le
  relira), **Word (`.docx`)** ou **PDF** (pour relire, imprimer ou verser au
  dossier), regroupé par document puis par page, avec la méthode et le taux de
  confiance. Le Word et le PDF sont composés sur le poste, comme le reste.

- **Étiquettes.** Chaque extraction reçoit une étiquette qui qualifie
  l'information (« Immatriculation de la copropriété », « État civil —
  vendeur ») : le champ prend la main dès la capture et propose d'emblée les
  étiquettes courantes ; la frappe filtre quelque 170 étiquettes toutes
  faites, sans tenir compte des accents (« etat acq » → « État civil —
  acquéreur »). Entrée valide le texte tel qu'il est saisi ; Tab reprend la
  suggestion (la première, ou celle choisie avec ↑ ↓) et Entrée la valide
  alors : la main revient au document. Chaque document peut aussi recevoir sa nature (« Titre de
  propriété », « État daté »). Les étiquettes employées sont mémorisées sur le
  poste et reproposées en tête. Le paragraphe à ajouter au skill de lecture
  des exports est dans `docs/skill-lecture-extractions-etiquettes.md`. À l'export, elles figurent sous la forme `Nature du document : …`
  et `Étiquette : …`, pour que l'IA qui lira le fichier sache ce qu'elle reçoit.

Inspiration : [NormCap](https://github.com/dynobo/normcap), transposé du geste
« capture d'écran » vers « zone d'un PDF ».

## Stack

Vite + React + TypeScript · [pdf.js](https://mozilla.github.io/pdf.js/) ·
[tesseract.js](https://tesseract.projectnaptha.com/)

## Développer

```bash
npm install        # installe + vendorise les assets OCR (mode hors-ligne)
npm run dev        # serveur de dev
npm run build      # build de production (typecheck + bundle)
npm run preview    # sert le build
npm run check:reflow  # contrôle les règles de recollage des mots coupés
npm run check:extract # contrôle l'assemblage du texte natif (couches réelles)
npm run check:export  # contrôle les exports Word et PDF
```

### Données OCR hors-ligne

Le `postinstall` (`scripts/vendor-tesseract.mjs`) copie le cœur WASM de
Tesseract et récupère les données de langue (`fra`, `eng`) depuis le registre
npm vers `public/tesseract` et `public/tessdata`. Ces fichiers sont volumineux
et donc hors du dépôt (`.gitignore`). Si le vendoring échoue (réseau
indisponible), l'app retombe automatiquement sur le CDN de Tesseract au runtime ;
relancer `node scripts/vendor-tesseract.mjs` complète l'installation.

## Utilisation

1. **Ouvrir des PDF** (bouton en haut à droite, sélection multiple possible).
2. **Choisir l'outil** (en haut à droite, ou touches `S` / `C`) :
   - **Surligneur** (`S`) — trait de marqueur jaune à main levée, pour passer
     vite sur une ligne ;
   - **Cadre** (`C`) — rectangle en pointillés, pour délimiter précisément un
     bloc, un tampon ou un tableau.
3. **Marquer le passage** à extraire en glissant la souris.
4. Le texte apparaît dans le panneau de droite, avec la méthode utilisée
   (`texte natif` ou `OCR` + taux de confiance). Copier ou exporter au besoin.

## Statut

Prototype fonctionnel (Alpha). Vérifié de bout en bout : extraction de texte
natif et OCR sur document scanné. Standalone — sans lien avec le reste de henri
pour l'instant ; extractible en dépôt distinct via `git subtree split` le moment
venu.

## Pistes suivantes

- Calibrer le prétraitement OCR sur de vrais documents scannés.
- Empaquetage en application de bureau (Tauri) pour un vrai lecteur natif.
