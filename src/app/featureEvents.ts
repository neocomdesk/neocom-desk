import type { SizeBucket } from '@/lib/sizeBucket';
import type { ErrorKind } from '@/routes/callbackRun';

export type GrantStep = 'on' | 'failed' | 'cancelled' | 'mismatch';

export type LoginSource =
  | 'landing'
  | 'navigation'
  | 'locked_page'
  | 'sign_in_card'
  | 'command_palette'
  | 'characters'
  | 'permission_prompt'
  | 'login_notice'
  | 'permissions_dialog'
  | 'finish_setup'
  | 'shared_page'
  | 'invite_page'
  | 'corp_tax_book'
  | 'callback_retry';

export type LoginOutcome = 'success' | Exclude<ErrorKind, null>;

export type ReauthCause = 'expired_login' | 'missing_permission';

export interface FeatureEvents {
  login_started: { source: LoginSource; first: boolean };
  login_returned: { outcome: LoginOutcome; first: boolean };
  page_left: { page: string; seconds: number };
  widget_added: { widget: string };
  widget_removed: { widget: string };
  widget_resized: { widget: string };
  widget_duplicated: { widget: string };
  board_customize: { step: 'started' | 'done' | 'cancelled' };
  alerts_grant: { step: GrantStep };
  corp_sync_grant: { step: GrantStep };
  corp_killmail_grant: { step: GrantStep };
  feeder_grant: { step: GrantStep };
  character_added: { first: boolean; characters: SizeBucket; scopes: number };
  character_removed: { characters: SizeBucket };
  all_characters_logged_out: { characters: SizeBucket };
  setting_changed: { setting: string; enabled?: boolean };
  table_sorted: { column: string; direction: 'asc' | 'desc' };
  table_exported: { format: 'csv' | 'xlsx' | 'clipboard'; rows: SizeBucket };
  search_used: Record<never, never>;
  filter_changed: Record<never, never>;
  dialog_opened: { kind: 'modal' | 'slideover' };
  text_copied: Record<never, never>;
  file_downloaded: { extension: string };
  external_link_clicked: { host: string };
  share_link_created: { type: string };
  load_failed: Record<never, never>;
  reauth_prompted: { cause: ReauthCause };
  render_error: Record<never, never>;
  app_installed: Record<never, never>;
  notification_permission: { outcome: string };
  extractor_alert_offer: { step: 'shown' | 'accepted' | 'dismissed' };
}

export type FeatureEventName = keyof FeatureEvents;
