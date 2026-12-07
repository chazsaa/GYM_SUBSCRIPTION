
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  ImageBackground,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import GradientOverlay from '../components/GradientOverlay';
import PrimaryButton from '../components/PrimaryButton';
import { BRAND } from '../constants/brand';
import { COLORS } from '../theme/colors';

export default function Welcome() {
  const router = useRouter();
  const { height, width } = useWindowDimensions();

  const brand = useRef(new Animated.Value(0)).current;
  const headline = useRef(new Animated.Value(0)).current;
  const description = useRef(new Animated.Value(0)).current;
  const button = useRef(new Animated.Value(0)).current;
  const login = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const reveal = (value, duration) =>
      Animated.timing(value, {
        toValue: 1,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      });

    const animation = Animated.stagger(
      110,
      [brand, headline, description, button, login].map(
        value => reveal(value, 550)
      )
    );

    animation.start();

    return () => animation.stop();
  }, [brand, headline, description, button, login]);

  const entrance = (value, distance = 24) => ({
    opacity: value,
    transform: [
      {
        translateY: value.interpolate({
          inputRange: [0, 1],
          outputRange: [distance, 0]
        })
      }
    ]
  });

  const compact = height < 700;

  return (
    <ImageBackground
      source={require('../assets/image/welcome.jpg')}
      style={styles.fill}
      resizeMode="cover"
    >
      <StatusBar style="light" />

      {/* LINEAR GRADIENT: gray (top) -> black (bottom) */}
      <GradientOverlay />

      <SafeAreaView style={styles.fillTransparent}>
        <View
          style={[
            styles.content,
            { padding: compact ? 20 : 28 }
          ]}
        >

          {/* GYMFIT BRAND */}
          <Animated.Text
            style={[
              styles.brand,
              entrance(brand, 12)
            ]}
          >
            {BRAND.name.toUpperCase()}
          </Animated.Text>

          <View style={{ flex: 1 }} />

          {/* HEADLINE */}
          <Animated.View style={entrance(headline, 38)}>
            <Text
              style={[
                styles.title,
                {
                  fontSize: Math.min(
                    44,
                    width * 0.105,
                    compact ? 34 : 44
                  )
                }
              ]}
            >
              STRONGER{'\n'}
              EVERY DAY,{'\n'}
              <Text style={styles.accent}>
                BETTER YOU.
              </Text>
            </Text>
          </Animated.View>

          {/* DESCRIPTION */}
          <Animated.Text
            style={[
              styles.subtitle,
              { marginBottom: compact ? 18 : 28 },
              entrance(description)
            ]}
          >
            Personalized workouts, expert coaching, real results.
          </Animated.Text>

          {/* GET STARTED BUTTON */}
          <Animated.View style={entrance(button)}>
            <PrimaryButton
              label="Get Started  →"
              onPress={() => router.push('/register')}
            />
          </Animated.View>

          {/* LOGIN LINK */}
          <Animated.View style={entrance(login, 12)}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Already a member? Log in"
              onPress={() => router.push('/login')}
              style={styles.loginLink}
            >
              <Text style={styles.loginText}>
                Already a member?{' '}
                <Text style={styles.loginAccent}>
                  Log in
                </Text>
              </Text>
            </Pressable>
          </Animated.View>

        </View>
      </SafeAreaView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    backgroundColor: '#000000'
  },

  fillTransparent: {
    flex: 1
  },

  content: {
    flex: 1,
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center'
  },

  brand: {
    position: 'absolute',
    top: 28,
    left: 28,
    color: COLORS.text,
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: 4,
    zIndex: 10
  },

  title: {
    color: COLORS.text,
    fontWeight: '900',
    marginBottom: 12,
    letterSpacing: -0.6
  },

  accent: {
    color: COLORS.accent
  },

  subtitle: {
    color: COLORS.text,
    fontSize: 16,
    lineHeight: 23
  },

  loginLink: {
    paddingVertical: 16,
    alignItems: 'center'
  },

  loginText: {
    color: COLORS.text,
    fontSize: 14
  },

  loginAccent: {
    color: COLORS.accent,
    fontWeight: '800'
  },
});
