import test from 'node:test';
import assert from 'node:assert/strict';
import { soundEngine } from '../src/audio/soundEngine';
import { DEFAULT_AUDIO_SETTINGS } from '../src/types/chess';

function installMockAudioWindow(): { calls: string[]; restore: () => void } {
  const calls: string[] = [];
  const prevWindow = (globalThis as { window?: unknown }).window;

  class MockAudioContext {
    public state = 'running';
    public currentTime = 0;
    public sampleRate = 44100;
    public destination = {};
    public suspend() {
      this.state = 'suspended';
      return Promise.resolve();
    }
    public resume() {
      this.state = 'running';
      return Promise.resolve();
    }
    public createOscillator() {
      calls.push('oscillator');
      return {
        type: 'sine',
        frequency: {
          setValueAtTime: () => {},
          exponentialRampToValueAtTime: () => {},
          linearRampToValueAtTime: () => {},
        },
        connect: () => {},
        start: () => {},
        stop: () => {},
      };
    }
    public createGain() {
      return {
        gain: {
          setValueAtTime: () => {},
          exponentialRampToValueAtTime: () => {},
        },
        connect: () => {},
      };
    }
    public createBuffer(_ch: number, len: number) {
      return { getChannelData: () => new Float32Array(len) };
    }
    public createBufferSource() {
      calls.push('noise');
      return {
        buffer: null,
        connect: () => {},
        start: () => {},
      };
    }
    public createBiquadFilter() {
      return {
        type: 'bandpass',
        frequency: { setValueAtTime: () => {} },
        Q: { setValueAtTime: () => {} },
        connect: () => {},
      };
    }
  }

  (globalThis as { window?: unknown }).window = {
    AudioContext: MockAudioContext,
  };

  return {
    calls,
    restore: () => {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    },
  };
}

test('muting moveSounds silences move/capture/check while keeping uiClicks and gameEndFanfare active', () => {
  const mock = installMockAudioWindow();
  try {
    soundEngine.setSettings({
      ...DEFAULT_AUDIO_SETTINGS,
      masterMuted: false,
      uiClicks: true,
      moveSounds: false,
      gameEndFanfare: true,
    });

    soundEngine.playMove();
    soundEngine.playCapture();
    soundEngine.playCastle();
    soundEngine.playCheck();
    assert.equal(mock.calls.length, 0, 'move/capture/castle/check should be muted');

    soundEngine.playUiClick();
    assert.ok(mock.calls.length > 0, 'UI clicks must remain active');

    const beforeFanfare = mock.calls.length;
    soundEngine.playGameOver(true);
    assert.ok(mock.calls.length > beforeFanfare, 'Game-end fanfare must remain active');
  } finally {
    soundEngine.setSettings({ ...DEFAULT_AUDIO_SETTINGS });
    mock.restore();
  }
});
