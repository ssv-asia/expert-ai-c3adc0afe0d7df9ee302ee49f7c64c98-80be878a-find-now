// Native placeholder: accounts and sync are switched on for the web app first.
import { SIGNED_OUT, type AccountState, type LibraryInfo, type Member } from './account-types';

export const accountSupported = false;
const none = async (): Promise<never> => {
  throw new Error('Accounts are available in the web app for now.');
};

export const getAccountState = (): AccountState => SIGNED_OUT;
export const subscribeAccount = (_fn: () => void) => () => {};
export const startAutoSync = () => {};
export const syncNow = async () => {};
export const signUp = (_name: string, _email: string, _password: string) => none();
export const signIn = (_email: string, _password: string) => none();
export const signInDemo = () => none();
export const signOut = async (_opts: { wipe?: boolean } = {}) => {};
export const deleteAccount = () => none();
export const changePassword = (_current: string, _next: string) => none();
export const joinLibrary = (_code: string) => none();
export const rotateInvite = (): Promise<string> => none();
export const leaveLibrary = () => none();
export const listMembers = async (): Promise<Member[]> => [];
export type { LibraryInfo };
