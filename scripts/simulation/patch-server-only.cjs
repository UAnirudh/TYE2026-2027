// Redirect the `server-only` marker package for Node scripts.
//
// `server-only` throws on import outside a React Server Component bundle. The
// simulation scripts drive the same domain services as the web app, so they
// need the marker to resolve to an empty module. Only this exact package name
// is redirected; everything else resolves normally.
//
// Usage:
//   node --require ./scripts/simulation/patch-server-only.cjs --import tsx <script>
const Module = require("node:module");
const path = require("node:path");

const stub = path.join(__dirname, "server-only-stub.cjs");
const originalResolveFilename = Module._resolveFilename;

Module._resolveFilename = function resolveFilename(request, ...rest) {
  if (request === "server-only") return stub;
  return originalResolveFilename.call(this, request, ...rest);
};
