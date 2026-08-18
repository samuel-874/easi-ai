import React, { useState, useEffect } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Dimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from "expo-audio";
import { useTheme } from "@/lib/theme-context";

const { width } = Dimensions.get("window");

interface VoiceMessageBubbleProps {
  uri?: string;
  durationMs?: number;
  transcription?: string;
  timestamp?: string;
}

export function VoiceMessageBubble({
  uri,
  durationMs,
  transcription,
  timestamp,
}: VoiceMessageBubbleProps) {
  const { colors } = useTheme();
  const player = useAudioPlayer(uri || null);
  const status = useAudioPlayerStatus(player);

  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    if (status) {
      setIsPlaying(status.playing);
    }
  }, [status]);

  const togglePlay = async () => {
    if (!uri) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      if (isPlaying) {
        player.pause();
      } else {
        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
        });
        if (status.didJustFinish) {
          player.seekTo(0);
        }
        player.play();
      }
    } catch (err) {
      console.warn("[VOICE_BUBBLE] Playback error:", err);
    }
  };

  const formatDuration = (ms?: number) => {
    if (!ms) return "0:04";
    const totalSecs = Math.round(ms / 1000);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const progressPercent =
    status.duration && status.duration > 0
      ? Math.min(100, Math.max(0, (status.currentTime / status.duration) * 100))
      : 0;

  return (
    <View style={styles.outerContainer}>
      <View style={styles.bubbleInner}>
        {/* Main Voice Note Pill */}
        <View
          style={[
            styles.voicePill,
            {
              backgroundColor: colors.bubbleUser,
            },
          ]}
        >
          {/* Play / Pause Action Button */}
          <TouchableOpacity
            style={[styles.playBtn, { backgroundColor: "rgba(255,255,255,0.22)" }]}
            onPress={togglePlay}
            activeOpacity={0.8}
          >
            <Ionicons
              name={isPlaying ? "pause" : "play"}
              size={18}
              color={colors.white}
            />
          </TouchableOpacity>

          {/* Waveform Visualization Bars */}
          <View style={styles.waveformWrap}>
            <View style={styles.barsContainer}>
              {[12, 22, 16, 28, 14, 24, 18, 26, 12, 20, 15, 25, 14, 18].map(
                (height, idx) => {
                  const barProgress = (idx / 14) * 100;
                  const isPassed = progressPercent >= barProgress;
                  return (
                    <View
                      key={idx}
                      style={[
                        styles.bar,
                        {
                          height,
                          backgroundColor: isPassed
                            ? colors.accent
                            : "rgba(255,255,255,0.45)",
                        },
                      ]}
                    />
                  );
                }
              )}
            </View>

            {/* Time and Voice Tag */}
            <View style={styles.metaRow}>
              <Text style={styles.durationText}>
                {formatDuration(durationMs)}
              </Text>
              <View style={styles.micTag}>
                <Ionicons name="mic" size={11} color="rgba(255,255,255,0.85)" />
                <Text style={styles.micTagText}>Voice Transfer</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Transcription Preview (if transcribed) */}
        {transcription ? (
          <View
            style={[
              styles.transcriptionCard,
              {
                backgroundColor: colors.bgInput,
                borderColor: colors.border,
              },
            ]}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={13} color={colors.primary} />
            <Text style={[styles.transcriptionText, { color: colors.textPrimary }]}>
              &ldquo;{transcription}&rdquo;
            </Text>
          </View>
        ) : null}

        {/* Timestamp */}
        {timestamp ? (
          <Text style={[styles.timestampText, { color: colors.textMuted }]}>
            {timestamp}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    width: "100%",
    alignItems: "flex-end",
    paddingHorizontal: 16,
    marginBottom: 2,
  },
  bubbleInner: {
    maxWidth: width * 0.74,
    alignItems: "flex-end",
    gap: 4,
  },
  voicePill: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderBottomRightRadius: 5,
    gap: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  playBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  waveformWrap: {
    flex: 1,
    gap: 4,
  },
  barsContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    height: 30,
  },
  bar: {
    width: 3,
    borderRadius: 2,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  durationText: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 11,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  micTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  micTagText: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 10,
    fontWeight: "600",
  },
  transcriptionCard: {
    width: "100%",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 2,
  },
  transcriptionText: {
    fontSize: 12.5,
    fontStyle: "italic",
    flex: 1,
    lineHeight: 17,
  },
  timestampText: {
    fontSize: 11,
    marginTop: 4,
    marginRight: 2,
  },
});
