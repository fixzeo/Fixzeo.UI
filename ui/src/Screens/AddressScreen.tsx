import { useAuth } from '@fixzeo/api-client';
import { useTranslation } from '@fixzeo/i18n';
import { HOME_LABELS, buildAddressLine, validateNewHome, type HomeLabel, type NewHomeErrors } from '@fixzeo/shared';
import { AppText, Button, Screen, SegmentedControl, TextField, useTheme } from '@fixzeo/ui';
import { useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { getAuthErrorMessageKey } from '../Errors/ErrorMessageKeys';
import { StepHeader } from '../Components/StepHeader';

const LABEL_KEYS = {
  Home: 'onboarding.address.labelHome',
  Office: 'onboarding.address.labelOffice',
  Other: 'onboarding.address.labelOther',
} as const;

/** Sign-up step 2 (customers): first home address. Map pin and GPS come with the booking flow. */
export function AddressScreen() {
  const { addHome } = useAuth();
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const [label, setLabel] = useState<HomeLabel>('Home');
  const [flat, setFlat] = useState('');
  const [area, setArea] = useState('');
  const [landmark, setLandmark] = useState('');
  const [pincode, setPincode] = useState('');
  const [errors, setErrors] = useState<NewHomeErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
      });
      // The onboarding layout sends the person to Home once a home exists.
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
      <StepHeader current={2} total={2} />
      <View style={{ gap: spacing.sm, marginBottom: spacing.xl }}>
        <AppText variant="title" accessibilityRole="header">
          {t('onboarding.address.title')}
        </AppText>
        <AppText tone="muted">{t('onboarding.address.subtitle')}</AppText>
      </View>

      <View style={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
          <AppText variant="label" tone="muted" style={{ textTransform: 'uppercase' }}>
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
          autoFocus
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
      </View>
    </Screen>
  );
}
