import { onAuthStateChanged } from 'firebase/auth';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PetGoalCard } from '@/components/PetGoalCard';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { auth } from '../../config/firebase';
import { choosePet, getUserPet, recordSavingsGoalCompletion } from '../services/PetService';
import { contributeToSavingsGoal, createSavingsGoal, deleteSavingsGoal, getUserGoals, updateSavingsGoal } from '../services/SavingsGoalService';

const today = () => new Date().toISOString().slice(0, 10);
const pad = (value) => String(value).padStart(2, '0');
const parseDateValue = (value) => {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
};
const dateValue = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const displayDate = (value) => {
  const date = parseDateValue(value);
  return date ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
};
const isDateBefore = (first, second) => Boolean(first && second && first < second);
const monthLabel = (date) => date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
const requestId = () => `goal-${Date.now()}-${Math.random().toString(36).slice(2)}`.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 90);
const normalizeAmountInput = (value) => {
  const sanitized = value.replace(/[^\d.]/g, '');
  const [whole, ...fractionParts] = sanitized.split('.');
  if (fractionParts.length === 0) return whole;
  return `${whole}.${fractionParts.join('').slice(0, 2)}`;
};
const centsFromDollars = (value, label = 'Amount') => {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) throw new Error('Enter a valid dollar amount with up to two decimals.');
  const [dollars, cents = ''] = value.trim().split('.');
  const centsValue = Number(dollars) * 100 + Number(cents.padEnd(2, '0'));
  if (!Number.isSafeInteger(centsValue) || centsValue <= 0) throw new Error(`${label} must be greater than zero.`);
  return centsValue;
};

function CalendarGlyph() {
  return (
    <View style={styles.calendarGlyph} accessible={false}>
      <View style={styles.calendarBindingLeft} />
      <View style={styles.calendarBindingRight} />
      <View style={styles.calendarGlyphLine} />
      <View style={styles.calendarGlyphDots} />
    </View>
  );
}

function DateField({ label, value, placeholder, onPress }) {
  return (
    <View style={styles.dateFieldContainer}>
      <ThemedText style={styles.dateLabel}>{label}</ThemedText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? displayDate(value) : placeholder}`}
        onPress={onPress}
        style={({ pressed }) => [styles.dateField, pressed && styles.dateFieldPressed]}
      >
        <ThemedText style={value ? styles.dateValue : styles.datePlaceholder}>
          {value ? displayDate(value) : placeholder}
        </ThemedText>
        <CalendarGlyph />
      </Pressable>
    </View>
  );
}

function CalendarPicker({ visible, value, minimumDate, onSelect, onClose, title }) {
  const [month, setMonth] = useState(parseDateValue(value) || new Date());
  const minimum = parseDateValue(minimumDate);

  const days = useMemo(() => {
    const firstDay = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return Array.from({ length: firstDay + count }, (_, index) => (
      index < firstDay ? null : new Date(month.getFullYear(), month.getMonth(), index - firstDay + 1)
    ));
  }, [month]);

  const shiftMonth = (amount) => setMonth(new Date(month.getFullYear(), month.getMonth() + amount, 1));

  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.calendarBackdrop}>
        <View style={styles.calendarCard}>
          <View style={styles.calendarHeader}>
            <View>
              <ThemedText style={styles.calendarEyebrow}>SELECT DATE</ThemedText>
              <ThemedText type="subtitle" style={styles.calendarTitle}>{title}</ThemedText>
            </View>
            <Pressable accessibilityLabel="Close calendar" accessibilityRole="button" onPress={onClose} style={styles.closeButton}>
              <ThemedText style={styles.closeButtonText}>×</ThemedText>
            </Pressable>
          </View>
          <View style={styles.monthControls}>
            <Pressable accessibilityLabel="Previous month" accessibilityRole="button" onPress={() => shiftMonth(-1)} style={styles.monthButton}>
              <ThemedText style={styles.monthButtonText}>‹</ThemedText>
            </Pressable>
            <ThemedText style={styles.monthLabel}>{monthLabel(month)}</ThemedText>
            <Pressable accessibilityLabel="Next month" accessibilityRole="button" onPress={() => shiftMonth(1)} style={styles.monthButton}>
              <ThemedText style={styles.monthButtonText}>›</ThemedText>
            </Pressable>
          </View>
          <View style={styles.weekRow}>
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => <ThemedText key={`${day}-${index}`} style={styles.weekday}>{day}</ThemedText>)}
          </View>
          <View style={styles.daysGrid}>
            {days.map((date, index) => {
              if (!date) return <View key={`empty-${index}`} style={styles.dayCell} />;
              const currentValue = dateValue(date);
              const selected = currentValue === value;
              const disabled = isDateBefore(date, minimum);
              return (
                <Pressable
                  key={currentValue}
                  accessibilityRole="button"
                  accessibilityState={{ disabled, selected }}
                  disabled={disabled}
                  onPress={() => onSelect(currentValue)}
                  style={[styles.dayCell, selected && styles.selectedDay, disabled && styles.disabledDay]}
                >
                  <ThemedText style={[styles.dayText, selected && styles.selectedDayText, disabled && styles.disabledDayText]}>{date.getDate()}</ThemedText>
                </Pressable>
              );
            })}
          </View>
          <Pressable onPress={onClose} style={styles.calendarDoneButton}>
            <ThemedText style={styles.calendarDoneText}>Done</ThemedText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export default function GoalsScreen() {
  const [user, setUser] = useState(undefined);
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [target, setTarget] = useState('');
  const [startDate, setStartDate] = useState(today());
  const [deadlineDate, setDeadlineDate] = useState('');
  const [formError, setFormError] = useState('');
  const [editingGoal, setEditingGoal] = useState(null);
  const [removingGoalId, setRemovingGoalId] = useState('');
  const [calendarField, setCalendarField] = useState(null);
  const [contributionGoal, setContributionGoal] = useState(null);
  const [contributionAmount, setContributionAmount] = useState('');
  const [contributionError, setContributionError] = useState('');
  const [contributing, setContributing] = useState(false);
  const [pet, setPet] = useState(null);
  const [petLoading, setPetLoading] = useState(true);
  const [petError, setPetError] = useState('');

  const loadGoals = async () => {
    if (!auth.currentUser) { setGoals([]); setLoading(false); return; }
    setLoading(true);
    try { setGoals(await getUserGoals()); setError(''); }
    catch (loadError) { setError(loadError.message || 'Unable to load goals.'); }
    finally { setLoading(false); }
  };

  const loadPet = async () => {
    if (!auth.currentUser) { setPet(null); setPetLoading(false); return; }
    setPetLoading(true);
    try { setPet(await getUserPet()); setPetError(''); }
    catch (petLoadError) { setPetError(petLoadError.message || 'Unable to load companion.'); }
    finally { setPetLoading(false); }
  };

  useEffect(() => onAuthStateChanged(auth, (nextUser) => {
    setUser(nextUser);
    loadGoals();
    loadPet();
  }), []);

  const handleChoosePet = async (speciesLine) => {
    try {
      setPetError('');
      setPet(await choosePet(speciesLine));
    } catch (petChooseError) {
      setPetError(petChooseError.message || 'Unable to choose companion.');
    }
  };

  const saveGoal = async () => {
    if (!name.trim() || !startDate || !deadlineDate) { setFormError('Name, start date, and deadline are required.'); return; }
    if (deadlineDate < startDate) { setFormError('Deadline must be on or after the start date.'); return; }
    let targetCents;
    try { targetCents = centsFromDollars(target); } catch (validationError) { setFormError(validationError.message); return; }
    setSaving(true); setFormError('');
    try {
      const data = { goalId: editingGoal?.id ?? requestId(), name, description, targetCents, startDate, deadlineDate };
      if (editingGoal) await updateSavingsGoal(data);
      else await createSavingsGoal(data);
      setVisible(false); setName(''); setDescription(''); setTarget(''); setStartDate(today()); setDeadlineDate(''); await loadGoals();
      setEditingGoal(null);
    } catch (saveError) { setFormError(saveError.message || 'Unable to save goal.'); }
    finally { setSaving(false); }
  };

  const openCalendar = (field) => setCalendarField(field);
  const closeCalendar = () => setCalendarField(null);
  const selectCalendarDate = (value) => {
    if (calendarField === 'start') setStartDate(value);
    if (calendarField === 'deadline') setDeadlineDate(value);
    closeCalendar();
  };

  const contribute = async () => {
    let amountCents;
    try { amountCents = centsFromDollars(contributionAmount, 'Contribution'); }
    catch (validationError) { setContributionError(validationError.message); return; }
    setContributing(true); setContributionError('');
    try {
      const completionDate = today();
      const result = await contributeToSavingsGoal(contributionGoal.id, amountCents, completionDate);
      if (result.completedNow) {
        try {
          const petResult = await recordSavingsGoalCompletion({
            goalId: contributionGoal.id,
            completionDate,
            deadlineDate: result.deadlineDate,
          });
          if (petResult?.form) setPet(petResult);
        } catch (petCompletionError) {
          setPetError(petCompletionError.message || 'Goal saved, but the companion reward could not be recorded.');
        }
      }
      setContributionGoal(null); setContributionAmount(''); await loadGoals();
    } catch (contributionSaveError) {
      setContributionError(contributionSaveError.message || 'Unable to add funds to this goal.');
    } finally { setContributing(false); }
  };

  const removeGoal = (goal) => {
    Alert.alert('Delete savings goal?', 'This deletes the goal and releases its reserved funds back to your available balance.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          setRemovingGoalId(goal.id);
          setError('');
          try { await deleteSavingsGoal(goal.id); await loadGoals(); }
          catch (deleteError) { setError(deleteError.message || 'Unable to delete goal.'); }
          finally { setRemovingGoalId(''); }
        },
      },
    ]);
  };

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="subtitle" style={styles.title}>Savings Goals</ThemedText>
          {petLoading ? <ActivityIndicator color="#FFC400" /> : <PetGoalCard pet={pet} onChoose={handleChoosePet} />}
          {petError ? <ThemedText style={styles.error}>{petError}</ThemedText> : null}
          {!user && user !== undefined ? <ThemedText themeColor="textSecondary" style={styles.notice}>Sign in to manage savings goals.</ThemedText> : null}
          {error ? <ThemedText style={styles.error}>{error}</ThemedText> : null}
          <ThemedView type="backgroundElement" style={styles.panel}>
            <Pressable disabled={!user} onPress={() => { setFormError(''); setVisible(true); }} style={styles.createButton}>
              <ThemedText style={styles.buttonText}>Create Savings Goal</ThemedText>
            </Pressable>
            {loading ? <ActivityIndicator color="#FFC400" /> : null}
            {!loading && user && goals.length === 0 ? <ThemedText themeColor="textSecondary" style={styles.empty}>No savings goals yet.</ThemedText> : null}
            {goals.map((goal) => (
              <View key={goal.id} style={styles.card}>
                <ThemedText style={styles.goalName}>{goal.name}</ThemedText>
                {goal.description ? <ThemedText style={styles.description}>{goal.description}</ThemedText> : null}
                <ThemedText style={styles.meta}>${((goal.savedCents ?? 0) / 100).toFixed(2)} of ${(goal.targetCents / 100).toFixed(2)} saved</ThemedText>
                <ThemedText style={styles.meta}>Deadline: {goal.deadlineDate}</ThemedText>
                <View style={styles.actions}>
                  <Pressable onPress={() => { setEditingGoal(goal); setName(goal.name); setDescription(goal.description ?? ''); setTarget((goal.targetCents / 100).toFixed(2)); setStartDate(goal.startDate); setDeadlineDate(goal.deadlineDate); setFormError(''); setVisible(true); }} style={styles.editButton}>
                    <ThemedText style={styles.editText}>Edit</ThemedText>
                  </Pressable>
                  <Pressable onPress={() => { setContributionGoal(goal); setContributionAmount(''); setContributionError(''); }} style={styles.contributeButton}>
                    <ThemedText style={styles.contributeText}>Add funds</ThemedText>
                  </Pressable>
                  <Pressable disabled={removingGoalId === goal.id} onPress={() => removeGoal(goal)} style={styles.removeButton}>
                    <ThemedText style={styles.removeText}>{removingGoalId === goal.id ? 'Deleting…' : 'Delete'}</ThemedText>
                  </Pressable>
                </View>
              </View>
            ))}
          </ThemedView>
        </ScrollView>
      </SafeAreaView>

      <Modal animationType="slide" transparent visible={visible} onRequestClose={() => { setVisible(false); setEditingGoal(null); }}>
        <View style={styles.backdrop}>
          <ThemedView type="backgroundElement" style={styles.modal}>
            <ThemedText type="subtitle" style={styles.modalTitle}>{editingGoal ? 'Edit Savings Goal' : 'Create Savings Goal'}</ThemedText>
            <TextInput value={name} onChangeText={setName} placeholder="Goal name" placeholderTextColor="#87909B" style={styles.input} />
            <TextInput value={description} onChangeText={setDescription} placeholder="Description (optional)" placeholderTextColor="#87909B" style={styles.input} />
            <TextInput value={target} onChangeText={(value) => setTarget(normalizeAmountInput(value))} placeholder="Target amount, e.g. 900.00" placeholderTextColor="#87909B" keyboardType="decimal-pad" inputMode="decimal" style={styles.input} />
            <DateField label="Start date" value={startDate} placeholder="Choose a start date" onPress={() => openCalendar('start')} />
            <DateField label="Deadline" value={deadlineDate} placeholder="Choose a deadline" onPress={() => openCalendar('deadline')} />
            {formError ? <ThemedText style={styles.error}>{formError}</ThemedText> : null}
            <Pressable disabled={saving} onPress={saveGoal} style={styles.createButton}>
              {saving ? <ActivityIndicator color="#111827" /> : <ThemedText style={styles.buttonText}>{editingGoal ? 'Save Changes' : 'Save Goal'}</ThemedText>}
            </Pressable>
            <Pressable onPress={() => { setVisible(false); setEditingGoal(null); }}>
              <ThemedText themeColor="textSecondary" style={styles.cancel}>Cancel</ThemedText>
            </Pressable>
          </ThemedView>
        </View>
      </Modal>
      <Modal animationType="slide" transparent visible={Boolean(contributionGoal)} onRequestClose={() => setContributionGoal(null)}>
        <View style={styles.backdrop}>
          <ThemedView type="backgroundElement" style={styles.modal}>
            <ThemedText type="subtitle" style={styles.modalTitle}>Add funds to {contributionGoal?.name}</ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.contributionHint}>This moves money from unallocated funds into the goal reserve.</ThemedText>
            <TextInput value={contributionAmount} onChangeText={(value) => setContributionAmount(normalizeAmountInput(value))} placeholder="Amount, e.g. 50.00" placeholderTextColor="#87909B" keyboardType="decimal-pad" inputMode="decimal" style={styles.input} />
            {contributionError ? <ThemedText style={styles.error}>{contributionError}</ThemedText> : null}
            <Pressable disabled={contributing} onPress={contribute} style={styles.createButton}>
              {contributing ? <ActivityIndicator color="#111827" /> : <ThemedText style={styles.buttonText}>Add funds</ThemedText>}
            </Pressable>
            <Pressable onPress={() => setContributionGoal(null)}><ThemedText themeColor="textSecondary" style={styles.cancel}>Cancel</ThemedText></Pressable>
          </ThemedView>
        </View>
      </Modal>
      <CalendarPicker
        key={calendarField || 'closed'}
        visible={calendarField !== null}
        value={calendarField === 'start' ? startDate : deadlineDate}
        minimumDate={calendarField === 'deadline' ? startDate : undefined}
        title={calendarField === 'start' ? 'Start date' : 'Deadline'}
        onSelect={selectCalendarDate}
        onClose={closeCalendar}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  safeArea: { flex: 1 },
  content: { padding: 20, paddingBottom: 110 },
  title: { marginBottom: 18 },
  notice: { marginBottom: 12 },
  error: { marginVertical: 8, color: '#B91C1C' },
  panel: { padding: 20, borderRadius: 22 },
  createButton: { minHeight: 46, marginBottom: 16, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFC400' },
  buttonText: { color: '#111827', fontWeight: '700' },
  empty: { padding: 18, textAlign: 'center' },
  card: { marginTop: 12, padding: 16, borderRadius: 16, backgroundColor: '#1F2A33' },
  goalName: { color: '#FFF', fontSize: 20, fontWeight: '700' },
  description: { marginTop: 5, color: '#E5E7EB' },
  meta: { marginTop: 8, color: '#D1D5DB' },
  actions: { flexDirection: 'row', gap: 8 },
  editButton: { alignSelf: 'flex-start', marginTop: 12, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14, backgroundColor: '#FFC400' },
  editText: { color: '#111827', fontWeight: '700' },
  contributeButton: { alignSelf: 'flex-start', marginTop: 12, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14, backgroundColor: '#DCEBE5' },
  contributeText: { color: '#2F6E5A', fontWeight: '700' },
  removeButton: { alignSelf: 'flex-start', marginTop: 12, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14, backgroundColor: '#FEE2E2' },
  removeText: { color: '#B91C1C', fontWeight: '700' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,.5)' },
  modal: { padding: 24, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  modalTitle: { marginBottom: 16 },
  contributionHint: { marginBottom: 14 },
  input: { minHeight: 46, marginBottom: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, color: '#111827', backgroundColor: '#FFFFFF' },
  dateFieldContainer: { marginBottom: 12 },
  dateLabel: { marginBottom: 6, color: '#4B5563', fontSize: 13, fontWeight: '700' },
  dateField: { minHeight: 46, paddingLeft: 12, paddingRight: 10, borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFFFFF' },
  dateFieldPressed: { borderColor: '#D59F00', backgroundColor: '#FFFBEB' },
  dateValue: { color: '#111827' },
  datePlaceholder: { color: '#87909B' },
  calendarGlyph: { width: 22, height: 20, borderWidth: 1.5, borderColor: '#6B7280', borderRadius: 4, position: 'relative' },
  calendarBindingLeft: { position: 'absolute', top: -4, left: 4, width: 2, height: 7, borderRadius: 2, backgroundColor: '#6B7280' },
  calendarBindingRight: { position: 'absolute', top: -4, right: 4, width: 2, height: 7, borderRadius: 2, backgroundColor: '#6B7280' },
  calendarGlyphLine: { position: 'absolute', top: 5, left: 1, right: 1, height: 1.5, backgroundColor: '#6B7280' },
  calendarGlyphDots: { position: 'absolute', top: 9, left: 5, width: 3, height: 3, borderRadius: 2, backgroundColor: '#6B7280', shadowColor: '#6B7280', shadowOffset: { width: 5, height: 0 }, shadowOpacity: 1, shadowRadius: 0 },
  calendarBackdrop: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(17,24,39,.55)' },
  calendarCard: { padding: 20, borderRadius: 24, backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.2, shadowRadius: 18, elevation: 8 },
  calendarHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  calendarEyebrow: { color: '#6B7280', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  calendarTitle: { marginTop: 3, color: '#111827' },
  closeButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3F4F6' },
  closeButtonText: { color: '#374151', fontSize: 25, lineHeight: 26 },
  monthControls: { marginTop: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF7D6' },
  monthButtonText: { color: '#9A7300', fontSize: 30, lineHeight: 30 },
  monthLabel: { color: '#111827', fontSize: 17, fontWeight: '800' },
  weekRow: { marginTop: 18, flexDirection: 'row' },
  weekday: { width: '14.2857%', color: '#9CA3AF', fontSize: 12, fontWeight: '800', textAlign: 'center' },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 7 },
  dayCell: { width: '14.2857%', height: 42, alignItems: 'center', justifyContent: 'center' },
  dayText: { width: 34, height: 34, paddingTop: 8, borderRadius: 17, color: '#1F2937', textAlign: 'center', fontSize: 14 },
  selectedDay: { borderRadius: 21, backgroundColor: '#FFC400' },
  selectedDayText: { color: '#111827', fontWeight: '800' },
  disabledDay: { opacity: 0.4 },
  disabledDayText: { color: '#9CA3AF' },
  calendarDoneButton: { minHeight: 44, marginTop: 18, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFC400' },
  calendarDoneText: { color: '#111827', fontWeight: '800' },
  cancel: { padding: 16, textAlign: 'center' },
});
