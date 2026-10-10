"use client";

import { use } from "react";
import { ProjectHub } from "../_components/ProjectHub";

export default function ProjectTasksPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <ProjectHub projectId={id} defaultTab="tasks" />;
}
