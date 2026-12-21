// Clears the destination enum in package.json before packaging, so destination
// IDs synced into the manifest during local runs never ship in the .vsix.
// Runs as part of `vscode:prepublish`; vsce re-reads package.json afterwards.
const fs = require("fs");
const path = require("path");

const file = path.join(__dirname, "..", "package.json");
const raw = fs.readFileSync(file, "utf8");
const manifest = JSON.parse(raw);
const items = manifest.contributes.configuration.properties["abapAutologon.destinations"].items;

if (items.enum.length === 0 && items.enumDescriptions.length === 0) {
    process.exit(0);
}

items.enum = [];
items.enumDescriptions = [];
fs.writeFileSync(file, JSON.stringify(manifest, null, 4) + (raw.endsWith("\n") ? "\n" : ""), "utf8");
console.log("reset-enum: cleared synced destination IDs from package.json");
