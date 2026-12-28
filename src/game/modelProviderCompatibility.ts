export type VisionModelTask = 'image-classification' | 'object-detection';

export type InferenceProviderMapping = {
  provider: string;
  task: string | null;
  status: string | null;
};

export function getLiveProvidersForTask(
  providers: InferenceProviderMapping[] | null,
  task: VisionModelTask,
): InferenceProviderMapping[] {
  return providers?.filter((provider) => provider.status === 'live' && provider.task === task) ?? [];
}

export function hasKnownProviderTaskMismatch(
  mappingAvailable: boolean,
  compatibleProviders: InferenceProviderMapping[],
): boolean {
  return mappingAvailable && compatibleProviders.length === 0;
}
