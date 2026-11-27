export interface OpeningEntry {
  eco: string;
  name: string;
  moves: string[]; // SAN prefix
  idea: string;
}

const OPENINGS: OpeningEntry[] = [
  // Deep variations first (longest prefix wins)
  {
    eco: 'C50',
    name: 'Italian Game: Giuoco Piano',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'],
    idea: 'Classical rapid development targeting f7 and contesting the central d4 square.',
  },
  {
    eco: 'C55',
    name: 'Italian Game: Two Knights Defense',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'],
    idea: 'Active counterattacking defense aiming to seize initiative against e4.',
  },
  {
    eco: 'C65',
    name: 'Ruy Lopez: Berlin Defense',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'],
    idea: 'Rock-solid grandmaster defense neutralizing White’s kingside pressure.',
  },
  {
    eco: 'C70',
    name: 'Ruy Lopez: Morphy Defense',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'],
    idea: 'Puts immediate question to the bishop and prepares queenside expansion with b5.',
  },
  {
    eco: 'C60',
    name: 'Ruy Lopez (Spanish Opening)',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'],
    idea: 'Classic long-term pressure on the c6 knight defending the central e5 pawn.',
  },
  {
    eco: 'C45',
    name: 'Scotch Game',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'],
    idea: 'Immediate central tension opening lines for active piece play.',
  },
  {
    eco: 'C42',
    name: 'Petrov’s Defense',
    moves: ['e4', 'e5', 'Nf3', 'Nf6'],
    idea: 'Symmetrical counterattack on the e4 pawn for solid, balanced positions.',
  },
  {
    eco: 'C25',
    name: 'Vienna Game',
    moves: ['e4', 'e5', 'Nc3'],
    idea: 'Flexible setup supporting f4 breaks while guarding the e4 center.',
  },
  {
    eco: 'C30',
    name: 'King’s Gambit',
    moves: ['e4', 'e5', 'f4'],
    idea: 'Sharp romantic gambit deflecting Black’s e5 pawn for rapid central control.',
  },
  {
    eco: 'B90',
    name: 'Sicilian Defense: Najdorf',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
    idea: 'Dynamic, double-edged fighting system controlling b5 and preparing ...e5.',
  },
  {
    eco: 'B70',
    name: 'Sicilian Defense: Dragon',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'],
    idea: 'Fianchettoed dark-squared bishop breathes fire down the long h8-a1 diagonal.',
  },
  {
    eco: 'B30',
    name: 'Sicilian Defense: Open',
    moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4'],
    idea: 'Asymmetrical struggle where White seeks kingside attack and Black plays on the c-file.',
  },
  {
    eco: 'B20',
    name: 'Sicilian Defense',
    moves: ['e4', 'c5'],
    idea: 'Black fights for the center asymmetrically from the flank to create winning chances.',
  },
  {
    eco: 'C00',
    name: 'French Defense',
    moves: ['e4', 'e6', 'd4', 'd5'],
    idea: 'Solid pawn chain structure contesting White’s d4 center with ...c5 counterplay.',
  },
  {
    eco: 'B12',
    name: 'Caro-Kann Defense',
    moves: ['e4', 'c6', 'd4', 'd5'],
    idea: 'Resilient structural defense preparing ...d5 without blocking the light-squared bishop.',
  },
  {
    eco: 'B01',
    name: 'Scandinavian Defense',
    moves: ['e4', 'd5'],
    idea: 'Immediate central challenge forcing an early resolution on d5.',
  },
  {
    eco: 'B07',
    name: 'Pirc Defense',
    moves: ['e4', 'd6', 'd4', 'Nf6'],
    idea: 'Hypermodern setup inviting White to build a broad center before undermining it.',
  },
  {
    eco: 'D30',
    name: 'Queen’s Gambit Declined',
    moves: ['d4', 'd5', 'c4', 'e6'],
    idea: 'Classical central anchor maintaining a strong pawn presence on d5.',
  },
  {
    eco: 'D10',
    name: 'Slav Defense',
    moves: ['d4', 'd5', 'c4', 'c6'],
    idea: 'Reinforces d5 solidly while keeping the c8 bishop free to develop.',
  },
  {
    eco: 'D20',
    name: 'Queen’s Gambit Accepted',
    moves: ['d4', 'd5', 'c4', 'dxc4'],
    idea: 'Surrenders the center temporarily to gain open lines and active piece development.',
  },
  {
    eco: 'D06',
    name: 'Queen’s Gambit',
    moves: ['d4', 'd5', 'c4'],
    idea: 'Offers the c4 flank pawn to deflect Black’s central d5 pawn.',
  },
  {
    eco: 'D02',
    name: 'London System',
    moves: ['d4', 'd5', 'Bf4'],
    idea: 'Dependable, structured pyramid setup with solid control of the e5 outpost.',
  },
  {
    eco: 'D02',
    name: 'London System',
    moves: ['d4', 'Nf6', 'Bf4'],
    idea: 'Universal solid system developing the dark-squared bishop outside the pawn chain.',
  },
  {
    eco: 'E60',
    name: 'King’s Indian Defense',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7'],
    idea: 'Hypermodern counterattacking system aiming for a fierce ...e5 or ...c5 strike.',
  },
  {
    eco: 'E20',
    name: 'Nimzo-Indian Defense',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'],
    idea: 'Controls the critical e4 square by pinning the c3 knight.',
  },
  {
    eco: 'A10',
    name: 'English Opening',
    moves: ['c4'],
    idea: 'Strategic flank opening fighting for the d5 square from the queenside.',
  },
  {
    eco: 'A04',
    name: 'Réti Opening',
    moves: ['Nf3'],
    idea: 'Flexible hypermodern development keeping central pawn commitments open.',
  },
  {
    eco: 'C20',
    name: 'King’s Pawn Opening',
    moves: ['e4', 'e5'],
    idea: 'Open classical battle for central space and rapid piece mobilization.',
  },
  {
    eco: 'D00',
    name: 'Queen’s Pawn Opening',
    moves: ['d4', 'd5'],
    idea: 'Closed strategic struggle centered around space and pawn structure.',
  },
  {
    eco: 'B00',
    name: 'King’s Pawn Game',
    moves: ['e4'],
    idea: 'Claims central space and immediately opens lines for the queen and bishop.',
  },
  {
    eco: 'A40',
    name: 'Queen’s Pawn Game',
    moves: ['d4'],
    idea: 'Establishes a protected central stake on d4.',
  },
];

export function detectOpening(sanHistory: string[]): OpeningEntry | null {
  if (sanHistory.length === 0) return null;
  let best: OpeningEntry | null = null;
  for (const entry of OPENINGS) {
    if (entry.moves.length > sanHistory.length) continue;
    let match = true;
    for (let i = 0; i < entry.moves.length; i++) {
      if (sanHistory[i] !== entry.moves[i]) {
        match = false;
        break;
      }
    }
    if (match && (!best || entry.moves.length > best.moves.length)) {
      best = entry;
    }
  }
  return best;
}
