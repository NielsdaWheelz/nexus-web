// installed startup and credential-owner wire contracts. account binding grants
// local access only; a fresh bootstrap alone admits remote operations.
import type { Schema } from '@/lib/api/wire';

export type RemoteAdmission = 'Checking' | 'Ready' | 'Unavailable' | 'SignInRequired' | 'UpdateRequired';
export type SignInResult = 'Restored' | 'Cancelled' | 'DifferentAccount' | 'Failed';
export interface NativeBootstrap {
  account: { account_id: string; calendar_time_zone: string; cards_new_per_day: number };
  reader_profile: Schema<'ReaderProfileOut'>;
  workspace: Schema<'WorkspaceState-Output'>;
  refresh_after_ms: number;
}
export interface DeviceStartup {
  format_version: 1;
  binding: (Pick<NativeBootstrap, 'account' | 'reader_profile' | 'workspace'> & {
    workspace_revision: Schema<'OrderRevision'>;
  }) | null;
}

/** Snapshot identifies the usable durably published catalog and the consumption
 * observation revision it covers. Status also reports refresh activity and failure;
 * refresh acceptance does not mean completion. */
export interface CatalogStatus {
  snapshot: { snapshot_id: string; captured_at: string; consumption_revision: string } | null;
  refreshing: boolean;
  last_error: { code: string; message: string } | null;
}

export interface CardsReminder {
  enabled: boolean;
  minute_of_day: number;
  permission_denied: boolean;
}

export interface CardsForecast {
  account_id: string;
  zone: string;
  counts: Record<string, number>;
}
