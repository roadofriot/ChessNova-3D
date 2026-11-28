export interface StreakAchievementTier {
  id: string;
  title: string;
  daysRequired: number;
}

export const PUZZLE_STREAK_TIERS: StreakAchievementTier[] = [
  { id: 'spark', title: 'Spark Tactician', daysRequired: 3 },
  { id: 'weekly', title: 'Weekly Sharpener', daysRequired: 7 },
  { id: 'fortnight', title: 'Fortnight Strategist', daysRequired: 14 },
  { id: 'monthly', title: 'Monthly Master', daysRequired: 30 },
  { id: 'seasonal', title: 'Seasonal Grandmaster', daysRequired: 60 },
  { id: 'centurion', title: 'Centurion Legend', daysRequired: 100 },
];

export interface RecentStreakDay {
  dateKey: string;
  shortLabel: string;
  solved: boolean;
  isToday: boolean;
}

export interface PuzzleStreakSummary {
  currentDays: number;
  bestDays: number;
  totalActiveDays: number;
  solvedToday: boolean;
  currentTier: StreakAchievementTier | null;
  nextTier: StreakAchievementTier | null;
  progressPct: number;
  daysToNextTier: number;
  recent7Days: RecentStreakDay[];
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function parseUtcDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map((n) => parseInt(n, 10));
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

function formatUtcDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const dt = parseUtcDateKey(dateKey);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return formatUtcDateKey(dt);
}

export function normalizeSolvedDateKeys(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && DATE_KEY_RE.test(item)) {
      unique.add(item);
    }
  }
  return Array.from(unique).sort();
}

export function computePuzzleStreakSummary(
  solvedDates: string[],
  todayKey: string
): PuzzleStreakSummary {
  const sorted = normalizeSolvedDateKeys(solvedDates);
  const dateSet = new Set(sorted);
  const solvedToday = dateSet.has(todayKey);
  const yesterdayKey = shiftDateKey(todayKey, -1);

  // Active consecutive-day streak counts back from today (or yesterday if today is not solved yet)
  let currentDays = 0;
  if (solvedToday || dateSet.has(yesterdayKey)) {
    let cursor = solvedToday ? todayKey : yesterdayKey;
    while (dateSet.has(cursor)) {
      currentDays += 1;
      cursor = shiftDateKey(cursor, -1);
    }
  }

  // Best historical consecutive-day run
  let bestDays = 0;
  let running = 0;
  let prevKey: string | null = null;
  for (const key of sorted) {
    if (prevKey && shiftDateKey(prevKey, 1) === key) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > bestDays) bestDays = running;
    prevKey = key;
  }
  if (currentDays > bestDays) bestDays = currentDays;

  // Achievement tier & progress bar toward next milestone
  let currentTier: StreakAchievementTier | null = null;
  let nextTier: StreakAchievementTier | null = null;
  for (const tier of PUZZLE_STREAK_TIERS) {
    if (currentDays >= tier.daysRequired) {
      currentTier = tier;
    } else {
      nextTier = tier;
      break;
    }
  }

  const progressPct = nextTier
    ? Math.max(0, Math.min(100, Math.round((currentDays / nextTier.daysRequired) * 100)))
    : 100;
  const daysToNextTier = nextTier ? Math.max(0, nextTier.daysRequired - currentDays) : 0;

  // Last 7 days calendar strip (oldest -> today)
  const recent7Days: RecentStreakDay[] = [];
  for (let offset = -6; offset <= 0; offset++) {
    const key = shiftDateKey(todayKey, offset);
    const dt = parseUtcDateKey(key);
    recent7Days.push({
      dateKey: key,
      shortLabel: SHORT_WEEKDAYS[dt.getUTCDay()],
      solved: dateSet.has(key),
      isToday: offset === 0,
    });
  }

  return {
    currentDays,
    bestDays,
    totalActiveDays: sorted.length,
    solvedToday,
    currentTier,
    nextTier,
    progressPct,
    daysToNextTier,
    recent7Days,
  };
}
