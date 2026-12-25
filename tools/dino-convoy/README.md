# Dino Convoy art and sound tools

These scripts make everything in `public/dino-convoy/assets/`. The site doesn't run them; you only need them to change the art.

They need Python 3 with `numpy numba scikit-image fast-simplification xatlas pillow`.

| Script | Makes |
| --- | --- |
| `build.py <raptor\|dilo\|trike\|carno\|trex> <out>` | One dinosaur: sculpts it (shape in `species.py`, maths in `sdf.py`), then bakes model, skin colour and relief. About a minute each. |
| `feathers.py <out>` | Feather and scale textures |
| `metal.py <out>` | Truck paint and bed steel |
| `world_assets.py <terrain3d> <hterrain> <ez-tree> <hdr> <out>` | Ground, bark, fir boughs, fern, grass, smoke, sky and light from the openly licensed sources in `assets/CREDITS.md` |
| `plants.py <ez-tree> <out>` | Oak and ash sprigs for the bushes and small trees |
| `sounds.py <esc-50 audio> <0ad audio> <shooter sounds> <out>` | Every sound, mixed from the recordings listed in `assets/CREDITS.md`. Needs `ffmpeg` too. |
