import React, { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { useSubscription } from '../context/SubscriptionContext';
import Entrance from './Entrance';
import PlanCard from './PlanCard';
import ConfirmDialog from './ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { usePlans } from '../context/PlansContext';
import { useGymInfo } from '../context/GymInfoContext';
import { COLORS } from '../theme/colors';
import { BRAND } from '../constants/brand';

// The GymFit Home tab. Only logged-in users can reach it.
const HomeScreen = () => {
  const router = useRouter();
  const { logout, user } = useAuth();
  const [profile, setProfile] = useState(null);
  const { status } = useSubscription();
  useFocusEffect(useCallback(() => {
    let active = true;
    if (user?.id) supabase.from('profiles').select('full_name,avatar_url').eq('id', user.id).maybeSingle().then(({data,error}) => { if (active && !error) setProfile(data); });
    return () => { active = false; };
  }, [user?.id]));
  const { plans, refreshPlans } = usePlans();
  const { gymInfo } = useGymInfo();

  // Show current plans and prices each time the member opens Home.
  useFocusEffect(
    useCallback(() => {
      refreshPlans();
    }, [refreshPlans])
  );
  const [confirmLogout, setConfirmLogout] = useState(false);

  // Plan id 3 -> opens /details/3 (file: app/details/[id].jsx)
  const handleViewDetails = (plan) => {
    router.push(`/details/${plan.id}`);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <FlatList
        data={plans}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <PlanCard plan={item} onViewDetails={() => handleViewDetails(item)} />
        )}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View>
            {/* Header */}
            <View style={styles.topBar}>
              <TouchableOpacity onPress={() => router.navigate('/profile')} accessibilityRole="button" accessibilityLabel="Open your profile">
                {profile?.avatar_url ? <Image source={{uri:profile.avatar_url}} style={styles.logo} contentFit="cover" transition={150}/> : <MaterialCommunityIcons name="account-circle" size={48} color={COLORS.accent} style={{marginRight:12}}/>}
              </TouchableOpacity>
              <View style={styles.brandWrap}>
                <Text style={styles.brand}>Welcome, {profile?.full_name || user?.name || 'Member'}</Text>
                <Text style={styles.slogan}>{BRAND.name} · {BRAND.slogan}</Text>
              </View>
              <TouchableOpacity
                style={styles.iconButton}
                onPress={() => router.navigate('/profile')}
                accessibilityLabel="Open profile"
              >
                <MaterialCommunityIcons name="account-circle-outline" size={26} color={COLORS.text} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.iconButton}
                onPress={() => setConfirmLogout(true)}
                accessibilityRole="button"
                accessibilityLabel="Log out"
              >
                <MaterialCommunityIcons name="logout" size={24} color={COLORS.accent} />
              </TouchableOpacity>
            </View>

            <Entrance style={styles.membership}>
              <Text style={styles.slogan}>YOUR MEMBERSHIP</Text>
              <Text style={styles.sectionTitle}>{({active:'Active membership',pending:'Payment pending',expired:'Membership expired',none:'No membership yet'})[status] || 'Membership'}</Text>
              <TouchableOpacity onPress={() => router.navigate('/current')}><Text style={{color:COLORS.accent,fontWeight:'700',marginTop:10}}>View subscription →</Text></TouchableOpacity>
            </Entrance>
            {/* A banner is shown only when an Admin uploads one in Gym settings. */}
            {!!gymInfo.banner_url && (
              <Image source={{ uri: gymInfo.banner_url }} style={styles.bannerPhoto} contentFit="cover" transition={150} />
            )}

            {Object.values(gymInfo).some(Boolean) && (
              <View style={styles.gymInfoCard}>
                {!!gymInfo.gym_name && <Text style={styles.gymInfoTitle}>{gymInfo.gym_name}</Text>}
                {!!gymInfo.address && <Text style={styles.gymInfoText}>{gymInfo.address}</Text>}
                {!!gymInfo.hours_weekdays && <Text style={styles.gymInfoText}>Mon–Fri: {gymInfo.hours_weekdays}</Text>}
                {!!gymInfo.hours_weekends && <Text style={styles.gymInfoText}>Weekends: {gymInfo.hours_weekends}</Text>}
                {!!gymInfo.phone && <Text style={styles.gymInfoText}>Phone: {gymInfo.phone}</Text>}
                {!!gymInfo.email && <Text style={styles.gymInfoText}>Email: {gymInfo.email}</Text>}
                {!!gymInfo.capacity && <Text style={styles.gymInfoText}>Capacity: {gymInfo.capacity} people</Text>}
                {!!gymInfo.announcement && (
                  <View style={styles.announcement}>
                    <Text style={styles.announcementLabel}>GYM ANNOUNCEMENT</Text>
                    <Text style={styles.gymInfoText}>{gymInfo.announcement}</Text>
                  </View>
                )}
              </View>
            )}

            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>Membership Plans</Text>
              <Text style={styles.sectionCount}>{plans.length} plans</Text>
            </View>
          </View>
        }
      />

      <ConfirmDialog
        visible={confirmLogout}
        title="Log out?"
        message="You will need to log in again to see your membership."
        confirmLabel="Log out"
        destructive
        onConfirm={() => {
          setConfirmLogout(false);
          logout();
        }}
        onCancel={() => setConfirmLogout(false)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  membership: {backgroundColor:'#2A1010',borderRadius:22,padding:20,marginBottom:18,borderWidth:1,borderColor:COLORS.primary,gap:5},
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  listContent: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24 },
  topBar: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  logo: { width: 48, height: 48, borderRadius: 24, marginRight: 10 },
  brandWrap: { flex: 1 },
  brand: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
  slogan: { color: COLORS.textMuted, fontSize: 11, marginTop: 1 },
  iconButton: { padding: 9, marginLeft: 2 },
  bannerPhoto: {
    width: '100%',
    height: 170,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 22,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: { color: COLORS.text, fontSize: 19, fontWeight: '800' },
  sectionCount: { color: COLORS.accent, fontSize: 13, fontWeight: '600' },
  gymInfoCard: { backgroundColor: '#1B171B', borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, padding: 16, marginBottom: 20 },
  gymInfoTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800', marginBottom: 5 },
  gymInfoText: { color: COLORS.textMuted, fontSize: 13, lineHeight: 19, marginTop: 2 },
  announcement: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  announcementLabel: { color: COLORS.accent, fontSize: 10, fontWeight: '900', letterSpacing: 1.2, marginBottom: 4 },
});

export default HomeScreen;
