import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useTheme } from '@/hooks/use-theme';
import { auth } from '../../config/firebase';
import { getTransactions, getAccountSummary } from '@/services/TransactionService';
import {
  aggregateSpendingByMonth,
  aggregateIncomeByMonth,
  incomeSummary,
  isActualExpense,
  isActualIncome,
  spendingSummary,
} from '@/domain/SpendingCalculations';

function formatMoney(cents, sign = '') {
  const amount = (Number.isSafeInteger(cents) ? cents : 0) / 100;
  return `${sign}$${Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function dateLabel(date) {
  if (!date) return 'Date unavailable';
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? 'Date unavailable' : parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function categoryIcon(transaction) {
  const category = `${transaction.categoryId ?? transaction.category ?? ''}`.toLowerCase();
  if (category.includes('food') || category.includes('grocery')) return '🛒';
  if (category.includes('transport') || category.includes('travel')) return '🚗';
  if (category.includes('home') || category.includes('rent')) return '⌂';
  if (category.includes('shop')) return '🛍';
  return '↘';
}

function Chart({ series, width }) {
  const theme = useTheme();
  const chartWidth = Math.max(220, width - 84);
  const chartHeight = 164;
  const highlightWidth = 42;
  const buckets = series[0].buckets;
  const max = Math.max(...series.flatMap(({ buckets: values }) => values.map((bucket) => bucket.amountCents)), 100);
  const pointsFor = (values) => values.map((bucket, index) => ({
    x: values.length === 1 ? chartWidth / 2 : (chartWidth * index) / (values.length - 1),
    y: chartHeight - 18 - ((bucket.amountCents / max) * (chartHeight - 38)),
  }));
  const points = series.map(({ buckets: values }) => pointsFor(values));
  const selected = points[0].at(-1);
  const highlightLeft = Math.min(
    Math.max(selected.x - highlightWidth / 2, 0),
    chartWidth - highlightWidth
  );
  const gridLines = [0, 0.33, 0.66, 1];

  return (
    <View style={styles.chartShell}>
      <View style={styles.axisLabels}>
        {[1, 0.66, 0.33, 0].map((ratio) => (
          <ThemedText key={ratio} type="small" themeColor="textSecondary" style={styles.axisLabel}>
            {formatMoney(Math.round(max * ratio))}
          </ThemedText>
        ))}
      </View>
      <View style={[styles.chart, { width: chartWidth, height: chartHeight }]}>
        {gridLines.map((ratio) => (
          <View key={ratio} style={[styles.gridLine, { top: chartHeight * ratio, borderColor: theme.textSecondary + '40' }]} />
        ))}
        <View style={[styles.selectedBand, { left: highlightLeft, width: highlightWidth, height: chartHeight }]} />
        {series.map((item, seriesIndex) => points[seriesIndex].slice(1).map((point, index) => {
          const previous = points[seriesIndex][index];
          const length = Math.hypot(point.x - previous.x, point.y - previous.y);
          const angle = Math.atan2(point.y - previous.y, point.x - previous.x) * (180 / Math.PI);
          return <View key={`${seriesIndex}-${point.x}-${point.y}`} style={[styles.lineSegment, { backgroundColor: item.color }, {
            width: length,
            left: previous.x,
            top: previous.y,
            transform: [{ rotate: `${angle}deg` }],
          }]} />;
        }))}
        <View style={[styles.tooltip, { left: Math.min(Math.max(selected.x - 34, 4), chartWidth - 72), top: Math.max(selected.y - 42, 2) }]}>
          {series.map((item) => <Text key={item.label} style={styles.tooltipText}>{item.label} {formatMoney(item.buckets.at(-1).amountCents)}</Text>)}
        </View>
        <View style={[styles.endpoint, { left: selected.x - 6, top: selected.y - 6 }]} />
        <View style={styles.xLabels}>
          {buckets.map((bucket, index) => (
            <ThemedText key={bucket.key} type="small" themeColor={index === buckets.length - 1 ? 'text' : 'textSecondary'} style={styles.xLabel}>
              {bucket.label}
            </ThemedText>
          ))}
        </View>
      </View>
    </View>
  );
}

function SpendingCard({ transaction, income = false }) {
  const date = transaction.effectiveDate ?? transaction.date;
  const amountCents = transaction.amountCents ?? transaction.amount ?? 0;
  return (
    <ThemedView type="backgroundElement" style={styles.spendingCard}>
      <View style={styles.categoryIcon}>
        <Text style={styles.categoryIconText}>{categoryIcon(transaction)}</Text>
      </View>
      <View style={styles.spendingCopy}>
        <ThemedText numberOfLines={1} style={styles.merchant}>
          {transaction.description?.trim() || transaction.categoryId || transaction.category || 'Expense'}
        </ThemedText>
        <ThemedText numberOfLines={1} type="small" themeColor="textSecondary" style={styles.secondary}>
          {dateLabel(date)}{transaction.sourceKey ? `  ·  ${transaction.sourceKey.replace(':', ' ')}` : ''}
        </ThemedText>
      </View>
      <ThemedText style={[styles.amount, income && styles.incomeAmount]}>
        {formatMoney(amountCents, income ? '+' : '-')}
      </ThemedText>
    </ThemedView>
  );
}

export default function SummaryScreen() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { view } = useLocalSearchParams();
  const [transactions, setTransactions] = useState([]);
  const [accountSummary, setAccountSummary] = useState(null);
  const [localShowAll, setLocalShowAll] = useState(false);
  const [chartMode, setChartMode] = useState('spending');
  const [state, setState] = useState({ loading: true, error: null });

  const loadSummary = useCallback(() => {
    let active = true;
    setState({ loading: true, error: null });
    Promise.all([getTransactions(auth.currentUser?.uid), getAccountSummary()])
      .then(([nextTransactions, nextSummary]) => {
        if (!active) return;
        setTransactions(nextTransactions);
        setAccountSummary(nextSummary);
        setState({ loading: false, error: null });
      })
      .catch((error) => active && setState({ loading: false, error: error.message || 'Unable to load spending.' }));
    return () => { active = false; };
  }, []);

  useFocusEffect(loadSummary);

  const expenses = useMemo(() => transactions.filter(isActualExpense), [transactions]);
  const gains = useMemo(() => transactions.filter(isActualIncome), [transactions]);
  const chartEndDate = useMemo(() => transactions.map((transaction) => transaction.effectiveDate ?? transaction.date).filter(Boolean).sort().at(-1), [transactions]);
  const spendingChart = useMemo(() => aggregateSpendingByMonth(expenses, { months: 6, endDate: chartEndDate }), [expenses, chartEndDate]);
  const incomeChart = useMemo(() => aggregateIncomeByMonth(gains, { months: 6, endDate: chartEndDate }), [gains, chartEndDate]);
  const chartSeries = chartMode === 'income'
    ? [{ ...incomeChart, label: 'Gains', color: '#22C55E' }]
    : chartMode === 'compare'
      ? [{ ...spendingChart, label: 'Spent', color: '#2F5D7C' }, { ...incomeChart, label: 'Gains', color: '#22C55E' }]
      : [{ ...spendingChart, label: 'Spent', color: '#2F5D7C' }];
  const chart = chartSeries[0];
  const firstMonth = `${chart.buckets[0].key}-01`;
  const latestMonth = chart.buckets.at(-1).key;
  const stats = useMemo(() => spendingSummary(expenses, { startDate: firstMonth, endDate: `${latestMonth}-31` }), [expenses, firstMonth, latestMonth]);
  const gainsStats = useMemo(() => incomeSummary(gains, { startDate: firstMonth, endDate: `${latestMonth}-31` }), [gains, firstMonth, latestMonth]);
  const showAll = view === 'all' || localShowAll;
  const recent = showAll ? expenses : expenses.slice(0, 4);
  const recentGains = showAll ? gains : gains.slice(0, 4);
  const contentBottom = Math.max(insets.bottom + 78, 92);

  if (state.loading) {
    return (
      <ThemedView style={styles.centerState}>
        <ActivityIndicator color="#FFC531" />
        <ThemedText themeColor="textSecondary" style={styles.stateText}>Loading your spending…</ThemedText>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.page}>
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: contentBottom }]} showsVerticalScrollIndicator={false}>
          <View style={styles.topBar}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.topButton}>
              <ThemedText style={styles.backArrow}>‹</ThemedText>
            </Pressable>
            <ThemedText style={styles.title}>My Spending</ThemedText>
            <Pressable accessibilityRole="button" accessibilityLabel="More spending options" style={styles.topButton}>
              <ThemedText style={styles.more}>•••</ThemedText>
            </Pressable>
          </View>

          {state.error ? (
            <View style={styles.errorCard}>
              <Text style={styles.errorTitle}>Couldn’t load spending</Text>
              <Text style={styles.secondary}>{state.error}</Text>
            </View>
          ) : null}

          <ThemedView type="backgroundElement" style={styles.chartCard}>
            <View style={styles.sectionHeading}>
              <View>
                <ThemedText type="small" themeColor="textSecondary" style={styles.eyebrow}>
                  {chartMode === 'compare' ? 'Spending vs gains' : chartMode === 'income' ? 'Gains overview' : 'Spending overview'}
                </ThemedText>
                <ThemedText style={styles.chartTotal}>
                  {formatMoney(chartMode === 'income' ? gainsStats.totalCents : stats.totalCents)}
                </ThemedText>
              </View>
              <ThemedText type="small" themeColor="textSecondary" style={styles.periodLabel}>Last 6 months</ThemedText>
            </View>
            <View style={styles.chartSwitch}>
              {[['spending', 'Spending'], ['income', 'Income'], ['compare', 'Compare']].map(([value, label]) => (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: chartMode === value }}
                  onPress={() => setChartMode(value)}
                  style={[styles.chartSwitchOption, chartMode === value && styles.chartSwitchOptionSelected]}
                >
                  <Text style={[styles.chartSwitchText, chartMode === value && styles.chartSwitchTextSelected]}>
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Chart series={chartSeries} width={width - 40} />
          </ThemedView>

          <View style={styles.statsRow}>
            <ThemedView type="backgroundElement" style={styles.statCard}>
              <ThemedText style={[styles.statValue, styles.incomeAmount]}>{formatMoney(gainsStats.totalCents)}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.statLabel}>Gains</ThemedText>
            </ThemedView>
            <ThemedView type="backgroundElement" style={styles.statCard}>
              <ThemedText style={styles.statValue}>{stats.transactionCount}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.statLabel}>Expenses</ThemedText>
            </ThemedView>
            <ThemedView type="backgroundElement" style={styles.statCard}>
              <ThemedText style={styles.statValue}>{formatMoney(accountSummary?.trackedTotalCents ?? 0)}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.statLabel}>Tracked total</ThemedText>
            </ThemedView>
            <ThemedView type="backgroundElement" style={styles.statCard}>
              <ThemedText style={styles.statValue}>{formatMoney(accountSummary?.unallocatedCents ?? 0)}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.statLabel}>Unallocated</ThemedText>
            </ThemedView>
          </View>

          <View style={styles.listHeader}>
            <ThemedText style={styles.listTitle}>Recent spending</ThemedText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={showAll ? 'Show recent spending' : 'See all spending'}
              onPress={() => {
                if (showAll) setLocalShowAll(false);
                else { setLocalShowAll(true); router.push('/transactions?view=all'); }
              }}
            >
              <ThemedText style={styles.seeAll}>{showAll ? 'Show less' : 'See all'}</ThemedText>
            </Pressable>
          </View>

          {recent.length ? (
            recent.map((transaction) => <SpendingCard key={transaction.id ?? `${transaction.effectiveDate}-${transaction.amountCents}`} transaction={transaction} />)
          ) : (
            <ThemedView type="backgroundElement" style={styles.emptyCard}>
              <ThemedText style={styles.emptyIcon}>↘</ThemedText>
              <ThemedText style={styles.emptyTitle}>No spending yet</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">Your actual expenses will appear here once you record them.</ThemedText>
            </ThemedView>
          )}

          {recentGains.length ? (
            <>
              <View style={styles.listHeader}>
                <ThemedText style={styles.listTitle}>Recent gains</ThemedText>
              </View>
              {recentGains.map((transaction) => (
                <SpendingCard key={`gain-${transaction.id ?? `${transaction.effectiveDate}-${transaction.amountCents}`}`} transaction={transaction} income />
              ))}
            </>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  safeArea: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 14 },
  topBar: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 38, lineHeight: 34, fontWeight: '300' },
  more: { fontSize: 18, letterSpacing: 2, marginTop: -8 },
  title: { fontSize: 20, fontWeight: '700' },
  chartCard: { borderRadius: 24, padding: 18 },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  eyebrow: { fontSize: 12, fontWeight: '600', letterSpacing: 0.3 },
  chartTotal: { fontSize: 26, fontWeight: '800', marginTop: 3 },
  periodLabel: { fontSize: 11, marginTop: 3 },
  chartSwitch: { flexDirection: 'row', alignSelf: 'flex-start', marginTop: 12, padding: 3, borderRadius: 16, backgroundColor: 'rgba(128,128,128,0.15)' },
  chartSwitchOption: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 13 },
  chartSwitchOptionSelected: { backgroundColor: '#FFC531' },
  chartSwitchText: { color: '#87909B', fontSize: 10, fontWeight: '700' },
  chartSwitchTextSelected: { color: '#1F2A33' },
  chartShell: { flexDirection: 'row', marginTop: 12 },
  axisLabels: { width: 48, height: 164, justifyContent: 'space-between', paddingBottom: 19 },
  axisLabel: { fontSize: 9, textAlign: 'left' },
  chart: { position: 'relative', overflow: 'hidden' },
  gridLine: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderStyle: 'dashed' },
  selectedBand: { position: 'absolute', backgroundColor: 'rgba(255, 197, 49, 0.18)', borderRadius: 12 },
  lineSegment: { position: 'absolute', height: 3, backgroundColor: '#2F5D7C', borderRadius: 3, transformOrigin: 'left center' },
  endpoint: { position: 'absolute', width: 12, height: 12, borderRadius: 6, backgroundColor: '#FFFFFF', borderWidth: 3, borderColor: '#FFC531' },
  tooltip: { position: 'absolute', minWidth: 68, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 8, backgroundColor: '#172A44', alignItems: 'center' },
  tooltipText: { color: '#FFF', fontSize: 10, fontWeight: '700' },
  xLabels: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-between' },
  xLabel: { fontSize: 10 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statCard: { flex: 1, borderRadius: 16, paddingVertical: 13, paddingHorizontal: 10 },
  statValue: { fontSize: 14, fontWeight: '800' },
  statLabel: { fontSize: 10, marginTop: 4 },
  incomeAmount: { color: '#22C55E' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 7 },
  listTitle: { fontSize: 18, fontWeight: '800' },
  seeAll: { color: '#FFC531', fontSize: 12, fontWeight: '700' },
  spendingCard: { minHeight: 70, borderRadius: 17, padding: 12, flexDirection: 'row', alignItems: 'center' },
  categoryIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: 'rgba(255, 197, 49, 0.2)', alignItems: 'center', justifyContent: 'center' },
  categoryIconText: { fontSize: 18 },
  spendingCopy: { flex: 1, minWidth: 0, marginHorizontal: 11 },
  merchant: { fontSize: 13, fontWeight: '700' },
  secondary: { fontSize: 11, marginTop: 4 },
  amount: { fontSize: 13, fontWeight: '800' },
  emptyCard: { padding: 24, borderRadius: 17, alignItems: 'center' },
  emptyIcon: { fontSize: 28 },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 8 },
  errorCard: { padding: 14, borderRadius: 16, backgroundColor: '#FFF1EE', borderWidth: 1, borderColor: '#F2C6BC' },
  errorTitle: { color: '#8C3E32', fontSize: 13, fontWeight: '700' },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  stateText: { fontSize: 13 },
});
