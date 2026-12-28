//! Small deterministic kernel for repeatable agricultural rover drive traces.
//!
//! This is a gameplay simulation model, not a calibrated digital twin. All inputs
//! are SI units; +X/+Z are the ground plane and heading zero points along +X.

use core::f64::consts::PI;

pub const RUNTIME_VERSION: u32 = 3;
pub const FIXED_STEP_NS: u64 = 16_666_667;
pub const FIXED_STEP_S: f64 = 1.0 / 60.0;
pub const MAX_REPLAY_STEPS: usize = 18_000;
const GRAVITY_MPS2: f64 = 9.806_65;

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct RoverParameters {
    pub mass_kg: f64,
    pub wheel_radius_m: f64,
    pub wheel_track_m: f64,
    pub wheelbase_m: f64,
    pub peak_wheel_torque_nm: f64,
    pub max_wheel_rad_s: f64,
    pub traction_coefficient: f64,
    pub slope_deg: f64,
    pub rolling_resistance_coefficient: f64,
    pub battery_capacity_wh: f64,
    pub motor_efficiency: f64,
    pub tool_power_w: f64,
}

impl RoverParameters {
    pub fn validate(self) -> Result<Self, ReplayError> {
        let positive = [
            self.mass_kg,
            self.wheel_radius_m,
            self.wheel_track_m,
            self.wheelbase_m,
            self.peak_wheel_torque_nm,
            self.max_wheel_rad_s,
            self.battery_capacity_wh,
        ];
        if positive
            .iter()
            .any(|value| !value.is_finite() || *value <= 0.0)
            || !self.traction_coefficient.is_finite()
            || !(0.0..=2.0).contains(&self.traction_coefficient)
            || !self.slope_deg.is_finite()
            || !(-45.0..=45.0).contains(&self.slope_deg)
            || !self.rolling_resistance_coefficient.is_finite()
            || !(0.0..=1.0).contains(&self.rolling_resistance_coefficient)
            || !self.motor_efficiency.is_finite()
            || !(0.01..=1.0).contains(&self.motor_efficiency)
            || !self.tool_power_w.is_finite()
            || !(0.0..=5_000.0).contains(&self.tool_power_w)
        {
            return Err(ReplayError::InvalidParameters);
        }
        Ok(self)
    }
}

#[repr(C)]
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct DriveInput {
    /// Signed normalized throttle, quantized to the full i16 range.
    pub throttle: i16,
    /// Signed normalized differential steering, quantized to the full i16 range.
    pub steering: i16,
    /// Whether the active tool is powered during this fixed step.
    pub tool_active: bool,
}

#[repr(C)]
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct RoverState {
    pub tick: u64,
    pub x_m: f64,
    pub z_m: f64,
    pub heading_rad: f64,
    pub linear_velocity_mps: f64,
    pub yaw_rate_rad_s: f64,
    pub battery_wh: f64,
}

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct StepReport {
    pub state: RoverState,
    pub left_wheel_force_n: f64,
    pub right_wheel_force_n: f64,
    pub traction_limited: bool,
    pub electrical_energy_wh: f64,
    pub mechanical_power_w: f64,
}

#[repr(u32)]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ReplayError {
    InvalidParameters = 1,
    InvalidInitialState = 2,
    TraceTooLong = 3,
    TickOverflow = 4,
    InvalidPointer = 5,
}

/// Stable C ABI for a single fixed-tick step. Browser and server wrappers pass
/// pointers into WebAssembly linear memory; native callers can use the same ABI.
#[unsafe(no_mangle)]
pub extern "C" fn mechacore_runtime_version() -> u32 {
    RUNTIME_VERSION
}

#[unsafe(no_mangle)]
pub extern "C" fn mechacore_max_replay_steps() -> u32 {
    MAX_REPLAY_STEPS as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn mechacore_fixed_step_seconds() -> f64 {
    FIXED_STEP_S
}

/// Hash a state passed as IEEE-754 bit patterns. Integer arguments keep this
/// export stable across JavaScript's WebAssembly BigInt boundary.
#[unsafe(no_mangle)]
pub extern "C" fn mechacore_state_hash(
    tick: u64,
    x_bits: u64,
    z_bits: u64,
    heading_bits: u64,
    velocity_bits: u64,
    yaw_rate_bits: u64,
    battery_bits: u64,
) -> u64 {
    state_hash(RoverState {
        tick,
        x_m: f64::from_bits(x_bits),
        z_m: f64::from_bits(z_bits),
        heading_rad: f64::from_bits(heading_bits),
        linear_velocity_mps: f64::from_bits(velocity_bits),
        yaw_rate_rad_s: f64::from_bits(yaw_rate_bits),
        battery_wh: f64::from_bits(battery_bits),
    })
}

/// Return codes: 0 success, otherwise the numeric [`ReplayError`] discriminant.
/// The caller must pass valid, aligned memory for all non-null pointers.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn mechacore_step(
    initial: *const RoverState,
    input: *const DriveInput,
    parameters: *const RoverParameters,
    output: *mut StepReport,
) -> u32 {
    if initial.is_null() || input.is_null() || parameters.is_null() || output.is_null() {
        return ReplayError::InvalidPointer as u32;
    }
    // SAFETY: The ABI contract requires non-null pointers to reference valid
    // values and output memory. Unaligned reads/writes tolerate packed JS buffers.
    let (initial, input, parameters) = unsafe {
        (
            core::ptr::read_unaligned(initial),
            core::ptr::read_unaligned(input),
            core::ptr::read_unaligned(parameters),
        )
    };
    match step(initial, input, parameters) {
        Ok(report) => {
            unsafe { core::ptr::write_unaligned(output, report) };
            0
        }
        Err(error) => error as u32,
    }
}

pub fn step(
    initial: RoverState,
    input: DriveInput,
    parameters: RoverParameters,
) -> Result<StepReport, ReplayError> {
    let p = parameters.validate()?;
    if [
        initial.x_m,
        initial.z_m,
        initial.heading_rad,
        initial.linear_velocity_mps,
        initial.yaw_rate_rad_s,
        initial.battery_wh,
    ]
    .iter()
    .any(|value| !value.is_finite())
        || initial.battery_wh < 0.0
        || initial.battery_wh > p.battery_capacity_wh
    {
        return Err(ReplayError::InvalidInitialState);
    }

    let throttle = input.throttle as f64 / i16::MAX as f64;
    let steering = input.steering as f64 / i16::MAX as f64;
    let left_command = (throttle + steering).clamp(-1.0, 1.0);
    let right_command = (throttle - steering).clamp(-1.0, 1.0);
    let wheel_surface_speed = initial.linear_velocity_mps;
    let left_wheel_speed = wheel_surface_speed - initial.yaw_rate_rad_s * p.wheel_track_m * 0.5;
    let right_wheel_speed = wheel_surface_speed + initial.yaw_rate_rad_s * p.wheel_track_m * 0.5;
    let left_omega = left_wheel_speed / p.wheel_radius_m;
    let right_omega = right_wheel_speed / p.wheel_radius_m;
    let left_torque = p.peak_wheel_torque_nm
        * left_command
        * (1.0 - left_omega.abs() / p.max_wheel_rad_s).clamp(0.0, 1.0);
    let right_torque = p.peak_wheel_torque_nm
        * right_command
        * (1.0 - right_omega.abs() / p.max_wheel_rad_s).clamp(0.0, 1.0);
    let left_requested = left_torque / p.wheel_radius_m;
    let right_requested = right_torque / p.wheel_radius_m;

    let slope = p.slope_deg.to_radians();
    let normal_force = p.mass_kg * GRAVITY_MPS2 * slope.cos().max(0.0);
    let side_limit = normal_force * p.traction_coefficient * 0.5;
    let left_force = left_requested.clamp(-side_limit, side_limit);
    let right_force = right_requested.clamp(-side_limit, side_limit);
    let traction_limited =
        (left_force - left_requested).abs() > 1e-9 || (right_force - right_requested).abs() > 1e-9;

    // Positive slope rises along the rover's forward axis. Rolling resistance
    // opposes motion and cannot push a stationary rover backwards.
    let along_slope = p.mass_kg * GRAVITY_MPS2 * slope.sin();
    let rolling = p.rolling_resistance_coefficient * normal_force;
    let free_velocity = initial.linear_velocity_mps
        + (left_force + right_force - along_slope) / p.mass_kg * FIXED_STEP_S;
    let rolling_delta = rolling / p.mass_kg * FIXED_STEP_S;
    let resisted_velocity = free_velocity.signum() * (free_velocity.abs() - rolling_delta).max(0.0);
    let inertia_yaw =
        (p.mass_kg * (p.wheel_track_m.powi(2) + p.wheelbase_m.powi(2)) / 12.0).max(0.01);
    let yaw_acceleration = (right_force - left_force) * p.wheel_track_m * 0.5 / inertia_yaw;

    let mut next = initial;
    next.tick = next.tick.checked_add(1).ok_or(ReplayError::TickOverflow)?;
    next.linear_velocity_mps = resisted_velocity.clamp(
        -p.max_wheel_rad_s * p.wheel_radius_m,
        p.max_wheel_rad_s * p.wheel_radius_m,
    );
    next.yaw_rate_rad_s =
        (initial.yaw_rate_rad_s + yaw_acceleration * FIXED_STEP_S).clamp(-8.0, 8.0);
    next.heading_rad = wrap_angle(initial.heading_rad + next.yaw_rate_rad_s * FIXED_STEP_S);
    let mid_heading = wrap_angle(initial.heading_rad + next.yaw_rate_rad_s * FIXED_STEP_S * 0.5);
    next.x_m += next.linear_velocity_mps * mid_heading.cos() * FIXED_STEP_S;
    next.z_m += next.linear_velocity_mps * mid_heading.sin() * FIXED_STEP_S;

    let left_mechanical_w = (left_force * left_wheel_speed).abs();
    let right_mechanical_w = (right_force * right_wheel_speed).abs();
    let mechanical_power_w = left_mechanical_w + right_mechanical_w;
    let tool_w = if input.tool_active {
        p.tool_power_w
    } else {
        0.0
    };
    let electrical_w = (left_mechanical_w + right_mechanical_w) / p.motor_efficiency + tool_w + 1.5;
    let energy_wh = electrical_w * FIXED_STEP_S / 3600.0;
    next.battery_wh = (initial.battery_wh - energy_wh).max(0.0);

    Ok(StepReport {
        state: next,
        left_wheel_force_n: left_force,
        right_wheel_force_n: right_force,
        traction_limited,
        electrical_energy_wh: energy_wh,
        mechanical_power_w,
    })
}

pub fn replay(
    initial: RoverState,
    inputs: &[DriveInput],
    parameters: RoverParameters,
) -> Result<RoverState, ReplayError> {
    if inputs.len() > MAX_REPLAY_STEPS {
        return Err(ReplayError::TraceTooLong);
    }
    inputs.iter().try_fold(initial, |state, input| {
        Ok(step(state, *input, parameters)?.state)
    })
}

/// Stable, versioned state hash for matching browser and server replay outcomes.
pub fn state_hash(state: RoverState) -> u64 {
    let mut hash = 0xcbf2_9ce4_8422_2325_u64;
    for value in [
        state.tick,
        state.x_m.to_bits(),
        state.z_m.to_bits(),
        state.heading_rad.to_bits(),
        state.linear_velocity_mps.to_bits(),
        state.yaw_rate_rad_s.to_bits(),
        state.battery_wh.to_bits(),
    ] {
        for byte in value.to_le_bytes() {
            hash ^= byte as u64;
            hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
        }
    }
    hash
}

fn wrap_angle(angle: f64) -> f64 {
    (angle + PI).rem_euclid(2.0 * PI) - PI
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parameters() -> RoverParameters {
        RoverParameters {
            mass_kg: 18.0,
            wheel_radius_m: 0.09,
            wheel_track_m: 0.42,
            wheelbase_m: 0.5,
            peak_wheel_torque_nm: 3.0,
            max_wheel_rad_s: 14.0,
            traction_coefficient: 0.55,
            slope_deg: 0.0,
            rolling_resistance_coefficient: 0.04,
            battery_capacity_wh: 120.0,
            motor_efficiency: 0.78,
            tool_power_w: 18.0,
        }
    }

    fn initial() -> RoverState {
        RoverState {
            battery_wh: 120.0,
            ..RoverState::default()
        }
    }

    #[test]
    fn replay_is_deterministic_for_the_same_trace() {
        let trace: Vec<_> = (0..600)
            .map(|tick| DriveInput {
                throttle: 20_000,
                steering: if tick < 300 { 0 } else { 4_000 },
                tool_active: tick % 2 == 0,
            })
            .collect();
        let a = replay(initial(), &trace, parameters()).expect("valid trace");
        let b = replay(initial(), &trace, parameters()).expect("valid trace");
        assert_eq!(a, b);
        assert_eq!(state_hash(a), state_hash(b));
        assert_eq!(a.tick, 600);
        assert_eq!(state_hash(a), 0x7abd_d2e0_de1d_0ed4);
    }

    #[test]
    fn rolling_resistance_holds_at_rest_and_never_reverses_motion() {
        let idle = step(initial(), DriveInput::default(), parameters()).unwrap().state;
        assert_eq!(idle.linear_velocity_mps, 0.0);
        assert_eq!(idle.x_m, 0.0);
        let slow = RoverState { linear_velocity_mps: 0.001, ..initial() };
        let stopped = step(slow, DriveInput::default(), parameters()).unwrap().state;
        assert_eq!(stopped.linear_velocity_mps, 0.0);
        let mut uphill = parameters();
        uphill.slope_deg = 10.0;
        let downhill = step(initial(), DriveInput::default(), uphill).unwrap().state;
        assert!(downhill.linear_velocity_mps < 0.0);
    }

    #[test]
    fn differential_steering_changes_heading_and_position() {
        let trace = vec![
            DriveInput {
                throttle: 20_000,
                steering: 8_000,
                tool_active: false
            };
            180
        ];
        let state = replay(initial(), &trace, parameters()).expect("valid trace");
        assert!(state.x_m > 0.0);
        assert!(state.z_m.abs() > 0.01);
        assert!(state.heading_rad.abs() > 0.01);
    }

    #[test]
    fn trace_limit_and_invalid_physics_are_rejected() {
        let trace = vec![DriveInput::default(); MAX_REPLAY_STEPS + 1];
        assert_eq!(
            replay(initial(), &trace, parameters()),
            Err(ReplayError::TraceTooLong)
        );
        let mut bad = parameters();
        bad.mass_kg = 0.0;
        assert_eq!(
            step(initial(), DriveInput::default(), bad),
            Err(ReplayError::InvalidParameters)
        );
    }
}
