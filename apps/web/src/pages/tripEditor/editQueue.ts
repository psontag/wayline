/**
 * Runs edits one after the other. A job returns false when it failed. The
 * jobs that wait behind it are dropped then, because they build on it.
 */
export function createEditQueue() {
  let last: Promise<void> = Promise.resolve();
  let round = 0;
  return {
    add(job: () => Promise<boolean>): Promise<void> {
      const mine = round;
      last = last.then(async () => {
        if (mine !== round) return;
        if (!(await job().catch(() => false))) round++;
      });
      return last;
    },
  };
}
