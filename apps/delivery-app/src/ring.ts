import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import sound from '../assets/new-order.wav';

let player: AudioPlayer | undefined, timer: ReturnType<typeof setTimeout> | undefined;

/** Rings until stopRing, or for the given time. Also sounds when an iPhone is on silent. */
export function ring(ms = 30_000) {
  stopRing();
  timer = setTimeout(stopRing, ms);
  void (async () => {
    await setAudioModeAsync({ playsInSilentMode: true });
    player ??= createAudioPlayer(sound);
    if (!timer) return;
    player.loop = true; await player.seekTo(0); player.play();
  })().catch((e: unknown) => console.warn('Could not play the ringtone', e));
}
export function stopRing() { clearTimeout(timer); timer = undefined; player?.pause(); }
