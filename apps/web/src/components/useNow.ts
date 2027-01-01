import { useEffect, useState } from "react";
import { timeNow, today } from "../today";

const read = () => ({ date: today(), time: timeNow() });

/**
 * Local date and time when the screen opened. Stays fixed, so a search does
 * not start over, until a new day begins.
 */
export function useNow() {
  const [now, setNow] = useState(read);
  useEffect(() => {
    const check = () => setNow((old) => (old.date === today() ? old : read()));
    const timer = setInterval(check, 60_000);
    // Timers sleep with the device.
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return now;
}
