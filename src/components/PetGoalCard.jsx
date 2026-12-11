import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { PET_FORM } from '../domain/PetCalculations';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

const FORM_LABELS = {
  [PET_FORM.EARS]: 'Ears',
  [PET_FORM.EAR_2]: 'Ear 2',
  [PET_FORM.EAR_3]: 'Ear 3',
  [PET_FORM.LEAF]: 'Leaf',
  [PET_FORM.SLIME]: 'Slime',
  [PET_FORM.SLIME_2]: 'Slime 2',
  [PET_FORM.BIRD]: 'Bird',
};

const PET_ASSETS = {
  [PET_FORM.EARS]: require('../../assets/monsters/Ears (1).gif'),
  [PET_FORM.EAR_2]: require('../../assets/monsters/Ear 2.gif'),
  [PET_FORM.EAR_3]: require('../../assets/monsters/Ear 3.gif'),
  [PET_FORM.LEAF]: require('../../assets/monsters/Leaf.gif'),
  [PET_FORM.SLIME]: require('../../assets/monsters/slime (1).gif'),
  [PET_FORM.SLIME_2]: require('../../assets/monsters/slime2.gif'),
  [PET_FORM.BIRD]: require('../../assets/monsters/Bird.gif'),
};

export function PetImage({ form, size = 94 }) {
  return (
    <Image
      source={PET_ASSETS[form]}
      accessibilityLabel={`${FORM_LABELS[form]} companion`}
      contentFit="contain"
      style={{ width: size, height: size }}
    />
  );
}

export function PetGoalCard({ pet, onChoose }) {
  if (!pet || pet.status === 'left') {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <View style={styles.copy}>
          <ThemedText style={styles.eyebrow}>{pet ? 'COMPANION LEFT' : 'YOUR COMPANION'}</ThemedText>
          <ThemedText type="subtitle" style={styles.title}>{pet ? 'Choose a new baby' : 'Choose your baby'}</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.description}>
            {pet ? 'Your old companion has left. Start a new pet life.' : 'Your goal progress helps your companion grow.'}
          </ThemedText>
        </View>
        <View style={styles.choices}>
          <Pressable accessibilityRole="button" accessibilityLabel="Choose Ears" onPress={() => onChoose('ears')} style={styles.choice}>
            <PetImage form={PET_FORM.EARS} size={74} />
            <ThemedText style={styles.choiceLabel}>Ears</ThemedText>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Choose Slime" onPress={() => onChoose('slime')} style={styles.choice}>
            <PetImage form={PET_FORM.SLIME} size={74} />
            <ThemedText style={styles.choiceLabel}>Slime</ThemedText>
          </Pressable>
        </View>
      </ThemedView>
    );
  }

  return (
    <ThemedView type="backgroundElement" style={[styles.card, pet.status === 'left' && styles.leftCard]}>
      <View style={styles.petArtwork}>
        <PetImage form={pet.form} />
      </View>
      <View style={styles.copy}>
        <ThemedText style={styles.eyebrow}>{pet.status === 'left' ? 'COMPANION LEFT' : 'YOUR COMPANION'}</ThemedText>
        <ThemedText type="subtitle" style={styles.title}>{FORM_LABELS[pet.form]}</ThemedText>
        <ThemedText style={styles.stat}>XP {pet.xpTotal ?? 0}</ThemedText>
        <ThemedText style={styles.stat}>Friendship {pet.friendship ?? 0}</ThemedText>
        {pet.status === 'left' ? <ThemedText themeColor="textSecondary" style={styles.description}>Start a new companion to try again.</ThemedText> : null}
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 16, padding: 16, borderRadius: 22, flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF' },
  leftCard: { backgroundColor: '#F3E8E8' },
  petArtwork: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFC531' },
  copy: { flex: 1, marginLeft: 14 },
  eyebrow: { color: '#6B7280', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  title: { marginTop: 3, color: '#1F2A33' },
  description: { marginTop: 4, lineHeight: 19 },
  stat: { marginTop: 4, color: '#2B3843', fontWeight: '700' },
  choices: { flexDirection: 'row', gap: 10, marginLeft: 10 },
  choice: { minWidth: 78, padding: 6, borderRadius: 14, alignItems: 'center', backgroundColor: '#FFF7D6' },
  choiceLabel: { color: '#2B3843', fontWeight: '800' },
});
