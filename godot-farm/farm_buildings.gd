extends RefCounted
## Low polygon structures shared by the farm and the placement preview.
const Models := preload("res://farm_models.gd")

static func scaffold() -> Node3D:
	var root := Node3D.new()
	var concrete := Models.material(Color("#8e9183"),0.92)
	var wood := Models.surface(Models.material(Color.WHITE,0.88),"timber-albedo.png","wood-normal.png",0.55)
	var brace := Models.material(Color("#e2b45f"),0.8)
	Models.box(root,Vector3(1.85,0.13,1.65),Vector3(0,0.04,0),concrete)
	for x in [-0.80,0.80]:
		for z in [-0.70,0.70]:
			Models.box(root,Vector3(0.10,1.35,0.10),Vector3(x,0.70,z),wood)
		for y in [0.48,1.12]:
			Models.box(root,Vector3(0.08,0.08,1.45),Vector3(x,y,0),wood)
	for z in [-0.70,0.70]:
		Models.box(root,Vector3(1.65,0.08,0.08),Vector3(0,1.12,z),wood)
	for x in [-0.48,0,0.48]:
		Models.box(root,Vector3(0.34,0.16,1.12),Vector3(x,0.20,0),brace)
	return root

## Attach a compact, visible fitting to the building's local coordinates.
static func add_module(root: Node3D, module: String, slot: int = 0) -> void:
	if module.is_empty():
		return
	if slot > 0:
		var mount := Node3D.new()
		mount.rotation.y = PI
		root.add_child(mount)
		root = mount
	var steel := Models.material(Color("#829392"),0.5,0.65)
	var dark := Models.material(Color("#344849"),0.65,0.3)
	var paint := Models.material(Color("#ce9b45"),0.7,0.2)
	match module:
		"solar":
			Models.cylinder(root,0.055,0.65,Vector3(-0.66,0.42,0.58),steel)
			var panel := Models.box(root,Vector3(0.64,0.06,0.48),Vector3(-0.62,0.78,0.55),dark)
			panel.rotation.x = -0.35
			for i in range(3):
				Models.box(panel,Vector3(0.015,0.008,0.43),Vector3(-0.20+i*0.20,0.034,0),steel)
		"tank":
			Models.cylinder(root,0.23,0.55,Vector3(-0.65,0.39,0.55),steel)
			Models.cylinder(root,0.24,0.05,Vector3(-0.65,0.68,0.55),dark)
		"conveyor":
			Models.box(root,Vector3(0.58,0.12,0.72),Vector3(0,0.28,0.65),dark)
			for i in range(4):
				Models.box(root,Vector3(0.53,0.035,0.045),Vector3(0,0.36,0.37+i*0.18),steel)
		"sorter":
			Models.box(root,Vector3(0.46,0.45,0.42),Vector3(0,0.44,0.63),paint)
			Models.box(root,Vector3(0.30,0.10,0.05),Vector3(0,0.50,0.86),dark)
		"dryer":
			Models.cylinder(root,0.25,0.14,Vector3(0,0.53,0.64),dark).rotation.x = PI/2
			Models.cylinder(root,0.11,0.16,Vector3(0,0.53,0.65),steel).rotation.x = PI/2

static func create(kind: String, finish: String = "original") -> Node3D:
	var root := Node3D.new()
	var concrete := Models.material(Color("#8e9183"),0.92)
	var wood := Models.surface(Models.material(Color.WHITE,0.86),"timber-albedo.png","wood-normal.png",0.55)
	var trim := Models.material(Color("#60482e"),0.88)
	var steel := Models.material(Color("#89999a"),0.48,0.65)
	var roof := Models.material(Color("#a3452d"),0.66,0.18)
	var blue := Models.material(Color("#487e88"),0.52,0.4)
	var finishes := {"leaf":Color("#668353"),"ochre":Color("#bf913d"),"clay":Color("#a3452d"),"slate":Color("#566c78")}
	var accent := steel
	if finishes.has(finish):
		var color: Color = finishes[finish]
		roof = Models.material(color,0.66,0.18)
		blue = Models.material(color,0.52,0.4)
		accent = Models.material(color,0.55,0.45)
	Models.box(root,Vector3(1.85,0.13,1.65),Vector3(0,0.04,0),concrete)
	match kind:
		"irrigation":
			Models.box(root,Vector3(0.75,0.42,0.62),Vector3(-0.36,0.31,0.21),blue)
			Models.cylinder(root,0.36,1.25,Vector3(0.35,0.75,-0.20),blue)
			Models.cylinder(root,0.38,0.08,Vector3(0.35,1.37,-0.20),steel)
			for y in [0.42,1.05]:
				Models.cylinder(root,0.37,0.045,Vector3(0.35,y,-0.20),steel)
			Models.box(root,Vector3(0.16,0.16,0.65),Vector3(-0.17,0.28,-0.22),steel)
			Models.box(root,Vector3(0.22,0.07,0.22),Vector3(-0.38,0.56,0.21),roof)
		"harvest":
			Models.box(root,Vector3(1.55,0.12,1.4),Vector3(0,0.15,0),wood)
			Models.box(root,Vector3(1.55,0.94,0.12),Vector3(0,0.68,-0.64),wood)
			for side in [-1,1]:
				Models.box(root,Vector3(0.12,0.94,1.38),Vector3(side*0.73,0.68,0),wood)
				Models.box(root,Vector3(0.12,1.03,0.12),Vector3(side*0.73,0.70,0.64),trim)
				var panel := Models.box(root,Vector3(0.94,0.10,1.65),Vector3(side*0.39,1.25,0),roof)
				panel.rotation.z = -side*0.35
			Models.box(root,Vector3(0.05,0.72,0.04),Vector3(-0.58,0.57,0.70),trim)
		"silo":
			Models.cylinder(root,0.65,1.55,Vector3(0,0.87,0),steel)
			for y in [0.30,0.62,0.94,1.26,1.58]:
				Models.cylinder(root,0.665,0.045,Vector3(0,y,0),trim)
			var cap := CylinderMesh.new()
			cap.top_radius = 0.04
			cap.bottom_radius = 0.68
			cap.height = 0.40
			var mesh := MeshInstance3D.new()
			mesh.mesh = cap
			mesh.material_override = accent
			mesh.position.y = 1.83
			root.add_child(mesh)
			Models.box(root,Vector3(0.25,0.35,0.16),Vector3(0,0.35,0.63),trim)
		"workshop":
			# Open sided packing shed with a mixing drum and a loading table.
			for x in [-0.78,0.78]:
				for z in [-0.66,0.66]:
					Models.box(root,Vector3(0.09,1.32,0.09),Vector3(x,0.72,z),trim)
			var roof_panel := Models.box(root,Vector3(1.95,0.12,1.82),Vector3(0,1.43,0),roof)
			roof_panel.rotation.z = 0.10
			Models.cylinder(root,0.33,0.79,Vector3(-0.37,0.48,-0.15),blue)
			Models.cylinder(root,0.35,0.06,Vector3(-0.37,0.89,-0.15),steel)
			Models.cylinder(root,0.13,0.10,Vector3(-0.37,0.97,-0.15),accent)
			Models.box(root,Vector3(0.70,0.12,1.20),Vector3(0.42,0.50,0),wood)
			for z in [-0.43,0.43]:
				Models.box(root,Vector3(0.09,0.40,0.09),Vector3(0.42,0.27,z),steel)
			Models.box(root,Vector3(0.38,0.25,0.43),Vector3(0.42,0.68,0.21),accent)

	return root
