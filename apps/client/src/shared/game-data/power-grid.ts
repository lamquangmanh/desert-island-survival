export interface PowerCircuit {
  generatorOn: boolean;
  campSwitch: boolean;
  outpostSwitch: boolean;
  fault: boolean;
}

export type TowerLoad =
  'off' | 'monitoring' | 'test-low' | 'test-medium' | 'test-overload';

const SOURCE_VOLTS = 48;
const SOURCE_OHMS = 0.5;
const LINE_OHMS = 1.5;
const CAMP_OHMS = 100;
const OUTPOST_OHMS = 160;
const FAULT_OHMS = 10;
const BREAKER_AMPS = 3;
const TOWER_OHMS: Record<Exclude<TowerLoad, 'off'>, number> = {
  monitoring: 80,
  'test-low': 80,
  'test-medium': 35,
  'test-overload': 15,
};

export function measurePower(circuit: PowerCircuit, tower: TowerLoad) {
  if (!circuit.generatorOn || !circuit.campSwitch) {
    return { volts: 0, amps: 0, loadPercent: 0 };
  }
  const downstreamConductance = circuit.outpostSwitch
    ? 1 / OUTPOST_OHMS +
      (circuit.fault ? 1 / FAULT_OHMS : 0) +
      (tower === 'off' ? 0 : 1 / TOWER_OHMS[tower])
    : 0;
  const downstreamOhms =
    downstreamConductance > 0
      ? LINE_OHMS + 1 / downstreamConductance
      : Infinity;
  const equivalentOhms = 1 / (1 / CAMP_OHMS + 1 / downstreamOhms);
  const amps = SOURCE_VOLTS / (SOURCE_OHMS + equivalentOhms);
  const volts = SOURCE_VOLTS - amps * SOURCE_OHMS;
  return {
    volts: Math.round(volts * 10) / 10,
    amps: Math.round(amps * 100) / 100,
    loadPercent: Math.round((amps / BREAKER_AMPS) * 100),
  };
}
