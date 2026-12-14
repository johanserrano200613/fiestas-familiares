set -eu
export NODE_PATH="${BASE:-$PWD}/node_modules"
"$NODE_PATH/.bin/esbuild" fuente/index.tsx --bundle --minify --jsx=automatic --outfile=recursos/app.js
"$NODE_PATH/.bin/esbuild" worker/base.mjs --bundle --format=esm --minify --outfile=worker/compilado.js
