import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { PetImage } from '@/components/PetGoalCard';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { usePet } from '@/hooks/usePet';
import { PET_FORM } from '@/domain/PetCalculations';
import styles from '@/styles/DashboardPageStyle';
import { calculateDashboard, formatDashboardMoney } from '@/domain/DashboardCalculations';
import { getDashboardData } from '@/services/DashboardService';

export default function HomeScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { pet } = usePet();

  const [state, setState] = useState({ loading: true, error: null, dashboard: null });
  const loadDashboard = useCallback(() => {
    let active = true;
    setState((current) => ({ ...current, loading: true, error: null }));
    getDashboardData()
      .then((data) => active && setState({ loading: false, error: null, dashboard: calculateDashboard(data) }))
      .catch((error) => active && setState({ loading: false, error: error.message || 'Unable to load your dashboard.', dashboard: null }));
    return () => { active = false; };
  }, []);

  useFocusEffect(loadDashboard);

  if (state.loading) {
    return (
      <ThemedView style={styles.screen}>
        <View style={styles.centerState}>
          <ActivityIndicator color="#FFC531" />
          <ThemedText themeColor="textSecondary">Loading your dashboard…</ThemedText>
        </View>
      </ThemedView>
    );
  }

  if (state.error || !state.dashboard) {
    return (
      <ThemedView style={styles.screen}>
        <View style={styles.centerState}>
          <ThemedText style={styles.errorTitle}>Couldn’t load dashboard</ThemedText>
          <ThemedText themeColor="textSecondary">{state.error || 'No dashboard data is available yet.'}</ThemedText>
        </View>
      </ThemedView>
    );
  }

  const { period, trackedTotalCents, unallocatedCents, budgetReserveCents, billReserveCents,
    savingsReserveCents, monthlyIncomeCents, monthlyExpenseCents, budget, primaryGoal } = state.dashboard;

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.headerBlock}>
            <ThemedText type="subtitle" themeColor="textSecondary" style={styles.mutedText}>
              {period.label} {period.key.slice(0, 4)}
            </ThemedText>
            <ThemedText type="subtitle" style={styles.title}>Dashboard</ThemedText>
          </View>

          <ThemedView style={styles.balanceCard}>
            <View style={styles.cardHeader}>
              <View>
                <ThemedText type="small" style={styles.cardLabel}>Available balance</ThemedText>
                <ThemedText style={styles.balance}>{formatDashboardMoney(unallocatedCents)}</ThemedText>
              </View>
              <View style={styles.artwork}>
                <View style={styles.monsterCircle}>
                  <PetImage form={pet?.form ?? PET_FORM.LEAF} size={110} />
                </View>
              </View>
            </View>
            <View style={styles.cardFooter}>
              <ThemedText type="small" style={styles.cardLabel}>Tracked total {formatDashboardMoney(trackedTotalCents)}</ThemedText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open savings goals"
                onPress={() => router.push('/goals')}
                style={({ pressed }) => [styles.cardButton, pressed && styles.cardButtonPressed]}
              >
                <ThemedText type="smallBold" style={styles.cardButtonText}>
                  See details
                </ThemedText>
                <Image
                  source={require('@/assets/icons/buttonArrow.svg')}
                  style={styles.cardButtonIcon}
                  contentFit="contain"
                />
              </Pressable>
            </View>
          </ThemedView>

          <ThemedView type="backgroundElement" style={styles.statCard}>
            <View style={styles.statHeader}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.statLabel}>Budget for {period.label}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">{budget.limitCents ? `${budget.percentLeft}% left` : 'No active budget'}</ThemedText>
            </View>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${budget.percentLeft}%` }]} />
            </View>
            <View style={styles.statHeader}>
              <ThemedText style={styles.statValue}>{formatDashboardMoney(budget.remainingCents)}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">of {formatDashboardMoney(budget.limitCents)}</ThemedText>
            </View>
          </ThemedView>
         
          <View style={styles.statsRow}>
            {/* Income Box */}
            <View style={[styles.statCardIncome, isDark && styles.statCardIncomeDark]}>
              <Image
                source={require('@/assets/icons/incomeArrow.svg')}
                style={styles.statCardIcon}
                contentFit="contain"
              />
              <ThemedText style={[styles.statValue, isDark && styles.statValueDark]}>
                {formatDashboardMoney(monthlyIncomeCents)}
              </ThemedText>
              <ThemedText type="small" style={[styles.incomeTextCard, isDark && styles.incomeTextCardDark]}>
                Income
              </ThemedText>
            </View>

            {/* Expense Box */}
            <View style={[styles.statCardExpense, isDark && styles.statCardExpenseDark]}>
              <Image
                source={require('@/assets/icons/expenseArrow.svg')}
                style={styles.statCardIcon}
                contentFit="contain"
              />
              <ThemedText style={[styles.statValue, isDark && styles.statValueDark]}>
                {formatDashboardMoney(monthlyExpenseCents)}
              </ThemedText>
              <ThemedText type="small" style={[styles.expenseTextCard, isDark && styles.expenseTextCardDark]}>
                Expenses
              </ThemedText>
            </View>
          </View>

          <ThemedView type="backgroundElement" style={styles.savingGoalCard}>
            <View style={styles.statCard}>
              <ThemedText type="small" style={styles.statLabel}>{primaryGoal?.name || 'Create a saving goal'}</ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.mutedText}>
                {primaryGoal ? `${formatDashboardMoney(primaryGoal.currentReservedCents ?? 0)} of ${formatDashboardMoney(primaryGoal.targetCents)} saved.` : 'Set money aside for something that matters to you.'}
              </ThemedText>
            </View>
            <Image
              source={require('@/assets/icons/goalIcon.svg')}
              style={styles.statCardIcon}
              contentFit="contain"
            />
          </ThemedView>

          <ThemedView type="backgroundElement" style={styles.tipCard}>
            <ThemedText style={styles.tipIcon}>💡</ThemedText>
            <View style={styles.tipText}>
              <ThemedText type="smallBold">Small tip</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">Reserved: {formatDashboardMoney(budgetReserveCents + billReserveCents + savingsReserveCents)}.</ThemedText>
            </View>
          </ThemedView>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}
