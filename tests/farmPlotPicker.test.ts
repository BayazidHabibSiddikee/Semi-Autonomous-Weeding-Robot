import { describe, expect, it } from 'vitest';
import { adjacentFarmPlot } from '../src/components/FarmPlotPicker';

describe('farm plot navigation', () => {
  it('moves between unlocked plots in the requested direction', () => {
    expect(adjacentFarmPlot('north', 'right', 1)).toBeNull();
    expect(adjacentFarmPlot('north', 'right', 4)).toBe('northeast');
    expect(adjacentFarmPlot('north', 'left', 4)).toBe('northwest');
    expect(adjacentFarmPlot('north', 'up', 5)).toBe('far_north');
    expect(adjacentFarmPlot('east', 'right', 5)).toBe('far_east');
    expect(adjacentFarmPlot('south', 'down', 5)).toBe('far_south');
  });
});
