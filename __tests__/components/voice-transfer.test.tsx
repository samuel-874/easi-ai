import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, View } from 'react-native';
import { VoiceTransferBar, formatRecordingTime, audioUriToBase64 } from '@/components/voice-transfer-bar';
import { VoiceMessageBubble } from '@/components/voice-message-bubble';
import * as FileSystem from 'expo-file-system';

// Mock theme context
jest.mock('@/lib/theme-context', () => {
  const { LightColors } = require('@/constants/colors');
  return {
    useTheme: () => ({
      theme: 'light',
      resolvedTheme: 'light',
      colors: {
        ...LightColors,
        accentRed: '#FF3B30',
      },
      setTheme: jest.fn(),
      toggleTheme: jest.fn(),
    }),
  };
});

// Mock expo-audio
const mockRecorder = {
  prepareToRecordAsync: jest.fn().mockResolvedValue(undefined),
  record: jest.fn(),
  stop: jest.fn().mockResolvedValue(undefined),
  isRecording: false,
  uri: 'file:///test/voice.m4a',
};

jest.mock('expo-audio', () => ({
  useAudioRecorder: jest.fn(() => mockRecorder),
  useAudioPlayer: jest.fn(() => ({
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(),
  })),
  useAudioPlayerStatus: jest.fn(() => ({
    playing: false,
    currentTime: 1000,
    duration: 5000,
  })),
  requestRecordingPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  getRecordingPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
  RecordingPresets: {
    HIGH_QUALITY: 'HIGH_QUALITY',
  },
}));

// Mock expo-file-system
jest.mock('expo-file-system', () => ({
  readAsStringAsync: jest.fn().mockResolvedValue('TW9ja0F1ZGlvQmFzZTY0'),
  EncodingType: {
    Base64: 'base64',
  },
}));

describe('VoiceTransfer & VoiceMessageBubble Components', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('formatRecordingTime', () => {
    it('should correctly format 0 seconds to 00:00', () => {
      expect(formatRecordingTime(0)).toBe('00:00');
    });

    it('should correctly format seconds to MM:SS', () => {
      expect(formatRecordingTime(5)).toBe('00:05');
      expect(formatRecordingTime(65)).toBe('01:05');
      expect(formatRecordingTime(600)).toBe('10:00');
    });
  });

  describe('audioUriToBase64', () => {
    it('should read file to base64 using FileSystem for file:// URIs', async () => {
      const base64 = await audioUriToBase64('file:///test/recording.m4a');
      expect(base64).toBe('TW9ja0F1ZGlvQmFzZTY0');
    });

    it('should fallback to fetch if FileSystem throws', async () => {
      (FileSystem.readAsStringAsync as jest.Mock).mockRejectedValueOnce(new Error('FS error'));

      const mockBlob = new Blob(['mock audio'], { type: 'audio/m4a' });
      global.fetch = jest.fn().mockResolvedValue({
        blob: () => Promise.resolve(mockBlob),
      } as any);

      class MockFileReader {
        result = 'data:audio/m4a;base64,RmFsbGJhY2tCYXNlNjQ=';
        onloadend: (() => void) | null = null;
        readAsDataURL() {
          if (this.onloadend) this.onloadend();
        }
      }
      (global as any).FileReader = MockFileReader;

      const base64 = await audioUriToBase64('file:///test/recording.m4a');
      expect(base64).toBe('RmFsbGJhY2tCYXNlNjQ=');
    });
  });

  describe('VoiceMessageBubble', () => {
    it('should render "Voice Transfer" tag badge in the bubble with transcription', () => {
      let root: renderer.ReactTestRenderer;
      act(() => {
        root = renderer.create(
          <VoiceMessageBubble
            uri="file:///test/audio.m4a"
            durationMs={4500}
            transcription="Send 5k to Tunde"
            timestamp="10:45 AM"
          />
        );
      });

      const textNodes = root!.root.findAllByType(Text);
      const textContents = textNodes.map((n) => n.props.children);

      expect(textContents).toContain('Voice Transfer');
      const hasTranscription = textContents.some(
        (c) => Array.isArray(c) && c.includes('Send 5k to Tunde')
      );
      expect(hasTranscription).toBe(true);
    });

    it('should render without transcription cleanly', () => {
      let root: renderer.ReactTestRenderer;
      act(() => {
        root = renderer.create(
          <VoiceMessageBubble
            uri="file:///test/audio.m4a"
            durationMs={3000}
            timestamp="11:00 AM"
          />
        );
      });

      const textNodes = root!.root.findAllByType(Text);
      const textContents = textNodes.map((n) => n.props.children);
      expect(textContents).toContain('Voice Transfer');
    });
  });

  describe('VoiceTransferBar', () => {
    it('should render initial mic button with accessibility label', () => {
      const onSendAudio = jest.fn();
      let root: renderer.ReactTestRenderer;

      act(() => {
        root = renderer.create(
          <VoiceTransferBar onSendAudio={onSendAudio}>
            <View testID="custom-input-child">
              <Text>Input placeholder</Text>
            </View>
          </VoiceTransferBar>
        );
      });

      const micButton = root!.root.findByProps({
        accessibilityLabel: 'Hold to record Voice Transfer',
      });
      expect(micButton).toBeDefined();

      const textNodes = root!.root.findAllByType(Text);
      const contents = textNodes.map((n) => n.props.children);
      expect(contents).toContain('Input placeholder');
    });

    it('should render send text button when hasText is true', () => {
      const onSendAudio = jest.fn();
      const onSendText = jest.fn();
      let root: renderer.ReactTestRenderer;

      act(() => {
        root = renderer.create(
          <VoiceTransferBar
            hasText={true}
            onSendText={onSendText}
            onSendAudio={onSendAudio}
          >
            <Text>Some typed input</Text>
          </VoiceTransferBar>
        );
      });

      const sendButton = root!.root.findByProps({
        accessibilityLabel: 'Send Message',
      });
      expect(sendButton).toBeDefined();

      act(() => {
        sendButton.props.onPress();
      });
      expect(onSendText).toHaveBeenCalledTimes(1);
    });
  });
});
