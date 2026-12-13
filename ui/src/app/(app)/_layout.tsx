import { AppStack, BookingDraftProvider } from '@fixzeo/app-shell';

import { CurrentPlaceGate } from '@/Location/CurrentPlace';

/** Signed-in layout: the booking screens share one draft, and until an address is saved the current location is used. */
export default function CustomerAppLayout() {
  return (
    <AppStack
      wrap={(stack) => (
        <BookingDraftProvider>
          <CurrentPlaceGate>{stack}</CurrentPlaceGate>
        </BookingDraftProvider>
      )}
    />
  );
}
