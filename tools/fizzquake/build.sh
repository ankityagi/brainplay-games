#!/usr/bin/env bash
# Rebuilds public/fizzquake/vendor/tf.js (TensorFlow.js, only the parts Fizzquake needs) in a scratch folder.
# The site never runs this; it is only for moving to a newer TensorFlow.js.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="$here/../../public/fizzquake/vendor"
v=4.22.0
work="$(mktemp -d)"
cp "$here/body-tracking-entry.js" "$work/entry.js"
cd "$work"
npm init -y > /dev/null
npm i --ignore-scripts "@tensorflow/tfjs-core@$v" "@tensorflow/tfjs-converter@$v" "@tensorflow/tfjs-backend-webgl@$v" "@tensorflow/tfjs-backend-wasm@$v" esbuild@0.21
npx esbuild entry.js --bundle --minify --format=iife --target=safari15 --define:process.env.NODE_ENV='"production"' --outfile="$out/tf.js"
cp node_modules/@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm "$out/"
