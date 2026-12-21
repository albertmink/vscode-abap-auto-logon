import * as fs from "fs";
import * as os from "os";
import * as path from "path";

/**
 * Shape of the ADT destination store file (`destinations.json`), as written by
 * the adt-ls server. Verified against a live file and the `LsDestinationData`
 * protocol type in adt-ls-client-protocol.
 */
interface DestinationsFile {
    formatVersion?: string;
    destinations?: DestinationEntry[];
}

interface DestinationEntry {
    id: string;
    protocol?: string;
    properties?: Record<string, string>;
}

export interface DestinationInfo {
    id: string;
    /** Short human-readable hint shown next to the id in the Settings dropdown. */
    description: string;
}

/**
 * Default location of the ADT destination store. The server uses
 * `~/.adtls/destinations.json` (AdtLsDestinationService: ADT_LS_DIRECTORY
 * ".adtls" + DESTINATIONS_FILE "destinations.json") unless an alternate store
 * path is configured.
 */
export function defaultDestinationsStorePath(): string {
    return path.join(os.homedir(), ".adtls", "destinations.json");
}

/**
 * Reads and parses the destination store. Returns an empty list (never throws)
 * if the file is missing or malformed, so callers can treat "no destinations"
 * and "unreadable" the same way.
 */
export function readDestinations(storePath: string = defaultDestinationsStorePath()): DestinationInfo[] {
    let raw: string;
    try {
        raw = fs.readFileSync(storePath, "utf8");
    } catch {
        return [];
    }

    let parsed: DestinationsFile;
    try {
        parsed = JSON.parse(raw) as DestinationsFile;
    } catch {
        return [];
    }

    const entries = parsed.destinations ?? [];
    const seen = new Set<string>();
    const result: DestinationInfo[] = [];
    for (const entry of entries) {
        const id = (entry?.id ?? "").trim();
        if (!id || seen.has(id)) {
            continue;
        }
        seen.add(id);
        result.push({ id, description: describe(entry) });
    }
    result.sort((a, b) => a.id.localeCompare(b.id));
    return result;
}

function describe(entry: DestinationEntry): string {
    const props = entry.properties ?? {};
    const parts: string[] = [];
    if (props.systemId) {
        parts.push(props.systemId);
    }
    if (props.client) {
        parts.push(`client ${props.client}`);
    }
    if (props.user) {
        parts.push(`user ${props.user}`);
    }
    const detail = parts.join(" · ");
    return entry.protocol ? `${detail}${detail ? " · " : ""}${entry.protocol}` : detail;
}
