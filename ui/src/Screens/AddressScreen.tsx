import { useAuth, type GeoPoint } from '@fixzeo/api-client';
import { useTranslation } from '@fixzeo/i18n';
import { HOME_LABELS, buildAddressLine, validateNewHome, type HomeLabel, type NewHomeErrors } from '@fixzeo/shared';
import { AppText, Button, Screen, SegmentedControl, TextField, useTheme } from '@fixzeo/ui';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { House, LocateFixed, MapPin } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View, type TextInputInstance } from 'react-native';

import { getAuthErrorMessageKey } from '../Errors/ErrorMessageKeys';
import { useBookingDraft } from '../Booking/BookingDraft';
import { TopBar } from '../Components/TopBar';
import { LiveMap } from '../Components/LiveMap';
import { PageHeader, Panel } from '../Components/Surfaces';
import { useCurrentPlace } from '../Location/CurrentPlace';
import { describePlace, readDeviceLocation } from '../Location/DeviceLocation';

const LABEL_KEYS = {
  Home: 'onboarding.address.labelHome',
  Office: 'onboarding.address.labelOffice',
  Other: 'onboarding.address.labelOther',
} as const;

type Locate = { state: 'locating' } | { state: 'found'; point: GeoPoint } | { state: 'off' } | { state: 'manual' };

/**
 * Add an address, opened from the booking flow (customers give their address when they first book,
 * not at sign-up). Starts from the location Home already found, or reads it now, to pin the home and
 * pre-fill the area and pincode; the person can always type the address instead. Goes back to the
 * booking once the new address has loaded.
 */
export function AddressScreen() {
  const { addHome } = useAuth();
  const router = useRouter();
  const { homes, reload } = useBookingDraft();
  const { current } = useCurrentPlace();
  const known = current.state === 'found' ? current : null;
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const [label, setLabel] = useState<HomeLabel>('Home');
  const [flat, setFlat] = useState('');
  const [area, setArea] = useState(known?.place?.area ?? '');
  const [landmark, setLandmark] = useState('');
  const [pincode, setPincode] = useState(known?.place?.pincode ?? '');
  const [errors, setErrors] = useState<NewHomeErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [locate, setLocate] = useState<Locate>(known ? { state: 'found', point: known.point } : { state: 'locating' });
  const [savedFrom, setSavedFrom] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Set once the person chooses to type the address, so a late lookup does not overwrite it.
  const manualRef = useRef(false);

  // Read the location on arrival (and on "Try again"); fill only fields the person has not typed in.
  useEffect(() => {
    if (known && attempt === 0) return;
    let cancelled = false;
    readDeviceLocation().then(async (found) => {
      if (cancelled) return;
      if (!found.ok) {
        setLocate({ state: 'off' });
        return;
      }
      const point = { lat: found.where.lat, lng: found.where.lng };
      setLocate({ state: 'found', point });
      const place = await describePlace(point);
      if (cancelled || !place || manualRef.current) return;
      setArea((current) => current || place.area);
      if (place.pincode) setPincode((current) => current || place.pincode!);
    });
    return () => {
      cancelled = true;
    };
    // `known` is only the starting point; later changes to it must not trigger a new look-up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  // Saved: go back to the booking once the new address is in the booking data.
  useEffect(() => {
    if (savedFrom !== null && homes.length > savedFrom) router.back();
  }, [savedFrom, homes.length, router]);

  function retryLocate() {
    manualRef.current = false;
    setLocate({ state: 'locating' });
    setAttempt((n) => n + 1);
  }

  const areaRef = useRef<TextInputInstance>(null);
  const landmarkRef = useRef<TextInputInstance>(null);
  const pincodeRef = useRef<TextInputInstance>(null);

  const input = { label, flat, area, landmark, pincode };

  async function submit() {
    if (saving) return;
    const found = validateNewHome(input);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSubmitError(null);
    setSaving(true);
    try {
      await addHome({
        label,
        addressLine: buildAddressLine(input),
        landmark: landmark.trim() || undefined,
        pincode: pincode.trim(),
        location: locate.state === 'found' ? locate.point : undefined,
      });
      setSavedFrom(homes.length);
      reload();
    } catch (e) {
      setSubmitError(t(getAuthErrorMessageKey(e)));
      setSaving(false);
    }
  }

  // Clear a field's error as soon as the person edits it.
  const edit = (field: keyof NewHomeErrors, set: (v: string) => void) => (v: string) => {
    set(v);
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  return (
    <Screen
      footer={
        <>
          {submitError ? (
            <AppText tone="danger" variant="caption" align="center" accessibilityLiveRegion="polite">
              {submitError}
            </AppText>
          ) : null}
          <Button size="large" label={t('onboarding.address.cta')} loading={saving} onPress={submit} />
        </>
      }
    >
      <TopBar back />
      <PageHeader icon={<House color={colors.primary} size={24} />} title={t('onboarding.address.title')} subtitle={t('onboarding.address.subtitle')} />

      <Panel style={{ gap: spacing.md }}>
        {locate.state === 'locating' ? (
          <View style={[styles.row, { gap: spacing.sm }]} accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.primary} size="small" />
            <AppText tone="muted">{t('onboarding.address.locating')}</AppText>
          </View>
        ) : null}
        {locate.state === 'found' ? (
          <View style={{ gap: spacing.sm }}>
            <LiveMap markers={[{ id: 'home', kind: 'home', point: locate.point }]} height={150} label={t('onboarding.address.located')} />
            <View style={[styles.row, { gap: spacing.sm }]} accessibilityLiveRegion="polite">
              <MapPin color={colors.success} size={18} />
              <AppText variant="bodyStrong" style={{ flex: 1, color: colors.success }}>
                {t('onboarding.address.located')}
              </AppText>
            </View>
            <AppText variant="caption" tone="muted">
              {t('onboarding.address.locatedHint')}
            </AppText>
            <Button variant="ghost" label={t('onboarding.address.notHere')} onPress={() => {
                manualRef.current = true;
                setLocate({ state: 'manual' });
              }} />
          </View>
        ) : null}
        {locate.state === 'off' || locate.state === 'manual' ? (
          <View style={{ gap: spacing.sm }}>
            <AppText tone="muted" accessibilityLiveRegion="polite">
              {t(locate.state === 'off' ? 'onboarding.address.locateOff' : 'onboarding.address.manual')}
            </AppText>
            <Button
              variant="secondary"
              icon={<LocateFixed color={colors.primaryText} size={18} />}
              label={t(locate.state === 'off' ? 'onboarding.address.retry' : 'onboarding.address.useCurrent')}
              onPress={retryLocate}
            />
          </View>
        ) : null}
      </Panel>

      <Panel style={{ gap: spacing.lg, marginTop: spacing.md }}>
        <View style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
          <AppText variant="label" tone="muted">
            {t('onboarding.address.saveAs')}
          </AppText>
          <SegmentedControl<HomeLabel>
            options={HOME_LABELS.map((l) => ({ value: l, label: t(LABEL_KEYS[l]) }))}
            value={label}
            onChange={setLabel}
          />
        </View>

        <TextField
          label={t('onboarding.address.flat')}
          placeholder={t('onboarding.address.flatPlaceholder')}
          value={flat}
          onChangeText={edit('flat', setFlat)}
          maxLength={80}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => areaRef.current?.focus()}
          error={errors.flat ? t('onboarding.address.errFlat') : null}
        />
        <TextField
          ref={areaRef}
          label={t('onboarding.address.area')}
          placeholder={t('onboarding.address.areaPlaceholder')}
          value={area}
          onChangeText={edit('area', setArea)}
          autoComplete="address-line1"
          textContentType="fullStreetAddress"
          maxLength={150}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => landmarkRef.current?.focus()}
          error={errors.area ? t('onboarding.address.errArea') : null}
        />
        <TextField
          ref={landmarkRef}
          label={t('onboarding.address.landmark')}
          placeholder={t('onboarding.address.landmarkPlaceholder')}
          value={landmark}
          onChangeText={edit('landmark', setLandmark)}
          maxLength={120}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => pincodeRef.current?.focus()}
          error={errors.landmark ? t('onboarding.address.errLandmark') : null}
        />
        <TextField
          ref={pincodeRef}
          label={t('onboarding.address.pincode')}
          placeholder={t('onboarding.address.pincodePlaceholder')}
          value={pincode}
          onChangeText={edit('pincode', (v) => setPincode(v.replace(/\D/g, '').slice(0, 6)))}
          keyboardType="number-pad"
          autoComplete="postal-code"
          textContentType="postalCode"
          maxLength={6}
          returnKeyType="done"
          onSubmitEditing={submit}
          error={errors.pincode ? t('onboarding.address.errPincode') : null}
        />
      </Panel>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
