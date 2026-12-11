import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertFirestoreExport, importFirestore } from '../dist/index.js';

const file = (collections) => ({
    meta: {
        format: 'firebase-firestore-export',
        version: 1,
        projectId: 'demo-test',
        databaseId: '(default)',
        exportedAt: '',
        documents: 0
    },
    collections
});

test('rejects files that are not exports', () => {
    assert.throws(() => assertFirestoreExport({}), /Not a firebase-firestore-export file/);
    assert.throws(() => assertFirestoreExport({ users: [] }), /Not a firebase-firestore-export file/);
    assert.throws(
        () => assertFirestoreExport({ ...file({}), meta: { ...file({}).meta, version: 99 } }),
        /Unsupported export version/
    );
    assert.doesNotThrow(() => assertFirestoreExport(file({})));
});

test('dry run counts documents without touching firestore', async () => {
    const data = file({
        users: {
            ana: { data: { name: 'Ana' }, collections: { orders: { o1: { data: { total: 1 } } } } },
            ghost: { collections: { orders: { o2: { data: { total: 2 } } } } }
        },
        settings: { app: { data: {} } }
    });
    const options = { projectId: 'demo-test', dryRun: true };
    assert.equal((await importFirestore(data, options)).documents, 4);
    assert.equal((await importFirestore(data, { ...options, subcollections: false })).documents, 2);
    assert.equal((await importFirestore(data, { ...options, collections: ['settings'] })).documents, 1);
    await assert.rejects(importFirestore(data, { ...options, collections: ['nope'] }), /Collections not found/);
});
