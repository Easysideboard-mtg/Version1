Server-only Web Crypto compatibility bundle from @noble/hashes 2.5.1 (MIT).
To reproduce in an empty temporary directory, copy fallback-entry.js there and run

    npm install --ignore-scripts --no-save --save-exact @noble/hashes@2.5.1 esbuild@0.28.2
    node_modules/.bin/esbuild fallback-entry.js --bundle --format=iife --global-name=compatiblePBKDF2 --outfile=fallback.js

Review dependency updates and replace the bundle and license together. Run node build.mjs and node test.mjs before shipping.
