/**
 * Work-station capacity (PLAN.md 4.7 and 4.8). Times are in minutes.
 *
 *   Available time per station per day = shift − breaks − maintenance
 *   Weekly capacity = stations × available time per day × working days per week
 */

export type StationTimes = {
  stations_available: number;
  shift_min: number;
  breaks_min: number;
  maintenance_min: number;
  working_days_per_week: number;
};

export function availableMinutesPerDay(ws: Pick<StationTimes, "shift_min" | "breaks_min" | "maintenance_min">): number {
  return ws.shift_min - ws.breaks_min - ws.maintenance_min;
}

export function weeklyCapacityMinutes(ws: StationTimes): number {
  return ws.stations_available * availableMinutesPerDay(ws) * ws.working_days_per_week;
}
