import { usePaused } from "../components/Motion";
import { useReducedMotion } from "framer-motion";
import { BarChart, Bar, ResponsiveContainer, XAxis, Tooltip } from "recharts";
export default function Chart({
  values = [45, 0, 50, 0, 30, 0, 0],
  labels,
  metric = "minutes",
}: {
  values?: number[];
  labels?: string[];
  metric?: string;
}) {
  const reduced = useReducedMotion();
  const paused = usePaused();
  return (
    <ResponsiveContainer width="100%" height={210}>
      <BarChart
        data={(labels ?? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]).map(
          (day, i) => ({ day, minutes: values[i] }),
        )}
      >
        <XAxis dataKey="day" tick={{ fill: "#ccc", fontSize: 12 }} />
        <Tooltip
          cursor={{ fill: "#282828" }}
          contentStyle={{ background: "#111" }}
        />
        <Bar
          name={metric}
          dataKey="minutes"
          fill="#ff7015"
          radius={[6, 6, 0, 0]}
          maxBarSize={60}
          isAnimationActive={!reduced && !paused}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
