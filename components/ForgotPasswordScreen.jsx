import { useRouter } from 'expo-router';
import { Eye, EyeOff } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../theme/colors';
import AuthScreen from './AuthScreen';
import FormInput from './FormInput';
import OtpInput from './OtpInput';
import PrimaryButton from './PrimaryButton';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 60;

const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

// Four steps on one screen:
//   email    -> enter the email, we send a 6-digit code
//   code     -> type the 6-digit code; it is CHECKED before going on
//   password -> only after the code is correct: choose a new password
//   done     -> password changed, go to Login
const ForgotPasswordScreen = () => {
  const router = useRouter();
  const {
    requestPasswordReset,
    verifyResetCode,
    updateResetPassword,
    cancelPasswordReset,
  } = useAuth();

  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [codeFocusKey, setCodeFocusKey] = useState(0);

  // True while a verified code is waiting for a new password.
  const recoveryActive = useRef(false);

  // If the person leaves the screen after verifying but before saving the
  // new password, close the temporary recovery session.
  useEffect(
    () => () => {
      if (recoveryActive.current) {
        cancelPasswordReset();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // "Send a new code" countdown.
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const clearError = (field) =>
    setErrors((previous) => ({ ...previous, [field]: '' }));

  const leaveRecovery = async () => {
    if (recoveryActive.current) {
      recoveryActive.current = false;
      await cancelPasswordReset();
    }
  };

  const handleSendCode = async () => {
    if (submitting) return;
    if (!email.trim()) {
      setErrors({ email: 'Enter your email to continue.' });
      return;
    }
    if (!isValidEmail(email.trim())) {
      setErrors({ email: 'Enter a valid email address.' });
      return;
    }
    setErrors({});
    setSubmitting(true);
    const result = await requestPasswordReset(email);
    setSubmitting(false);
    if (!result.ok) {
      setErrors({ email: result.message });
      return;
    }
    setNotice('');
    setCode('');
    setCooldown(RESEND_SECONDS);
    setStep('code');
  };

  const handleResend = async () => {
    if (submitting || cooldown > 0) return;
    setSubmitting(true);
    const result = await requestPasswordReset(email);
    setSubmitting(false);
    if (!result.ok) {
      setErrors({ code: result.message });
      return;
    }
    setErrors({});
    setCode('');
    setCooldown(RESEND_SECONDS);
    setCodeFocusKey((key) => key + 1);
    setNotice('A new code was sent. Use the newest email.');
  };

  // Check the code BEFORE the new-password step.
  const handleVerify = async () => {
    if (submitting) return;
    if (code.length !== CODE_LENGTH) {
      setErrors({ code: `Enter all ${CODE_LENGTH} digits of the code.` });
      return;
    }
    setErrors({});
    setSubmitting(true);
    const result = await verifyResetCode(email, code);
    setSubmitting(false);

    if (!result.ok) {
      // Wrong code: show the error, clear the boxes so they can retry.
      setErrors({ code: 'Incorrect code. Please check it and try again.' });
      setCode('');
      setCodeFocusKey((key) => key + 1); // reopen the keyboard for the retry
      return;
    }

    recoveryActive.current = true;
    setNotice('');
    setStep('password');
  };

  const handleReset = async () => {
    if (submitting) return;
    const nextErrors = {};
    if (!password) {
      nextErrors.password = 'Create a new password.';
    } else if (password.length < 8) {
      nextErrors.password = 'Use at least 8 characters.';
    }
    if (!confirmPassword) {
      nextErrors.confirmPassword = 'Re-enter your new password.';
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    // The password is never logged.
    const result = await updateResetPassword(password);
    setSubmitting(false);

    if (!result.ok) {
      if (result.expired) {
        // The verified session timed out: start again from the email step.
        recoveryActive.current = false;
        setPassword('');
        setConfirmPassword('');
        setStep('email');
        setErrors({ email: result.message });
        return;
      }
      setErrors({ password: result.message });
      return;
    }

    recoveryActive.current = false;
    setStep('done');
  };

  const handleUseDifferentEmail = async () => {
    await leaveRecovery();
    setStep('email');
    setErrors({});
    setCode('');
    setNotice('');
  };

  const handleBackToLogin = () => {
    router.back();
  };

  const eyeButton = (visible, toggle) => (
    <TouchableOpacity
      onPress={toggle}
      accessibilityRole="button"
      accessibilityLabel={visible ? 'Hide password' : 'Show password'}
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
    >
      {visible ? (
        <EyeOff size={20} color={COLORS.textMuted} />
      ) : (
        <Eye size={20} color={COLORS.textMuted} />
      )}
    </TouchableOpacity>
  );

  if (step === 'done') {
    return (
      <AuthScreen
        title="Password Updated"
        subtitle="Your password has been changed. Log in with your new password."
      >
        <PrimaryButton
          label="GO TO LOGIN"
          onPress={() => router.replace('/login')}
        />
      </AuthScreen>
    );
  }

  if (step === 'password') {
    return (
      <AuthScreen
        title="Create New Password"
        subtitle="Code verified. Choose a new password for your account."
      >
        <FormInput
          label="New Password"
          placeholder="Create a new password"
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            clearError('password');
          }}
          error={errors.password}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          rightElement={eyeButton(showPassword, () =>
            setShowPassword(!showPassword)
          )}
        />

        <FormInput
          label="Confirm New Password"
          placeholder="Re-enter your new password"
          value={confirmPassword}
          onChangeText={(value) => {
            setConfirmPassword(value);
            clearError('confirmPassword');
          }}
          error={errors.confirmPassword}
          secureTextEntry={!showConfirm}
          autoCapitalize="none"
          rightElement={eyeButton(showConfirm, () =>
            setShowConfirm(!showConfirm)
          )}
        />

        <PrimaryButton
          label={submitting ? 'PLEASE WAIT...' : 'RESET PASSWORD'}
          onPress={handleReset}
          disabled={submitting}
        />

        <View style={styles.bottomLinkContainer}>
          <TouchableOpacity
            onPress={handleUseDifferentEmail}
            accessibilityRole="button"
          >
            <Text style={styles.bottomLinkAction}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </AuthScreen>
    );
  }

  if (step === 'code') {
    return (
      <AuthScreen
        title="Verification Code"
        subtitle={
          <>
            We sent a {CODE_LENGTH}-digit code to{' '}
            <Text style={styles.emailHighlight}>{email.trim()}</Text>.
          </>
        }
      >
        <OtpInput
          value={code}
          onChange={(value) => {
            setCode(value);
            clearError('code');
          }}
          length={CODE_LENGTH}
          error={errors.code}
          autoFocus
          focusKey={codeFocusKey}
        />

        {!!notice && <Text style={styles.notice}>{notice}</Text>}

        <View style={styles.buttonSpacer} />

        <PrimaryButton
          label={submitting ? 'VERIFYING...' : 'VERIFY CODE'}
          onPress={handleVerify}
          disabled={submitting}
        />

        <View style={styles.bottomLinkContainer}>
          <Text style={styles.bottomLinkText}>Did not get it? </Text>
          <TouchableOpacity
            onPress={handleResend}
            disabled={cooldown > 0 || submitting}
            accessibilityRole="button"
          >
            <Text
              style={[
                styles.bottomLinkAction,
                cooldown > 0 && styles.bottomLinkDisabled,
              ]}
            >
              {cooldown > 0 ? `Send a new code (${cooldown}s)` : 'Send a new code'}
            </Text>
          </TouchableOpacity>
        </View>
        <View style={styles.bottomLinkContainer}>
          <TouchableOpacity
            onPress={handleUseDifferentEmail}
            accessibilityRole="button"
          >
            <Text style={styles.bottomLinkAction}>Use a different email</Text>
          </TouchableOpacity>
        </View>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title="Forgot Password"
      subtitle={`Enter the email linked to your account and we'll send you a ${CODE_LENGTH}-digit code to reset your password.`}
    >
      <FormInput
        label="Email Address"
        placeholder="Enter your email"
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          clearError('email');
        }}
        error={errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
      />

      <PrimaryButton
        label={submitting ? 'SENDING...' : 'SEND CODE'}
        onPress={handleSendCode}
        disabled={submitting}
      />

      <View style={styles.bottomLinkContainer}>
        <Text style={styles.bottomLinkText}>Remembered your password? </Text>
        <TouchableOpacity
          onPress={handleBackToLogin}
          accessibilityRole="button"
        >
          <Text style={styles.bottomLinkAction}>Login</Text>
        </TouchableOpacity>
      </View>
    </AuthScreen>
  );
};

const styles = StyleSheet.create({
  emailHighlight: {
    color: COLORS.text,
    fontWeight: '700',
  },
  notice: {
    color: COLORS.textMuted,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 14,
  },
  buttonSpacer: {
    height: 24,
  },
  bottomLinkContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 24,
  },
  bottomLinkText: {
    color: COLORS.textMuted,
    fontSize: 14,
  },
  bottomLinkAction: {
    color: COLORS.accent,
    fontSize: 14,
    fontWeight: '700',
  },
  bottomLinkDisabled: {
    opacity: 0.5,
  },
});

export default ForgotPasswordScreen;
