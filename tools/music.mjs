// Cuts the raw music tracks into the loops the game plays (public/music/<name>.mp3).
// Usage: node tools/music.mjs <folder with menu.mp3, meadows.mp3, …>
// The music player starts the next pass 3 s before a file ends and cross-fades the two, so each
// file is cut to (a whole number of bars) + 3 s: the loop then lands on the beat. All tracks are
// brought to the same loudness.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const OVERLAP = 3; // seconds; MUSIC_LOOP_OVERLAP in src/audio
const LOUDNESS = -16; // LUFS
/** Tempo as generated and the number of 4/4 bars in one loop. */
const TRACKS = {
  menu: { bpm: 104, bars: 36 },
  meadows: { bpm: 114, bars: 36 },
  coast: { bpm: 108, bars: 36 },
  desert: { bpm: 100, bars: 36 },
  mountains: { bpm: 96, bars: 32 },
  city: { bpm: 108, bars: 36 },
  spaceport: { bpm: 120, bars: 36 },
  // 2.0. Its first beat comes 0.29 s into the raw file: cut from there.
  orbit: { bpm: 100, bars: 32, start: 0.29 },
};

const dir = process.argv[2];
// Optional: only these tracks (node tools/music.mjs <raw folder> orbit).
const only = process.argv.slice(3);
if (!dir) { console.error('usage: node tools/music.mjs <raw folder>'); process.exit(1); }
mkdirSync('public/music', { recursive: true });
for (const [name, t] of Object.entries(TRACKS)) {
  if (only.length && !only.includes(name)) continue;
  const src = `${dir}/${name}.mp3`;
  const length = (t.bars * 240) / t.bpm + OVERLAP;
  const ss = String(t.start ?? 0);
  let log = '';
  try { execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-ss', ss, '-t', String(length), '-i', src, '-af', 'ebur128', '-f', 'null', '-'], { stdio: ['ignore', 'ignore', 'pipe'] }); } catch (e) { log = String(e.stderr); }
  log ||= execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -ss ${ss} -t ${length} -i "${src}" -af ebur128 -f null - 2>&1`]).toString();
  const loud = Number(/I:\s+(-?[\d.]+) LUFS/.exec(log.slice(log.lastIndexOf('Summary')))?.[1]);
  const gain = LOUDNESS - loud;
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', ss, '-t', String(length), '-i', src, '-af', `volume=${gain.toFixed(2)}dB,afade=t=in:d=0.01,afade=t=out:st=${(length - 0.01).toFixed(3)}:d=0.01`, '-ar', '44100', '-ac', '2', '-c:a', 'libmp3lame', '-b:a', '128k', '-map_metadata', '-1', `public/music/${name}.mp3`]);
  console.log(`${name}: ${t.bars} bars, ${length.toFixed(2)} s, ${loud} LUFS → ${gain.toFixed(1)} dB`);
}
