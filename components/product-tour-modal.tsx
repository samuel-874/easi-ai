import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Dimensions,
  TouchableOpacity,
  Pressable,
  Animated,
  PanResponder,
  Platform,
  StatusBar,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/theme-context';
import { useAuth } from '@/lib/auth-context';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export interface ProductTourModalProps {
  visible: boolean;
  onClose: (completed?: boolean) => void;
  onTryPrompt?: (prompt: string) => void;
  initialStep?: number;
}

interface TourStepData {
  badge: string;
  badgeIcon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  features: { icon: keyof typeof Ionicons.glyphMap; title: string; desc: string }[];
}

export default function ProductTourModal({
  visible,
  onClose,
  onTryPrompt,
  initialStep = 0,
}: ProductTourModalProps) {
  const insets = useSafeAreaInsets();
  const { colors, resolvedTheme } = useTheme();
  const { profile } = useAuth();

  const [currentStep, setCurrentStep] = useState(initialStep);
  const [copiedDemo, setCopiedDemo] = useState(false);

  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const laserAnim = useRef(new Animated.Value(0)).current;
  const waveAnim1 = useRef(new Animated.Value(12)).current;
  const waveAnim2 = useRef(new Animated.Value(24)).current;
  const waveAnim3 = useRef(new Animated.Value(18)).current;
  const waveAnim4 = useRef(new Animated.Value(30)).current;
  const waveAnim5 = useRef(new Animated.Value(15)).current;

  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const promptTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (visible) {
      setCurrentStep(initialStep);
      const fadeAnimation = Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 280,
        useNativeDriver: true,
      });
      fadeAnimation.start();

      // Continuous pulse for interactive elements
      const pulseLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.05,
            duration: 1200,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1200,
            useNativeDriver: true,
          }),
        ])
      );
      pulseLoop.start();

      // Continuous laser sweep for scanner demo
      const laserLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(laserAnim, {
            toValue: 1,
            duration: 1800,
            useNativeDriver: true,
          }),
          Animated.timing(laserAnim, {
            toValue: 0,
            duration: 1800,
            useNativeDriver: true,
          }),
        ])
      );
      laserLoop.start();

      // Waveform bars animation
      const makeWave = (anim: Animated.Value, min: number, max: number, duration: number) => {
        const loop = Animated.loop(
          Animated.sequence([
            Animated.timing(anim, { toValue: max, duration, useNativeDriver: false }),
            Animated.timing(anim, { toValue: min, duration, useNativeDriver: false }),
          ])
        );
        loop.start();
        return loop;
      };
      const wave1 = makeWave(waveAnim1, 8, 36, 450);
      const wave2 = makeWave(waveAnim2, 12, 48, 520);
      const wave3 = makeWave(waveAnim3, 10, 42, 390);
      const wave4 = makeWave(waveAnim4, 14, 52, 600);
      const wave5 = makeWave(waveAnim5, 8, 32, 480);

      return () => {
        pulseLoop.stop();
        laserLoop.stop();
        wave1.stop();
        wave2.stop();
        wave3.stop();
        wave4.stop();
        wave5.stop();
        fadeAnim.stopAnimation();
        pulseAnim.stopAnimation();
        laserAnim.stopAnimation();
        waveAnim1.stopAnimation();
        waveAnim2.stopAnimation();
        waveAnim3.stopAnimation();
        waveAnim4.stopAnimation();
        waveAnim5.stopAnimation();
        if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
        if (promptTimeoutRef.current) clearTimeout(promptTimeoutRef.current);
      };
    } else {
      fadeAnim.setValue(0);
    }
  }, [visible, initialStep]);

  const stepsData: TourStepData[] = [
    {
      badge: 'FEATURE 1 • ACCOUNT QUICK-COPY',
      badgeIcon: 'copy-outline',
      title: 'Hold Account Number to Copy',
      subtitle: 'Never fumble for your bank details when receiving money.',
      features: [
        {
          icon: 'finger-print-outline',
          title: 'One-Tap / Long-Press Copy',
          desc: 'Tap or hold the account pill at the top-right of your screen to copy your NUBAN instantly.',
        },
        {
          icon: 'card-outline',
          title: 'Pull-Down Card View',
          desc: 'Drag the handle below the header to expand your full virtual debit card, tier limit, and account details.',
        },
      ],
    },
    {
      badge: 'FEATURE 2 • AI CONVERSATIONS',
      badgeIcon: 'chatbubble-ellipses-outline',
      title: 'Natural Language Transfers',
      subtitle: 'Send money just by typing how you naturally chat.',
      features: [
        {
          icon: 'paper-plane-outline',
          title: 'Conversational Commands',
          desc: 'Type phrases like "send 2k to 9153065907 opay" or "transfer 5,000 to John".',
        },
        {
          icon: 'shield-checkmark-outline',
          title: 'Automated Account Resolution',
          desc: 'Easi automatically verifies the recipient name and bank details before asking for your secure confirmation.',
        },
      ],
    },
    {
      badge: 'FEATURE 3 • VOICE BANKING',
      badgeIcon: 'mic-outline',
      title: 'Hands-Free Voice Transfers',
      subtitle: 'Speak your transfer instructions effortlessly on the go.',
      features: [
        {
          icon: 'volume-high-outline',
          title: 'Instant Speech Recognition',
          desc: 'Tap or hold the microphone button and say "Send 10,000 Naira to Mom GTBank".',
        },
        {
          icon: 'sparkles-outline',
          title: 'Real-Time Audio Waveforms',
          desc: 'Watch your voice transcribe live with intelligent accent adaptation and instant intent extraction.',
        },
      ],
    },
    {
      badge: 'FEATURE 4 • SNAP & SCAN OCR',
      badgeIcon: 'scan-outline',
      title: 'Snap & Scan Account Info',
      subtitle: 'Transfer directly from screenshots, payment flyers, or handwritten notes.',
      features: [
        {
          icon: 'camera-outline',
          title: 'Snap Photos or Pick Screenshots',
          desc: 'Tap the camera button to snap a bank card or upload a receipt from your gallery.',
        },
        {
          icon: 'search-outline',
          title: 'Instant Bank & Account Extraction',
          desc: 'Optical AI reads the 10-digit account number and bank name automatically with zero typing required.',
        },
      ],
    },
  ];

  const totalSteps = stepsData.length;

  const handleNext = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (currentStep < totalSteps - 1) {
      setCurrentStep((prev) => prev + 1);
    } else {
      handleFinish();
    }
  };

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (currentStep > 0) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const handleSkip = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onClose(true);
  };

  const handleFinish = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onClose(true);
  };

  const handleTestCopy = async () => {
    const acct = profile?.account_number || '9153065907';
    await Clipboard.setStringAsync(acct);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopiedDemo(true);
    if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    copyTimeoutRef.current = setTimeout(() => setCopiedDemo(false), 2200);
  };

  const handleTryDemoPrompt = (prompt: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onClose(true);
    if (onTryPrompt) {
      onTryPrompt(prompt);
    }
  };

  // Pan Responder for Swiping between steps
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dx) > 20 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx < -50) {
          // Swipe Left -> Next
          if (currentStep < totalSteps - 1) {
            handleNext();
          }
        } else if (gestureState.dx > 50) {
          // Swipe Right -> Prev
          if (currentStep > 0) {
            handleBack();
          }
        }
      },
    })
  ).current;

  if (!visible) return null;

  const currentData = stepsData[currentStep];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleSkip}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <StatusBar
          barStyle={resolvedTheme === 'dark' ? 'light-content' : 'dark-content'}
          backgroundColor="rgba(0,0,0,0.6)"
        />

        {/* Backdrop */}
        <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleSkip} />
        </Animated.View>

        {/* Modal Container */}
        <Animated.View
          style={[
            styles.modalContainer,
            {
              backgroundColor: colors.bgCard,
              borderColor: colors.border,
              paddingTop: Math.max(insets.top + 8, 24),
              paddingBottom: Math.max(insets.bottom + 12, 24),
              opacity: fadeAnim,
            },
          ]}
          {...panResponder.panHandlers}
        >
          {/* Top Bar: Step Indicator & Skip Button */}
          <View style={styles.topBar}>
            <View style={styles.stepDotsRow}>
              {stepsData.map((_, idx) => {
                const isActive = idx === currentStep;
                return (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setCurrentStep(idx);
                    }}
                    activeOpacity={0.7}
                    style={[
                      styles.stepDot,
                      {
                        backgroundColor: isActive
                          ? colors.primary
                          : idx < currentStep
                          ? colors.primaryLight
                          : colors.borderMedium,
                        width: isActive ? 28 : 8,
                      },
                    ]}
                  />
                );
              })}
            </View>

            <TouchableOpacity
              testID="tour-skip-btn"
              style={[styles.skipBtn, { backgroundColor: colors.bgSurface, borderColor: colors.border }]}
              onPress={handleSkip}
              activeOpacity={0.7}
            >
              <Text style={[styles.skipBtnText, { color: colors.textSecondary }]}>Skip Tour</Text>
              <Ionicons name="close" size={16} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            bounces={false}
          >
            {/* Step Badge */}
            <View style={[styles.badgeWrap, { backgroundColor: colors.primaryMuted }]}>
              <Ionicons name={currentData.badgeIcon} size={14} color={colors.primary} />
              <Text style={[styles.badgeText, { color: colors.primary }]}>{currentData.badge}</Text>
            </View>

            {/* Title & Subtitle */}
            <Text style={[styles.title, { color: colors.textPrimary }]}>{currentData.title}</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{currentData.subtitle}</Text>

            {/* ─── DYNAMIC VISUAL DEMO AREA ─── */}
            <View style={[styles.demoCard, { backgroundColor: colors.bgSurface, borderColor: colors.border }]}>
              {currentStep === 0 && (
                /* Step 1: Account Copy Demo */
                <View style={styles.stepOneVisual}>
                  <View style={[styles.miniCard, { backgroundColor: colors.primary }]}>
                    <View style={styles.miniCardTop}>
                      <Text style={styles.miniCardBank}>{profile?.bank_name || 'EASI BANK'}</Text>
                      <View style={styles.miniCardBadge}>
                        <Text style={styles.miniCardBadgeText}>{profile?.tier || 'TIER 1'}</Text>
                      </View>
                    </View>
                    <Text style={styles.miniCardLabel}>ACCOUNT NUMBER</Text>
                    <Text style={styles.miniCardNumber}>
                      {profile?.account_number || '9153 065 907'}
                    </Text>
                    <View style={styles.miniCardBottom}>
                      <Text style={styles.miniCardHolder}>
                        {profile?.first_name ? `${profile.first_name} ${profile.last_name || ''}` : 'VALUED CUSTOMER'}
                      </Text>
                    </View>
                  </View>

                  <Animated.View style={{ transform: [{ scale: pulseAnim }], width: '100%' }}>
                    <TouchableOpacity
                      style={[
                        styles.interactivePill,
                        {
                          backgroundColor: copiedDemo ? colors.accentGreenLight : colors.bgCard,
                          borderColor: copiedDemo ? colors.accentGreen : colors.primary,
                        },
                      ]}
                      onPress={handleTestCopy}
                      activeOpacity={0.8}
                    >
                      <View style={[styles.pillIconWrap, { backgroundColor: copiedDemo ? colors.accentGreen : colors.primary }]}>
                        <Ionicons
                          name={copiedDemo ? 'checkmark' : 'copy-outline'}
                          size={16}
                          color={colors.white}
                        />
                      </View>
                      <View style={styles.pillTextWrap}>
                        <Text style={[styles.pillTitle, { color: colors.textPrimary }]}>
                          {copiedDemo ? 'Copied to Clipboard!' : 'Hold / Tap Account Pill'}
                        </Text>
                        <Text style={[styles.pillSub, { color: colors.textSecondary }]}>
                          {copiedDemo ? 'Paste anywhere to share bank details' : 'Tap here to test instant copy feedback'}
                        </Text>
                      </View>
                      <Ionicons
                        name="hand-left-outline"
                        size={18}
                        color={copiedDemo ? colors.accentGreen : colors.primary}
                      />
                    </TouchableOpacity>
                  </Animated.View>
                </View>
              )}

              {currentStep === 1 && (
                /* Step 2: Natural Language Transfer Demo */
                <View style={styles.stepTwoVisual}>
                  <View style={[styles.chatBubbleUser, { backgroundColor: colors.primary }]}>
                    <Text style={styles.chatBubbleUserText}>
                      send 2k to 9153065907 opay
                    </Text>
                    <Text style={styles.chatBubbleUserTime}>Just now</Text>
                  </View>

                  <View style={[styles.chatBubbleAI, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
                    <View style={styles.aiHeaderRow}>
                      <View style={[styles.aiAvatar, { backgroundColor: colors.primaryMuted }]}>
                        <Ionicons name="sparkles" size={12} color={colors.primary} />
                      </View>
                      <Text style={[styles.aiName, { color: colors.primary }]}>Easi AI</Text>
                    </View>
                    <Text style={[styles.chatBubbleAIText, { color: colors.textPrimary }]}>
                      Got it! I&apos;ve verified the details:
                    </Text>
                    <View style={[styles.verifiedCard, { backgroundColor: colors.bgSurface, borderColor: colors.border }]}>
                      <View style={styles.verifiedRow}>
                        <Ionicons name="checkmark-circle" size={16} color={colors.accentGreen} />
                        <Text style={[styles.verifiedName, { color: colors.textPrimary }]}>
                          Recipient: John Doe (OPay)
                        </Text>
                      </View>
                      <Text style={[styles.verifiedAmount, { color: colors.primary }]}>
                        Amount: ₦2,000.00
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    testID="tour-try-prompt-btn"
                    style={[styles.tryPromptBtn, { backgroundColor: colors.primarySurface, borderColor: colors.primaryMuted }]}
                    onPress={() => handleTryDemoPrompt('send 2k to 9153065907 opay')}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="paper-plane-outline" size={14} color={colors.primary} />
                    <Text style={[styles.tryPromptText, { color: colors.primary }]}>
                      Try typing &quot;send 2k to 9153065907 opay&quot;
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {currentStep === 2 && (
                /* Step 3: Voice Transfers Demo */
                <View style={styles.stepThreeVisual}>
                  <View style={styles.waveformContainer}>
                    <Animated.View style={[styles.waveBar, { backgroundColor: colors.primary, height: waveAnim1 }]} />
                    <Animated.View style={[styles.waveBar, { backgroundColor: colors.primaryLight, height: waveAnim2 }]} />
                    <Animated.View style={[styles.waveBar, { backgroundColor: colors.primary, height: waveAnim3 }]} />
                    <Animated.View style={[styles.waveBar, { backgroundColor: colors.primaryLight, height: waveAnim4 }]} />
                    <Animated.View style={[styles.waveBar, { backgroundColor: colors.primary, height: waveAnim5 }]} />
                  </View>

                  <View style={[styles.micCircleWrap, { backgroundColor: colors.primaryMuted }]}>
                    <Animated.View
                      style={[
                        styles.micCircle,
                        {
                          backgroundColor: colors.primary,
                          transform: [{ scale: pulseAnim }],
                        },
                      ]}
                    >
                      <Ionicons name="mic" size={28} color={colors.white} />
                    </Animated.View>
                  </View>

                  <View style={[styles.voiceSpeechBubble, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
                    <Text style={[styles.voiceSpeechLabel, { color: colors.textSecondary }]}>
                      SPOKEN PROMPT:
                    </Text>
                    <Text style={[styles.voiceSpeechText, { color: colors.textPrimary }]}>
                      &quot;Send 10,000 Naira to Mom GTBank&quot;
                    </Text>
                  </View>
                </View>
              )}

              {currentStep === 3 && (
                /* Step 4: Snap & Scan OCR Demo */
                <View style={styles.stepFourVisual}>
                  <View style={[styles.viewfinder, { borderColor: colors.primary, backgroundColor: colors.bgCard }]}>
                    {/* Viewfinder Corners */}
                    <View style={[styles.cornerTL, { borderColor: colors.primary }]} />
                    <View style={[styles.cornerTR, { borderColor: colors.primary }]} />
                    <View style={[styles.cornerBL, { borderColor: colors.primary }]} />
                    <View style={[styles.cornerBR, { borderColor: colors.primary }]} />

                    {/* Simulated Document Snippet */}
                    <View style={styles.docSnippet}>
                      <Ionicons name="receipt-outline" size={22} color={colors.textSecondary} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.docBank, { color: colors.textPrimary }]}>ZENITH BANK PLC</Text>
                        <Text style={[styles.docAccount, { color: colors.primary }]}>0123456789</Text>
                        <Text style={[styles.docName, { color: colors.textSecondary }]}>Samuel O. Doe</Text>
                      </View>
                      <View style={[styles.detectedBadge, { backgroundColor: colors.accentGreenLight }]}>
                        <Ionicons name="checkmark" size={12} color={colors.accentGreen} />
                        <Text style={[styles.detectedText, { color: colors.accentGreen }]}>Detected</Text>
                      </View>
                    </View>

                    {/* Laser Scan Line */}
                    <Animated.View
                      style={[
                        styles.laserLine,
                        {
                          backgroundColor: colors.primary,
                          top: laserAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [4, 90],
                          }),
                        },
                      ]}
                    />
                  </View>

                  <View style={styles.scannerHintRow}>
                    <Ionicons name="camera-outline" size={16} color={colors.primary} />
                    <Text style={[styles.scannerHintText, { color: colors.textSecondary }]}>
                      Tap the camera icon in chat to snap or upload anytime
                    </Text>
                  </View>
                </View>
              )}
            </View>

            {/* Feature Bullet Points */}
            <View style={styles.featuresWrap}>
              {currentData.features.map((feat, idx) => (
                <View key={idx} style={styles.featureItem}>
                  <View style={[styles.featureIconWrap, { backgroundColor: colors.primaryMuted }]}>
                    <Ionicons name={feat.icon} size={18} color={colors.primary} />
                  </View>
                  <View style={styles.featureTextWrap}>
                    <Text style={[styles.featureTitle, { color: colors.textPrimary }]}>{feat.title}</Text>
                    <Text style={[styles.featureDesc, { color: colors.textSecondary }]}>{feat.desc}</Text>
                  </View>
                </View>
              ))}
            </View>
          </ScrollView>

          {/* Bottom Action Footer */}
          <View style={[styles.bottomBar, { borderTopColor: colors.border }]}>
            {currentStep > 0 ? (
              <TouchableOpacity
                testID="tour-back-btn"
                style={[styles.backBtn, { borderColor: colors.border, backgroundColor: colors.bgSurface }]}
                onPress={handleBack}
                activeOpacity={0.7}
              >
                <Ionicons name="arrow-back" size={18} color={colors.textPrimary} />
                <Text style={[styles.backBtnText, { color: colors.textPrimary }]}>Back</Text>
              </TouchableOpacity>
            ) : (
              <View style={{ width: 80 }} />
            )}

            <TouchableOpacity
              testID="tour-next-btn"
              style={[
                styles.nextBtn,
                {
                  backgroundColor: colors.primary,
                  flex: currentStep === totalSteps - 1 ? 1 : undefined,
                  minWidth: currentStep === totalSteps - 1 ? undefined : 140,
                },
              ]}
              onPress={handleNext}
              activeOpacity={0.8}
            >
              <Text style={styles.nextBtnText}>
                {currentStep === totalSteps - 1 ? 'Get Started 🎉' : 'Next Step'}
              </Text>
              <Ionicons
                name={currentStep === totalSteps - 1 ? 'checkmark-circle' : 'arrow-forward'}
                size={18}
                color={colors.white}
              />
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  modalContainer: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    maxHeight: SCREEN_HEIGHT * 0.92,
    minHeight: SCREEN_HEIGHT * 0.78,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 20,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    marginBottom: 16,
  },
  stepDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepDot: {
    height: 8,
    borderRadius: 4,
  },
  skipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  skipBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 22,
    paddingBottom: 16,
  },
  badgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginBottom: 8,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  demoCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 16,
    marginBottom: 20,
    overflow: 'hidden',
  },

  // Step 1: Visual Styles
  stepOneVisual: {
    alignItems: 'center',
    gap: 12,
  },
  miniCard: {
    width: '100%',
    borderRadius: 14,
    padding: 14,
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
  },
  miniCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  miniCardBank: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  miniCardBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  miniCardBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  miniCardLabel: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 8.5,
    fontWeight: '700',
    marginTop: 2,
  },
  miniCardNumber: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  miniCardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  miniCardHolder: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  interactivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  pillIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pillTextWrap: {
    flex: 1,
  },
  pillTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  pillSub: {
    fontSize: 11,
    marginTop: 1,
  },

  // Step 2: Visual Styles
  stepTwoVisual: {
    gap: 10,
  },
  chatBubbleUser: {
    alignSelf: 'flex-end',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderBottomRightRadius: 4,
    maxWidth: '85%',
  },
  chatBubbleUserText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  chatBubbleUserTime: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 9,
    alignSelf: 'flex-end',
    marginTop: 2,
  },
  chatBubbleAI: {
    alignSelf: 'flex-start',
    padding: 12,
    borderRadius: 16,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    maxWidth: '92%',
    gap: 6,
  },
  aiHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  aiAvatar: {
    width: 20,
    height: 20,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  aiName: {
    fontSize: 11,
    fontWeight: '800',
  },
  chatBubbleAIText: {
    fontSize: 12,
    lineHeight: 17,
  },
  verifiedCard: {
    padding: 8,
    borderRadius: 10,
    borderWidth: 1,
    gap: 4,
  },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  verifiedName: {
    fontSize: 11,
    fontWeight: '700',
  },
  verifiedAmount: {
    fontSize: 11,
    fontWeight: '800',
  },
  tryPromptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  tryPromptText: {
    fontSize: 12,
    fontWeight: '700',
  },

  // Step 3: Visual Styles
  stepThreeVisual: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  waveformContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 52,
  },
  waveBar: {
    width: 6,
    borderRadius: 3,
  },
  micCircleWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  micCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
  },
  voiceSpeechBubble: {
    width: '100%',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    gap: 2,
  },
  voiceSpeechLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  voiceSpeechText: {
    fontSize: 13,
    fontWeight: '700',
    fontStyle: 'italic',
  },

  // Step 4: Visual Styles
  stepFourVisual: {
    alignItems: 'center',
    gap: 10,
  },
  viewfinder: {
    width: '100%',
    height: 100,
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 12,
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  cornerTL: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 14,
    height: 14,
    borderTopWidth: 2.5,
    borderLeftWidth: 2.5,
  },
  cornerTR: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 14,
    height: 14,
    borderTopWidth: 2.5,
    borderRightWidth: 2.5,
  },
  cornerBL: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    width: 14,
    height: 14,
    borderBottomWidth: 2.5,
    borderLeftWidth: 2.5,
  },
  cornerBR: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    width: 14,
    height: 14,
    borderBottomWidth: 2.5,
    borderRightWidth: 2.5,
  },
  docSnippet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  docBank: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  docAccount: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 1,
  },
  docName: {
    fontSize: 10,
    fontWeight: '600',
  },
  detectedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  detectedText: {
    fontSize: 10,
    fontWeight: '800',
  },
  laserLine: {
    position: 'absolute',
    left: 10,
    right: 10,
    height: 2,
    borderRadius: 1,
    shadowColor: '#2D1F8F',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
  },
  scannerHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scannerHintText: {
    fontSize: 11,
    fontWeight: '600',
  },

  // Feature Bullets
  featuresWrap: {
    gap: 12,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  featureIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
    marginTop: 2,
  },
  featureTextWrap: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  featureDesc: {
    fontSize: 12,
    lineHeight: 17,
  },

  // Bottom Navigation Bar
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 14,
    borderTopWidth: 1,
    gap: 12,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  nextBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
