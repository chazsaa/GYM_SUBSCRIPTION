import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { PAYMENT_METHODS, formatDate, useSubscription } from '../context/SubscriptionContext';
import { formatPeso } from '../data/subscriptionPlans';
import { COLORS, SHADES } from '../theme/colors';
import BackButton from './BackButton';
import PrimaryButton from './PrimaryButton';
import Screen from './Screen';

const METHOD_ICONS = {
  gcash: 'cellphone',
  maya: 'wallet-outline',
  gym: 'store-outline',
};

const METHOD_NOTES = {
  gcash: 'Pay now. Membership starts as soon as the payment is confirmed.',
  maya: 'Pay now. Membership starts as soon as the payment is confirmed.',
  gym: 'Reserve now and pay cash at the front desk. The gym admin confirms your payment, then your membership starts.',
};

const ONLINE_METHODS = ['gcash', 'maya'];

// mode: 'new' (subscribe), 'renew' (extend / restart), 'change' (upgrade or downgrade)
const PaymentScreen = ({ plan, id, mode: modeParam }) => {
  const mode = modeParam === 'renew' || modeParam === 'change' ? modeParam : 'new';
  const router = useRouter();
  const {
    status,
    subscription,
    paymentsMode,
    reserveMembership,
    startPayment,
    scheduleChange,
    quoteChange,
  } = useSubscription();

  const [method, setMethod] = useState('gcash');
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [quoteState, setQuoteState] = useState({ planId: null, quote: null, error: '' });

  // For a plan change, ask the database what it would cost before paying.
  const planId = plan?.id;
  const wantsQuote = mode === 'change' && status === 'active' && planId != null;

  useEffect(() => {
    if (!wantsQuote) return undefined;

    let cancelled = false;

    quoteChange(planId).then((res) => {
      if (!cancelled) {
        setQuoteState({
          planId,
          quote: res.ok ? res.quote : null,
          error: res.ok ? '' : res.message,
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [wantsQuote, planId, quoteChange]);

  const notFound = (
    <Screen>
      <BackButton />
      <Text style={styles.title}>Subscription Not Found</Text>
      <Text style={styles.muted}>
        {id ? `No plan has the ID "${id}".` : 'No plan ID was given.'}
      </Text>
      <PrimaryButton label="BACK TO HOME" onPress={() => router.replace('/')} />
    </Screen>
  );

  if (!plan) return notFound;

  const blockedScreen = (heading, text, label = 'VIEW CURRENT MEMBERSHIP') => (
    <Screen>
      <BackButton />
      <Text style={styles.title}>{heading}</Text>
      <Text style={styles.muted}>{text}</Text>
      <PrimaryButton label={label} onPress={() => router.navigate('/current')} />
    </Screen>
  );

  // Finishing a pending payment is allowed only for the same plan.
  const completing = mode === 'new' && status === 'pending' && subscription?.planId === plan.id;

  if (mode === 'new' && (status === 'pending' || status === 'active') && !completing) {
    return blockedScreen(
      'Membership already in progress',
      'You already have a pending or active membership. See it in the Current tab.'
    );
  }

  if (mode === 'renew' && status !== 'active' && status !== 'expired') {
    return blockedScreen(
      'Nothing to renew',
      'You have no membership to renew. Choose a plan on the Home tab.',
      'BROWSE PLANS'
    );
  }

  if (mode === 'change' && status !== 'active') {
    return blockedScreen(
      'Plan change not available',
      'You need an active membership to change plans.'
    );
  }

  // ----- plan change: wait for the quote
  const quoteReady = quoteState.planId === plan.id;
  const quote = mode === 'change' && quoteReady ? quoteState.quote : null;
  const quoteError = mode === 'change' && quoteReady ? quoteState.error : '';

  if (mode === 'change' && !quote) {
    return (
      <Screen>
        <BackButton />
        <Text style={styles.title}>Change Plan</Text>
        <Text style={styles.muted}>
          {quoteError || 'Checking your plan change...'}
        </Text>
        {!!quoteError && (
          <PrimaryButton
            label="VIEW CURRENT MEMBERSHIP"
            onPress={() => router.navigate('/current')}
          />
        )}
      </Screen>
    );
  }

  if (quote?.kind === 'clear') {
    return blockedScreen(
      'This is your current plan',
      'To cancel a scheduled plan change, use "Keep ... (cancel plan change)" in the Current tab.'
    );
  }

  const isUpgrade = quote?.kind === 'upgrade';
  const isDowngrade = quote?.kind === 'downgrade';
  const total = isUpgrade ? quote.charge : plan.amount;

  // Card is excluded while preserving the other existing payment methods.
  const availableMethods = Object.keys(PAYMENT_METHODS).filter(
    (m) => m !== 'card'
  );

  const methods = isDowngrade
    ? []
    : completing || mode !== 'new'
      ? ONLINE_METHODS
      : availableMethods;

  const payNow = isDowngrade ? false : method !== 'gym' || mode !== 'new';

  const handlePay = async () => {
    if (processing) return;

    setProcessing(true);
    setErrorMessage('');

    let res;

    if (mode === 'renew') {
      res = await startPayment('renewal', plan.id, method);
    } else if (mode === 'change') {
      res = isDowngrade
        ? await scheduleChange(plan.id)
        : await startPayment('upgrade', plan.id, method);
    } else if (method === 'gym' && !completing) {
      res = await reserveMembership(plan.id);
    } else {
      res = await startPayment('new', plan.id, method);
    }

    setProcessing(false);

    if (!res.ok) {
      setErrorMessage(res.message || 'Something went wrong. Please try again.');
      return;
    }

    const paymentId = res.data?.payment_id;

    if (res.redirected) {
      setResult({
        title: 'Finish your payment',
        text: 'Complete the payment on the page that opened. Your membership updates automatically once the payment is confirmed.',
      });
    } else if (isDowngrade) {
      setResult({
        title: 'Plan change scheduled',
        text: `You will move to ${plan.name} on ${formatDate(quote.effective)}. Nothing was charged.`,
      });
    } else if (method === 'gym' && mode === 'new' && !completing) {
      setResult({
        title: 'Membership reserved',
        text: `Pay ${formatPeso(plan.amount)} in cash at the front desk and show this code. The gym admin will confirm your payment, then your membership starts.`,
        reference: res.data?.reference,
        paymentId,
      });
    } else if (mode === 'renew') {
      setResult({
        title: 'Payment received',
        text: `${plan.name} now runs until ${formatDate(res.data?.ends)}.`,
        paymentId,
      });
    } else if (mode === 'change') {
      setResult({
        title: 'Plan upgraded',
        text: `${plan.name} is now active and runs until ${formatDate(res.data?.ends)}.`,
        paymentId,
      });
    } else {
      setResult({
        title: 'Payment received',
        text: `${plan.name} is now active. Enjoy your workouts!`,
        paymentId,
      });
    }
  };

  const goToCurrent = () => {
    setResult(null);
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/current');
  };

  const goToReceipt = () => {
    const paymentId = result?.paymentId;
    goToCurrent();
    if (paymentId) router.push(`/receipt/${paymentId}`);
  };

  const title =
    mode === 'renew'
      ? 'Renew Membership'
      : mode === 'change'
        ? isDowngrade
          ? 'Downgrade Plan'
          : 'Upgrade Plan'
        : completing
          ? 'Complete Payment'
          : 'Payment';

  let buttonLabel = `PAY ${formatPeso(total)}`;

  if (isDowngrade) buttonLabel = 'SCHEDULE PLAN CHANGE';
  else if (!payNow) buttonLabel = 'RESERVE - PAY AT THE GYM';

  return (
    <Screen>
      <BackButton />
      <Text style={styles.title}>{title}</Text>

      <View style={styles.summary}>
        <View style={{ flex: 1 }}>
          <Text style={styles.planName}>{plan.name}</Text>
          <Text style={styles.muted2}>
            {plan.duration} • Plan ID {plan.id}
          </Text>
        </View>
        <Text style={styles.amount}>{plan.price}</Text>
      </View>

      {isUpgrade && (
        <View style={styles.breakdown}>
          <View style={styles.breakdownRow}>
            <Text style={styles.breakdownLabel}>{plan.name}</Text>
            <Text style={styles.breakdownValue}>
              {formatPeso(quote.new_amount)}
            </Text>
          </View>

          <View style={styles.breakdownRow}>
            <Text style={styles.breakdownLabel}>
              Credit for the unused days of your current plan
            </Text>
            <Text style={styles.breakdownValue}>
              -{formatPeso(quote.credit)}
            </Text>
          </View>

          <Text style={styles.infoText}>
            The new plan starts now and runs until {formatDate(quote.ends)}.
          </Text>
        </View>
      )}

      {isDowngrade && (
        <View style={styles.breakdown}>
          <Text style={styles.infoText}>
            Your current plan keeps running until {formatDate(quote.effective)}.
            After that, your next renewal will be {plan.name} at {plan.price}.
            Nothing is charged now.
          </Text>
        </View>
      )}

      {mode === 'renew' && (
        <View style={styles.breakdown}>
          <Text style={styles.infoText}>
            {status === 'active'
              ? `Renewing adds ${plan.duration} to the end of your current membership.`
              : 'Your membership has expired. Renewing starts it again from today.'}
          </Text>
        </View>
      )}

      {methods.length > 0 && (
        <Text style={styles.sectionTitle}>Payment method</Text>
      )}

      {methods.map((m) => {
        const selected = method === m;

        return (
          <TouchableOpacity
            key={m}
            style={[styles.method, selected && styles.methodSelected]}
            activeOpacity={0.85}
            onPress={() => setMethod(m)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
          >
            <MaterialCommunityIcons
              name={METHOD_ICONS[m]}
              size={26}
              color={COLORS.text}
            />

            <View style={styles.methodText}>
              <Text style={styles.methodName}>{PAYMENT_METHODS[m]}</Text>
              <Text style={styles.methodNote}>{METHOD_NOTES[m]}</Text>
            </View>

            <MaterialCommunityIcons
              name={selected ? 'radiobox-marked' : 'radiobox-blank'}
              size={22}
              color={selected ? COLORS.accent : COLORS.textMuted}
            />
          </TouchableOpacity>
        );
      })}

      {payNow && paymentsMode === 'simulated' && (
        <Text style={styles.testNote}>
          Test mode: no real money is charged.
        </Text>
      )}

      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>
          {isDowngrade ? 'Due today' : 'Total'}
        </Text>
        <Text style={styles.totalValue}>
          {isDowngrade ? formatPeso(0) : formatPeso(total)}
        </Text>
      </View>

      <View style={{ height: 16 }} />

      {!!errorMessage && <Text style={styles.error}>{errorMessage}</Text>}

      <PrimaryButton
        label={processing ? 'PROCESSING...' : buttonLabel}
        onPress={handlePay}
        disabled={processing}
      />

      <Modal
        visible={!!result}
        transparent
        animationType="fade"
        onRequestClose={goToCurrent}
      >
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <MaterialCommunityIcons
              name="check-circle-outline"
              size={44}
              color={COLORS.accent}
            />

            <Text style={styles.modalTitle}>{result?.title}</Text>
            <Text style={styles.modalText}>{result?.text}</Text>

            {!!result?.reference && (
              <View style={styles.referenceBox}>
                <Text style={styles.referenceLabel}>Your payment code</Text>
                <Text selectable style={styles.referenceCode}>
                  {result.reference}
                </Text>
              </View>
            )}

            <View style={{ alignSelf: 'stretch' }}>
              <PrimaryButton
                label={
                  result?.paymentId && !result?.reference
                    ? 'VIEW RECEIPT'
                    : 'VIEW MY MEMBERSHIP'
                }
                onPress={
                  result?.paymentId && !result?.reference
                    ? goToReceipt
                    : goToCurrent
                }
              />

              {!!result?.paymentId && !result?.reference && (
                <TouchableOpacity
                  style={styles.modalLink}
                  onPress={goToCurrent}
                  accessibilityRole="button"
                >
                  <Text style={styles.modalLinkText}>
                    View my membership
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
};

const styles = StyleSheet.create({
  title: {
    color: COLORS.text,
    fontSize: 26,
    fontWeight: '800',
    marginBottom: 16,
  },
  error: {
    color: COLORS.error ?? '#FF6B6B',
    fontSize: 14,
    marginBottom: 10,
  },
  muted: {
    color: COLORS.textMuted,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 24,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SHADES.maroonDeep,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: 16,
    padding: 18,
    marginBottom: 22,
  },
  planName: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
  },
  muted2: {
    color: COLORS.textMuted,
    fontSize: 13,
    marginTop: 3,
  },
  amount: {
    color: COLORS.text,
    fontSize: 24,
    fontWeight: '800',
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },
  method: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cardBackground,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  methodSelected: {
    borderColor: COLORS.accent,
    backgroundColor: SHADES.maroonSoft,
  },
  methodText: {
    flex: 1,
    marginHorizontal: 12,
  },
  methodName: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
  },
  methodNote: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  breakdown: {
    backgroundColor: COLORS.cardBackground,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  breakdownLabel: {
    color: COLORS.textMuted,
    fontSize: 14,
    flex: 1,
    paddingRight: 12,
  },
  breakdownValue: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  infoText: {
    color: COLORS.textMuted,
    fontSize: 14,
    lineHeight: 21,
  },
  testNote: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginTop: 4,
    marginBottom: 2,
  },
  referenceBox: {
    alignSelf: 'stretch',
    alignItems: 'center',
    backgroundColor: SHADES.maroonDeep,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 14,
    marginBottom: 16,
  },
  referenceLabel: {
    color: COLORS.textMuted,
    fontSize: 12,
  },
  referenceCode: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 2,
    marginTop: 4,
  },
  modalLink: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    marginTop: 6,
  },
  modalLinkText: {
    color: COLORS.accent,
    fontSize: 14,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  totalLabel: {
    color: COLORS.textMuted,
    fontSize: 15,
  },
  totalValue: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '800',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  modalCard: {
    alignItems: 'center',
    backgroundColor: COLORS.cardBackground,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    padding: 24,
  },
  modalTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '800',
    marginTop: 10,
    marginBottom: 8,
  },
  modalText: {
    color: COLORS.textMuted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginBottom: 20,
  },
});

export default PaymentScreen;