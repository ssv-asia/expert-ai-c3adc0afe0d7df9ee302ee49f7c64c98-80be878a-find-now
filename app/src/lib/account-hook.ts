import { useSyncExternalStore } from 'react';

import { getAccountState, subscribeAccount } from './account';
import type { AccountState } from './account-types';

export function useAccount(): AccountState {
  return useSyncExternalStore(subscribeAccount, getAccountState, getAccountState);
}
