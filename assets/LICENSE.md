# Ötüken assets - licences

The game's **code** is under the GNU AGPL v3 (see `LICENSE` in the repository root); it is a modified version, changed since
December 2026, of an open-source game under the same licence. The files in `assets/`
are **not** covered by the AGPL; each group has its own licence:

| Folder | Licence |
|---|---|
| `assets/models/units/` (people, beasts, titans, siege engines), `assets/models/yapi/` (ships, the first harbour, the titans' gate, the peoples' crests) | Made for Ötüken in December 2026: concept pictures generated with ChatGPT, turned into 3D with the local TRELLIS model, cut, cleaned and lightened with `tools/make-units.py`, `tools/make-buildings.py`; the dragons, birds, cave serpents, caves and pasture animals are modelled in code by `tools/make-beasts.py` and the priests' clothes by `tools/make-priests.py`; `yapi/otuken.glb` (the titan gate) is modelled in Blender. The siege engines are built in code by `tools/make-siege.py`; the buildings and `assets/models/sur/` (walls and towers) are laid out by `tools/make-houses.py` and `tools/make-walls.py`, with surfaces painted over from `tools/malzeme.webp`, a sheet of materials generated with Gemini. The headgear of `filsurucu` was redrawn by hand. Licence: [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), full text in `LICENSE-CC-BY-NC-SA-4.0.txt`. No commercial use. Share changes under the same licence. |
| `assets/models/0/` to `assets/models/4/` (buildings, walls, gates and towers) | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), full text in `LICENSE-CC-BY-NC-SA-4.0.txt`. Taken from https://github.com/mrtdemissek/otuken (December 2026); that project's credit: "Aevum" (https://github.com/flickrz/aevum-rts). Changed here by `tools/import-models.mjs`: paving stones, flag poles and some ornaments left out, wolf heads marked, roof patterns toned down, pictures enlarged. No commercial use. Share changes under the same licence. |
| `assets/cards/`, `assets/ui/`, `assets/icons/img/` (cards, emblems, frames, logo, banners, map pictures `ui/haritalar/`, painted icons) | Made for Ötüken in December 2026, generated with ChatGPT and Gemini from the project's own descriptions, then cut and retouched; the building icons are cut from such a sheet by `tools/cut-icons.py`. Free to use with this game; the logo is not licensed for forks. |
| `assets/ui/karsilama/` (the welcome film `film`, `kucuk`, `dik`, its first picture `bozkir-gunduz`, the rune line `soz`) and `tools/karsilama-film/model/` (what it is drawn from: rider, giant, balbal, sky `gok`, grass `cimen`, banner, runes) | Made for Ötüken in December 2026: concept pictures generated with ChatGPT and Gemini from the project's own descriptions, turned into 3D with the local TRELLIS model, finished in Blender (`tools/make-welcome.py`, `tools/make-welcome-art.py`). `soz.webp` is line 22 of the east side of the Kül Tigin stele (732, public domain), read from tr.wikisource.org and drawn with Segoe UI Historic |
| `assets/textures/ground/`, `assets/models/trees/doga.json` (ground pictures, rocks, crags, deposits) | Modelled in Blender for Ötüken, December 2026 (`tools/make-ground.py`, `tools/pack-ground.py`, `tools/make-nature.py`). Free to use with the game's code |
| `assets/cursors/` (mouse pointers) | Drawn for Ötüken by `tools/make-cursors.py`, December 2026. Free to use with the game's code |
| Fonts (loaded from Google Fonts, not stored here) | SIL Open Font License 1.1 |
| `assets/sfx/` | Per file, see `assets/sfx/LICENSES.md` |
| `assets/textures/painted/` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), "Hand Painted Tiling Textures" by beefpuppy (https://beefpuppy.itch.io/hptt), downscaled; see `LICENSE.txt` there |
| `assets/textures/stylized/` | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), Stylized Textures (stylizedtextures.com), see `assets/textures/stylized/LICENSE.txt` |

**Sounds marked LIB or KIT in `assets/sfx/LICENSES.md` are not in the public repository.** They come from a free
sound pack that grants no licence to redistribute it, so only the official game ships them. Without them the game
simply plays nothing for those cues. Contributions of CC0 replacements are welcome (kenney.nl and opengameart.org
have good packs).

The name "Ötüken" and its logo are not licensed under any of the above. Forks must use a different name.
