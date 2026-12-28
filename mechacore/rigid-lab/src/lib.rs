//! Bounded, headless assembly experiments. Catalog geometry is an approximation.
use rapier3d::prelude::*;
use serde::{Deserialize, Serialize};
use std::collections::{HashSet, VecDeque};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Part {
    id: String,
    cell: [i32; 3],
    size_m: [f32; 3],
    mass_kg: f32,
    joint: String,
    motor_torque_nm: f32,
    #[serde(default = "default_axis")]
    axis: [f32; 3],
}

fn default_axis() -> [f32; 3] {
    [1.0, 0.0, 0.0]
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Experiment {
    parts: Vec<Part>,
    cell_size_m: f32,
    slope_deg: f32,
    friction: f32,
    impulse_ns: f32,
    motor_rad_s: f32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PoseSample {
    id: String,
    position: [f32; 3],
    rotation: [f32; 4],
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Frame {
    time_s: f32,
    parts: Vec<PoseSample>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultReport {
    engine: &'static str,
    step_seconds: f32,
    total_mass_kg: f32,
    joint_count: usize,
    max_anchor_error_m: f32,
    horizontal_com_displacement_m: f32,
    frames: Vec<Frame>,
}

fn validate(e: &Experiment) -> Result<(), String> {
    if e.parts.is_empty() || e.parts.len() > 64 {
        return Err("Use 1–64 parts.".into());
    }
    if !(0.05..=2.0).contains(&e.cell_size_m)
        || !(0.0..=30.0).contains(&e.slope_deg)
        || !(0.0..=2.0).contains(&e.friction)
        || !(0.0..=20.0).contains(&e.impulse_ns)
        || !(0.0..=10.0).contains(&e.motor_rad_s)
    {
        return Err("Invalid experiment settings.".into());
    }
    let mut ids = HashSet::new();
    let mut cells = HashSet::new();
    for p in &e.parts {
        if p.id.is_empty()
            || p.id.len() > 48
            || !ids.insert(&p.id)
            || !cells.insert(p.cell)
            || p.cell.iter().any(|v| !(-12..=12).contains(v))
            || p.size_m.iter().any(|v| !(0.01..=3.0).contains(v))
            || !(0.01..=500.0).contains(&p.mass_kg)
            || !(0.0..=1000.0).contains(&p.motor_torque_nm)
            || !["fixed", "hinge", "axle"].contains(&p.joint.as_str())
            || !p.axis.iter().all(|v| v.is_finite())
            || (p.axis.iter().map(|v| v * v).sum::<f32>() - 1.0).abs() > 0.001
        {
            return Err("Invalid or duplicate part.".into());
        }
    }
    Ok(())
}

fn adjacent(a: [i32; 3], b: [i32; 3]) -> bool {
    (0..3).map(|i| (a[i] - b[i]).abs()).sum::<i32>() == 1
}

pub fn simulate(e: &Experiment) -> Result<ResultReport, String> {
    validate(e)?;
    // Connect each part once to a face-adjacent parent, starting with the first part.
    let mut seen = vec![false; e.parts.len()];
    let mut queue = VecDeque::from([0]);
    let mut edges = Vec::new();
    seen[0] = true;
    while let Some(i) = queue.pop_front() {
        for j in 0..e.parts.len() {
            if !seen[j] && adjacent(e.parts[i].cell, e.parts[j].cell) {
                seen[j] = true;
                edges.push((i, j));
                queue.push_back(j);
            }
        }
    }
    if seen.iter().any(|v| !v) {
        return Err("Connect every part to the assembly by a face.".into());
    }

    let mut world = PhysicsWorld::new();
    let angle = e.slope_deg.to_radians();
    // Ground-local coordinates keep the plane horizontal and resolve gravity along the slope.
    world.gravity = Vector::new(0.0, -9.80665 * angle.cos(), 9.80665 * angle.sin());
    world.integration_parameters.dt = 1.0 / 60.0;
    world.insert(
        RigidBodyBuilder::fixed().translation(Vector::new(0.0, -0.1, 0.0)),
        ColliderBuilder::cuboid(50.0, 0.1, 50.0).friction(e.friction),
    );
    let bottom = e
        .parts
        .iter()
        .map(|p| p.cell[1] as f32 * e.cell_size_m - p.size_m[1] / 2.0)
        .fold(f32::INFINITY, f32::min);
    let offset_y = 0.3 - bottom;
    let mut positions = Vec::new();
    let mut handles = Vec::new();
    for p in &e.parts {
        let pos = Vector::new(
            p.cell[0] as f32 * e.cell_size_m,
            p.cell[1] as f32 * e.cell_size_m + offset_y,
            p.cell[2] as f32 * e.cell_size_m,
        );
        let (body, _) = world.insert(
            RigidBodyBuilder::dynamic()
                .translation(pos)
                .ccd_enabled(true),
            ColliderBuilder::cuboid(p.size_m[0] / 2.0, p.size_m[1] / 2.0, p.size_m[2] / 2.0)
                .mass(p.mass_kg)
                .friction(e.friction),
        );
        positions.push(pos);
        handles.push(body);
    }
    let mut anchors = Vec::new();
    for &(i, j) in &edges {
        let midpoint = (positions[i] + positions[j]) * 0.5;
        let a = midpoint - positions[i];
        let b = midpoint - positions[j];
        anchors.push((i, j, a, b));
        let kind = e.parts[j].joint.as_str();
        if kind == "axle" || kind == "hinge" {
            let axis = if kind == "axle" {
                let v = e.parts[j].axis;
                Vector::new(v[0], v[1], v[2])
            } else {
                Vector::Y
            };
            let mut joint = RevoluteJointBuilder::new(axis)
                .local_anchor1(a)
                .local_anchor2(b)
                .contacts_enabled(false);
            let torque = e.parts[j].motor_torque_nm.max(e.parts[i].motor_torque_nm);
            if kind == "axle" && torque > 0.0 {
                joint = joint
                    .motor_velocity(e.motor_rad_s, 1.0)
                    .motor_max_force(torque);
            }
            world.insert_impulse_joint(handles[i], handles[j], joint);
        } else {
            world.insert_impulse_joint(
                handles[i],
                handles[j],
                FixedJointBuilder::new()
                    .local_anchor1(a)
                    .local_anchor2(b)
                    .contacts_enabled(false),
            );
        }
    }
    let mut frames = Vec::new();
    let capture = |world: &PhysicsWorld, tick: usize| Frame {
        time_s: tick as f32 / 60.0,
        parts: handles
            .iter()
            .enumerate()
            .map(|(i, h)| {
                let body = &world.bodies[*h];
                let p = body.translation();
                let q = body.rotation();
                PoseSample {
                    id: e.parts[i].id.clone(),
                    position: [p.x, p.y, p.z],
                    rotation: [q.x, q.y, q.z, q.w],
                }
            })
            .collect(),
    };
    let center_of_mass = |world: &PhysicsWorld| {
        let mass: f32 = e.parts.iter().map(|p| p.mass_kg).sum();
        handles
            .iter()
            .enumerate()
            .fold(Vector::ZERO, |sum, (i, h)| {
                sum + world.bodies[*h].translation() * (e.parts[i].mass_kg / mass)
            })
    };
    let initial_com = center_of_mass(&world);
    let mut max_anchor_error_m: f32 = 0.0;
    frames.push(capture(&world, 0));
    for tick in 1..=180 {
        if tick == 60 {
            world.bodies[handles[0]].apply_impulse(Vector::new(0.0, 0.0, e.impulse_ns), true);
        }
        world.step();
        for &(i, j, a, b) in &anchors {
            let first = &world.bodies[handles[i]];
            let second = &world.bodies[handles[j]];
            let anchor_a = first.translation() + *first.rotation() * a;
            let anchor_b = second.translation() + *second.rotation() * b;
            max_anchor_error_m = max_anchor_error_m.max((anchor_a - anchor_b).length());
        }
        if tick % 6 == 0 {
            frames.push(capture(&world, tick));
        }
    }
    let displacement = center_of_mass(&world) - initial_com;
    let horizontal_com_displacement_m = (displacement.x.powi(2) + displacement.z.powi(2)).sqrt();
    Ok(ResultReport {
        max_anchor_error_m,
        horizontal_com_displacement_m,
        engine: "Rapier 0.36.1",
        step_seconds: 1.0 / 60.0,
        total_mass_kg: e.parts.iter().map(|p| p.mass_kg).sum(),
        joint_count: edges.len(),
        frames,
    })
}

// Owned buffers crossing the WASM boundary must be released with rigid_free.
#[unsafe(no_mangle)]
pub extern "C" fn rigid_alloc(len: usize) -> *mut u8 {
    if len == 0 || len > 65536 {
        return std::ptr::null_mut();
    }
    Box::into_raw(vec![0u8; len].into_boxed_slice()) as *mut u8
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn rigid_free(ptr: *mut u8, len: usize) {
    if !ptr.is_null() && len > 0 {
        unsafe {
            drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)));
        }
    }
}
#[unsafe(no_mangle)]
pub unsafe extern "C" fn rigid_run(ptr: *const u8, len: usize) -> u64 {
    let result = if ptr.is_null() || len == 0 || len > 65536 {
        Err("Invalid input buffer.".to_string())
    } else {
        let bytes = unsafe { std::slice::from_raw_parts(ptr, len) };
        serde_json::from_slice::<Experiment>(bytes)
            .map_err(|_| "Invalid experiment JSON.".to_string())
            .and_then(|e| simulate(&e))
    };
    let value = match result {
        Ok(report) => serde_json::to_vec(&report),
        Err(error) => serde_json::to_vec(&serde_json::json!({ "error": error })),
    }
    .unwrap_or_else(|_| b"{\"error\":\"Serialization failed.\"}".to_vec());
    let len = value.len();
    let ptr = Box::into_raw(value.into_boxed_slice()) as *mut u8;
    // WASM32 returns pointer in low 32 bits and byte length in high 32 bits.
    ((len as u64) << 32) | (ptr as usize as u64 & 0xffff_ffff)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fixture() -> Experiment {
        Experiment {
            parts: vec![
                Part {
                    id: "core".into(),
                    cell: [0, 0, 0],
                    size_m: [0.2, 0.2, 0.2],
                    mass_kg: 2.0,
                    joint: "fixed".into(),
                    motor_torque_nm: 0.0,
                    axis: default_axis(),
                },
                Part {
                    id: "arm".into(),
                    cell: [1, 0, 0],
                    size_m: [0.2, 0.2, 0.2],
                    mass_kg: 1.0,
                    joint: "hinge".into(),
                    motor_torque_nm: 0.0,
                    axis: default_axis(),
                },
            ],
            cell_size_m: 0.2,
            slope_deg: 0.0,
            friction: 0.7,
            impulse_ns: 0.0,
            motor_rad_s: 0.0,
        }
    }
    #[test]
    fn drops_and_contacts_ground() {
        let report = simulate(&fixture()).unwrap();
        assert_eq!(report.joint_count, 1);
        assert_eq!(report.total_mass_kg, 3.0);
        assert_eq!(report.frames.len(), 31);
        assert!(report.frames[10].parts[0].position[1] < report.frames[0].parts[0].position[1]);
        assert!(report.frames[30].parts.iter().all(|p| p.position[1] > 0.04));
    }
    #[test]
    fn impulse_changes_trajectory() {
        let normal = simulate(&fixture()).unwrap();
        let mut pushed = fixture();
        pushed.impulse_ns = 10.0;
        let pushed = simulate(&pushed).unwrap();
        assert!(
            pushed.frames[30].parts[0].position[2] > normal.frames[30].parts[0].position[2] + 0.1
        );
    }
    #[test]
    fn rejects_disconnected_duplicate_and_nonfinite_inputs() {
        let mut e = fixture();
        e.parts[1].cell = [3, 0, 0];
        assert!(simulate(&e).is_err());
        e.parts[1].cell = [0, 0, 0];
        assert!(simulate(&e).is_err());
        e.parts[1].cell = [1, 0, 0];
        e.friction = f32::NAN;
        assert!(simulate(&e).is_err());
    }
    #[test]
    fn motor_changes_relative_orientation() {
        let mut e = fixture();
        e.parts[1].joint = "axle".into();
        e.parts[1].motor_torque_nm = 2.0;
        let idle = simulate(&e).unwrap();
        e.motor_rad_s = 5.0;
        let powered = simulate(&e).unwrap();
        let a = idle.frames[2].parts[1].rotation;
        let b = powered.frames[2].parts[1].rotation;
        let dot: f32 = a.iter().zip(b.iter()).map(|(x, y)| x * y).sum();
        assert!(dot.abs() < 0.9999, "rotation dot {dot}");
        assert!(powered.max_anchor_error_m.is_finite());
        assert!(powered.horizontal_com_displacement_m.is_finite());
    }
    #[test]
    fn slope_changes_motion() {
        let mut e = fixture();
        e.slope_deg = 20.0;
        e.friction = 0.05;
        let report = simulate(&e).unwrap();
        assert!(report.frames[30].parts[0].position[2] > 1.0);
    }
}
