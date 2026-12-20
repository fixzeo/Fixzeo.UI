import { usePolling, useBookingClient, type PendingApproval } from '@fixzeo/api-client';
import { useFocusEffect, useRouter } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

interface NotificationsValue {
  /** Unread notifications, for the bell. */
  unread: number;
  /**
   * Bookings with a material waiting for the customer's approval. It comes from the live material lines
   * (`pendingApprovals()`), never from notification read state: reading a notification does not clear it.
   */
  approvals: PendingApproval[];
  /** True once the approvals have been read at least once, so a screen can tell "none" from "not known yet". */
  approvalsKnown: boolean;
  /** Re-reads the unread count and the pending approvals. Call it after a decision or when a screen comes into view. */
  refresh: () => Promise<void>;
}

const NotificationsContext = createContext<NotificationsValue>({
  unread: 0,
  approvals: [],
  approvalsKnown: false,
  refresh: async () => undefined,
});

/** The customer's unread count and pending approvals, shared by Home, My Bookings, the inbox and booking details. */
export const useCustomerNotifications = () => useContext(NotificationsContext);

/** How often the numbers are re-read while the app is open, as a safety net next to realtime and foreground refresh. */
const POLL_MS = 20_000;

/**
 * Keeps the bell count and the pending approvals fresh: when a notification arrives (realtime), when the app comes back
 * to the foreground, and every 20 seconds. Screens also refresh when they come into focus (`useRefreshOnFocus`).
 * A failed refresh keeps the last numbers, so a bad connection never makes an approval banner disappear.
 */
export function CustomerNotificationsProvider({ children }: { children: ReactNode }) {
  const client = useBookingClient();
  const [unread, setUnread] = useState(0);
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);
  const [approvalsKnown, setApprovalsKnown] = useState(false);

  const refresh = useCallback(async () => {
    const [counts, pending] = await Promise.allSettled([client.notificationCounts(), client.pendingApprovals()]);
    if (counts.status === 'fulfilled') setUnread(counts.value.unread);
    if (pending.status === 'fulfilled') {
      setApprovals(pending.value);
      setApprovalsKnown(true);
    }
  }, [client]);

  usePolling(refresh, POLL_MS, true);
  useEffect(() => client.onNotification(() => void refresh()), [client, refresh]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const value = useMemo(() => ({ unread, approvals, approvalsKnown, refresh }), [unread, approvals, approvalsKnown, refresh]);
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

/** Refreshes the notification numbers each time the screen comes into focus. */
export function useRefreshOnFocus() {
  const { refresh } = useCustomerNotifications();
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
}

/**
 * For the materials card: call it with whether something waits for approval each time the card reads the materials.
 * When that changes (he decided, or the expert proposed something new) the banners and the bell refresh at once
 * instead of waiting for their next poll.
 */
export function useApprovalChangeReporter() {
  const { refresh } = useCustomerNotifications();
  const last = useRef<boolean | null>(null);
  return useCallback(
    (waiting: boolean) => {
      if (last.current !== null && last.current !== waiting) void refresh();
      last.current = waiting;
    },
    [refresh],
  );
}

/** The pending approval of one booking, or null when nothing waits for the customer there. */
export function useApprovalFor(caseId: string | undefined): PendingApproval | null {
  const { approvals } = useCustomerNotifications();
  return useMemo(() => (caseId ? (approvals.find((a) => a.caseId === caseId) ?? null) : null), [approvals, caseId]);
}

/** Opens a booking at its material approval (the booking screen puts the approval first). */
export function openBookingApproval(router: ReturnType<typeof useRouter>, caseId: string) {
  router.push({ pathname: '/bookings/[id]', params: { id: caseId, approval: '1' } });
}

/** A booking id carried by a notification's params (in-app row or push data), or null when there is none. */
export function caseIdOf(params: Record<string, unknown> | null | undefined): string | null {
  const id = params?.case_id ?? params?.caseId;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/** Same router hook as the screens use, kept here so the bell and the inbox open the inbox the same way. */
export function useOpenInbox() {
  const router = useRouter();
  const opening = useRef(false);
  return useCallback(() => {
    // A double tap on the bell must not stack two inboxes.
    if (opening.current) return;
    opening.current = true;
    router.push('/notifications');
    setTimeout(() => {
      opening.current = false;
    }, 600);
  }, [router]);
}
