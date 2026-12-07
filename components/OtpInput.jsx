import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { COLORS } from '../theme/colors';

// Six separate boxes for a verification code. A single invisible TextInput
// sits behind the boxes; tapping the boxes always (re)opens the keyboard, and
// changing `focusKey` focuses the input from outside (used after a wrong
// code). Typing, pasting and the iOS / Android "code from SMS or email"
// suggestion all work. Only digits are accepted.
const OtpInput = ({
  value,
  onChange,
  length = 6,
  error,
  autoFocus = false,
  editable = true,
  focusKey = 0,
}) => {
  const inputRef = useRef(null);
  const [focused, setFocused] = useState(false);
  const activeIndex = Math.min(value.length, length - 1);

  // Always bring the keyboard back, even if the input still thinks it is focused.
  const openKeyboard = () => {
    const input = inputRef.current;
    if (!input) return;
    if (input.isFocused?.()) input.blur();
    setTimeout(() => inputRef.current?.focus(), 30);
  };

  // Focus again whenever the parent bumps focusKey (e.g. after a wrong code).
  useEffect(() => {
    if (focusKey === 0) return undefined;
    const timer = setTimeout(() => inputRef.current?.focus(), 80);
    return () => clearTimeout(timer);
  }, [focusKey]);

  return (
    <View>
      <Pressable
        style={styles.wrap}
        onPress={openKeyboard}
        accessibilityRole="none"
      >
        <View style={styles.row} pointerEvents="none">
          {Array.from({ length }).map((_, index) => {
            const digit = value[index] ?? '';
            const isActive = focused && editable && index === activeIndex;

            return (
              <View
                key={index}
                style={[
                  styles.box,
                  !!digit && styles.boxFilled,
                  isActive && styles.boxActive,
                  !!error && styles.boxError,
                ]}
              >
                <Text style={styles.digit}>{digit}</Text>
              </View>
            );
          })}
        </View>

        <TextInput
          ref={inputRef}
          pointerEvents="none"
          style={styles.hiddenInput}
          value={value}
          onChangeText={(text) =>
            onChange(text.replace(/\D/g, '').slice(0, length))
          }
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="number-pad"
          maxLength={length}
          autoFocus={autoFocus}
          editable={editable}
          autoCorrect={false}
          autoCapitalize="none"
          caretHidden
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          accessibilityLabel={`${length}-digit verification code`}
        />
      </Pressable>

      {!!error && (
        <Text style={styles.errorText} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  box: {
    flex: 1,
    height: 58,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxFilled: {
    borderColor: '#4A4A4A',
  },
  boxActive: {
    borderColor: COLORS.accent,
    backgroundColor: 'rgba(232,93,93,0.10)',
  },
  boxError: {
    borderColor: COLORS.error,
  },
  digit: {
    color: COLORS.text,
    fontSize: 24,
    fontWeight: '800',
  },
  hiddenInput: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0,
    color: 'transparent',
  },
  errorText: {
    color: COLORS.error,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 12,
  },
});

export default OtpInput;
