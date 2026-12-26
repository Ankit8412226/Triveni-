import { Asset } from 'expo-asset';
import sound from '../assets/new-order.wav';

let player: HTMLAudioElement | undefined, timer: ReturnType<typeof setTimeout> | undefined;
const play = () => { if (timer) player?.play().catch(() => {}); };

export function ring(ms = 30_000) {
  stopRing();
  timer = setTimeout(stopRing, ms);
  player ??= new Audio(Asset.fromModule(sound).uri);
  player.loop = true; player.currentTime = 0;
  // Browsers refuse sound until the page has been touched once, so try again at the first touch.
  player.play().catch(() => document.addEventListener('pointerdown', play, { once: true }));
}
export function stopRing() { clearTimeout(timer); timer = undefined; player?.pause(); }
