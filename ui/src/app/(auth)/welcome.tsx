import { WelcomeScreen } from '@fixzeo/app-shell';

import { WELCOME_PHOTOS } from '@/Booking/ServicePhotos';

export default function Welcome() {
  return <WelcomeScreen photos={WELCOME_PHOTOS} />;
}
