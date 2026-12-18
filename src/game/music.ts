// Kinlight's soundtrack, written for this game. Each track is chords (one per bar), a lead melody with
// note lengths in sixteenth-note steps, and per-bar patterns for bass, arpeggio and drums.
//   lead:  'E5:2 G5:4 r:2'  -> note:steps, r is a rest
//   bass/arp: chord degrees per bar, 'R:4 5:4' (R root, 3 third, 5 fifth, 7 seventh, 8 octave)
//   drums: one character per step, k kick, s snare, h hat, o open hat, . nothing

export interface Track {
  bpm: number;
  chords: string[];
  lead: string;
  bass?: string;
  arp?: string;
  drums?: string;
  loop?: boolean;
  /** lead pulse width: 0.125, 0.25 or 0.5 */
  duty?: number;
  vol?: number;
}

export const TRACKS: Record<string, Track> = {
  title: {
    bpm: 96, duty: 0.25,
    chords: ['D', 'A', 'Bm', 'G', 'D', 'A', 'G', 'A'],
    lead: 'A4:4 D5:4 F#5:6 E5:2 | E5:4 C#5:4 A4:8 | B4:4 D5:4 F#5:4 B5:4 | A5:6 G5:2 F#5:4 E5:4 | F#5:4 A5:4 D6:6 C#6:2 | B5:4 A5:4 E5:8 | G5:4 F#5:4 E5:4 D5:4 | E5:8 r:8',
    bass: 'R:8 5:8', arp: '1:2 5:2 8:2 5:2 1:2 5:2 8:2 5:2', drums: 'k.......s.......',
  },
  home: {
    bpm: 80, duty: 0.25,
    chords: ['F', 'Dm', 'Bb', 'C', 'F', 'Dm', 'Gm', 'C'],
    lead: 'C5:4 F5:4 A5:4 G5:4 | F5:6 D5:2 A4:8 | Bb4:4 D5:4 F5:4 E5:2 D5:2 | E5:8 C5:8 | C5:4 F5:4 A5:4 C6:4 | Bb5:4 A5:2 G5:2 F5:8 | G5:4 Bb5:4 A5:4 G5:4 | E5:6 F5:2 G5:8',
    bass: 'R:4 5:4 8:4 5:4', arp: '1:2 3:2 5:2 3:2 1:2 3:2 5:2 3:2',
  },
  saltmere: {
    bpm: 100, duty: 0.25,
    chords: ['G', 'C', 'G', 'D', 'Em', 'C', 'D', 'G'],
    lead: 'D5:3 E5:1 D5:4 B4:4 G4:4 | C5:3 D5:1 E5:4 G5:8 | B4:3 C5:1 D5:4 G5:4 B5:4 | A5:6 F#5:2 D5:8 | E5:3 F#5:1 G5:4 B5:4 E6:4 | D6:3 C6:1 B5:4 A5:4 G5:4 | F#5:4 A5:4 D6:4 C6:4 | B5:8 G5:8',
    bass: 'R:6 5:2 8:4 5:4', arp: '8:2 5:2 3:2 5:2 8:2 5:2 3:2 5:2', drums: 'k...h...s...h...',
  },
  route: {
    bpm: 138, duty: 0.5,
    chords: ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G'],
    lead: 'G4:2 C5:2 E5:2 G5:4 E5:2 G5:2 A5:2 | G5:4 F5:2 E5:2 D5:4 B4:4 | A4:2 C5:2 E5:2 A5:4 G5:2 E5:2 C5:2 | F5:6 E5:2 D5:2 C5:2 A4:4 | E5:2 G5:2 C6:4 B5:2 C6:2 D6:4 | B5:4 G5:2 D5:2 G5:4 B5:4 | A5:4 F5:2 C5:2 F5:2 G5:2 A5:4 | B5:4 A5:2 B5:2 D6:8',
    bass: 'R:2 R:2 8:2 R:2 5:2 R:2 8:2 5:2', drums: 'k.h.s.h.k.k.s.h.',
  },
  town: {
    bpm: 108, duty: 0.25,
    chords: ['F', 'C', 'Dm', 'Bb', 'F', 'C', 'Bb', 'C'],
    lead: 'A4:4 C5:2 F5:2 A5:4 G5:2 F5:2 | E5:4 G5:4 C5:8 | D5:4 F5:2 A5:2 D6:4 C6:2 A5:2 | Bb5:6 A5:2 G5:4 F5:4 | A5:4 C6:2 A5:2 F5:4 A5:4 | G5:4 E5:2 C5:2 E5:4 G5:4 | F5:4 D5:2 Bb4:2 D5:4 F5:4 | E5:8 G5:8',
    bass: 'R:4 5:2 R:2 8:4 5:4', arp: '1:2 5:2 8:2 5:2 3:2 5:2 8:2 5:2', drums: 'k...h.h.s...h...',
  },
  waystation: {
    bpm: 92, duty: 0.125,
    chords: ['C', 'Am', 'Dm', 'G', 'C', 'Am', 'F', 'G'],
    lead: 'E5:4 G5:4 C6:4 G5:4 | A5:4 E5:4 C5:8 | D5:4 F5:4 A5:4 F5:4 | G5:6 F5:2 D5:8 | E5:4 G5:4 C6:4 E6:4 | D6:4 C6:2 A5:2 E5:8 | F5:4 A5:4 C6:4 A5:4 | B5:8 G5:8',
    bass: 'R:4 5:4 R:4 5:4', arp: '1:2 3:2 5:2 3:2 1:2 3:2 5:2 3:2', drums: 'k.......s.......',
  },
  warden: {
    bpm: 100, duty: 0.25,
    chords: ['G', 'Em', 'C', 'D', 'G', 'Em', 'Am', 'D'],
    lead: 'B4:4 D5:4 G5:4 F#5:2 G5:2 | E5:8 B4:8 | C5:4 E5:4 G5:4 E5:4 | F#5:4 A5:4 D5:8 | G5:4 B5:4 D6:4 B5:4 | G5:4 E5:4 B4:8 | A4:4 C5:4 E5:4 A5:4 | F#5:8 A5:4 D5:4',
    bass: 'R:4 5:4 8:4 5:4', arp: '1:2 5:2 8:2 5:2 1:2 5:2 8:2 5:2', drums: 'k.......h...h...',
  },
  battle: {
    bpm: 152, duty: 0.5,
    chords: ['Am', 'F', 'G', 'E', 'Am', 'F', 'Dm', 'E'],
    lead: 'A4:2 C5:2 E5:2 A5:2 G5:2 E5:2 C5:2 E5:2 | F5:4 A5:2 F5:2 C6:4 A5:4 | G5:2 B5:2 D6:2 B5:2 G5:4 D5:4 | E5:4 G#5:4 B5:4 E6:4 | A5:2 E5:2 A5:2 C6:2 B5:2 A5:2 G5:2 E5:2 | F5:2 A5:2 C6:4 A5:2 F5:2 C5:4 | D5:2 F5:2 A5:2 D6:2 C6:2 A5:2 F5:2 D5:2 | E5:2 G#5:2 B5:2 E6:2 D6:4 B5:4',
    bass: 'R:2 8:2 R:2 8:2 R:2 8:2 5:2 8:2', drums: 'k.h.s.h.k.h.s.hh',
  },
  trainer: {
    bpm: 160, duty: 0.5,
    chords: ['Em', 'C', 'D', 'B', 'Em', 'C', 'Am', 'B'],
    lead: 'E5:2 G5:2 B5:2 E6:2 D6:2 B5:2 G5:2 B5:2 | C6:4 G5:2 E5:2 C5:4 E5:4 | D5:2 F#5:2 A5:2 D6:2 C6:2 A5:2 F#5:4 | B5:4 D#6:4 F#6:4 B5:4 | E6:4 B5:2 G5:2 E5:2 G5:2 B5:4 | C6:2 B5:2 G5:2 E5:2 C5:4 G5:4 | A5:2 C6:2 E6:4 D6:2 C6:2 A5:4 | B5:4 A5:2 F#5:2 D#5:8',
    bass: 'R:2 R:2 8:2 R:2 R:2 8:2 R:2 5:2', drums: 'k.h.s.h.k.k.s.h.',
  },
  warden_battle: {
    bpm: 166, duty: 0.25,
    chords: ['Dm', 'Bb', 'C', 'A', 'Dm', 'Bb', 'Gm', 'A'],
    lead: 'D5:2 F5:2 A5:2 D6:4 C6:2 A5:2 F5:2 | Bb5:4 F5:2 D5:2 Bb4:4 D5:4 | C5:2 E5:2 G5:2 C6:4 Bb5:2 G5:2 E5:2 | A5:4 C#6:4 E6:4 A5:4 | D6:4 A5:2 F5:2 D5:2 F5:2 A5:4 | Bb5:2 D6:2 F6:4 D6:2 Bb5:2 F5:4 | G5:2 Bb5:2 D6:2 G6:2 F6:2 D6:2 Bb5:4 | A5:4 C#6:2 E6:2 A6:8',
    bass: 'R:1 R:1 R:1 R:1 8:2 R:2 5:2 R:2 8:2 R:2', drums: 'k.h.s.hkk.h.s.hs',
  },
  victory: {
    bpm: 140, duty: 0.25,
    chords: ['C', 'F', 'G', 'C'],
    lead: 'G5:2 C6:2 E6:4 D6:2 C6:2 G5:4 | A5:2 C6:2 F6:4 E6:2 C6:2 A5:4 | B5:2 D6:2 G6:4 F6:2 D6:2 B5:4 | C6:4 G5:4 C6:8',
    bass: 'R:4 5:4 8:4 5:4', drums: 'k...s...k...s...',
  },
  // one-shot jingles
  j_heal: { bpm: 140, loop: false, chords: ['C'], lead: 'C6:2 E6:2 G6:2 E6:2 C7:8', bass: 'R:8 5:8', duty: 0.125 },
  j_item: { bpm: 150, loop: false, chords: ['C'], lead: 'G5:2 C6:2 E6:2 G6:6 E6:2 G6:2', bass: 'R:8 8:8', duty: 0.25 },
  j_caught: { bpm: 150, loop: false, chords: ['C'], lead: 'E6:2 C6:2 E6:2 G6:2 C7:8', bass: 'R:4 5:4 8:8', duty: 0.25 },
  j_level: { bpm: 170, loop: false, chords: ['C'], lead: 'C6:1 E6:1 G6:1 C7:5', duty: 0.25 },
  j_prism: { bpm: 120, loop: false, chords: ['C', 'G', 'C'], lead: 'C5:2 E5:2 G5:2 C6:4 B5:2 C6:4 | D6:4 B5:4 G5:4 D6:4 | E6:16', bass: 'R:8 5:8', duty: 0.25 },
};
