import { Control, Controller } from 'react-hook-form';
import { Text, TextInput, View } from 'react-native';
import type { SurveyFormValues } from './schemas';

/** Last four digits visible; leading positions shown as bullets. */
function maskForDisplay(digits: string): string {
  const d = digits.replace(/\D/g, '').slice(0, 12);
  if (!d.length) return '';
  const last4 = d.slice(-4).padStart(4, '•');
  return `•••• •••• ${last4}`;
}

type Props = {
  control: Control<SurveyFormValues>;
  disabled?: boolean;
};

export function AadhaarField({ control, disabled }: Props) {
  return (
    <Controller
      control={control}
      name="aadhaarDigits"
      render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
        <View className={`gap-1 ${disabled ? 'opacity-60' : ''}`}>
          <Text className="text-base font-medium text-slate-800">Aadhaar number</Text>
          <Text className="text-sm text-muted">
            {disabled ? 'Not collected in this form' : 'Only the last 4 digits are shown clearly'}
          </Text>
          <View className="relative min-h-[56px] justify-center overflow-hidden rounded-xl border border-slate-300 bg-slate-50 px-4">
            <Text className="text-xl text-slate-500">
              {disabled ? '—' : value ? maskForDisplay(value) : 'Tap here — enter 12 digits'}
            </Text>
            {!disabled ? (
              <TextInput
                className="absolute inset-0 text-transparent"
                keyboardType="number-pad"
                maxLength={12}
                value={value ?? ''}
                onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, 12))}
                onBlur={onBlur}
                caretHidden
              />
            ) : null}
          </View>
          {!disabled && error?.message ? <Text className="text-sm text-danger">{error.message}</Text> : null}
        </View>
      )}
    />
  );
}
