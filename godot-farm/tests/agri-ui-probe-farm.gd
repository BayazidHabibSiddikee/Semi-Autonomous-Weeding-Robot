extends "res://field.gd"

func _ready() -> void:
	# Own the empty nodes created by field.gd's member initializers.
	for node in [decor_root,decor_surface,decor_ghost,decor_ground,path_root,path_surface,
			yard_selection,expansion_root,industrial_root,shelter_root,homestead_barn,
			homestead_pond,homestead_mill,plots_root,plot_selection_root,rover_root,hud,
			target_marker,overview_markers,infrastructure,building_root,yard_apron_root,
			yard_apron_extension,yard_apron_rear,placement_root,feedback_root,farm_sounds]:
		if node is Node and node.get_parent() == null:
			add_child(node)
