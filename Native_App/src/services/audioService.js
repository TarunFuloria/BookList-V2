import { Platform } from 'react-native';
import {
  AudioModule,
  requestRecordingPermissionsAsync,
  getRecordingPermissionsAsync,
  setAudioModeAsync,
  createAudioPlayer,
  RecordingPresets
} from 'expo-audio';

export const isAudioSupported = () => {
  try {
    return !!(AudioModule && (AudioModule.AudioRecorder || createAudioPlayer));
  } catch {
    return false;
  }
};

export const requestAudioPermissions = async () => {
  try {
    const res = await requestRecordingPermissionsAsync();
    return !!res?.granted;
  } catch (err) {
    console.warn('Audio permission error:', err);
    return false;
  }
};

export const setupAudioMode = async () => {
  try {
    await setAudioModeAsync({
      allowsRecording: true,
      playsInSilentMode: true,
      interruptionMode: 'doNotMix'
    });
  } catch (err) {
    console.warn('setAudioModeAsync error:', err);
  }
};

export class NativeAudioRecorder {
  constructor() {
    this.recorder = null;
    this.isRecording = false;
  }

  async start() {
    if (!isAudioSupported()) {
      throw new Error('Audio recording is not supported in this runtime.');
    }

    const hasPermission = await requestAudioPermissions();
    if (!hasPermission) {
      throw new Error('Microphone permission not granted.');
    }

    await setupAudioMode();

    const options = RecordingPresets?.HIGH_QUALITY || {
      extension: '.m4a',
      sampleRate: 44100,
      numberOfChannels: 2,
      bitRate: 128000,
      android: {
        outputFormat: 'mpeg4',
        audioEncoder: 'aac'
      },
      ios: {
        outputFormat: 'aac ',
        audioQuality: 127,
        linearPCMBitDepth: 16,
        linearPCMIsBigEndian: false,
        linearPCMIsFloat: false
      }
    };

    if (AudioModule?.AudioRecorder) {
      this.recorder = new AudioModule.AudioRecorder(options);
      await this.recorder.prepareToRecordAsync(options);
      this.recorder.record();
      this.isRecording = true;
      return this;
    }

    throw new Error('AudioRecorder not available');
  }

  getCurrentTime() {
    try {
      return this.recorder?.currentTime || 0;
    } catch {
      return 0;
    }
  }

  async stop() {
    if (!this.recorder) return null;
    try {
      const preUri = this.recorder.uri;
      const res = await this.recorder.stop();
      const uri = (res && (res.url || res.uri)) || preUri || this.recorder?.uri;
      this.isRecording = false;
      return uri;
    } catch (err) {
      console.warn('Failed to stop recording:', err);
      return this.recorder?.uri || null;
    } finally {
      this.recorder = null;
      this.isRecording = false;
    }
  }
}

export const createPlaybackPlayer = (audioUrl, onStatusUpdate) => {
  if (!isAudioSupported() || !createAudioPlayer) {
    console.warn('Audio player is not supported on this platform');
    return null;
  }

  try {
    const player = createAudioPlayer(audioUrl, {
      updateInterval: 250
    });
    if (player && onStatusUpdate) {
      player.addListener('playbackStatusUpdate', onStatusUpdate);
    }
    return player;
  } catch (err) {
    console.warn('Failed to create audio player:', err);
    return null;
  }
};

