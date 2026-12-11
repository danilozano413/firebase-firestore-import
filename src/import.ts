import { readFile } from 'node:fs/promises';
import type { CollectionReference, Firestore } from 'firebase-admin/firestore';
import {
    type AppOptions,
    EXPORT_FORMAT,
    EXPORT_VERSION,
    type ExportedCollection,
    type FirestoreExport,
    decodeData,
    resolveFirestore
} from 'firebase-firestore-export';

export interface ImportOptions extends AppOptions {
    /** Firestore database id. Defaults to `(default)`. */
    databaseId?: string;
    /** Only import these collection paths (and what hangs from them). Defaults to everything in the file. */
    collections?: string[];
    /** Import subcollections. Defaults to `true`. */
    subcollections?: boolean;
    /** Merge with existing documents instead of overwriting them. Defaults to `false`. */
    merge?: boolean;
    /** Validate and count without writing. Defaults to `false`. */
    dryRun?: boolean;
    /** Called for each document queued for writing. */
    onDocument?: (path: string) => void;
}

export interface ImportResult {
    /** Documents written (or that would be written on a dry run). */
    documents: number;
    /** Documents that could not be written. */
    errors: Array<{ path: string; message: string }>;
}

/** Throws when `data` is not something produced by firebase-firestore-export. */
export function assertFirestoreExport(data: unknown): asserts data is FirestoreExport {
    const candidate = data as Partial<FirestoreExport> | null;
    if (candidate?.meta?.format !== EXPORT_FORMAT || typeof candidate.collections !== 'object') {
        throw new Error(`Not a ${EXPORT_FORMAT} file`);
    }
    if (candidate.meta.version > EXPORT_VERSION) {
        throw new Error(`Unsupported export version ${candidate.meta.version} (max supported: ${EXPORT_VERSION})`);
    }
}

/** Writes an exported object into Firestore. */
export async function importFirestore(data: FirestoreExport, options: ImportOptions = {}): Promise<ImportResult> {
    assertFirestoreExport(data);
    const firestore: Firestore = resolveFirestore(options);
    const writer = options.dryRun ? undefined : firestore.bulkWriter();
    const result: ImportResult = { documents: 0, errors: [] };

    writer?.onWriteError((error) => {
        if (error.failedAttempts < 3) {
            return true;
        }
        result.errors.push({ path: error.documentRef.path, message: error.message });
        return false;
    });

    const importCollection = (collection: CollectionReference, documents: ExportedCollection): void => {
        for (const [id, document] of Object.entries(documents)) {
            const reference = collection.doc(id);
            if (document.data) {
                const fields = decodeData(document.data, firestore);
                options.onDocument?.(reference.path);
                if (writer) {
                    writer
                        .set(reference, fields, { merge: options.merge === true })
                        .then(() => result.documents++)
                        // failures are collected by onWriteError
                        .catch(() => undefined);
                } else {
                    result.documents++;
                }
            }
            if (options.subcollections !== false) {
                for (const [subId, subDocuments] of Object.entries(document.collections ?? {})) {
                    importCollection(reference.collection(subId), subDocuments);
                }
            }
        }
    };

    const selected = options.collections?.length ? new Set(options.collections) : undefined;
    for (const [path, documents] of Object.entries(data.collections)) {
        if (!selected || selected.has(path)) {
            importCollection(firestore.collection(path), documents);
        }
    }
    const missing = [...(selected ?? [])].filter((path) => !(path in data.collections));
    if (missing.length) {
        throw new Error(`Collections not found in the export: ${missing.join(', ')}`);
    }

    await writer?.close();
    return result;
}

/** Reads an export file and writes it into Firestore. */
export async function importFirestoreFromFile(file: string, options: ImportOptions = {}): Promise<ImportResult> {
    const data: unknown = JSON.parse(await readFile(file, 'utf8'));
    assertFirestoreExport(data);
    return importFirestore(data, options);
}
