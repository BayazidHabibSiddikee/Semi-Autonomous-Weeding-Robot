import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  roomDispose: vi.fn(), generatorDispose: vi.fn(), fromScene: vi.fn(),
}));
vi.mock('three', () => ({
  PMREMGenerator: class {
    fromScene = mocks.fromScene;
    dispose = mocks.generatorDispose;
  },
}));
vi.mock('three/addons/environments/RoomEnvironment.js', () => ({
  RoomEnvironment: class { dispose = mocks.roomDispose; },
}));
import { createStudioEnvironment } from '../src/rendering/studioEnvironment';
import type { WebGLRenderer } from 'three';

describe('studio environment lifetime', () => {
  beforeEach(() => vi.resetAllMocks());

  it('releases temporary resources and returns the caller-owned target', () => {
    const target = { dispose: vi.fn() };
    mocks.fromScene.mockReturnValue(target);
    expect(createStudioEnvironment({} as WebGLRenderer)).toBe(target);
    expect(mocks.roomDispose).toHaveBeenCalledOnce();
    expect(mocks.generatorDispose).toHaveBeenCalledOnce();
    expect(target.dispose).not.toHaveBeenCalled();
  });

  it('releases temporary resources when environment generation fails', () => {
    mocks.fromScene.mockImplementation(() => { throw new Error('GPU unavailable'); });
    expect(() => createStudioEnvironment({} as WebGLRenderer)).toThrow('GPU unavailable');
    expect(mocks.roomDispose).toHaveBeenCalledOnce();
    expect(mocks.generatorDispose).toHaveBeenCalledOnce();
  });
});
