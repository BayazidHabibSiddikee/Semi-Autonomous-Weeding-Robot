import { describe, expect, it } from 'vitest';
import { getLiveProvidersForTask, hasKnownProviderTaskMismatch } from '../src/game/modelProviderCompatibility';

describe('Hugging Face model provider preflight', () => {
  it('allows a selected task when at least one live provider declares that task', () => {
    const providers = [
      { provider: 'provider-a', task: 'image-classification', status: 'live' },
      { provider: 'provider-b', task: 'image-classification', status: 'staging' },
      { provider: 'provider-c', task: 'object-detection', status: 'live' },
    ];

    const compatible = getLiveProvidersForTask(providers, 'image-classification');
    expect(compatible.map(({ provider }) => provider)).toEqual(['provider-a']);
    expect(hasKnownProviderTaskMismatch(true, compatible)).toBe(false);
  });

  it('blocks a known mapping with no live provider for the selected task', () => {
    const providers = [{ provider: 'provider-a', task: 'object-detection', status: 'live' }];
    expect(hasKnownProviderTaskMismatch(true, getLiveProvidersForTask(providers, 'image-classification'))).toBe(true);
  });

  it('does not claim a mismatch when Hub did not return provider mapping data', () => {
    expect(hasKnownProviderTaskMismatch(false, getLiveProvidersForTask(null, 'image-classification'))).toBe(false);
  });
});
