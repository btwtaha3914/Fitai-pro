import { WorkoutProvider } from "../../features/Workout";
export default function MemberLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <WorkoutProvider>{children}</WorkoutProvider>;
}
