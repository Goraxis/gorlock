const fs = require("fs");
const path = require("path");

const src = path.join(__dirname, "..", "src", "idl", "vesting_service.json");
const outDir = path.join(__dirname, "..", "dist", "idl");
const dst = path.join(outDir, "vesting_service.json");

fs.mkdirSync(outDir, { recursive: true });
fs.copyFileSync(src, dst);

console.log("Copied IDL to", dst);