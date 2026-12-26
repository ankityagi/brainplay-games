# What Fizzquake uses to follow a body

Everything here is served from this site, so the game loads nothing from other sites, works offline, and sends nothing anywhere.

| Files | Source | Licence |
| --- | --- | --- |
| `movenet.json`, `movenet.bin` | [MoveNet SinglePose Lightning, version 4](https://www.kaggle.com/models/google/movenet) by Google, in TensorFlow.js form | Apache 2.0 (`LICENSE-APACHE.txt`) |
| `tf.js` | [TensorFlow.js](https://github.com/tensorflow/tfjs) 4.22.0 (core, converter, WebGL and WebAssembly parts), bundled by `tools/fizzquake/build.sh` | Apache 2.0, copyright Google LLC |
| `tfjs-backend-wasm-simd.wasm` | TensorFlow.js 4.22.0, used when the graphics chip can't do the job | Apache 2.0, copyright Google LLC |

The fonts next to the game (`lilita-one.woff2`, `nunito.woff2`) are the site's own, under the SIL Open Font License (`src/assets/fonts/`).
The music, sounds and drawings are made by the game's own code.
