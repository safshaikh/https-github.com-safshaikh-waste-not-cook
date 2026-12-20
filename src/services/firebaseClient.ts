/**
 * Firebase Web SDK initialization, startup connection check, Google Sign-In popup
 * authentication helpers, and structured Firestore permission error handler.
 */

import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { logFunctionCall } from '../utils/structuredLogger';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

/**
 * Validates initial connectivity to the provisioned Firestore database on startup.
 */
export async function testConnection(): Promise<void> {
  logFunctionCall({
    functionName: 'testConnection',
    moduleName: 'firebaseClient',
    inputSummary: { databaseId: firebaseConfig.firestoreDatabaseId },
    status: 'started',
  });
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    logFunctionCall({
      functionName: 'testConnection',
      moduleName: 'firebaseClient',
      inputSummary: {},
      outputSummary: { connected: true },
      status: 'completed',
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    logFunctionCall({
      functionName: 'testConnection',
      moduleName: 'firebaseClient',
      inputSummary: {},
      outputSummary: { probed: true },
      status: 'completed',
    });
  }
}

void testConnection();

/**
 * Wraps and rethrows any Firestore operation failure with structured auth and path
 * metadata conforming to FirestoreErrorInfo.
 */
export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Authenticates the user with Google Sign-In via popup window.
 */
export async function signInWithGooglePopup(): Promise<User> {
  logFunctionCall({
    functionName: 'signInWithGooglePopup',
    moduleName: 'firebaseClient',
    inputSummary: {},
    status: 'started',
  });
  const provider = new GoogleAuthProvider();
  const credential = await signInWithPopup(auth, provider);
  logFunctionCall({
    functionName: 'signInWithGooglePopup',
    moduleName: 'firebaseClient',
    inputSummary: {},
    outputSummary: { uid: credential.user.uid },
    status: 'completed',
  });
  return credential.user;
}

/**
 * Signs out the currently authenticated Firebase user.
 */
export async function signOutUser(): Promise<void> {
  logFunctionCall({
    functionName: 'signOutUser',
    moduleName: 'firebaseClient',
    inputSummary: { uid: auth.currentUser?.uid || null },
    status: 'started',
  });
  await signOut(auth);
  logFunctionCall({
    functionName: 'signOutUser',
    moduleName: 'firebaseClient',
    inputSummary: {},
    status: 'completed',
  });
}
