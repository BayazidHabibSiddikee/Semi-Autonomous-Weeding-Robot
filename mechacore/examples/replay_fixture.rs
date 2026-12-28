use mechacore::{DriveInput, RoverParameters, RoverState, replay, state_hash};

fn main() {
    let parameters = RoverParameters {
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
    };
    let inputs: Vec<_> = (0..600)
        .map(|tick| DriveInput {
            throttle: 20_000,
            steering: if tick < 300 { 0 } else { 4_000 },
            tool_active: tick % 2 == 0,
        })
        .collect();
    let initial = RoverState {
        battery_wh: 120.0,
        ..RoverState::default()
    };
    let final_state = replay(initial, &inputs, parameters).expect("valid fixture");
    println!(
        "version={} tick={} hash={:016x}",
        mechacore::RUNTIME_VERSION,
        final_state.tick,
        state_hash(final_state)
    );
}
