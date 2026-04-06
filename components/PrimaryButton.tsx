import { ActivityIndicator, Pressable, Text } from 'react-native';

type Props = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
};

export function PrimaryButton({ label, onPress, disabled, loading, variant = 'primary' }: Props) {
  const bg =
    variant === 'primary'
      ? 'bg-brand'
      : variant === 'danger'
        ? 'bg-danger'
        : 'bg-slate-200';
  const text =
    variant === 'secondary' ? 'text-slate-900' : 'text-white';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      className={`min-h-[56px] w-full items-center justify-center rounded-xl px-4 ${bg} ${disabled || loading ? 'opacity-50' : 'active:opacity-90'}`}>
      {loading ? (
        <ActivityIndicator color={variant === 'secondary' ? '#0f172a' : '#fff'} />
      ) : (
        <Text className={`text-lg font-semibold ${text}`}>{label}</Text>
      )}
    </Pressable>
  );
}
