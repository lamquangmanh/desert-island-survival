const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
let files;
const excludedDirs = new Set(["node_modules", "dist", "coverage", ".git", "assets"]);
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!excludedDirs.has(entry.name)) walk(path.join(dir, entry.name));
    } else {
      files.push(path.join(dir, entry.name));
    }
  }
};
files = [];
walk(root);

const patterns = [
  [/AKIA[0-9A-Z]{16}/, "AWS access key"],
  [/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, "private key"],
];

const findings = [];
for (const file of files) {
  const full = path.isAbsolute(file) ? file : path.join(root, file);
  if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) continue;
  if (/\.(png|jpg|jpeg|gif|glb|gltf|bin|dump|zip)$/i.test(full)) continue;
  const text = fs.readFileSync(full, "utf8");
  for (const [pattern, label] of patterns) {
    if (pattern.test(text)) findings.push(`${path.relative(root, full)}: ${label}`);
  }
}

if (findings.length > 0) {
  console.error("Potential secrets found:");
  findings.forEach((finding) => console.error(`- ${finding}`));
  process.exit(1);
}
console.log(`Secret scan passed: ${files.length} tracked text files checked.`);
