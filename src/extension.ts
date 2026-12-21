import * as fs from "fs";
import * as vscode from "vscode";
import { defaultDestinationsStorePath, readDestinations } from "./destinationStore";
import { extensionPackageJsonPath, syncEnum } from "./enumSync";

/**
 * Command ID exposed by the ADT for VS Code extension (SAPSE.adt-vscode).
 * Verified in adt-ls-client/packages/adt-vscode/src/destinations/commands.ts.
 * When called with an `abap://<destId>/` URI it logs on that specific
 * destination silently; the ADT extension owns any credential / SNC / browser
 * prompt. Without an argument it would show the ADT picker instead.
 */
const ADT_LOGON_COMMAND = "adt-vscode.logonToDestination";

const CONFIG_SECTION = "abapAutologon";
const LOGON_COMMAND = "abap-auto-logon.logonToConfigured";
const REFRESH_COMMAND = "abap-auto-logon.refreshDestinationList";

function getConfiguredDestinations(): string[] {
    const raw = vscode.workspace.getConfiguration(CONFIG_SECTION).get<string[]>("destinations", []);
    // Trim, drop blanks, de-duplicate while preserving order.
    const seen = new Set<string>();
    const result: string[] = [];
    for (const entry of raw) {
        const id = (entry ?? "").trim();
        if (id && !seen.has(id)) {
            seen.add(id);
            result.push(id);
        }
    }
    return result;
}

/**
 * Build the destination-root LS URI the ADT extension uses to resolve a
 * destination.
 *
 * The ADT command resolves the destination via `UriUtil.getDestination`, which
 * is `uri.path.split("/")[2]` on an `abap`-scheme URI. The canonical
 * destination-root URI produced by the server (repotree v1 representation) is:
 *
 *     abap:/repotree-v1/<destination>
 *
 * i.e. scheme `abap`, first path segment `repotree-v1`, second segment the
 * destination ID — exactly what `getDestination` reads as segment index 2.
 */
const REPO_TREE_ROOT_SEGMENT = "repotree-v1";

function destinationUri(destinationId: string): vscode.Uri {
    return vscode.Uri.from({
        scheme: "abap",
        path: `/${REPO_TREE_ROOT_SEGMENT}/${destinationId}`,
    });
}

async function logonToDestination(destinationId: string): Promise<boolean> {
    try {
        await vscode.commands.executeCommand(ADT_LOGON_COMMAND, destinationUri(destinationId));
        return true;
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`ABAP auto logon: failed to log on to "${destinationId}": ${message}`);
        return false;
    }
}

async function logonToConfigured(): Promise<void> {
    const destinations = getConfiguredDestinations();
    if (destinations.length === 0) {
        const pick = await vscode.window.showInformationMessage(
            "No ABAP destinations are configured for auto logon.",
            "Open Settings",
        );
        if (pick === "Open Settings") {
            await vscode.commands.executeCommand("workbench.action.openSettings", `${CONFIG_SECTION}.destinations`);
        }
        return;
    }

    let succeeded = 0;
    await vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: "ABAP: logging on to configured destinations",
            cancellable: true,
        },
        async (progress, token) => {
            for (let i = 0; i < destinations.length; i++) {
                if (token.isCancellationRequested) {
                    break;
                }
                const id = destinations[i];
                progress.report({
                    message: `${id} (${i + 1}/${destinations.length})`,
                    increment: 100 / destinations.length,
                });
                // Sequential on purpose: the ADT extension may show a credential /
                // SNC / browser prompt per destination, and overlapping prompts
                // would be confusing.
                if (await logonToDestination(id)) {
                    succeeded++;
                }
            }
        },
    );

    vscode.window.showInformationMessage(
        `ABAP auto logon: logged on to ${succeeded} of ${destinations.length} destination(s).`,
    );
}

/**
 * Refreshes the Settings dropdown by rewriting the enum in this extension's
 * `package.json` from the current `destinations.json`. Because VS Code only
 * reads contributions at startup, a changed enum needs a window reload to show
 * up; we offer that only when `interactive` is true (manual refresh) so startup
 * stays non-disruptive.
 *
 * In development mode (F5) `extensionPath` is the source checkout, so writing
 * would put the developer's real destination IDs into the tracked
 * `package.json`. The automatic sync is therefore skipped there; only an
 * explicit Refresh command writes, and `vscode:prepublish` resets the enum
 * before packaging either way.
 */
async function refreshDestinationEnum(context: vscode.ExtensionContext, interactive: boolean): Promise<void> {
    if (!interactive && context.extensionMode === vscode.ExtensionMode.Development) {
        return;
    }
    const destinations = readDestinations();
    const changed = syncEnum(extensionPackageJsonPath(context.extensionPath), destinations);
    if (!changed) {
        if (interactive) {
            vscode.window.showInformationMessage(
                `ABAP auto logon: destination list is up to date (${destinations.length} destination(s)).`,
            );
        }
        return;
    }
    if (interactive) {
        const pick = await vscode.window.showInformationMessage(
            "ABAP auto logon: the destination dropdown was updated. Reload the window to apply it.",
            "Reload Window",
        );
        if (pick === "Reload Window") {
            await vscode.commands.executeCommand("workbench.action.reloadWindow");
        }
    }
}

export function activate(context: vscode.ExtensionContext): void {
    context.subscriptions.push(
        vscode.commands.registerCommand(LOGON_COMMAND, logonToConfigured),
        vscode.commands.registerCommand(REFRESH_COMMAND, () => refreshDestinationEnum(context, true)),
    );

    // Keep the Settings dropdown in sync with destinations.json: once now
    // (silently; applies on next reload) and whenever the file changes.
    void refreshDestinationEnum(context, false);
    try {
        const fsWatcher = fs.watch(defaultDestinationsStorePath(), { persistent: false }, () => {
            void refreshDestinationEnum(context, false);
        });
        context.subscriptions.push(new vscode.Disposable(() => fsWatcher.close()));
    } catch {
        // Store file may not exist yet; the startup sync already handled the
        // "no destinations" case. The dropdown refreshes on next activation.
    }

    const runOnStartup = vscode.workspace.getConfiguration(CONFIG_SECTION).get<boolean>("onStartup", false);
    if (runOnStartup && getConfiguredDestinations().length > 0) {
        // Fire and forget: activation must not block on interactive logon prompts.
        void logonToConfigured();
    }
}

export function deactivate(): void {
    // Nothing to clean up; all disposables are registered on context.subscriptions.
}
