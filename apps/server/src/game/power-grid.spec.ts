import { measurePower } from './power-grid';
import { TOWER_TRIP_THRESHOLD } from './chapter-quests';

describe('power grid', () => {
  const connected = {
    generatorOn: true,
    campSwitch: true,
    outpostSwitch: true,
    fault: false,
  };

  it('disconnects downstream loads and removes all voltage when the source is off', () => {
    expect(
      measurePower({ ...connected, generatorOn: false }, 'test-overload'),
    ).toEqual({ volts: 0, amps: 0, loadPercent: 0 });
    expect(
      measurePower({ ...connected, campSwitch: false }, 'test-overload'),
    ).toEqual({ volts: 0, amps: 0, loadPercent: 0 });
    const isolated = { ...connected, outpostSwitch: false };
    expect(measurePower(isolated, 'test-overload')).toEqual(
      measurePower(isolated, 'off'),
    );
    expect(measurePower(isolated, 'off').amps).toBeLessThan(
      measurePower(connected, 'off').amps,
    );
  });

  it('raises current for a fault or increased test load and trips only on overload', () => {
    const low = measurePower(connected, 'test-low');
    const medium = measurePower(connected, 'test-medium');
    const overload = measurePower(connected, 'test-overload');
    expect(low.amps).toBeLessThan(medium.amps);
    expect(medium.loadPercent).toBeLessThan(TOWER_TRIP_THRESHOLD);
    expect(overload.loadPercent).toBeGreaterThanOrEqual(TOWER_TRIP_THRESHOLD);
    expect(overload.volts).toBeLessThan(low.volts);
    expect(
      measurePower({ ...connected, fault: true }, 'off').amps,
    ).toBeGreaterThan(measurePower(connected, 'off').amps);
    expect(
      measurePower({ ...connected, outpostSwitch: false, fault: true }, 'off'),
    ).toEqual(measurePower({ ...connected, outpostSwitch: false }, 'off'));
  });
});
