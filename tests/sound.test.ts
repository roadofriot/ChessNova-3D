import test from 'node:test';
import assert from 'node:assert/strict';
import { formatChessMoveSpeech, soundEngine } from '../src/audio/soundEngine';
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

test('formatChessMoveSpeech converts SAN notation into spoken chess commentary', () => {
  assert.equal(formatChessMoveSpeech('e4', 'w'), 'White, Pawn e4');
  assert.equal(formatChessMoveSpeech('Nxf6+', 'b'), 'Black, Knight takes f6, check!');
  assert.equal(formatChessMoveSpeech('O-O', 'w'), 'White castles kingside');
  assert.equal(formatChessMoveSpeech('O-O-O#', 'b'), 'Black castles queenside, checkmate!');
  assert.equal(formatChessMoveSpeech('e8=Q+', 'w'), 'White, Pawn e8, promotes to Queen, check!');
});

test('soundEngine.speak dispatches to Android TTS bridge and respects voiceEnabled', () => {
  const spoken: Array<{ text: string; volume: number; rate: number }> = [];
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    ChessNovaNativeBridge: {
      speakText: (text: string, volume: number, rate: number) => {
        spoken.push({ text, volume, rate });
      },
      stopSpeech: () => {},
    },
  };

  try {
    soundEngine.setSettings({
      ...DEFAULT_AUDIO_SETTINGS,
      masterMuted: false,
      voiceEnabled: true,
      voiceVolume: 0.9,
    });
    soundEngine.speak('White, Pawn e4');
    assert.equal(spoken.length, 1);
    assert.equal(spoken[0].text, 'White, Pawn e4');

    soundEngine.setSettings({
      ...DEFAULT_AUDIO_SETTINGS,
      masterMuted: false,
      voiceEnabled: false,
    });
    soundEngine.speak('Black, Knight f6');
    assert.equal(spoken.length, 1, 'disabling voiceEnabled should block speech');
  } finally {
    soundEngine.setSettings({ ...DEFAULT_AUDIO_SETTINGS });
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});
