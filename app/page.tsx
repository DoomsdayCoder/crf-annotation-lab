import { HomeShell } from "@/components/home/home-shell";
import { LearningPath } from "@/components/home/learning-path";
import { DevProgressControls } from "@/components/home/dev-progress-controls";

export default function Home() {
  return (
    <HomeShell>
      <LearningPath />
      {process.env.NODE_ENV === "development" && <DevProgressControls />}
    </HomeShell>
  );
}
