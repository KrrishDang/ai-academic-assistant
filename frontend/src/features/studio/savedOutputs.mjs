export function findLatestMaterialForType(materials, materialType) {
  return materialType
    ? materials.find((material) => material.material_type === materialType)
    : undefined;
}

export function mergeSavedMaterial(materials, generated) {
  return [generated, ...materials.filter((material) => material.id !== generated.id)];
}

export function nextSavedOutputRequestVersion(currentVersion) {
  return currentVersion + 1;
}

export function isCurrentSavedOutputRequest(requestVersion, currentVersion) {
  return requestVersion === currentVersion;
}
