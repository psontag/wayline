/** Day counts to pick from: one day up to the longest trip. */
export const dayOptions = Array.from({ length: 14 }, (_, i) => i + 1);

/** Times to pick from, every half hour. */
export const times = (from: number, to: number) =>
  Array.from({ length: (to - from) * 2 + 1 }, (_, i) => {
    const minutes = from * 60 + i * 30;
    const h = String(Math.floor(minutes / 60)).padStart(2, "0");
    const m = String(minutes % 60).padStart(2, "0");
    return `${h}:${m}`;
  });

export const startTimes = times(5, 16);
export const backByTimes = times(10, 21);
