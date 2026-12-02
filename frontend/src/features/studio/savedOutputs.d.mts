import type { StudyMaterialResponse } from "@/lib/api";

export function findLatestMaterialForType(
  materials: readonly StudyMaterialResponse[],
  materialType: StudyMaterialResponse["material_type"] | undefined,
): StudyMaterialResponse | undefined;

export function mergeSavedMaterial(
  materials: readonly StudyMaterialResponse[],
  generated: StudyMaterialResponse,
): StudyMaterialResponse[];

export function nextSavedOutputRequestVersion(currentVersion: number): number;
export function isCurrentSavedOutputRequest(requestVersion: number, currentVersion: number): boolean;
