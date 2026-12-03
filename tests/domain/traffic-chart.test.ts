import { describe, expect, it } from 'vitest';
import { trafficSegments, type TrafficPoint } from '../../src/components/modules/supporting/it/TrafficMonitor';

describe('grafik traffic', () => {
  it('tidak menghubungkan menit parsial, interval hilang atau titik terisolasi', () => {
    const point = (minute: number, observed = 60_000): TrafficPoint => ({
      time: minute * 60_000, incoming: minute, outgoing: minute * 2, observed
    });
    const points = [point(1), point(2), point(3, 5000), point(4), point(6), point(7), point(9)];
    expect(trafficSegments(points).map(segment => segment.map(item => item.time / 60_000)))
      .toEqual([[1, 2], [6, 7]]);
  });
});
