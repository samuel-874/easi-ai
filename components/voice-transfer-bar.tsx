import React, { useState, useRef, useCallback, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Easing,
  Platform,
  Alert,
  PanResponder,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { EncodingType, readAsStringAsync } from "expo-file-system";
import {
  useAudioRecorder,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  getRecordingPermissionsAsync,
  setAudioModeAsync,
} from "expo-audio";
import { useTheme } from "@/lib/theme-context";

export async function audioUriToBase64(uri: string): Promise<string> {
  try {
    if (Platform.OS !== "web" && uri.startsWith("file://")) {
      return await readAsStringAsync(uri, {
        encoding: EncodingType.Base64,
      });
    }
  } catch (fsErr) {
    console.warn("[VOICE_TRANSFER] FileSystem read error, falling back to fetch:", fsErr);
  }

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

export function formatRecordingTime(totalSecs: number): string {
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export interface VoiceTransferBarProps {
  children?: React.ReactNode;
  renderInput?: () => React.ReactNode;
  hasText?: boolean;
  onSendText?: () => void;
  onSendAudio: (audioData: {
    base64: string;
    mimeType: string;
    durationMs: number;
    uri: string;
  }) => void;
  onCancel?: () => void;
  onRecordingStateChange?: (isRecording: boolean) => void;
}

export function VoiceTransferBar({
  children,
  renderInput,
  hasText = false,
  onSendText,
  onSendAudio,
  onCancel,
  onRecordingStateChange,
}: VoiceTransferBarProps) {
  const { colors } = useTheme();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const [isRecording, setIsRecording] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [hintVisible, setHintVisible] = useState(false);

  const timerRef = useRef<any>(null);
  const startTimeRef = useRef<number>(0);
  const isRecordingRef = useRef(false);
  const isLockedRef = useRef(false);
  const isCancellingRef = useRef(false);

  // Animated values
  const slideAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const lockPillAnim = useRef(new Animated.Value(0)).current;
  const waveAnims = useRef(
    Array.from({ length: 12 }, () => new Animated.Value(0.2))
  ).current;

  const startWaveAnimation = useCallback(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.3,
          duration: 600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.8,
          duration: 600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();

    waveAnims.forEach((anim, i) => {
      const speed = 250 + (i % 5) * 80;
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: 0.35 + ((i * 23) % 65) / 100,
            duration: speed,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.95 - ((i * 17) % 40) / 100,
            duration: speed + 60,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.2,
            duration: speed * 0.75,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      ).start();
    });
  }, [pulseAnim, waveAnims]);

  const stopWaveAnimation = useCallback(() => {
    pulseAnim.stopAnimation();
    pulseAnim.setValue(1);
    waveAnims.forEach((anim) => {
      anim.stopAnimation();
      anim.setValue(0.2);
    });
  }, [pulseAnim, waveAnims]);

  const cleanupRecording = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stopWaveAnimation();
    isRecordingRef.current = false;
    isLockedRef.current = false;
    isCancellingRef.current = false;
    setIsRecording(false);
    setIsLocked(false);
    setSecondsElapsed(0);
    slideAnim.setValue(0);
    lockPillAnim.setValue(0);
    onRecordingStateChange?.(false);
  }, [stopWaveAnimation, slideAnim, lockPillAnim, onRecordingStateChange]);

  const startRecording = useCallback(async () => {
    try {
      const perm = await getRecordingPermissionsAsync();
      if (!perm.granted) {
        const req = await requestRecordingPermissionsAsync();
        if (!req.granted) {
          Alert.alert(
            "Microphone Access Required",
            "Please grant microphone permissions in Settings to send Voice Transfers.",
            [{ text: "OK" }]
          );
          return false;
        }
      }

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      await recorder.prepareToRecordAsync();
      recorder.record();
      startTimeRef.current = Date.now();
      isRecordingRef.current = true;
      isLockedRef.current = false;
      isCancellingRef.current = false;
      setIsRecording(true);
      setIsLocked(false);
      setSecondsElapsed(0);
      onRecordingStateChange?.(true);

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      startWaveAnimation();

      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setSecondsElapsed((prev) => prev + 1);
      }, 1000);

      Animated.spring(lockPillAnim, {
        toValue: 1,
        tension: 80,
        friction: 8,
        useNativeDriver: true,
      }).start();

      return true;
    } catch (err: any) {
      console.error("[EXPO LOG][VOICE_TRANSFER] Error starting recording:", err);
      cleanupRecording();
      Alert.alert("Recording Error", "Could not start microphone recording. Please try again.");
      return false;
    }
  }, [recorder, startWaveAnimation, cleanupRecording, onRecordingStateChange, lockPillAnim]);

  const cancelRecording = useCallback(async () => {
    if (isCancellingRef.current) return;
    isCancellingRef.current = true;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      if (recorder.isRecording) {
        await recorder.stop();
      }
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
    } catch (err) {
      console.warn("[VOICE_TRANSFER] Error stopping cancelled recorder:", err);
    }
    cleanupRecording();
    onCancel?.();
  }, [recorder, cleanupRecording, onCancel]);

  const finishAndSend = useCallback(async () => {
    const durationMs = Date.now() - startTimeRef.current;

    // Minimum recording duration safeguard
    if (durationMs < 600) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      try {
        if (recorder.isRecording) {
          await recorder.stop();
        }
        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
        });
      } catch {
        // ignore
      }
      cleanupRecording();
      setHintVisible(true);
      setTimeout(() => setHintVisible(false), 2200);
      return;
    }

    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await recorder.stop();
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });

      const uri = recorder.uri;
      if (!uri) {
        throw new Error("No audio URI returned from recorder");
      }

      cleanupRecording();

      const base64 = await audioUriToBase64(uri);
      onSendAudio({
        base64,
        mimeType: Platform.OS === "android" ? "audio/mp4" : "audio/m4a",
        durationMs,
        uri,
      });
    } catch (err: any) {
      console.error("[EXPO LOG][VOICE_TRANSFER] Error sending recording:", err);
      cleanupRecording();
      Alert.alert("Voice Transfer Error", err?.message || "Failed to process audio recording.");
    }
  }, [recorder, cleanupRecording, onSendAudio]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dx) > 5 || Math.abs(gestureState.dy) > 5;
      },
      onPanResponderGrant: async () => {
        if (isLockedRef.current) return;
        await startRecording();
      },
      onPanResponderMove: (_, gestureState) => {
        if (!isRecordingRef.current || isLockedRef.current) return;

        // Slide left to cancel
        if (gestureState.dx < 0) {
          slideAnim.setValue(Math.max(gestureState.dx, -140));
          if (gestureState.dx < -70) {
            cancelRecording();
            return;
          }
        } else {
          slideAnim.setValue(0);
        }

        // Slide up to lock
        if (gestureState.dy < -50) {
          isLockedRef.current = true;
          setIsLocked(true);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          Animated.spring(lockPillAnim, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        }
      },
      onPanResponderRelease: () => {
        if (!isRecordingRef.current) return;
        if (isLockedRef.current) {
          return;
        }
        finishAndSend();
      },
      onPanResponderTerminate: () => {
        if (isRecordingRef.current && !isLockedRef.current) {
          cancelRecording();
        }
      },
    })
  ).current;

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);

  return (
    <View style={styles.outerRow}>
      {/* Left Area: TextInput Slot with absolute Recording Overlay */}
      <View style={styles.leftSlot}>
        {renderInput ? renderInput() : children}

        {isRecording && (
          <View
            style={[
              styles.recordingOverlay,
              { backgroundColor: colors.bgInput, borderColor: colors.border },
            ]}
          >
            {/* Left: Red pulsing dot + Timer */}
            <View style={styles.timerBlock}>
              <Animated.View
                style={[
                  styles.liveDot,
                  {
                    backgroundColor: colors.accentRed || "#FF3B30",
                    transform: [{ scale: pulseAnim }],
                  },
                ]}
              />
              <Text style={[styles.timerText, { color: colors.textPrimary }]}>
                {formatRecordingTime(secondsElapsed)}
              </Text>
            </View>

            {/* Center: Dynamic Audio Waveform Visualizer */}
            <View style={styles.waveVisualizer}>
              {waveAnims.map((anim, idx) => (
                <Animated.View
                  key={idx}
                  style={[
                    styles.waveBar,
                    {
                      backgroundColor: colors.primary,
                      transform: [{ scaleY: anim }],
                    },
                  ]}
                />
              ))}
            </View>

            {/* Right portion of overlay: Slide to cancel OR Delete Trash Button */}
            {!isLocked ? (
              <Animated.View
                style={[
                  styles.slideCancelContainer,
                  { transform: [{ translateX: slideAnim }] },
                ]}
              >
                <TouchableOpacity
                  onPress={cancelRecording}
                  style={styles.slideCancelTouch}
                  activeOpacity={0.7}
                >
                  <Ionicons name="chevron-back" size={15} color={colors.textMuted} />
                  <Text style={[styles.slideCancelText, { color: colors.textMuted }]}>
                    Slide to cancel
                  </Text>
                  <Ionicons name="trash-outline" size={16} color={colors.accentRed || "#FF3B30"} />
                </TouchableOpacity>
              </Animated.View>
            ) : (
              <TouchableOpacity
                onPress={cancelRecording}
                style={[styles.lockedDeleteBtn, { backgroundColor: colors.bgSurface }]}
                activeOpacity={0.7}
                accessibilityLabel="Delete Voice Transfer"
              >
                <Ionicons name="trash-outline" size={18} color={colors.accentRed || "#FF3B30"} />
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      {/* Right: Send text button OR Mic button (ALWAYS anchored on the right!) */}
      {hasText && !isRecording ? (
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: colors.primary }]}
          onPress={onSendText}
          activeOpacity={0.8}
          accessibilityLabel="Send Message"
        >
          <Ionicons name="arrow-up" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      ) : isLocked ? (
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: colors.primary, shadowColor: colors.primary }]}
          onPress={finishAndSend}
          activeOpacity={0.8}
          accessibilityLabel="Send Voice Transfer"
        >
          <Ionicons name="arrow-up" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      ) : (
        <View style={styles.micButtonWrap}>
          {hintVisible && (
            <View
              style={[
                styles.hintBubble,
                { backgroundColor: colors.bgCard, borderColor: colors.border },
              ]}
            >
              <Ionicons name="information-circle" size={14} color={colors.primary} />
              <Text style={[styles.hintText, { color: colors.textPrimary }]}>
                Hold to record Voice Transfer
              </Text>
            </View>
          )}

          {isRecording && (
            <Animated.View
              style={[
                styles.lockPill,
                {
                  backgroundColor: colors.bgCard,
                  borderColor: colors.border,
                  opacity: lockPillAnim,
                  transform: [
                    {
                      translateY: lockPillAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [10, -56],
                      }),
                    },
                  ],
                },
              ]}
            >
              <Ionicons name="lock-closed" size={13} color={colors.primary} />
              <Text style={[styles.lockPillText, { color: colors.textPrimary }]}>Lock</Text>
            </Animated.View>
          )}

          <View
            {...panResponder.panHandlers}
            style={[
              styles.actionBtn,
              {
                backgroundColor: isRecording ? (colors.accentRed || "#FF3B30") : colors.primary,
                shadowColor: isRecording ? (colors.accentRed || "#FF3B30") : colors.primary,
              },
            ]}
            accessible={true}
            accessibilityLabel="Hold to record Voice Transfer"
            accessibilityRole="button"
          >
            <Ionicons name="mic" size={22} color="#FFFFFF" />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  outerRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  leftSlot: {
    flex: 1,
    position: "relative",
  },
  recordingOverlay: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 24,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    zIndex: 10,
  },
  timerBlock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minWidth: 50,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  timerText: {
    fontSize: 14,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  waveVisualizer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 26,
    gap: 3,
    flex: 1,
    paddingHorizontal: 6,
  },
  waveBar: {
    width: 2.8,
    height: 22,
    borderRadius: 1.4,
  },
  slideCancelContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  slideCancelTouch: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
  },
  slideCancelText: {
    fontSize: 12,
    fontWeight: "600",
  },
  lockedDeleteBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: "center",
    alignItems: "center",
  },
  micButtonWrap: {
    position: "relative",
    justifyContent: "center",
    alignItems: "center",
  },
  actionBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    justifyContent: "center",
    alignItems: "center",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  hintBubble: {
    position: "absolute",
    bottom: 54,
    right: -10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 5,
    elevation: 5,
    zIndex: 99,
    minWidth: 190,
  },
  hintText: {
    fontSize: 12,
    fontWeight: "600",
  },
  lockPill: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 4,
    zIndex: 50,
  },
  lockPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
});
