import { MeetingRoomExperience } from "@/components/room/MeetingRoomExperience";

export function generateStaticParams() {
  return [
    { code: "hela-design-sync" },
    { code: "hela-eng-standup" },
    { code: "hela-colombo-builders" },
  ];
}

export default async function RoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <MeetingRoomExperience roomCode={code} />;
}
