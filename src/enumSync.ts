import * as fs from "fs";
import * as path from "path";
import { DestinationInfo } from "./destinationStore";

/**
 * Keeps the `abapAutologon.destinations` array-item enum in the extension's own
 * `package.json` in sync with the real destination IDs from the ADT store.
 *
 * VS Code reads `contributes.configuration` from `package.json` at startup, not
 * live, so a rewrite only takes effect after the next window reload. We
 * therefore rewrite the file and report whether it actually changed, letting
 * the caller offer a reload prompt only when needed.
 */
const PROPERTY_KEY = "abapAutologon.destinations";

interface ItemsWithEnum {
    enum?: string[];
    enumDescriptions?: string[];
}

/**
 * Rewrites the enum in `package.json` to match `destinations`.
 * @returns `true` if the on-disk enum changed (a reload is needed to apply it).
 */
export function syncEnum(extensionPackageJsonPath: string, destinations: DestinationInfo[]): boolean {
    const ids = destinations.map((d) => d.id);
    const descriptions = destinations.map((d) => d.description);

    let manifest: Record<string, unknown>;
    let rawText: string;
    try {
        rawText = fs.readFileSync(extensionPackageJsonPath, "utf8");
        manifest = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
        return false;
    }

    const items = locateItems(manifest);
    if (!items) {
        return false;
    }

    if (arraysEqual(items.enum ?? [], ids) && arraysEqual(items.enumDescriptions ?? [], descriptions)) {
        return false; // already in sync
    }

    items.enum = ids;
    items.enumDescriptions = descriptions;

    // Preserve the file's trailing newline convention.
    const trailingNewline = rawText.endsWith("\n") ? "\n" : "";
    fs.writeFileSync(extensionPackageJsonPath, JSON.stringify(manifest, null, 4) + trailingNewline, "utf8");
    return true;
}

function locateItems(manifest: Record<string, unknown>): ItemsWithEnum | undefined {
    const contributes = manifest.contributes as Record<string, unknown> | undefined;
    const configuration = contributes?.configuration as { properties?: Record<string, unknown> } | undefined;
    const property = configuration?.properties?.[PROPERTY_KEY] as { items?: ItemsWithEnum } | undefined;
    return property?.items;
}

function arraysEqual(a: string[], b: string[]): boolean {
    if (a.length !== b.length) {
        return false;
    }
    return a.every((value, index) => value === b[index]);
}

export function extensionPackageJsonPath(extensionPath: string): string {
    return path.join(extensionPath, "package.json");
}
