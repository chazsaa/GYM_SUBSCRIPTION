import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../theme/colors';
import GradientOverlay from './GradientOverlay';

// Solid (no photo) gradient: warm maroon-charcoal at the top fading to black.
const AUTH_STOPS = [
  { at: 0, color: [70, 20, 20, 1] },
  { at: 0.3, color: [38, 16, 16, 1] },
  { at: 0.65, color: [16, 10, 10, 1] },
  { at: 1, color: [0, 0, 0, 1] }
];

// Shared layout for Login and Register: a clean linear-gradient background,
// the splash logo and heading at the top, and the form inside a glass-style card.
export default function AuthScreen({ title, subtitle, children }) {
  return (
    <View style={styles.fill}>
      <StatusBar style="light" />
      <GradientOverlay stops={AUTH_STOPS} />

      <SafeAreaView style={styles.fill}>
        <KeyboardAvoidingView
          style={styles.fill}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.column}>
              <Image
                source={require('../assets/image/splash-icon.png')}
                style={styles.logo}
                contentFit="contain"
                accessibilityLabel="GymFit"
              />

              <Text style={styles.title}>{title}</Text>
              <View style={styles.titleBar} />
              {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}

              <View style={styles.card}>{children}</View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    backgroundColor: '#000000'
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 40
  },
  column: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center'
  },
  logo: {
    width: 240,
    height: 63,
    alignSelf: 'center',
    marginBottom: 28
  },
  title: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 0.3
  },
  titleBar: {
    width: 40,
    height: 3,
    borderRadius: 2,
    backgroundColor: COLORS.accent,
    alignSelf: 'center',
    marginTop: 10
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 12
  },
  card: {
    marginTop: 28,
    padding: 22,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 12
  }
});
