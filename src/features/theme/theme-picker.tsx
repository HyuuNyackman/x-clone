import { Pressable, Text, View } from 'react-native';

import { type ThemePreference, useThemeStore } from '@/features/theme/theme-store';

const options: { value: ThemePreference; label: string }[] = [
  { value: 'light', label: 'ライト' },
  { value: 'dark', label: 'ダーク' },
  { value: 'system', label: '端末に合わせる' },
];

// テーマの選択。3 つは同じ形で、選択中だけを塗る。
export function ThemePicker() {
  const preference = useThemeStore((state) => state.preference);
  const setPreference = useThemeStore((state) => state.setPreference);

  return (
    <View className="gap-2">
      <Text className="text-sm font-bold text-muted">テーマ</Text>
      <View accessibilityRole="radiogroup" className="flex-row gap-2">
        {options.map(({ value, label }) => {
          const selected = preference === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ selected, checked: selected }}
              onPress={() => setPreference(value)}
              className={`flex-1 items-center rounded-full border px-3 py-3 active:opacity-80 ${
                selected ? 'border-primary bg-primary' : 'border-border bg-transparent'
              }`}
            >
              <Text className={`text-sm font-bold ${selected ? 'text-white' : 'text-foreground'}`}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
