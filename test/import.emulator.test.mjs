import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { promisify } from 'node:util';
import { GeoPoint, Timestamp } from 'firebase-admin/firestore';
import { exportFirestore, resolveFirestore } from 'firebase-firestore-export';
import { importFirestore } from '../dist/index.js';

const run = promisify(execFile);
const projectId = 'demo-test';
const firestore = resolveFirestore({ projectId });
const clear = async () => {
    for (const collection of await firestore.listCollections()) {
        await firestore.recursiveDelete(collection);
    }
};

before(() => assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'run with "npm run test:emulator"'));
after(() => firestore.terminate());

test('export -> wipe -> import restores the same database', async () => {
    await clear();
    await firestore.doc('users/ana').set({
        name: 'Ana',
        born: new Timestamp(100, 5000),
        home: new GeoPoint(1, 2),
        friend: firestore.doc('users/bob'),
        avatar: Buffer.from([1, 2, 3]),
        tags: ['a', { since: new Timestamp(7, 0) }]
    });
    await firestore.doc('users/ana/orders/o1').set({ total: 10 });
    await firestore.doc('users/ghost/orders/o2').set({ total: 20 });
    await firestore.doc('settings/app').set({ theme: 'dark' });

    const exported = JSON.parse(JSON.stringify(await exportFirestore({ projectId })));
    await clear();
    assert.equal((await firestore.listCollections()).length, 0);

    const result = await importFirestore(exported, { projectId });
    assert.deepEqual(result, { documents: 4, errors: [] });

    const ana = (await firestore.doc('users/ana').get()).data();
    assert.ok(ana.born.isEqual(new Timestamp(100, 5000)));
    assert.ok(ana.home.isEqual(new GeoPoint(1, 2)));
    assert.equal(ana.friend.path, 'users/bob');
    assert.deepEqual([...ana.avatar], [1, 2, 3]);
    assert.ok(ana.tags[1].since.isEqual(new Timestamp(7, 0)));
    assert.equal((await firestore.doc('users/ghost').get()).exists, false);

    const again = JSON.parse(JSON.stringify(await exportFirestore({ projectId })));
    assert.deepEqual(again.collections, exported.collections);
});

test('merge keeps fields that are not in the file, overwrite removes them', async () => {
    const data = JSON.parse(JSON.stringify(await exportFirestore({ projectId, collections: ['settings'] })));
    await firestore.doc('settings/app').set({ extra: true });

    await importFirestore(data, { projectId, merge: true });
    assert.deepEqual((await firestore.doc('settings/app').get()).data(), { theme: 'dark', extra: true });

    await importFirestore(data, { projectId });
    assert.deepEqual((await firestore.doc('settings/app').get()).data(), { theme: 'dark' });
});

test('cli imports a file', async () => {
    const file = join(tmpdir(), `firestore-import-${process.pid}.json`);
    await writeFile(file, JSON.stringify(await exportFirestore({ projectId, collections: ['settings'] })));
    await firestore.doc('settings/app').delete();
    const { stderr } = await run(process.execPath, ['dist/cli.js', '-p', projectId, file]);
    assert.match(stderr, /Imported 1 documents/);
    assert.equal((await firestore.doc('settings/app').get()).data().theme, 'dark');
    await rm(file);
});
