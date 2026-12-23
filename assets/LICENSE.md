# Ötüken assets - licences

The game's **code** is under the GNU AGPL v3 (see `LICENSE` in the repository root). The files in `assets/`
are **not** covered by the AGPL; each group has its own licence:

| Folder | Licence |
|---|---|
| `assets/models/` (3D buildings, walls, trees) | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), full text in `LICENSE-CC-BY-NC-SA-4.0.txt`. Credit: "Aevum" (https://github.com/flickrz/aevum-rts), changed for Ötüken. No commercial use. Share changes under the same licence. |
| `assets/models/units/` (people, beasts, titans) and `assets/models/yapi/` (buildings) | Made for Ötüken in December 2026: concept pictures generated with ChatGPT, turned into 3D with the local TRELLIS model, cut, cleaned and lightened with `tools/make-units.py`, `tools/make-buildings.py`; the dragons, birds and cave serpents are modelled in code by `tools/make-beasts.py`. Same terms as the models above. |
| `assets/cards/`, `assets/ui/`, `assets/icons/img/` (cards, emblems, frames, logo, banners, welcome pictures, painted icons) | Made for Ötüken in December 2026, generated with ChatGPT from the project's own descriptions, then cut and retouched. Free to use with this game; the logo is not licensed for forks. |
| `assets/textures/ground/`, `assets/models/trees/doga.json` (ground pictures, rocks, crags, deposits) | Modelled in Blender for Ötüken, December 2026 (`tools/make-ground.py`, `tools/pack-ground.py`, `tools/make-nature.py`). Free to use with the game's code |
| Fonts (loaded from Google Fonts, not stored here) | SIL Open Font License 1.1 |
| `assets/sfx/` | Per file, see `assets/sfx/LICENSES.md` |
| `assets/textures/painted/` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), "Hand Painted Tiling Textures" by beefpuppy (https://beefpuppy.itch.io/hptt), downscaled; see `LICENSE.txt` there |
| `assets/textures/stylized/` | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), Stylized Textures (stylizedtextures.com), see `assets/textures/stylized/LICENSE.txt` |

**Sounds marked LIB or KIT in `assets/sfx/LICENSES.md` are not in the public repository.** They come from a free
sound pack that grants no licence to redistribute it, so only the official game ships them. Without them the game
simply plays nothing for those cues. Contributions of CC0 replacements are welcome (kenney.nl and opengameart.org
have good packs).

The names "Ötüken" and "Aevum" and their logos are not licensed under any of the above. Forks must use a different name.
