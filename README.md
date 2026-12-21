# ABAP Auto Logon for ADT

Log on to your ABAP destinations automatically at startup, using the
**ADT for VS Code** extension (`SAPSE.adt-vscode`).

It does **not** reimplement authentication. It delegates to the ADT extension's
own `adt-vscode.logonToDestination` command, so credential, SNC, and
browser-based logon prompts are handled by ADT exactly as they are when you log
on manually.

> This is a community extension and is not affiliated with or endorsed by SAP.

## Requirements

- `SAPSE.adt-vscode` must be installed. It is declared as an `extensionDependency`,
  so VS Code installs/activates it first.
- The destinations you configure must already exist in your ADT
  `destinations.json` (default `~/.adtls/destinations.json`). Create them via the
  ADT command **ABAP: New Destination…** if needed.

## Settings

| Setting | Default | Meaning |
|---|---|---|
| `abapAutologon.destinations` | `[]` | Destination IDs to log on to, e.g. `["DEV_100_DEVELOPER"]`. |
| `abapAutologon.onStartup` | `false` | Log on to all configured destinations when VS Code finishes starting. |

```jsonc
// settings.json
"abapAutologon.onStartup": true,
"abapAutologon.destinations": [
  "DEV_100_DEVELOPER",
  "QAS_200_TESTER"
]
```

## Commands

- **ABAP: Log On to Configured Destinations** (`abap-auto-logon.logonToConfigured`)
  — logs on to every configured destination, sequentially, with a progress
  notification. Also runs automatically on startup when `abapAutologon.onStartup`
  is `true`.
- **ABAP: Refresh Auto Logon Destination List** (`abap-auto-logon.refreshDestinationList`)
  — re-reads the ADT `destinations.json` and updates the dropdown for
  `abapAutologon.destinations`.

## How it works

For each configured ID it builds the destination-root URI
`abap:/repotree-v1/<ID>` (the shape the ADT server produces and its
`UriUtil.getDestination` reads back) and invokes
`adt-vscode.logonToDestination` with it. Logon runs sequentially so overlapping
credential prompts don't stack.

## Develop

```bash
npm install
npm run compile      # or: npm run watch
npm run package      # builds abap-auto-logon.vsix
```

Press **F5** (Run Extension) to launch an Extension Development Host. Make sure
the ADT extension is installed in that host.

## License

[MIT](LICENSE)
