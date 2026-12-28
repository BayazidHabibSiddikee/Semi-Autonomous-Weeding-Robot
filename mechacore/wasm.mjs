const STATE_PTR = 0x1000;
const INPUT_PTR = 0x1040;
const PARAMS_PTR = 0x1080;
const OUTPUT_PTR = 0x10e0;
const STATE_BYTES = 56;
const REPORT_BYTES = 96;
const PARAMETER_VALUES = [
  'massKg',
  'wheelRadiusM',
  'wheelTrackM',
  'wheelbaseM',
  'peakWheelTorqueNm',
  'maxWheelRadPerSecond',
  'tractionCoefficient',
  'slopeDegrees',
  'rollingResistanceCoefficient',
  'batteryCapacityWh',
  'motorEfficiency',
  'toolPowerW',
];

function viewFor(memory) {
  if (memory.buffer.byteLength < OUTPUT_PTR + REPORT_BYTES) {
    memory.grow(Math.ceil((OUTPUT_PTR + REPORT_BYTES - memory.buffer.byteLength) / 65536));
  }
  return new DataView(memory.buffer);
}

function writeState(view, ptr, state) {
  view.setBigUint64(ptr, BigInt(state.tick), true);
  view.setFloat64(ptr + 8, state.xM, true);
  view.setFloat64(ptr + 16, state.zM, true);
  view.setFloat64(ptr + 24, state.headingRad, true);
  view.setFloat64(ptr + 32, state.linearVelocityMps, true);
  view.setFloat64(ptr + 40, state.yawRateRadPerSecond, true);
  view.setFloat64(ptr + 48, state.batteryWh, true);
}

function readState(view, ptr) {
  return {
    tick: Number(view.getBigUint64(ptr, true)),
    xM: view.getFloat64(ptr + 8, true),
    zM: view.getFloat64(ptr + 16, true),
    headingRad: view.getFloat64(ptr + 24, true),
    linearVelocityMps: view.getFloat64(ptr + 32, true),
    yawRateRadPerSecond: view.getFloat64(ptr + 40, true),
    batteryWh: view.getFloat64(ptr + 48, true),
  };
}

function errorMessage(code) {
  return ({
    1: 'Invalid MechaCore rover parameters.',
    2: 'Invalid MechaCore initial state.',
    3: 'MechaCore replay exceeds its maximum tick count.',
    4: 'MechaCore simulation tick overflowed.',
    5: 'MechaCore received an invalid memory pointer.',
  })[code] ?? `MechaCore failed with error ${code}.`;
}

/** Load the same WASM module in a browser or Node and expose typed JS calls. */
export async function loadMechaCore(source) {
  const bytes = await source;
  const { instance } = await WebAssembly.instantiate(bytes);
  const exports = instance.exports;
  const {
    memory,
    mechacore_runtime_version: runtimeVersion,
    mechacore_max_replay_steps: maxReplaySteps,
    mechacore_fixed_step_seconds: fixedStepSeconds,
    mechacore_step: rawStep,
    mechacore_state_hash: rawHash,
  } = exports;
  if (!(memory instanceof WebAssembly.Memory)
      || typeof runtimeVersion !== 'function'
      || typeof maxReplaySteps !== 'function'
      || typeof fixedStepSeconds !== 'function'
      || typeof rawStep !== 'function'
      || typeof rawHash !== 'function') {
    throw new Error('The MechaCore WebAssembly module is missing required exports.');
  }

  const step = (initial, input, parameters) => {
    if (!Number.isInteger(input.throttle) || input.throttle < -32_768 || input.throttle > 32_767
        || !Number.isInteger(input.steering) || input.steering < -32_768 || input.steering > 32_767
        || typeof input.toolActive !== 'boolean') {
      throw new Error('MechaCore input must use signed 16-bit controls and a boolean tool state.');
    }
    const view = viewFor(memory);
    writeState(view, STATE_PTR, initial);
    view.setInt16(INPUT_PTR, input.throttle, true);
    view.setInt16(INPUT_PTR + 2, input.steering, true);
    view.setUint8(INPUT_PTR + 4, input.toolActive ? 1 : 0);
    PARAMETER_VALUES.forEach((key, index) => view.setFloat64(PARAMS_PTR + index * 8, parameters[key], true));
    const code = rawStep(STATE_PTR, INPUT_PTR, PARAMS_PTR, OUTPUT_PTR);
    if (code !== 0) throw new Error(errorMessage(code));
    const state = readState(view, OUTPUT_PTR);
    return {
      state,
      leftWheelForceN: view.getFloat64(OUTPUT_PTR + STATE_BYTES, true),
      rightWheelForceN: view.getFloat64(OUTPUT_PTR + STATE_BYTES + 8, true),
      tractionLimited: view.getUint8(OUTPUT_PTR + STATE_BYTES + 16) !== 0,
      electricalEnergyWh: view.getFloat64(OUTPUT_PTR + STATE_BYTES + 24, true),
      mechanicalPowerW: view.getFloat64(OUTPUT_PTR + STATE_BYTES + 32, true),
    };
  };

  const stateHash = (state) => {
    const view = viewFor(memory);
    const stateBits = [state.xM, state.zM, state.headingRad, state.linearVelocityMps, state.yawRateRadPerSecond, state.batteryWh]
      .map((value) => {
        view.setFloat64(OUTPUT_PTR, value, true);
        return view.getBigUint64(OUTPUT_PTR, true);
      });
    return BigInt.asUintN(64, rawHash(BigInt(state.tick), ...stateBits));
  };

  const replay = (initial, inputs, parameters) => {
    if (!Array.isArray(inputs) || inputs.length > maxReplaySteps()) throw new Error(errorMessage(3));
    let state = initial;
    for (const input of inputs) state = step(state, input, parameters).state;
    return state;
  };

  return { version: runtimeVersion(), maxReplaySteps: maxReplaySteps(), fixedStepSeconds: fixedStepSeconds(), step, replay, stateHash };
}
