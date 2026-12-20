import { useEffect, useState } from "react";

/** Boolean UI preference persisted in localStorage. */
export function usePersistentFlag(
  key: string,
  initial: boolean,
): [boolean, (value: boolean | ((current: boolean) => boolean)) => void] {
  const [value, setValue] = useState(() => {
    const stored = window.localStorage.getItem(key);
    return stored === null ? initial : stored === "1";
  });
  useEffect(() => {
    window.localStorage.setItem(key, value ? "1" : "0");
  }, [key, value]);
  return [value, setValue];
}
