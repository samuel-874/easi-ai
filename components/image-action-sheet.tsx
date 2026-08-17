import React from "react";
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/lib/theme-context";

interface ImageActionSheetProps {
  visible: boolean;
  onClose: () => void;
  onSelectCamera: () => void;
  onSelectGallery: () => void;
}

export default function ImageActionSheet({
  visible,
  onClose,
  onSelectCamera,
  onSelectGallery,
}: ImageActionSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = React.useMemo(() => getStyles(colors), [colors]);

  const handleCamera = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onClose();
    setTimeout(() => {
      onSelectCamera();
    }, 200);
  };

  const handleGallery = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onClose();
    setTimeout(() => {
      onSelectGallery();
    }, 200);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback>
            <View
              style={[
                styles.sheet,
                { paddingBottom: Math.max(insets.bottom, 20) },
              ]}
            >
              {/* Handle */}
              <View style={styles.handleWrap}>
                <View style={styles.handle} />
              </View>

              {/* Title & Description */}
              <View style={styles.header}>
                <Text style={styles.title}>Scan Account Details</Text>
                <Text style={styles.subtitle}>
                  Extract account numbers and recipient names instantly with AI vision
                </Text>
              </View>

              {/* Options */}
              <View style={styles.optionsWrap}>
                {/* 1. Camera Option */}
                <TouchableOpacity
                  style={styles.optionBtn}
                  onPress={handleCamera}
                  activeOpacity={0.75}
                >
                  <View
                    style={[
                      styles.iconCircle,
                      {
                        backgroundColor: colors.primarySurface,
                        borderWidth: 1,
                        borderColor: colors.primary + "25",
                      },
                    ]}
                  >
                    <Ionicons name="camera" size={22} color={colors.primary} />
                  </View>
                  <View style={styles.optionTextWrap}>
                    <Text style={styles.optionTitle}>Open Camera</Text>
                    <Text style={styles.optionDesc}>
                      Take a photo of a bank card, receipt, or handwritten note
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={20}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>

                {/* 2. Upload Image Option */}
                <TouchableOpacity
                  style={styles.optionBtn}
                  onPress={handleGallery}
                  activeOpacity={0.75}
                >
                  <View
                    style={[
                      styles.iconCircle,
                      {
                        backgroundColor: colors.primarySurface,
                        borderWidth: 1,
                        borderColor: colors.primary + "25",
                      },
                    ]}
                  >
                    <Ionicons name="images" size={22} color={colors.primary} />
                  </View>
                  <View style={styles.optionTextWrap}>
                    <Text style={styles.optionTitle}>Upload Image</Text>
                    <Text style={styles.optionDesc}>
                      Select a screenshot or photo from your photo library
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={20}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>
              </View>

              {/* Cancel Button */}
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onClose();
                }}
                activeOpacity={0.75}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

function getStyles(colors: any) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.6)",
      justifyContent: "flex-end",
    },
    sheet: {
      backgroundColor: colors.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingHorizontal: 20,
      paddingTop: 12,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.25,
      shadowRadius: 16,
      elevation: 20,
    },
    handleWrap: {
      alignItems: "center",
      paddingVertical: 6,
      marginBottom: 6,
    },
    handle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.borderMedium || "rgba(150, 150, 150, 0.4)",
    },
    header: {
      marginBottom: 20,
      alignItems: "center",
    },
    title: {
      fontSize: 18,
      fontWeight: "800",
      color: colors.textPrimary,
      marginBottom: 4,
      textAlign: "center",
    },
    subtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: "center",
      paddingHorizontal: 16,
      lineHeight: 18,
    },
    optionsWrap: {
      gap: 12,
      marginBottom: 16,
    },
    optionBtn: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.bgSurface,
      borderRadius: 18,
      padding: 14,
      borderWidth: 1.5,
      borderColor: colors.border,
      gap: 14,
    },
    iconCircle: {
      width: 46,
      height: 46,
      borderRadius: 14,
      justifyContent: "center",
      alignItems: "center",
    },
    optionTextWrap: {
      flex: 1,
    },
    optionTitle: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.textPrimary,
      marginBottom: 2,
    },
    optionDesc: {
      fontSize: 12,
      color: colors.textSecondary,
      lineHeight: 16,
    },
    cancelBtn: {
      paddingVertical: 14,
      borderRadius: 14,
      backgroundColor: colors.bgInput,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: colors.border,
    },
    cancelText: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.textSecondary,
    },
  });
}
