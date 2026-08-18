import React, { useEffect, useState, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Animated,
  Easing,
  Alert,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import {
  useAudioRecorder,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  getRecordingPermissionsAsync,
  setAudioModeAsync,
} from "expo-audio";
import { useTheme } from "@/lib/theme-context";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface VoiceRecordingSheetProps {
  visible: boolean;
  onClose: () => void;
  onSendAudio: (audioData: {
    base64: string;
    mimeType: string;
    durationMs: number;
    uri: string;
  }) => void;
}

export async function uriToBase64(uri: string): Promise<string> {
  const response = await fetch(uri);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function VoiceRecordingSheet({
  visible,
  onClose,
  onSendAudio,
}: VoiceRecordingSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const [isRecording, setIsRecording] = useState(false);
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [isPreparing, setIsPreparing] = useState(false);

  const timerRef = useRef<any>(null);
  const startTimeRef = useRef<number>(0);

  // Animation values for audio waveform bars
  const barAnims = useRef(
    Array.from({ length: 9 }, () => new Animated.Value(0.2))
  ).current;

  // Pulse animation for the microphone glowing circle
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Slide-up animation for the sheet
  const slideAnim = useRef(new Animated.Value(300)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const startWaveformAnimation = useCallback(() => {
    // Animate pulsing ring
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.2,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();

    // Animate individual waveform bars with randomized rhythmic heights
    const barLoops = barAnims.map((anim, i) => {
      const randomDuration = 350 + (i % 4) * 120;
      return Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: 0.3 + ((i * 17) % 70) / 100,
            duration: randomDuration,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.95 - ((i * 13) % 40) / 100,
            duration: randomDuration + 80,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.25,
            duration: randomDuration * 0.8,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );
    });

    barLoops.forEach((loop) => loop.start());
  }, [barAnims, pulseAnim]);

  const stopWaveformAnimation = useCallback(() => {
    pulseAnim.stopAnimation();
    pulseAnim.setValue(1);
    barAnims.forEach((anim) => {
      anim.stopAnimation();
      anim.setValue(0.2);
    });
  }, [barAnims, pulseAnim]);

  const startRecording = useCallback(async () => {
    try {
      setIsPreparing(true);
      const perm = await getRecordingPermissionsAsync();
      if (!perm.granted) {
        const req = await requestRecordingPermissionsAsync();
        if (!req.granted) {
          Alert.alert(
            "Microphone Access Required",
            "Please grant microphone permissions in Settings to use voice transfers and commands.",
            [{ text: "OK", onPress: onClose }]
          );
          setIsPreparing(false);
          return;
        }
      }

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      await recorder.prepareToRecordAsync();
      recorder.record();
      startTimeRef.current = Date.now();
      setIsRecording(true);
      setIsPreparing(false);
      setSecondsElapsed(0);

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      startWaveformAnimation();

      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setSecondsElapsed((prev) => prev + 1);
      }, 1000);
    } catch (err: any) {
      console.error("[EXPO LOG][VOICE] Error starting recording:", err);
      setIsPreparing(false);
      Alert.alert("Recording Error", "Could not start microphone recording. Please try again.");
      onClose();
    }
  }, [recorder, onClose, startWaveformAnimation]);

  const stopAndCancel = useCallback(async () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stopWaveformAnimation();
    try {
      if (recorder.isRecording) {
        await recorder.stop();
      }
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
    } catch (err) {
      console.warn("[VOICE] Error stopping canceled recorder:", err);
    }
    setIsRecording(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onClose();
  }, [recorder, stopWaveformAnimation, onClose]);

  const handleSend = useCallback(async () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stopWaveformAnimation();

    const durationMs = Date.now() - startTimeRef.current;
    if (durationMs < 600) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert("Too Short", "Please speak for at least 1 second.");
      // Resume recording if too short
      if (recorder.isRecording) {
        timerRef.current = setInterval(() => {
          setSecondsElapsed((prev) => prev + 1);
        }, 1000);
        startWaveformAnimation();
      }
      return;
    }

    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await recorder.stop();
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      setIsRecording(false);

      const uri = recorder.uri;
      if (!uri) {
        throw new Error("No audio URI returned from recorder");
      }

      const base64 = await uriToBase64(uri);
      onSendAudio({
        base64,
        mimeType: Platform.OS === "android" ? "audio/mp4" : "audio/m4a",
        durationMs,
        uri,
      });
      onClose();
    } catch (err: any) {
      console.error("[EXPO LOG][VOICE] Error processing audio recording:", err);
      Alert.alert("Audio Processing Error", err?.message || "Failed to process audio.");
      onClose();
    }
  }, [recorder, stopWaveformAnimation, onSendAudio, onClose, startWaveformAnimation]);

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          tension: 65,
          friction: 9,
          useNativeDriver: true,
        }),
      ]).start();

      startRecording();
    } else {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 300,
          duration: 150,
          useNativeDriver: true,
        }),
      ]).start();

      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      stopWaveformAnimation();
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [visible]);

  const formatTimer = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={stopAndCancel}
    >
      <View style={styles.modalOverlay}>
        <Animated.View
          style={[
            styles.backdrop,
            { opacity: fadeAnim, backgroundColor: "rgba(0,0,0,0.5)" },
          ]}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={stopAndCancel}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheetContainer,
            {
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 24),
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          {/* Header pill indicator */}
          <View style={styles.dragHandleWrap}>
            <View style={[styles.dragHandle, { backgroundColor: colors.borderMedium }]} />
          </View>

          {/* Title & Language Hint */}
          <View style={styles.header}>
            <View style={[styles.badge, { backgroundColor: colors.primarySurface }]}>
              <Ionicons name="sparkles" size={13} color={colors.primary} />
              <Text style={[styles.badgeText, { color: colors.primary }]}>
                Nigerian English · Pidgin · Yoruba · Igbo · Hausa
              </Text>
            </View>
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {isPreparing ? "Initializing..." : "Listening..."}
            </Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Speak naturally (e.g. &ldquo;Send 10k to Tunde Opay&rdquo; or &ldquo;Ba mi transfer 5k&rdquo;)
            </Text>
          </View>

          {/* Animated Waveform Display */}
          <View style={styles.waveformContainer}>
            <Animated.View
              style={[
                styles.pulseRing,
                {
                  borderColor: colors.primary,
                  transform: [{ scale: pulseAnim }],
                },
              ]}
            />
            <View style={[styles.micIconCircle, { backgroundColor: colors.primary }]}>
              <Ionicons name="mic" size={26} color={colors.white} />
            </View>

            {/* Waveform visualizer bars */}
            <View style={styles.barsRow}>
              {barAnims.map((anim, i) => (
                <Animated.View
                  key={i}
                  style={[
                    styles.waveformBar,
                    {
                      backgroundColor: colors.primary,
                      transform: [{ scaleY: anim }],
                    },
                  ]}
                />
              ))}
            </View>
          </View>

          {/* Timer Display */}
          <View style={styles.timerWrap}>
            <View style={[styles.liveDot, { backgroundColor: colors.accentRed }]} />
            <Text style={[styles.timerText, { color: colors.textPrimary }]}>
              {formatTimer(secondsElapsed)}
            </Text>
          </View>

          {/* Action Buttons: Cancel and Send */}
          <View style={styles.actionsRow}>
            {/* Cancel Button */}
            <TouchableOpacity
              style={[
                styles.cancelBtn,
                { backgroundColor: colors.bgSurface, borderColor: colors.border },
              ]}
              onPress={stopAndCancel}
              activeOpacity={0.7}
            >
              <Ionicons name="trash-outline" size={20} color={colors.accentRed} />
              <Text style={[styles.cancelBtnText, { color: colors.accentRed }]}>
                Cancel
              </Text>
            </TouchableOpacity>

            {/* Send / Done Button */}
            <TouchableOpacity
              style={[styles.sendBtn, { backgroundColor: colors.primary }]}
              onPress={handleSend}
              activeOpacity={0.8}
            >
              <Text style={styles.sendBtnText}>Send Voice Transfer</Text>
              <Ionicons name="arrow-up" size={18} color={colors.white} />
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  sheetContainer: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 24,
    paddingTop: 12,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 20,
  },
  dragHandleWrap: {
    width: "100%",
    alignItems: "center",
    paddingVertical: 6,
  },
  dragHandle: {
    width: 38,
    height: 4.5,
    borderRadius: 2.5,
  },
  header: {
    alignItems: "center",
    marginTop: 8,
    gap: 6,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 100,
    marginBottom: 4,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
  },
  subtitle: {
    fontSize: 13,
    textAlign: "center",
    paddingHorizontal: 16,
    lineHeight: 18,
  },
  waveformContainer: {
    width: "100%",
    height: 110,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 16,
  },
  pulseRing: {
    position: "absolute",
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    opacity: 0.4,
  },
  micIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 6,
    zIndex: 2,
  },
  barsRow: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    gap: 7,
    zIndex: 1,
  },
  waveformBar: {
    width: 4.5,
    height: 60,
    borderRadius: 3,
    opacity: 0.85,
  },
  timerWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.04)",
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  timerText: {
    fontSize: 16,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    width: "100%",
  },
  cancelBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    gap: 6,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: "700",
  },
  sendBtn: {
    flex: 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 48,
    borderRadius: 24,
    gap: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  sendBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});
