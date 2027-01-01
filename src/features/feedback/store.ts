import { create } from 'zustand';
import { pagePathFor } from '@/app/pagePathFor';
import { currentRouterPathname } from '@/app/routerPath';

export interface FeedbackRequest {
  page: string | null;
}

interface FeedbackState {
  request: FeedbackRequest | null;
  sent: boolean;
  lastPage: string | null;
  notePage: (pathname: string) => void;
  show: () => void;
  close: () => void;
  delivered: (request: FeedbackRequest) => void;
  dismissSent: () => void;
}

function reportablePage(pathname: string): string | null {
  const pattern = pagePathFor(pathname);
  return pattern === '/*' || pattern === '/help' || pattern.startsWith('/help/') ? null : pattern;
}

export const useFeedback = create<FeedbackState>((set) => ({
  request: null,
  sent: false,
  lastPage: null,
  notePage: (pathname) => {
    const page = reportablePage(pathname);
    if (page) set({ lastPage: page });
  },
  show: () =>
    set((state) => ({
      request: { page: reportablePage(currentRouterPathname()) ?? state.lastPage },
      sent: false,
    })),
  close: () => set({ request: null }),
  delivered: (request) =>
    set((state) => ({ sent: true, request: state.request === request ? null : state.request })),
  dismissSent: () => set({ sent: false }),
}));
