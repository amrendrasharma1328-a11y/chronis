# from e2e/: starts API + built UI against $DATABASE_URL, runs the demo, stops both
set -e
(cd ../backend && node src/db/migrate.js)
(cd ../backend && exec node src/server.js) >/tmp/api.log 2>&1 & A=$!
(cd .. && exec node node_modules/vite/bin/vite.js preview --port 5173 --strictPort) >/tmp/web.log 2>&1 & W=$!
trap 'kill $A $W' EXIT
sleep 2
node demo.e2e.mjs
