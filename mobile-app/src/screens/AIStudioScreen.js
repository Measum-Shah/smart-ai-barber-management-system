import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  StyleSheet,
  Alert,
  Switch,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Upload, Trash2, ShieldCheck } from 'lucide-react-native';
import api from '../api/client';
import { COLORS } from '../theme/colors';

const HAIR_COLORS = [
  { id: 'natural', label: 'Natural', swatch: '#2C221E' },
  { id: 'jet_black', label: 'Jet Black', swatch: '#121214' },
  { id: 'dark_espresso', label: 'Espresso', swatch: '#3B2820' },
  { id: 'chestnut_brown', label: 'Chestnut', swatch: '#6B4226' },
  { id: 'ash_blonde', label: 'Ash Blonde', swatch: '#C9B38C' },
  { id: 'platinum_silver', label: 'Platinum', swatch: '#CBD5E1' },
  { id: 'burgundy', label: 'Burgundy', swatch: '#6D1D3A' },
  { id: 'copper_auburn', label: 'Copper', swatch: '#9A4829' },
];

export default function AIStudioScreen({ navigation }) {
  const [consentGiven, setConsentGiven] = useState(false);
  const [imageUri, setImageUri] = useState('');
  const [compositeUri, setCompositeUri] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [activeStyle, setActiveStyle] = useState(null);
  const [hairColor, setHairColor] = useState('natural');
  const [viewMode, setViewMode] = useState('recommended');
  const [loading, setLoading] = useState(false);

  async function tryOnStyle(photoId, style, customColor = hairColor) {
    if (!photoId || !style?.styleId) return;
    setActiveStyle(style);
    try {
      const res = await api.post('/ai/try-on', {
        photoId,
        styleId: style.styleId,
        hairColor: customColor,
      });
      if (res.data.compositeDataUrl) {
        setCompositeUri(res.data.compositeDataUrl);
      }
    } catch (err) {
      Alert.alert('Try-On Error', err.response?.data?.error || 'Could not render hairstyle.');
    }
  }

  async function pickAndAnalyze(useCamera) {
    if (!consentGiven) {
      Alert.alert('Consent Required', 'Please opt in to the photo consent notice first.');
      return;
    }

    const perm = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Camera or gallery permission is required.');
      return;
    }

    const result = useCamera
      ? await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.85,
          cameraType: ImagePicker.CameraType.front,
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.85,
        });

    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    setImageUri(asset.uri);
    setCompositeUri('');
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('consentGiven', 'true');
      formData.append('photo', {
        uri: asset.uri,
        name: 'selfie.jpg',
        type: asset.mimeType || 'image/jpeg',
      });

      const res = await api.post('/ai/analyze-photo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setAnalysis(res.data);
      const top = res.data.recommendations?.[0];
      if (top && !res.data.fallbackUsed) {
        await tryOnStyle(res.data.photoId, top, hairColor);
      }
    } catch (err) {
      Alert.alert('Analysis Failed', err.response?.data?.error || 'Could not analyze image.');
    } finally {
      setLoading(false);
    }
  }

  async function deletePhoto() {
    if (!analysis?.photoId) return;
    try {
      await api.delete(`/ai/photos/${analysis.photoId}`);
      setImageUri('');
      setCompositeUri('');
      setAnalysis(null);
      setActiveStyle(null);
    } catch {
      Alert.alert('Error', 'Could not delete photo.');
    }
  }

  const displayedList =
    viewMode === 'recommended'
      ? analysis?.recommendations || []
      : analysis?.allHairstyles || analysis?.recommendations || [];

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <View style={styles.card}>
        <View style={styles.rowGap}>
          <ShieldCheck color={COLORS.navy} size={20} />
          <Text style={styles.title}>Photo Consent & Framing Guide</Text>
        </View>
        <Text style={styles.desc}>
          Hold camera at approx. 40-60 cm (guide only, not a measured distance). Photos are private
          and deletable anytime.
        </Text>
        <View style={styles.consentRow}>
          <Switch
            value={consentGiven}
            onValueChange={setConsentGiven}
            trackColor={{ true: COLORS.brass }}
          />
          <Text style={styles.consentText}>I opt in to optional face-shape analysis</Text>
        </View>
      </View>

      <View style={styles.btnRow}>
        <TouchableOpacity
          onPress={() => pickAndAnalyze(true)}
          style={[styles.btn, !consentGiven && { opacity: 0.5 }]}
        >
          <Camera color={COLORS.brass} size={18} />
          <Text style={styles.btnText}>Take Selfie</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => pickAndAnalyze(false)}
          style={[styles.btnOutline, !consentGiven && { opacity: 0.5 }]}
        >
          <Upload color={COLORS.obsidian} size={18} />
          <Text style={styles.btnOutlineText}>Upload Photo</Text>
        </TouchableOpacity>
      </View>

      {loading && <Text style={styles.loading}>Classifying face shape and ranking 32+ styles...</Text>}

      {(compositeUri || imageUri) ? (
        <View style={styles.previewCard}>
          <Image source={{ uri: compositeUri || imageUri }} style={styles.previewImg} />
          <Text style={styles.disclaimer}>
            Illustrative hairstyle preview; actual results may differ.
          </Text>
        </View>
      ) : null}

      {analysis && (
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.title}>Shape: {analysis.faceShape}</Text>
            <TouchableOpacity onPress={deletePhoto} style={styles.deleteBtn}>
              <Trash2 color={COLORS.oxblood} size={16} />
              <Text style={styles.deleteText}>Delete Photo</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.desc}>{analysis.framingMessage}</Text>

          <Text style={styles.subLabel}>HAIR COLOR FOR TRY-ON</Text>
          <View style={styles.colorWrap}>
            {HAIR_COLORS.map((c) => {
              const selected = hairColor === c.id;
              return (
                <TouchableOpacity
                  key={c.id}
                  onPress={() => {
                    setHairColor(c.id);
                    const target = activeStyle || analysis.recommendations?.[0];
                    if (target && analysis.photoId) {
                      tryOnStyle(analysis.photoId, target, c.id);
                    }
                  }}
                  style={[styles.colorChip, selected && styles.colorChipActive]}
                >
                  <View style={[styles.swatch, { backgroundColor: c.swatch }]} />
                  <Text style={[styles.colorLabel, selected && { color: COLORS.brass }]}>
                    {c.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.modeRow}>
            <TouchableOpacity
              onPress={() => setViewMode('recommended')}
              style={[styles.modeTab, viewMode === 'recommended' && styles.modeTabActive]}
            >
              <Text style={[styles.modeText, viewMode === 'recommended' && { color: COLORS.brass }]}>
                Top Matches ({(analysis.recommendations || []).length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setViewMode('all')}
              style={[styles.modeTab, viewMode === 'all' && styles.modeTabActive]}
            >
              <Text style={[styles.modeText, viewMode === 'all' && { color: COLORS.brass }]}>
                All Hairstyles ({(analysis.allHairstyles || []).length})
              </Text>
            </TouchableOpacity>
          </View>

          {displayedList.map((rec) => (
            <View key={rec.styleId} style={styles.recItem}>
              <View style={styles.rowBetween}>
                <Text style={styles.recName}>{rec.name}</Text>
                <Text style={styles.matchBadge}>{rec.matchScore}% match</Text>
              </View>
              <Text style={styles.recReason}>{rec.reason}</Text>
              <View style={styles.recActions}>
                <TouchableOpacity
                  onPress={() => tryOnStyle(analysis.photoId, rec, hairColor)}
                  style={styles.tryBtn}
                >
                  <Text style={styles.tryBtnText}>Try On Head</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() =>
                    navigation.navigate('Book', {
                      recommendedStyleId: rec.styleId,
                      recommendedStyleName: rec.name,
                    })
                  }
                  style={styles.bookBtn}
                >
                  <Text style={styles.bookBtnText}>Book Style</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.canvas },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '700', color: COLORS.obsidian },
  desc: { fontSize: 12, color: COLORS.muted, marginTop: 6, lineHeight: 18 },
  consentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  consentText: { fontSize: 12, fontWeight: '600', color: COLORS.ink, flex: 1 },
  btnRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.obsidian,
    paddingVertical: 12,
    borderRadius: 10,
  },
  btnText: { color: COLORS.brass, fontWeight: '700', fontSize: 13 },
  btnOutline: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 12,
    borderRadius: 10,
  },
  btnOutlineText: { color: COLORS.obsidian, fontWeight: '700', fontSize: 13 },
  loading: { textAlign: 'center', color: COLORS.navy, fontSize: 12, marginBottom: 12 },
  previewCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  previewImg: { width: '100%', height: 300, borderRadius: 10, resizeMode: 'cover' },
  disclaimer: { fontSize: 11, color: COLORS.amber, marginTop: 8, fontWeight: '600' },
  deleteBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  deleteText: { color: COLORS.oxblood, fontSize: 12, fontWeight: '700' },
  subLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.muted,
    marginTop: 14,
    marginBottom: 8,
    letterSpacing: 0.8,
  },
  colorWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  colorChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#FFFFFF',
  },
  colorChipActive: { backgroundColor: COLORS.obsidian, borderColor: COLORS.obsidian },
  swatch: { width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: '#00000033' },
  colorLabel: { fontSize: 11, fontWeight: '600', color: COLORS.obsidian },
  modeRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  modeTab: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.canvas,
  },
  modeTabActive: { backgroundColor: COLORS.obsidian, borderColor: COLORS.obsidian },
  modeText: { fontSize: 12, fontWeight: '700', color: COLORS.obsidian },
  recItem: {
    marginTop: 10,
    padding: 12,
    borderRadius: 10,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  recName: { fontSize: 13, fontWeight: '700', color: COLORS.obsidian },
  matchBadge: { fontSize: 11, fontWeight: '700', color: COLORS.emerald },
  recReason: { fontSize: 12, color: COLORS.muted, marginTop: 3 },
  recActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  tryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#FFFFFF',
  },
  tryBtnText: { fontSize: 11, fontWeight: '700', color: COLORS.obsidian },
  bookBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: COLORS.obsidian,
  },
  bookBtnText: { fontSize: 11, fontWeight: '700', color: COLORS.brass },
});
