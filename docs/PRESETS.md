# What the typeface presets were measured against

Iris draws every letter itself. No letter outline comes from another font. To keep the presets true to the
styles they stand for, each one was compared letter by letter (A to Z, a to z, 0 to 9) with an open font of
the same style, at the same capital height.

The last column says how much of a letter and its reference cover each other, as an average over all 62
characters: the shared area divided by the combined area. Strokes are thin, so a shift of half a stroke already
costs about a third of the score. "By eye" means that the letters are built differently on purpose, or that no open font of the style exists.

| Preset | Open reference font | Overlap |
| --- | --- | --- |
| Space Saga: Hollow Logo | none | by eye |
| Space Saga: Solid Logo | none | by eye |
| Space Saga: Opening Crawl | none | by eye |
| Starship Console | Michroma | 78 % |
| Space Age Tube | none | by eye |
| Synthwave Horizon | none | by eye |
| Neon Inline | none | by eye |
| Mecha Chamfer | none | by eye |
| Eighties Horror | none | by eye |
| Tribal Inline | none | by eye |
| Wizard Fantasy | none | by eye |
| Elven Uncial | Uncial Antiqua | by eye |
| Arcade Pixel | Press Start 2P | by eye |
| Digital Clock LCD | none | by eye |
| Hacker Terminal | Share Tech Mono | by eye |
| Superhero Comic | none | by eye |
| Street Poster Heavy | none | by eye |
| 70s Groovy Disco | Shrikhand | by eye |
| Newspaper Serif | Tinos | 74 % |
| Screen Serif | Gelasio | 72 % |
| French Renaissance | EB Garamond | 59 % |
| English Transitional | Libre Baskerville | 74 % |
| English Old Style | Libre Caslon Text | 74 % |
| Calligraphic Book | TeX Gyre Pagella | 69 % |
| Sturdy Reader | Merriweather | 72 % |
| Soft Reader | Lora | 75 % |
| High-Contrast Display | Playfair Display | 69 % |
| Fashion Didone | Libre Bodoni | 69 % |
| Delicate Display | Cormorant Garamond | 63 % |
| Roman Inscription | Cinzel | 66 % |
| Swiss Grotesque | Arimo | 87 % |
| Interface Sans | Inter | 88 % |
| Mechanical Sans | Roboto | 89 % |
| Open Humanist | Open Sans | 87 % |
| American Gothic | Libre Franklin | 85 % |
| Wide Screen Sans | DejaVu Sans | 86 % |
| Bauhaus Geometric | Jost | 86 % |
| Urban Geometric | Montserrat | 83 % |
| Circular Geometric | Poppins | 86 % |
| British Humanist | Cabin | 87 % |
| Flared Humanist | Marcellus | by eye |
| Friendly Humanist | Fira Sans | 84 % |
| Soft Rounded | Nunito | 85 % |
| Typewriter Mono | Courier Prime | 73 % |
| Code Mono | JetBrains Mono | 82 % |
| Engineer Mono | IBM Plex Mono | 82 % |
| Retro Mono | Space Mono | 78 % |
| Geometric Slab | Rokkitt | 78 % |
| Bracketed Slab | Besley | 74 % |
| Modern Slab | Roboto Slab | 82 % |
| Brush Script | Pacifico | by eye |
| Formal Calligraphy | Great Vibes | by eye |
| Bouncy Script | Dancing Script | by eye |
| Quick Handwriting | Caveat | by eye |
| Drafting Hand | Architects Daughter | by eye |
| Tall Condensed | Bebas Neue | 87 % |
| Heavy Compressed | Anton | 86 % |
| Web Condensed | Oswald | 86 % |
| Blackletter | UnifrakturCook | by eye |
| Military Stencil | Stardos Stencil | 75 % |
| Art Deco | Limelight | by eye |
| Western Slab | Smokum | by eye |

`web/data/type-fit.js` holds the result of the comparison: for each preset, a width factor and the side space of
every letter. The other values of a preset are in `web/js/app.js`.

Presets had other names up to version 0.2.0. Saved projects that use an old name still open with the same preset.
