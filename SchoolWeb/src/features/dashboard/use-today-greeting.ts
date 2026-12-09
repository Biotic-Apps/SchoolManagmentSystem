import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/** "Wednesday, 9 December 2026" in the viewer's clock; empty on the server so the first paint never mismatches. */
const todayLabel = () =>
  new Intl.DateTimeFormat("en-PK", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());

const greetingFor = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
};

/** Greeting and today's date for the dashboard header (client clock). */
export function useTodayGreeting() {
  const date = useSyncExternalStore(noSubscribe, todayLabel, () => "");
  const greeting = useSyncExternalStore(noSubscribe, greetingFor, () => "Welcome");
  return { date, greeting };
}
