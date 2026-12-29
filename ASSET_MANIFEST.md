# COPPERLINE — Asset Manifest

Complete inventory of locally included assets, code-generated visuals, external dependencies, and assets not yet available in this repository. No missing original files are invented or claimed as exported.

---

## 1. Local Photography (`src/assets/images/` — ~12 MB total)

All 15 active catalog images are bundled locally via static ES imports in `src/data/catalog.ts` (**zero external image CDN URLs**).

| File | Size | Status | Role / Scene |
|---|---|---|---|
| `copperline_hero_forest_1798412398139.jpg` | 530 KB | Active (`catalog.ts`) | Signature Forest Reserve hero bottle |
| `copperline_hero_copper_1798412398584.jpg` | 563 KB | Active (`catalog.ts`) | Heritage Copper hero bottle |
| `copperline_copper_collection_1798412399117.jpg` | 678 KB | Active (`catalog.ts`) | Copper drinkware collection |
| `copperline_corporate_gifting_1798412400229.jpg` | 667 KB | Active (`catalog.ts`, `giftLegacy`) | Corporate gifting heritage view |
| `copperline_craft_manufacturing_1798412401188.jpg` | 761 KB | Active (`catalog.ts`) | Craftsmanship / manufacturing concept |
| `copper_texture_macro_1798470789222.jpg` | 659 KB | Active (`catalog.ts`) | Brushed copper texture macro |
| `steel_finish_closeup_1798470789870.jpg` | 663 KB | Active (`catalog.ts`) | Stainless steel finish close-up |
| `forest_gift_box_open_1798470790602.jpg` | 861 KB | Active (`catalog.ts`) | Forest-green gift box open |
| `corporate_gift_hamper_1798470791136.jpg` | 687 KB | Active (`catalog.ts`) | Corporate gift hamper |
| `office_desk_lifestyle_1798470791642.jpg` | 704 KB | Active (`catalog.ts`) | Office desk lifestyle |
| `family_breakfast_copper_1798470793203.jpg` | 840 KB | Active (`catalog.ts`) | Family breakfast copper drinkware |
| `train_commute_scene_1798471506339.jpg` | 688 KB | Active (`catalog.ts`) | Train commute scene |
| `copper_craft_hands_1798471507573.jpg` | 773 KB | Active (`catalog.ts`) | Artisan copper craft hands |
| `graduation_gift_scene_1798471508908.jpg` | 717 KB | Active (`catalog.ts`) | Graduation gift scene |
| `travel_journey_scene_1798471509169.jpg` | 853 KB | Active (`catalog.ts`) | Travel & everyday carry scene |
| `copperline_lifestyle_commute_1798412400730.jpg` | 781 KB | Extra (unimported) | Retained legacy commute concept photo |

> Note: These are concept/generated preview images created inside the project, not final commercial studio photography of manufactured production units.

---

## 2. Fonts & External Typography Dependencies

### Locally Bundled Fonts (`public/assets/fonts/` — 264 KB total)
Referenced from `src/styles/main.css` via `/assets/fonts/*.ttf`:
- `DMMono-Regular.ttf` (49 KB)
- `DMSans-Regular.ttf` (72 KB)
- `DMSans-Medium.ttf` (72 KB)
- `DMSans-Bold.ttf` (71 KB)

### External URL Dependencies (`index.html`)
| Dependency | URL | Fallback |
|---|---|---|
| Google Fonts stylesheet (`Cormorant Garamond`, `Manrope`) | `https://fonts.googleapis.com/css2?...` | Falls back to `Georgia, serif` and local `DM Sans` |
| Google Fonts CDN preconnect | `https://fonts.gstatic.com` | Browser default offline fallback |
| Schema.org JSON-LD context (metadata only, not fetched) | `https://schema.org` | N/A |

No images, scripts, icons, or 3D models depend on external URLs. Icons are bundled from the npm package `lucide-react`.

---

## 3. Brand Marks, Favicons & Technical Illustrations

| Asset | Location | Format |
|---|---|---|
| Active favicon (SVG) | `public/favicon.svg` (384 B) | Standalone vector SVG |
| Active favicon (ICO) | `public/favicon.ico` & `favicon.ico` (266 KB each) | Binary ICO |
| Active logo (CL monogram, wordmark, maker's seal) | `src/components/BrandLogo.tsx` | Inline React/SVG component |
| 3 refined selectable logo options + foil/engraving/monochrome previews | `src/components/LogoComparisonStudio.tsx` | Inline React/SVG components |
| Bottle lid & seal engineering illustration | `src/components/LidEngineeringDiagram.tsx` | Inline React/SVG component |
| Bottle orthographic blueprint (sample `268 × 76 mm`) | `src/components/BrandIdentityStudioView.tsx` | Inline React/SVG component |
| Brand palette, typography & tokens | `src/styles/main.css` & `docs/BRAND_GUIDELINES.md` | CSS `@theme` / Markdown |

---

## 4. 3D Studio & Procedural Textures (`src/three/`)

No external or binary `.glb`/`.gltf`/`.obj`/`.hdr` files are included in this export.
The 3D studio generates geometry and metal/paper/foil canvas textures procedurally at runtime:
- `src/three/bottleModel.ts` — Procedural bottle silhouette, lid, gasket, collar, and carry loop
- `src/three/giftBoxModel.ts` — Procedural forest-green presentation box, ivory cradle, cup, card, and care guide
- `src/three/textures.ts` — Procedural brushed metal, matte powder coat, copper grain, engraving, and foil textures
- `src/three/studioEngine.ts` — Three.js scene, lighting, orbit controls, animation, and local `.glb`/`.gltf` uploader
- `src/three/soundEngine.ts` — Optional Web Audio API synthesized lid/box feedback (muted by default)

---

## 5. Missing / Pending Assets (Not Included in Export)

These items do **not** exist in the project yet and must be sourced, exported, or approved separately before production launch:
- **Standalone print/vector brand files** (`.ai`, `.eps`, `.pdf`, `.fig`, CMYK/Pantone foil stamping dies, and standalone `.svg` exports for each of the 3 comparison logos after final selection)
- **Final trademark-cleared logo decision** (current active logo preserved pending selection)
- **Production `.glb` / `.gltf` CAD models** from your bottle manufacturer
- **Offline `.woff2` copies** of `Cormorant Garamond` and `Manrope` (if you want zero reliance on Google Fonts CDN)
- **Physical studio photography** of manufactured sample units across all 5 finishes
- **Independent food-contact / thermal / leak-test lab certificates**
- **Real customer reviews** (none invented)
