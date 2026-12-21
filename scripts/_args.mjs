// Tiny --key value parser shared by the scripts.
export function args() {
  const out = {};
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) out[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith("--") ? a[++i] : "true";
  return out;
}
export function fail(msg) { console.error("\n  ✖ " + msg + "\n"); process.exit(1); }
