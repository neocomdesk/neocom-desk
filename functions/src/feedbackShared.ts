export const FEEDBACK_KINDS = ['bug', 'idea', 'other'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export const FEEDBACK_MESSAGE_MAX = 1500;
export const FEEDBACK_CONTACT_MAX = 64;

export interface FeedbackInput {
  kind: FeedbackKind;
  message: string;
  version: string;
  contact?: string;
  page?: string;
}
