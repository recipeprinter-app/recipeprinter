"use client";

import { createContext } from "react";
import type { PrintProject, PrintProjectSummary } from "@/types/recipe";

/** A listed project in full: null when it can't be had, undefined while it is
    still on its way. A list holds no recipes, and a project with no photo to
    show is drawn as its first one (ProjectTile). */
export type ReadProject = (project: PrintProjectSummary) => PrintProject | null | undefined | Promise<PrintProject | null>;

export const ProjectContents = createContext<ReadProject>(() => null);
