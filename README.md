# firebase-firestore-import

Import a JSON file created by [firebase-firestore-export](https://github.com/danilozano413/firebase-firestore-export) into Cloud Firestore, restoring Firestore types (timestamps, geopoints, references, bytes, vectors) and subcollections. Use it from the command line or as a library.

## Install

Requires Node.js 22.23+ and `firebase-admin` 12+ (peer dependency).

```bash
npm install github:danilozano413/firebase-firestore-import firebase-admin
```

## CLI

```bash
npx firebase-firestore-import --project my-project firestore.json
```

```
Usage: firebase-firestore-import [options] <file>

  -p, --project <id>         Firebase project id (default: from credentials/environment)
  -c, --credentials <file>   Service account JSON (default: Application Default Credentials)
  -d, --database <id>        Firestore database id (default: "(default)")
      --collections <list>   Comma separated collection paths of the file to import (default: all)
      --no-subcollections    Do not import subcollections
      --merge                Merge with existing documents instead of overwriting them
      --dry-run              Validate the file and count documents without writing
```

The exit code is `1` when any document could not be written.

## Library

```ts
import { importFirestore, importFirestoreFromFile } from 'firebase-firestore-import';

const result = await importFirestoreFromFile('firestore.json', { projectId: 'my-project', merge: true });
console.log(result.documents, result.errors);

// from an object produced by exportFirestore()
await importFirestore(data, { app, collections: ['users'] });
```

| Option           | Default                | Description                                                                |
| ---------------- | ---------------------- | -------------------------------------------------------------------------- |
| `app`            |                        | An initialized firebase-admin app. Overrides `projectId` and `credentials` |
| `projectId`      | from credentials       | Firebase project id                                                        |
| `credentials`    | ADC                    | Path to a service account JSON file                                        |
| `databaseId`     | `(default)`            | Firestore database id                                                      |
| `collections`    | everything in the file | Collection paths (keys of the file) to import                              |
| `subcollections` | `true`                 | Import subcollections                                                      |
| `merge`          | `false`                | Merge with existing documents instead of overwriting them                  |
| `dryRun`         | `false`                | Validate and count without writing                                         |
| `onDocument`     |                        | Callback with the path of each document queued for writing                 |

## Behaviour

- Documents are written with a `BulkWriter`; each failed write is retried up to 3 times and then reported in `errors`.
- Existing documents with the same path are overwritten (or merged with `--merge`). Documents that are not in the file are never deleted.
- Document references are rebuilt against the target database, so a file can be imported into a different project.

## Related packages

These packages are designed to work together:

| Package                                                                                 | What it does                                                                       |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [firebase-auth-export](https://github.com/danilozano413/firebase-auth-export)           | Export Authentication users to JSON                                                |
| [firebase-auth-import](https://github.com/danilozano413/firebase-auth-import)           | Import that JSON back into Authentication (uses `firebase-auth-export`)            |
| [firebase-auth-backup](https://github.com/danilozano413/firebase-auth-backup)           | Timestamped Authentication backups with retention and restore (uses the two above) |
| [firebase-firestore-export](https://github.com/danilozano413/firebase-firestore-export) | Export Cloud Firestore to type-preserving JSON                                     |
| [firebase-firestore-import](https://github.com/danilozano413/firebase-firestore-import) | Import that JSON back into Cloud Firestore (uses `firebase-firestore-export`)      |
| [firebase-project-backup](https://github.com/danilozano413/firebase-project-backup)     | Full project backup and restore (uses the export and import packages)              |

## Authentication

All the tools use [firebase-admin](https://firebase.google.com/docs/admin/setup). Credentials are resolved in this order:

1. `--credentials <service-account.json>` (or the `credentials` option).
2. [Application Default Credentials](https://cloud.google.com/docs/authentication/application-default-credentials): `GOOGLE_APPLICATION_CREDENTIALS`, `gcloud auth application-default login`, or the runtime service account on Google Cloud.

When the emulator variables (`FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`, `FIREBASE_STORAGE_EMULATOR_HOST`) are set, the tools talk to the [Firebase Emulator Suite](https://firebase.google.com/docs/emulator-suite) and need no credentials, only `--project`.

## Development

```bash
npm install
npm test              # unit tests
npm run test:emulator # integration tests against the Firebase emulators (needs Java)
```

## License

[Apache-2.0](LICENSE)
