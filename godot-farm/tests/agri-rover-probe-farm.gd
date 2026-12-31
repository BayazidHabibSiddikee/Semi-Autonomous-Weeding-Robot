extends "agri-product-probe-farm.gd"

func _fill_workshop() -> void:
	_clear(workshop_controls)
	_fill_rover_design_steps()
