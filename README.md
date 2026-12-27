# BRINEFALL

An original arm-swinging VR horror game for the browser (three.js + WebXR). Also plays on desktop and phone.

`web/` is the whole game: static files, no build step. Host it on any HTTPS static host (GitHub Pages, Netlify Drop, itch.io HTML5) and open the link in the headset's browser, then press **Enter VR**.

## Controls
| | VR | Desktop | Phone |
|---|---|---|---|
| Move | push off floor and walls with your hands | WASD, Shift to sneak | left stick |
| Jump / climb | shove down with both hands | Space, or hold it against a wall | Jump |
| Shoot / hit | right trigger / swing your fist | click | Hit |
| Lamp | left X | F | Lamp |
| Owner Mod Menu | left Y | M | Mods |
| Turn | right stick | mouse | drag |

Owner access: hold a hand on the scanner beside the red STAFF ONLY door (desktop: click it).

## Rebuilding the art
`tools/creatures.py` sculpts the apes and monsters, `tools/textures.py` makes the surfaces, `tools/level.py <hub|facility|arena>` builds and light-bakes a map, `tools/pack.py` packs the results. Needs `pip install bpy numba scikit-image scipy pillow` on Python 3.13.

## Play
https://moezbenaissa2024-cmd.github.io/brinefall/
