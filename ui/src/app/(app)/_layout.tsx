import { AppStack, BookingDraftProvider } from '@fixzeo/app-shell';

import { CustomerPush } from '@/Components/CustomerPush';
import { CurrentPlaceGate } from '@/Location/CurrentPlace';
import { CustomerNotificationsProvider } from '@/Notifications/CustomerNotifications';

/**
 * Signed-in layout: the booking screens share one draft, until an address is saved the current location is used, and the
 * bell count and approval banners share one live source.
 */
export default function CustomerAppLayout() {
  return (
    <AppStack
      wrap={(stack) => (
        <BookingDraftProvider>
          <CustomerNotificationsProvider>
            <CurrentPlaceGate>{stack}</CurrentPlaceGate>
            <CustomerPush />
          </CustomerNotificationsProvider>
        </BookingDraftProvider>
      )}
    />
  );
}
