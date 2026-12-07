import { Suspense } from "react";
import PlayerProfileClient from "./player-profile-client";

export default function PlayerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main
          style={{
            minHeight: "100vh",
            background: "#080808",
            color: "white",
            padding: 40,
          }}
        >
          Loading player profile...
        </main>
      }
    >
      <PlayerProfileRoute params={params} />
    </Suspense>
  );
}

async function PlayerProfileRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <PlayerProfileClient playerId={id} />;
}