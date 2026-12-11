#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { importFirestoreFromFile } from './import.js';

const HELP = `Usage: firebase-firestore-import [options] <file>

Imports a JSON file created by firebase-firestore-export into Cloud Firestore.

Options:
  -p, --project <id>         Firebase project id (default: from credentials/environment)
  -c, --credentials <file>   Service account JSON (default: Application Default Credentials)
  -d, --database <id>        Firestore database id (default: "(default)")
      --collections <list>   Comma separated collection paths of the file to import (default: all)
      --no-subcollections    Do not import subcollections
      --merge                Merge with existing documents instead of overwriting them
      --dry-run              Validate the file and count documents without writing
  -v, --version              Print the version
  -h, --help                 Print this help
`;

async function main(): Promise<void> {
    const { values, positionals } = parseArgs({
        allowPositionals: true,
        options: {
            project: { type: 'string', short: 'p' },
            credentials: { type: 'string', short: 'c' },
            database: { type: 'string', short: 'd' },
            collections: { type: 'string' },
            'no-subcollections': { type: 'boolean' },
            merge: { type: 'boolean' },
            'dry-run': { type: 'boolean' },
            version: { type: 'boolean', short: 'v' },
            help: { type: 'boolean', short: 'h' }
        }
    });

    if (values.help) {
        process.stdout.write(HELP);
        return;
    }
    if (values.version) {
        const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
        process.stdout.write(`${pkg.version}\n`);
        return;
    }
    if (positionals.length !== 1) {
        throw new Error('expected exactly one export file (see --help)');
    }

    const result = await importFirestoreFromFile(positionals[0], {
        projectId: values.project,
        credentials: values.credentials,
        databaseId: values.database,
        collections: values.collections
            ?.split(',')
            .map((path) => path.trim())
            .filter(Boolean),
        subcollections: !values['no-subcollections'],
        merge: values.merge,
        dryRun: values['dry-run']
    });

    process.stderr.write(`${values['dry-run'] ? 'Would import' : 'Imported'} ${result.documents} documents\n`);
    for (const error of result.errors) {
        process.stderr.write(`  failed ${error.path}: ${error.message}\n`);
    }
    if (result.errors.length) {
        process.exitCode = 1;
    }
}

main().catch((error: unknown) => {
    process.stderr.write(`firebase-firestore-import: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
});
