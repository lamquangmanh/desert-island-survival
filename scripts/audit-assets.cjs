const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const modelsDir = path.join(root, "assets", "models");
const jsonOutput = process.argv.includes("--json");
const licenseNames = new Set([
  "LICENSE",
  "LICENSE.txt",
  "License.txt",
  "ATTRIBUTION.txt",
]);

function hasLicense(dir) {
  if (!fs.existsSync(dir)) return false;
  return fs.readdirSync(dir).some((name) => licenseNames.has(name));
}

if (!fs.existsSync(modelsDir)) {
  console.error("assets/models is missing");
  process.exit(1);
}

const dirs = fs.readdirSync(modelsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => path.join(modelsDir, entry.name));

const missing = dirs.filter((dir) => !hasLicense(dir));
if (missing.length > 0) {
  console.error("Asset directories missing license or attribution:");
  for (const dir of missing) console.error(`- ${path.relative(root, dir)}`);
  process.exit(1);
}

const report = dirs.map((dir) => {
  let modelCount = 0;
  let bytes = 0;
  const licenses = fs.readdirSync(dir).filter((name) => licenseNames.has(name));
  const walk = (current) => fs.readdirSync(current, { withFileTypes: true })
    .forEach((entry) => {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(glb|gltf)$/i.test(entry.name)) {
        modelCount += 1;
        bytes += fs.statSync(full).size;
      }
    });
  walk(dir);
  return {
    pack: path.basename(dir),
    modelCount,
    bytes,
    licenses,
  };
});
const modelCount = report.reduce((count, pack) => count + pack.modelCount, 0);
const totalBytes = report.reduce((count, pack) => count + pack.bytes, 0);

if (jsonOutput) {
  console.log(JSON.stringify({ packs: report, modelCount, totalBytes }, null, 2));
} else {
  console.log(`Asset license audit passed: ${dirs.length} packs, ${modelCount} GLB/GLTF files, ${totalBytes} bytes.`);
}
