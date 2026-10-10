"use client";

import { use } from "react";
import { ProjectHub } from "../_components/ProjectHub";

export default function ProjectActivityPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <ProjectHub projectId={id} defaultTab="activity" />;
}
