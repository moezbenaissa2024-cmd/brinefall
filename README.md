# BRINEFALL

An original arm-swinging VR horror game for the browser (three.js + WebXR). Also plays on desktop and phone.

**Play:** https://moezbenaissa2024-cmd.github.io/brinefall/

`web/` is the whole game: static files, no build step. Open the link in the headset's browser and press **Enter VR**.

## Modes
Walk into a gate in the big hall, or use the computer.
- **Night Dive**: find 5 power cells and get out alive
- **Outbreak**: one ape is infected, touch spreads it
- **PvP**: harpoons and fists, first to 15
- **Russian Roulette**: sit at the table, point at a card to pick one of three games, and pick again after every round
  - *Classic*: one revolver, some blanks, last ape alive wins
  - *Hot Potato*: throw it at somebody before the fuse runs out
  - *Breaking Point*: one ape is secretly the killer. The lights go out and the killer may strike, then everyone points at a suspect, and the ape with the most votes is shot
- **Be the Monster**: you are Crackjaw, hunt everyone

## Controls
| | VR | Desktop | Phone |
|---|---|---|---|
| Move | push off floor and walls with your hands | WASD, Shift to sneak | left stick |
| Jump / climb | shove down with both hands | Space, or hold it against a wall | Jump |
| Shoot / hit | right trigger / swing your fist | click | Hit |
| Grab (monster) | squeeze grip on an ape | click | Hit |
| Roar (monster) | left trigger | R | |
| Rip a part off | grip your own hand or head and pull. Bring it back to reattach it, let go to throw it | 1 left hand, 2 right hand, 3 head. Again to put it back, click to throw | Rip (head), or the menu |
| Lamp | left X | F | Lamp |
| Menu / leave game | left Y | Tab or Esc | Menu |
| Owner Mod Menu | right B | M | Mods |
| Turn | right stick | mouse | drag |

Owner access: hold a hand on the scanner beside the red STAFF ONLY door (desktop: click it).

## Multiplayer
Computer, ROOM page. OPTION switches between **PUBLIC** (play with anyone) and **CODE**. For a code, type 4 to 8 letters or numbers and press ENTER: the first ape opens the room, and everybody who types the same code joins it. Up to 8 players, and the game stays offline until you choose this. Players connect directly to each other, so people in the same room can see each other's IP address. The free public PeerJS server is only used to introduce players.

## Rebuilding the art
`tools/creatures.py` sculpts the apes and monsters, `tools/textures.py` makes the surfaces, `tools/level.py <hub|facility|arena|table>` builds and light-bakes a map, `tools/sounds.py` builds the audio, `tools/pack.py` packs the results. Needs `pip install bpy numba scikit-image scipy pillow` on Python 3.13, and ffmpeg for the audio.

Credits and licences: [CREDITS.md](CREDITS.md)
