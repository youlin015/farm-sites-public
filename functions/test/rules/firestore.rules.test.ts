import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';

let env: RulesTestEnvironment;
const ADMIN = 'admin@example.com';

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-farm-sites',
    firestore: { rules: readFileSync(resolve(__dirname, '../../../firestore.rules'), 'utf8') },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `admins/${ADMIN}`), { role: 'owner' });
    await setDoc(doc(db, 'articles/a1'), { siteId: 'daily-health', status: 'review', title: 'draft' });
    await setDoc(doc(db, 'articles/a1/versions/1'), { title: 'draft' });
    await setDoc(doc(db, 'slugIndex/daily-health__x'), { articleId: 'a1' });
  });
});

const admin = () => env.authenticatedContext('admin-uid', { email: ADMIN, email_verified: true }).firestore();
const stranger = () => env.authenticatedContext('u2', { email: 'someone@example.com', email_verified: true }).firestore();
const unverified = () => env.authenticatedContext('u3', { email: ADMIN, email_verified: false }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

describe('articles', () => {
  it('admin can read drafts and versions', async () => {
    await assertSucceeds(getDoc(doc(admin(), 'articles/a1')));
    await assertSucceeds(getDoc(doc(admin(), 'articles/a1/versions/1')));
  });
  it('non-admins cannot read drafts', async () => {
    await assertFails(getDoc(doc(anon(), 'articles/a1')));
    await assertFails(getDoc(doc(stranger(), 'articles/a1')));
    await assertFails(getDoc(doc(unverified(), 'articles/a1')));
  });
  it('nobody can write from a client, including admins', async () => {
    for (const db of [admin(), stranger(), anon()]) {
      await assertFails(setDoc(doc(db, 'articles/new'), { title: 'x' }));
      await assertFails(updateDoc(doc(db, 'articles/a1'), { status: 'published' }));
      await assertFails(deleteDoc(doc(db, 'articles/a1')));
      await assertFails(setDoc(doc(db, 'articles/a1/versions/2'), { title: 'x' }));
    }
  });
});

describe('other collections', () => {
  it('admins, slug index and idempotency are closed to clients', async () => {
    await assertFails(getDoc(doc(admin(), `admins/${ADMIN}`)));
    await assertFails(setDoc(doc(stranger(), 'admins/someone@example.com'), { role: 'owner' }));
    await assertFails(getDoc(doc(admin(), 'slugIndex/daily-health__x')));
    await assertFails(setDoc(doc(anon(), 'idempotency/k'), {}));
  });
});
