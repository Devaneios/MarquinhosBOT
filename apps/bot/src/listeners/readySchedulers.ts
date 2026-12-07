const activeTimeouts = new Set<ReturnType<typeof setTimeout>>();
const activeIntervals = new Set<ReturnType<typeof setInterval>>();

/** Schedules a timeout whose handle is released after its callback fires. */
export function trackReadyTimeout(
  fn: () => void,
  ms: number,
): ReturnType<typeof setTimeout> {
  const handle = setTimeout(() => {
    activeTimeouts.delete(handle);
    fn();
  }, ms);
  activeTimeouts.add(handle);
  return handle;
}

/** Schedules an interval that is stopped with the ready lifecycle. */
export function trackReadyInterval(
  fn: () => void,
  ms: number,
): ReturnType<typeof setInterval> {
  const handle = setInterval(fn, ms);
  activeIntervals.add(handle);
  return handle;
}

/** Stops every scheduler created by the ready listener. Safe to call repeatedly. */
export function stopReadySchedulers(): void {
  for (const handle of activeTimeouts) clearTimeout(handle);
  activeTimeouts.clear();
  for (const handle of activeIntervals) clearInterval(handle);
  activeIntervals.clear();
}
