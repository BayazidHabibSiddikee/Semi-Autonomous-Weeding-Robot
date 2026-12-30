extends Node3D

const YardPaths := preload("res://yard_paths.gd")
const YardDecor := preload("res://yard_decor.gd")
const BlendJarArt := preload("res://blend_jar_art.gd")
var decor_root := Node3D.new()
var decor_surface := MeshInstance3D.new()
var decor_ghost := MeshInstance3D.new()
var decor_ground := MeshInstance3D.new()
var decor_good: StandardMaterial3D
var decor_bad: StandardMaterial3D
var decor_active := false
var decor_mode := "planter"
var decor_source := -1
var decor_point: Variant = null
var decor_rotation := 0
var decor_pointer := -2
var decor_pan_last := Vector2.INF
var decor_panel: PanelContainer
var decor_status: Label
var decor_action: Button
var decor_turn: Button
var decor_choices: Dictionary = {}
var decor_ghost_kind := ""
var decor_styled_mode := ""
var decor_old_focus := Vector3.ZERO
var decor_old_zoom := 1.0
var path_root := Node3D.new()
var path_surface := MeshInstance3D.new()
var path_panel: PanelContainer
var path_status: Label
var path_apply: Button
var path_styles: Array[Button] = []
var path_draft: Dictionary = {}
var path_active := false
var path_style := YardPaths.BRICK
var path_pointer := -2
var path_last := Vector2i(-1,-1)
var path_pan_last := Vector2.INF
var path_old_focus := Vector3.ZERO
var path_old_zoom := 1.0
## Playable local farm career. Scene geometry is rebuilt only when state changes.

const Models := preload("res://farm_models.gd")
const RoverParts := preload("res://rover_parts.gd")
const Career := preload("res://farm_state.gd")
const Buildings := preload("res://farm_buildings.gd")
const Sensors := preload("res://farm_sensors.gd")
const SensorView := preload("res://sensor_view.gd")
const DriveStick := preload("res://drive_stick.gd")
const FarmSoundCues := preload("res://farm_sound_cues.gd")
const YardLayoutMap := preload("res://yard_layout_map.gd")
const HUD_COIN := preload("res://assets/ui-coin.svg")
const HUD_BUILD := preload("res://assets/ui-build.svg")
const HUD_CREATE := preload("res://assets/ui-create.svg")
const HUD_SUN := preload("res://assets/ui-sun.svg")
const HUD_RAIN := preload("res://assets/ui-rain.svg")
const TASK_WATER := preload("res://assets/task-water.svg")
const TASK_HARVEST := preload("res://assets/task-harvest.svg")
const TASK_PRODUCT := preload("res://assets/task-product.svg")
const TASK_SILO := preload("res://assets/task-silo.svg")
const BUILD_BADGE_OFFSET := Vector3(0.96,0.78,0.84)
const BUILD_BADGES := {"irrigation":TASK_WATER,"harvest":TASK_HARVEST,"workshop":TASK_PRODUCT,"silo":TASK_SILO,"nursery":preload("res://assets/fitting-seed_press.svg")}
const TASK_BADGE_OFFSET := Vector3(1.02,0.88,0.88)
const PRODUCT_BADGE_HEIGHT := 2.18
const FITTING_ICONS := {
	"solar":preload("res://assets/fitting-solar.svg"), "tank":preload("res://assets/fitting-tank.svg"),
	"conveyor":preload("res://assets/fitting-conveyor.svg"), "sorter":preload("res://assets/fitting-sorter.svg"),
	"dryer":preload("res://assets/fitting-dryer.svg"), "mixer":preload("res://assets/fitting-mixer.svg"),
	"packer":preload("res://assets/fitting-packer.svg"), "seed_press":preload("res://assets/fitting-seed_press.svg")
}
const BUILD_POS := [Vector3(-4.5,0,-6.25),Vector3(-1.5,0,-6.25),Vector3(1.5,0,-6.25),Vector3(4.5,0,-6.25),
	Vector3(-4.5,0,-9.35),Vector3(-1.5,0,-9.35),Vector3(1.5,0,-9.35),Vector3(4.5,0,-9.35)]
const BUILD_PART_BENEFITS := {
	"solar":"Less upkeep","tank":"+1 crate","conveyor":"+1 crate",
	"sorter":"+3% sales","dryer":"+3% sales","mixer":"Faster batches","packer":"Cheaper jars","seed_press":"Cheaper seeds"
}
const BUILD_PAINT_SWATCHES := {"original":"#a3452d","leaf":"#668353","ochre":"#bf913d","clay":"#a85e40","slate":"#566c78"}
const PLOT_POS := [Vector3(-3,0,-2.7), Vector3(0,0,-2.7), Vector3(3,0,-2.7),
	Vector3(-3,0,0.5), Vector3(0,0,0.5), Vector3(3,0,0.5),
	Vector3(-3,0,7.4), Vector3(0,0,7.4), Vector3(3,0,7.4),
	Vector3(-3,0,12.5), Vector3(0,0,12.5), Vector3(3,0,12.5)]
var career := Career.new()
var selected := 0
var rover_target_id := 0
var rover_target_kind := -1
var rover_target_plot := -1
var field_command_pointer := -3
var field_command_id := 0
var field_command_start := Vector2.ZERO
var field_command_dragging := false
var field_command_kinds: Array[bool] = []
var field_command_ghost: PanelContainer
var field_command_label: Label
var field_command_marker: Node3D
var field_command_suppress_until := 0
var selected_yard_slot := -1
var selected_yard_position: Variant = null
var yard_suggested_kind := ""
var yard_palette_expanded := false
var yard_chosen_kind := ""
var tray_build_choice := ""
var tray_compact := false
var tray_drafts: Dictionary = {}
var tray_fold_button: Button
var tray_library_button: Button
var tray_design_index := 0
var build_tray: Control
var build_tray_panel: PanelContainer
var tray_previous_bottom_visible := true
var tray_preview_model: Node3D
var tray_can_place := false
var tray_camera_touches: Dictionary = {}
var tray_camera_start := Vector2.ZERO
var tray_camera_moved := false
var tray_camera_mouse := false
var tray_camera_touch_until := 0
var tray_preview_marker: Node3D
var tray_preview_route: MeshInstance3D
var tray_preview_dragging := false
var tray_drag_offset := Vector2.ZERO
var tray_drag_point := Vector2.ZERO
var tray_drag_valid := false
var region_picker_open := false
var region_preview := "Bangladesh"
var panel_close_button: Button
var palette_drag_kind := ""
var palette_drag_pointer := -1
var palette_drag_start := Vector2.ZERO
var palette_drag_active := false
var palette_select_content: Container
var palette_touch_suppress_until := 0
var selected_building_slot := -1
var yard_selection := Node3D.new()
var soil_moisture := 0.35
var soil_response: Array = []
var farm_environment: Environment
var sun_light: DirectionalLight3D
var rain_scene: MultiMeshInstance3D
var rain_offsets: Array[Vector3] = []
var rain_clock := 0.0
var rain_tick := 0.0
var displayed_weather := -1
var crop_motion_profiles: Array = []
var crop_motion_entries: Array[Dictionary] = []
var crop_motion_clock := 0.0
var crop_motion_tick := 0.0
var soil_material: StandardMaterial3D
var meadow_material: ShaderMaterial
var yard_gravel_material: ShaderMaterial
var meadow_tuft: ArrayMesh
var vegetation_palette: Dictionary = {}
var pond_material: ShaderMaterial
var water_profiles: Array = []
var contact_shadow_mesh := PlaneMesh.new()
var row_material: StandardMaterial3D
var plot_surface_cache: Dictionary = {}
var bed_meshes: Array[ArrayMesh] = []
var bank_meshes: Array[ArrayMesh] = []
var soil_aggregate: SphereMesh
var mulch_detail: ArrayMesh
var pale_aggregate: SphereMesh
var track_material: StandardMaterial3D
var farm_track_surface: ShaderMaterial
var footpath_surface: ShaderMaterial
var camera: Camera3D
var expansion_root := Node3D.new()
var industrial_root := Node3D.new()
var shelter_root := Node3D.new()
var homestead_barn := Node3D.new()
var homestead_pond := Node3D.new()
var homestead_mill := Node3D.new()
var plots_root := Node3D.new()
var plot_selection_root := Node3D.new()
var plot_geometry_key := ""
var plot_selection_key := ""
var rover_root := Node3D.new()
var rover_preview_key := ""
var crop_small: ArrayMesh
var crop_ripe: ArrayMesh
var seedling_meshes: Array[ArrayMesh] = []
var seedling_preview_meshes: Array[ArrayMesh] = []
var wet_furrow: ArrayMesh
var crop_small_meshes: Array[ArrayMesh] = []
var crop_ripe_meshes: Array[ArrayMesh] = []
var crop_maturing_meshes: Array[ArrayMesh] = []
var hud := CanvasLayer.new()
var plot_quick_button: Button
var harvest_guide_label: Sprite3D
var guide_badge_texture: ImageTexture
var plot_quick_requested := false
var plot_quick_batch := false
var manual_plot_selection := false
var plot_hold_index := -1
var task_swipe_pointer := -3
var task_swipe_start := Vector2.ZERO
var task_swipe_last := Vector2.ZERO
var task_swipe_state := ""
var task_swipe_indices: Array[int] = []
var task_swipe_moved := false
var task_swipe_root: Node3D
var task_swipe_hint: PanelContainer
var task_swipe_hint_label: Label
var blend_drop_jar: Control
var blend_drag_button: Button
var blend_drag_source: Control
var blend_drag_pointer := -3
var blend_drag_start := Vector2.ZERO
var blend_drag_ghost: Label
var plot_hold_pointer := -1
var plot_hold_started := 0
var plot_caption_dirty := true
var plot_caption_value := ""
var plot_base_mesh: BoxMesh
var field_timber: BoxMesh
var field_fastener: BoxMesh
var plot_group_mode := false
var plot_group: Array[int] = []
var group_paint_touch := -1
var group_paint_mouse := false
var group_paint_add := true
var group_paint_last := Vector2.ZERO
var heading: Button
var wallet_button: Button
var level_progress: ProgressBar
var day_progress: ColorRect
var day_progress_fill: ColorRect
var top_panel: PanelContainer
var focus_return: Control
var instruction: Label
var hud_subject_icon: TextureRect
var message: Label
var action: Button
var workshop: Button
var overlay: PanelContainer
var overlay_body: VBoxContainer
var drive_button: Button
var practice_button: Button
var program_button: Button
var office_button: Button
var forecast_button: Button
var shade: ColorRect
var detected := false
var sensor_report := ""
var target_marker := Node3D.new()
var camera_returning := false
var wind_rotor: Node3D
var wheel_instances: Array[MeshInstance3D] = []
var more_button: Button
var market_button: Button
var land_expand_button: Button
var next_plot_button: Button
var seeds_button: Button
var building_manage_button: Button
var yard_palette: HBoxContainer
var yard_designs_button: Button
var yard_favorite_button: Button
var building_tools_row: HFlowContainer
var building_fittings_button: Button
var building_tools_open := false
var building_extra_open := false
var building_extra_button: Button
var building_extra_actions: Array[Button] = []
var building_copy_button: Button
var building_save_design_button: Button
var building_copy_quick: Button
var workshop_create_quick: Button
var building_move_button: Button
var building_rotate_button: Button
var layout_editing := false
var layout_history: Array = []
var yard_layout_draft: Dictionary = {}
var yard_layout_ghosts: Array[Node3D] = []
var yard_layout_selection: Array = []
var yard_layout_title := ""
var yard_layout_notice := ""
var yard_layout_delete := -1
var yard_layout_list_open := false
var yard_share_open := false
var yard_share_text := ""
var yard_share_name := ""
var yard_share_candidate: Dictionary = {}
const LAYOUT_HISTORY_LIMIT := 16
var yard_palette_buttons: Dictionary = {}
var building_upgrade_button: Button
var building_primary_upgrade := false
var building_design_button: Button
var controller_device := -1
var lesson_button: Button
var harvest_progress: HBoxContainer
var single_plot_button: Button
var tend_shortcut := false
var farm_home_action := ""
const LESSON_TITLES := ["Plant your first crop","Water the crop","Advance the day","Harvest the crop","Sell your crates","Expand your farm","Build a workshop","Make a product","Sell your product"]
const LESSON_HELP := [
	"Tap Plant Tomato to prepare your first plot.",
	"Tap the water marker or Water plot. Drag across water markers to water several plots.",
	"Advance the day to grow watered crops. Upkeep is paid when the day advances.",
	"Tap a harvest marker to store crates. Drag across harvest markers to collect several plots.",
	"Sell stored crates for coins after tax and expenses.",
	"Select the next plot and expand when you have enough coins.",
	"Place a produce workshop in the yard. Construction finishes over time.",
	"Open the workshop and choose crops to make your own product.",
	"Collect and sell your finished product for coins."
]
const LESSON_NUDGES := [
	"Tap the highlighted bed or Plant below.",
	"Tap the crop to water it, or wait for rain.",
	"Advance the day to grow the crop.",
	"Harvest the ripe crop to collect crates.",
	"Sell your crates to earn coins.",
	"Expand the next plot with your earnings.",
	"Build a produce workshop in your yard.",
	"Make a product from your harvested crops.",
	"Collect and sell your finished product."
]
var pending_hint := ""
var pending_hint_text := ""
var pending_hint_destination: Dictionary = {}
var hint_id := 0
var hint_wait := 0.0
var hint_poll := 0.0
var web_command_poll := 0.0
var portrait := false
var farm_camera_size := 15.5
const HOME_ZOOM := 0.75
const FARM_HOME := Vector3(-2.0,0,-4.0)
const START_HOME := Vector3(-2.5,0,-2.0)
const START_ZOOM := 0.58
var farm_zoom := START_ZOOM
var farm_focus := START_HOME
var overview_active := false
var overview_markers := Node3D.new()
var overview_zoom_value := 1.0
var overview_focus := Vector3.ZERO
var previous_view_zoom := START_ZOOM
var previous_view_focus := START_HOME
var camera_look := Vector3.ZERO
var reset_view_button: Button
var pointer_down := false
var pointer_start := Vector2.ZERO
var pointer_last := Vector2.ZERO
var pointer_moved := false
var pointer_build_slot := -1
var yard_drag_mouse := false
var yard_drag_touch := -1
var yard_drag_offset := Vector2.ZERO
var yard_drag_origin := Vector2.ZERO
var dragging_building := false
var dragging_preview := false
var preview_drag_offset := Vector3.ZERO
var preview_drag_recorded := false
var preview_touch := -1
var touch_points: Dictionary = {}
var building_touch := -1
var touch_build_slot := -1
var touch_build_start := Vector2.ZERO
var touch_build_pressed_at := 0
var touch_move_armed := false
var touch_start := Vector2.ZERO
var touch_moved := false
var touch_primary := -1
var pinch_active := false
var bottom_panel: PanelContainer
var button_row: HBoxContainer
var action_column: VBoxContainer
var hud_details_button: Button
var hud_details_open := false
var plot_tools_button: Button
var hud_notice_until := 0
var hud_notice_text := ""
var hud_fit_tick := 1.0
var infrastructure := Node3D.new()
var infrastructure_key := ""
var rover_body: RigidBody3D
var run_elapsed := 0.0
var run_start := Vector3.ZERO
var driving := false
var manual_driving := false
var manual_ui: Control
var manual_ground: StaticBody3D
var manual_stick: Control
var manual_status: Label
var manual_yaw := 0.0
const ROVER_PARK := Vector3(-6.3,0.31,4.1)
const FLEET_SPACING := 1.4
var work_park := ROVER_PARK
var work_design_id := 0
var work_speed := 4.0
var drive_profile: Dictionary = {}
var farm_working := false
var work_rover: Node3D
var work_effect: Node3D
var work_drops: Array[MeshInstance3D] = []
var work_wheels: Array[MeshInstance3D] = []
var work_path: Array[Vector3] = []
var work_waypoint := 0
var work_phase := 0
var work_elapsed := 0.0
var work_index := 0
var work_kind := 0
var work_done := false
var work_note := ""
var work_targets: Array[int] = []
var work_cursor := 0
var work_count := 0
var field_blocks: Array = []
var field_pc := 0
var field_step_time := 0.0
var field_scanned := false
var field_scan_reading := ""
var work_skipped := 0
var work_skip_reason := ""
var part_category := "frame"
var part_choice := 0
var removing := false
var workshop_controls: VBoxContainer
var workshop_preview_column: VBoxContainer
var studio_intro: VBoxContainer
var preview_picture: TextureRect
var preview_pointer_down := false
var preview_dragged := false
var preview_scrolling := false
var preview_pointer_start := Vector2.ZERO
var preview_pointer_last := Vector2.ZERO
var preview_move_candidate := -1
var preview_part_dragging := false
var socket_navigation := false
var socket_navigation_button: Button
var socket_stick_latched := false
var preview_caption: Label
var preview_controls: HBoxContainer
var design_library: VBoxContainer
var preview_view: SubViewport
var preview_pivot: Node3D
var preview_camera: Camera3D
var preview_angle := 0.35
var guided := true
var quick_builder := true
# Session history for assembly edits; each entry records its own coin change.
var rover_undo: Array = []
var rover_redo: Array = []
var rover_history_row: HBoxContainer
var rover_undo_button: Button
var rover_redo_button: Button
const ROVER_HISTORY_LIMIT := 20
var quick_tool_choice := 0
var quick_tool_edit := false
var quick_kit_options := false
var quick_kit_category := "frame"
var quick_kit_picker := ""
var kit_parts_anchor: Control
var quick_kit_tools := false
var quick_kit_extra_tools: Array[int] = []
var quick_part_choices := {"frame":0,"drive":0,"sensor":0}
var axle_options_open := false
var axle_frame_choice := -1
var axle_wheel_choice := -1
var quick_customizing := false
var quick_swap_mode := false
var quick_duplicate_mode := false
var swap_preview_index := -1
var swap_preview_choice := -1
var quick_extra_tools := false
var quick_remove_mode := false
var quick_move_mode := false
var quick_move_target := false
var quick_move_index := 0
var quick_remove_index := 0
var quick_notice := ""
var quick_rover_picker := false
var rover_compare_open := false
var rover_compare_id := 0
var rover_compare_show_candidate := true
var rover_picker_scroll := 0
var blueprint_panel := false
var blueprint_text := ""
var blueprint_candidate: Dictionary = {}
var blueprint_notice := ""
var quick_hub := true
var quick_contracts := false
var blend_notice := ""
var blend_footer: VBoxContainer
var blend_pinned_preview: VBoxContainer
var blend_name_custom := false
var blend_library_open := false
var blend_share_open := false
var blend_share_text := ""
var blend_share_candidate: Dictionary = {}
var blend_grow_plan: Dictionary = {}
var blend_batches_open := false
var blend_draft_name := "Farm blend"
var blend_draft_mix: Array = [1,1,0]
var blend_draft_pack := "standard"
var blend_draft_process := "fresh"
var blend_run_count := 1
var blend_options_open := false
var blend_customize_open := false
var blend_quick_finish_open := false
var blend_finish_anchor: Control
var blend_mix_open := false
var blend_design_open := false
var blend_process_custom := false
var blend_choices_open := false
var blend_run_options_open := false
var blend_draft_label := "forest"
var market_keep_mix: Array = []
var market_from_blend := false
var market_from_studio := false
var market_upgrade_slot := -1
var quick_sale := false
var studio_landing := false
var studio_more := false
var build_quick_row: HBoxContainer
var build_quick_choices: Array[Dictionary] = []
var build_quick_buttons: Array[Button] = []
var build_quick_hint: Label
var tray_mobile_content: Container
var tray_fittings: Array[String] = []
var tray_paint := "original"
var tray_build_name := ""
var tray_rotation := 0
var tray_preview_position: Variant = null
var tray_recovery_plan: Dictionary = {}
var tray_position_note := ""
var tray_look_open := false
var tray_design_open := false
var tray_last_project_slot := -1
var tray_projects_button: Button
var rover_from_studio := false
var blend_from_studio := false
var quick_contract_id := "water_basic"
var buyer_design_picker := false
var sale_preview_index := -1
var sale_quantity := 1
var drive_for_contract := false
var quick_options := false
var machine_panel := ""
var quick_edit_options := false
var guided_stats_open := false
var guided_slots: Array[Vector2i] = []
var guided_index := 0
var guided_category := ""
var guided_position_options := false
var socket_tap_place := true
var rover_drag_pointer := -1
var rover_drag_start := Vector2.ZERO
var rover_drag_category := ""
var rover_drag_choice := 0
var rover_drag_texture: Texture2D
var rover_drag_ghost: TextureRect
var rover_drag_active := false
var rover_touch_suppress_until := 0
var guide_status: VBoxContainer
var program_editing := false
var program_advanced := false
var behavior_details_open := false
var program_draft: Array = []
var program_draft_controller := "steady"
var program_from_quick := false
var run_pc := 0
var run_step_elapsed := 0.0
var step_start_x := 0.0
var workshop_feedback: Label
var workshop_columns: GridContainer
var panel_is_workshop := false
var building_root := Node3D.new()
var yard_apron_root := Node3D.new()
var yard_apron_extension := Node3D.new()
var yard_apron_rear := Node3D.new()
var yard_markers_root: Node3D
var placement_root := Node3D.new()
var placement_grid: Node3D
var placement_marker: Node3D
var placement_route: MeshInstance3D
var placement_model: Node3D
var placement_model_key := ""
var custom_slot := -1
var plan_edit_index := -1
var plan_edit_target := -1
var plan_edit_position: Variant = null
var plan_return_to_tray := false
var plan_draft: Dictionary = {}
var plan_advanced := false
var plan_presets_open := false
var plan_type_open := false
var plan_preview_view: SubViewport
var plan_preview_root: Node3D
var plan_world_preview: Node3D
var plan_old_focus: Vector3
var plan_old_zoom := 1.0
var plan_old_hud: Array[bool] = []
var plan_edit_controls: VBoxContainer
var plan_edit_status: Label
var plan_place_button: Button
var kit_build_button: Button
var guided_attach_button: Button
var hand_build_button: Button
var buyer_action_button: Button
var show_rover_balance := false
var balance_good := Models.material(Color("#a4d66c"),0.75)
var proposed_part_material: StandardMaterial3D
var balance_bad := Models.material(Color("#e86b46"),0.75)
var balance_center := Models.material(Color("#ffd36a"),0.65)
var custom_modules: Array = []
var custom_paint := "original"
var custom_parts_open := false
var custom_paint_open := false
var custom_preview: Node3D
var custom_footer: HBoxContainer
var custom_old_focus := Vector3.ZERO
var custom_old_zoom := 1.0
var yard_brackets := BoxMesh.new()
var yard_surface := PlaneMesh.new()
var yard_marks: Array[Mesh] = []
var yard_mark_materials: Dictionary = {}
var feedback_root := Node3D.new()
var farm_sounds := FarmSoundCues.new()
var feedback_particle := SphereMesh.new()
const FEEDBACK_COLORS := {
	"plant":Color("#9cd765"),"water":Color("#69c9f0"),"ready":Color("#efc65e"),
	"harvest":Color("#f1b74b"),"expand":Color("#a5dd82"),"sale":Color("#f4d46a"),
	"build":Color("#edc45e")
}
var building_key := ""
var construction_stage_key := ""
var construction_cranes: Dictionary = {}
var construction_arms: Dictionary = {}
var building_models: Dictionary = {}
var world_delivery_actions: Dictionary = {}
var upgrade_preview_slot := -1
var upgrade_preview_model: Node3D
var production_rotors: Array[Node3D] = []
var fitting_rotors: Array[Dictionary] = []
var running_fitting_slots: Dictionary = {}
var placement_fitting_rotors: Array[Node] = []
var tray_fitting_rotors: Array[Node] = []
var build_button: Button
var build_ui: PanelContainer
var build_kind := ""
var build_slot := 0
var build_position := Vector2.ZERO
var yard_grid_meshes: Dictionary = {}
var build_rotation := 0
var placement_aligned := false
var build_position_history: Array[Dictionary] = []
var placement_fitting_history: Array[Array] = []
var placement_fitting_undo: Button
var build_undo: Button
var build_link_button: Button
var build_paint := "original"
var build_name := ""
var build_moving := false
var build_source_slot := -1
var project_poll := 0.0
var live_clock_save := 0.0
var live_focused := true
var rover_sale_status: Label
var rover_sale_collect: Button
var blend_panel_open := false
var blend_workshop_slot := -1
var blend_ready_count := 0
var farm_ready_blends := 0
var blend_job_labels: Array[Label] = []
var catalog_open := false
var catalog_hub := false
var catalog_hub_catalog := false
var build_choice_kind := ""
var build_choice_index := 0
var build_choice_selected := ""
var build_fittings_open := false
var project_tags: Dictionary = {}
var project_bars: Dictionary = {}
var project_bar_track: QuadMesh
var project_bar_fill: QuadMesh
var project_bar_track_mat: StandardMaterial3D
var project_bar_fill_mat: StandardMaterial3D
var catalog_project_tags: Dictionary = {}
var catalog_rush_buttons: Dictionary = {}
var project_notice: PanelContainer
var project_notice_label: Label
var project_notice_action: Button
var project_notice_dismiss: Button
var project_tracker_slot := -1
var project_tracker_second := -1
var project_notice_slots: Array[int] = []
var project_notice_time := 0.0
var project_detail_slot := -1
var project_detail_label: Label
var project_detail_bar: ProgressBar
var project_detail_rush: Button
var project_cancel_confirm := false
var level_notice: PanelContainer
var level_notice_label: Button
var level_notice_picture: TextureRect
var level_notice_ranks: Array[int] = []
var level_notice_time := 0.0
var level_notice_action: Button
var catalog_focus := -1
var catalog_tools_open := false
var catalog_target := -1
var catalog_manage := false
var catalog_show_locked := false
var catalog_from_world := false
var catalog_position: Variant = null
var build_confirm: Button
var build_repeat_button: Button
var build_cancel_button: Button
var build_rotate_button: Button
var build_title_row: HBoxContainer
var build_confirm_row: HBoxContainer
var build_tools_row: HFlowContainer
var build_tools_toggle: Button
var build_notice: Label
var build_hint: Label
var build_parts: Array = []
var build_part_buttons: Array[Button] = []
var placement_recipes: Array[Dictionary] = []
var placement_recipe_buttons: Array[Button] = []
var build_part_tip := ""
var placement_custom := false
var placement_pad_edit := false
var placement_details: VBoxContainer
var placement_drawer: PanelContainer
var placement_drawer_title: Label
var placement_summary: Label
var placement_sections: Array[VBoxContainer] = []
var placement_tabs: Array[Button] = []
var placement_section := 0
var placement_mount := 0
var placement_mount_editing := false
var placement_mount_row: Control
var placement_preset_row: Control
var placement_preset_toggle: Button
var placement_arrange_toggle: Button
var placement_parts_open := false
var placement_parts_grid: GridContainer
var placement_mount_root: Control
var placement_mount_buttons: Array[Button] = []
var placement_mount_caption: Label
var placement_mount_help: Label
var placement_mount_left: Button
var placement_mount_right: Button
var placement_swap_button: Button
var placement_tints: Dictionary = {}
var placement_toggle: Button
var compact_rendering := false

func _ready() -> void:
	# Keep the HUD at native resolution while reducing the 3D workload on touch devices.
	compact_rendering = OS.has_feature("mobile")
	if OS.has_feature("web"):
		compact_rendering = compact_rendering or bool(JavaScriptBridge.eval("window.matchMedia('(pointer: coarse)').matches", true))
	if compact_rendering:
		get_viewport().msaa_3d = Viewport.MSAA_DISABLED
		get_viewport().scaling_3d_scale = 0.8
		Engine.max_fps = 30
	var vegetation: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://vegetation_material.json"))
	vegetation_palette = vegetation if vegetation is Dictionary else {}
	meadow_tuft = Models.tuft_mesh(vegetation_palette)
	var motion: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://crop_motion.json"))
	if motion is Array and motion.size() == 3:
		crop_motion_profiles = motion
	var response: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://soil_response.json"))
	if response is Array and response.size() == 101:
		soil_response = response
	career.load_game()
	add_child(farm_sounds)
	farm_sounds.set_enabled(career.sound_enabled)
	farm_zoom = _home_zoom()
	farm_focus = _home_focus()
	_focus_next_task()
	if OS.has_feature("web"):
		JavaScriptBridge.eval("""window.__agriHintResult = 0;
			window.addEventListener('message', function(e) {
				if (e.origin !== location.origin || e.source !== parent || !e.data) return;
				if (e.data.type === 'agrifarma-3d-open-workshop') {
					window.__agriFarmCommand = 'studio';
				}
				if (e.data.type === 'agrifarma-3d-open-panel' &&
				    ['build','market','goals','studio','controls'].includes(e.data.panel)) {
					window.__agriFarmCommand = e.data.panel;
				}
				if (e.data.type === 'agrifarma-3d-hint-result') {
					window.__agriHintResult = e.data.earned ? e.data.id : -e.data.id;
				}
			});""",true)
	_create_environment()
	add_child(overview_markers)
	overview_markers.hide()
	_create_land()
	for variant in range(3):
		bed_meshes.append(Models.planting_beds(variant))
		bank_meshes.append(Models.field_bank(variant))
	soil_aggregate = _aggregate_mesh(Color("#71513a"))
	mulch_detail = Models.mulch_mesh()
	pale_aggregate = _aggregate_mesh(Color("#a18a69"))
	crop_small = Models.crop_mesh(false)
	crop_ripe = Models.crop_mesh(true)
	seedling_meshes = [Models.seedling_mesh(),Models.bean_seedling_mesh(),Models.rice_seedling_mesh()]
	for seedling in seedling_meshes:
		var preview := seedling.duplicate() as ArrayMesh
		for surface in range(preview.get_surface_count()):
			var original := preview.surface_get_material(surface) as StandardMaterial3D
			if original:
				var tint := original.duplicate() as StandardMaterial3D
				tint.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
				tint.albedo_color.a = 0.58
				preview.surface_set_material(surface,tint)
		seedling_preview_meshes.append(preview)
	wet_furrow = _make_wet_furrow()
	crop_small_meshes = [crop_small,Models.bean_mesh(false),Models.rice_mesh(false)]
	crop_ripe_meshes = [crop_ripe,Models.bean_mesh(true),Models.rice_mesh(true)]
	for crop in range(crop_ripe_meshes.size()):
		# Share the ripe geometry with a green fruit or grain finish while it
		# matures. Each plot still uses one MultiMesh for all its plants.
		var immature := crop_ripe_meshes[crop].duplicate() as ArrayMesh
		var pigments := ["#789442","#759741","#899747"]
		immature.surface_set_material(immature.get_surface_count()-1,Models.material(Color(pigments[crop]),0.82))
		if crop == 2:
			immature.surface_set_material(0,crop_small_meshes[crop].surface_get_material(0))
		crop_maturing_meshes.append(immature)
	add_child(plots_root)
	add_child(plot_selection_root)
	add_child(rover_root)
	add_child(infrastructure)
	add_child(building_root)
	add_child(path_root)
	path_root.add_child(path_surface)
	path_surface.material_override = YardPaths.material()
	path_surface.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_draw_yard_paths(career.yard_paths)
	add_child(decor_root)
	decor_root.add_child(decor_surface)
	decor_root.add_child(decor_ghost)
	decor_root.add_child(decor_ground)
	var decor_material := YardDecor.material()
	decor_good = Models.material(Color("#b2cd70"),0.9)
	decor_bad = Models.material(Color("#d36c4e"),0.9)
	decor_surface.material_override = decor_material
	decor_ghost.material_override = decor_material
	decor_ground.mesh = BoxMesh.new()
	decor_ghost.hide()
	decor_ground.hide()
	_draw_yard_decor()
	add_child(placement_root)
	add_child(yard_selection)
	feedback_particle.radius = 0.045
	feedback_particle.height = 0.09
	feedback_particle.radial_segments = 6
	feedback_particle.rings = 3
	add_child(feedback_root)
	_create_hud()
	if not career.completed_on_load.is_empty():
		_queue_project_notice(career.completed_on_load)
	get_window().size_changed.connect(_apply_layout)
	_apply_layout()
	_select_plot(selected)
	_refresh()
	if OS.has_feature("web"):
		_notify_web_ready()

func _notify_web_ready() -> void:
	await RenderingServer.frame_post_draw
	JavaScriptBridge.eval("window.__agriFarmReady = true; if (parent !== window) parent.postMessage({type:'agrifarma-3d-ready'}, location.origin);",true)

func _create_environment() -> void:
	var world := WorldEnvironment.new()
	var environment := Environment.new()
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color("#c1dce6")
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color("#dbe8ee")
	environment.ambient_light_energy = 0.52
	environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	world.environment = environment
	farm_environment = environment
	add_child(world)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-52, -32, 0)
	sun.light_color = Color("#fff4e4")
	sun.light_energy = 0.76
	sun.shadow_enabled = true
	sun_light = sun
	add_child(sun)
	_create_rain_scene()
	camera = Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 15.5
	camera.position = Vector3(10, 14, 18)
	add_child(camera)
	camera.look_at(Vector3(0, 0, 0), Vector3.UP)
	camera.current = true

## One batched mesh, updated only during rain.
func _create_rain_scene() -> void:
	var streak := BoxMesh.new()
	streak.size = Vector3(0.009,0.23,0.009)
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = Color(0.68,0.82,0.88,0.42)
	streak.material = mat
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.mesh = streak
	batch.instance_count = 48 if compact_rendering else 90
	var rng := RandomNumberGenerator.new()
	rng.seed = 7421
	for i in range(batch.instance_count):
		rain_offsets.append(Vector3(rng.randf_range(-12,12),rng.randf_range(0,7),rng.randf_range(-13,11)))
	rain_scene = MultiMeshInstance3D.new()
	rain_scene.multimesh = batch
	rain_scene.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	rain_scene.visible = false
	add_child(rain_scene)

func _update_weather_scene() -> void:
	if not is_instance_valid(farm_environment) or not is_instance_valid(sun_light) or not is_instance_valid(rain_scene):
		return
	var weather: int = career.weather_for_day(career.day)
	if weather == displayed_weather:
		return
	displayed_weather = weather
	_update_pond_weather(weather)
	rain_clock = 0.0
	rain_tick = 0.0
	rain_scene.visible = weather == Career.RAIN
	sun_light.light_energy = 0.40 if weather == Career.RAIN else (0.82 if weather == Career.HOT else 0.76)
	farm_environment.background_color = Color("#aabfc7") if weather == Career.RAIN else (Color("#d8dfc7") if weather == Career.HOT else Color("#c1dce6"))
	farm_environment.ambient_light_color = Color("#d6e4ea") if weather == Career.RAIN else Color("#dbe8ee")
	if rain_scene.visible:
		_update_rain_instances()

func _update_rain_instances() -> void:
	var tilt := Basis(Vector3.BACK,-0.12)
	for i in range(rain_offsets.size()):
		var offset: Vector3 = rain_offsets[i]
		var y := fposmod(offset.y-rain_clock*5.5,7.0)
		var x := fposmod(offset.x+12.0+rain_clock*0.65,24.0)-12.0
		rain_scene.multimesh.set_instance_transform(i,Transform3D(tilt,Vector3(x,y,offset.z)))

func _create_land() -> void:
	contact_shadow_mesh.size = Vector2(2,2)
	var contact_material := ShaderMaterial.new()
	contact_material.shader = preload("res://contact_shadow.gdshader")
	contact_shadow_mesh.material = contact_material
	meadow_material = ShaderMaterial.new()
	meadow_material.shader = preload("res://meadow.gdshader")
	meadow_material.set_shader_parameter("meadow_color",load("res://assets/meadow-albedo.png"))
	meadow_material.set_shader_parameter("meadow_normal",load("res://assets/meadow-normal.png"))
	meadow_material.set_shader_parameter("meadow_variation",load("res://assets/meadow-variation.png"))
	meadow_material.set_shader_parameter("tint",Color("#d1dfb6"))
	Models.box(self, Vector3(160,0.2,160), Vector3(0,-0.22,0), meadow_material)
	soil_material = Models.surface(Models.material(Color.WHITE, 0.96),"loam-albedo.png","loam-normal.png",0.75)
	soil_material.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	soil_material.uv1_scale = Vector3(2,2,1)
	row_material = Models.surface(Models.material(Color.WHITE, 0.98),"loam-albedo.png","loam-normal.png",0.75)
	row_material.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	row_material.uv1_scale = Vector3(2,1,1)
	var road := Models.surface(Models.material(Color("#bdb29c"),0.98),"track-gravel.png","track-normal.png",0.7)
	track_material = road
	road.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	road.uv1_scale = Vector3(4,1,1)
	# Blend the road shoulders and wheel ruts into the same meadow surface.
	farm_track_surface = ShaderMaterial.new()
	farm_track_surface.shader = preload("res://farm_track.gdshader")
	farm_track_surface.set_shader_parameter("meadow_color",load("res://assets/meadow-albedo.png"))
	farm_track_surface.set_shader_parameter("meadow_normal",load("res://assets/meadow-normal.png"))
	farm_track_surface.set_shader_parameter("variation",load("res://assets/meadow-variation.png"))
	farm_track_surface.set_shader_parameter("gravel_color",load("res://assets/track-gravel.png"))
	farm_track_surface.set_shader_parameter("gravel_normal",load("res://assets/track-normal.png"))
	_track_strip(0.0,0.91,0.021,farm_track_surface)
	add_child(expansion_root)
	expansion_root.visible = false
	Models.box(expansion_root, Vector3(0.8,0.10,3.1), Vector3(4.7,-0.06,6.7), road)
	add_child(industrial_root)
	industrial_root.visible = false
	Models.box(industrial_root, Vector3(0.8,0.10,5.4), Vector3(4.7,-0.06,10.95), road)
	footpath_surface = farm_track_surface.duplicate() as ShaderMaterial
	footpath_surface.set_shader_parameter("footpath",true)
	_footpath([Vector3(-7.1,-0.095,-0.85),Vector3(-5.45,-0.095,-0.65),Vector3(-5.35,-0.095,1.7),Vector3(-5.35,-0.095,4.1)],0.27,footpath_surface,814)
	_footpath([Vector3(-5.45,-0.095,-0.65),Vector3(-5.55,-0.095,-4.4),Vector3(-4.5,-0.095,-5.13),Vector3(4.6,-0.095,-5.13)],0.23,footpath_surface,815)
	var track := StaticBody3D.new()
	track.position = Vector3(-0.4,-0.04,4.1)
	var shape := CollisionShape3D.new()
	var track_shape := BoxShape3D.new()
	track_shape.size = Vector3(15,0.12,1.65)
	shape.shape = track_shape
	track.add_child(shape)
	add_child(track)
	for landmark in [shelter_root,homestead_barn,homestead_pond,homestead_mill]:
		add_child(landmark)
		landmark.hide()
	_create_starter_shelter(shelter_root,Vector3(-7.1,0,-2.1))
	_create_handcart(Vector3(-9.35,-0.10,-1.9))
	_create_target()
	_scatter_land()
	_create_neighbor_fields()
	_create_farm_edges()
	_create_yard_surface()
	_update_soil()

## Homestead scenery grows with the career. Build the heavier landmarks only
## when their stage is reached, keeping a new farm inexpensive to render.
func _update_homestead_stage() -> void:
	var rank: int = career.level()
	shelter_root.visible = rank < 3
	homestead_barn.visible = rank >= 3
	homestead_pond.visible = rank >= 3
	homestead_mill.visible = rank >= 4
	if rank >= 3 and homestead_barn.get_child_count() == 0:
		_create_barn(homestead_barn,Vector3(-7.1,0,-2.1))
	if rank >= 3 and homestead_pond.get_child_count() == 0:
		_create_pond(homestead_pond,Vector3(-9.0,-0.10,-9.6))
	if rank >= 4 and homestead_mill.get_child_count() == 0:
		_create_mill(homestead_mill)

func _create_starter_shelter(parent: Node3D, at: Vector3) -> void:
	var shelter := Node3D.new()
	shelter.position = at
	parent.add_child(shelter)
	var materials := [
		Models.surface(Models.material(Color.WHITE,0.9),"timber-albedo.png","wood-normal.png",0.5),
		Models.surface(Models.material(Color.WHITE,0.65,0.35),"roof-albedo.png","roof-normal.png",0.4),
		Models.material(Color("#53574c"),0.72,0.4),
		Models.material(Color("#b69256"),0.95),
		Models.material(Color("#cc4931"),0.62),
		Models.material(Color("#d6a641"),0.75),
		Models.material(Color("#668c39"),0.85)
	]
	var tools: Array[SurfaceTool] = []
	for _mat in materials:
		var tool := SurfaceTool.new()
		tool.begin(Mesh.PRIMITIVE_TRIANGLES)
		tools.append(tool)
	var unit := BoxMesh.new()
	unit.size = Vector3.ONE
	_contact_shadow(parent,Vector3(at.x,-0.105,at.z),Vector2(1.4,1.1))
	for x in [-0.82,0.82]:
		for z in [-0.62,0.62]:
			var height := 1.38 if z < 0 else 1.08
			_barn_box(tools[0],unit,Vector3(0.11,height,0.11),Vector3(x,height*0.5,z))
			_barn_box(tools[2],unit,Vector3(0.17,0.13,0.17),Vector3(x,0.02,z))
	for y in [0.31,0.58,0.85,1.12]:
		_barn_box(tools[0],unit,Vector3(1.65,0.22,0.06),Vector3(0,y,-0.62))
	for z in [-0.62,0.62]:
		_barn_box(tools[0],unit,Vector3(1.85,0.10,0.10),Vector3(0,1.37 if z < 0 else 1.07,z))
	# Knee braces tie the front posts to the beam.
	for side in [-1,1]:
		var brace := Basis(Vector3.BACK,float(side)*PI/4.0)
		tools[0].append_from(unit,0,Transform3D(brace.scaled_local(Vector3(0.075,0.48,0.075)),Vector3(side*0.66,0.88,0.62)))
	var slope := Basis(Vector3.RIGHT,0.23)
	tools[1].append_from(unit,0,Transform3D(slope.scaled_local(Vector3(2.08,0.09,1.68)),Vector3(0,1.30,0)))
	for i in range(4):
		tools[2].append_from(unit,0,Transform3D(slope.scaled_local(Vector3(0.035,0.025,1.67)),Vector3(-0.78+i*0.52,1.35,0)))
	# Open produce crate with slatted sides and a small harvest inside.
	var crate := Vector3(-0.37,0.04,0.22)
	_barn_box(tools[0],unit,Vector3(0.57,0.055,0.49),crate)
	for x in [-0.25,0.25]:
		for z in [-0.21,0.21]:
			_barn_box(tools[0],unit,Vector3(0.045,0.39,0.045),crate+Vector3(x,0.19,z))
	for y in [0.10,0.22,0.34]:
		for side in [-1,1]:
			_barn_box(tools[3],unit,Vector3(0.53,0.08,0.035),crate+Vector3(0,y,side*0.22))
			_barn_box(tools[3],unit,Vector3(0.035,0.08,0.42),crate+Vector3(side*0.26,y,0))
	var fruit := SphereMesh.new()
	fruit.radius = 0.075
	fruit.height = 0.13
	fruit.radial_segments = 8
	fruit.rings = 4
	for row in range(2):
		for col in range(3):
			var fruit_at := crate+Vector3(-0.16+col*0.16,0.32+float(col%2)*0.035,-0.10+row*0.20)
			tools[4 if row == 0 else 5].append_from(fruit,0,Transform3D(Basis.IDENTITY,fruit_at))
			_barn_box(tools[6],unit,Vector3(0.045,0.018,0.045),fruit_at+Vector3.UP*0.065)
	for i in range(tools.size()):
		var mesh := tools[i].commit()
		mesh.surface_set_material(0,materials[i])
		var instance := MeshInstance3D.new()
		instance.mesh = mesh
		shelter.add_child(instance)
	Models.cylinder(shelter,0.20,0.48,Vector3(0.40,0.24,0.08),materials[0])
	for y in [0.10,0.39]:
		Models.cylinder(shelter,0.205,0.045,Vector3(0.40,y,0.08),materials[2])

func _create_yard_surface() -> void:
	add_child(yard_apron_root)
	yard_apron_root.add_child(yard_apron_extension)
	yard_apron_root.add_child(yard_apron_rear)
	yard_gravel_material = ShaderMaterial.new()
	yard_gravel_material.shader = preload("res://yard_gravel.gdshader")
	yard_gravel_material.set_shader_parameter("gravel_color",load("res://assets/yard-gravel.png"))
	yard_gravel_material.set_shader_parameter("gravel_normal",load("res://assets/yard-normal.png"))
	yard_gravel_material.set_shader_parameter("meadow_color",load("res://assets/meadow-albedo.png"))
	yard_gravel_material.set_shader_parameter("meadow_normal",load("res://assets/meadow-normal.png"))
	yard_gravel_material.set_shader_parameter("meadow_variation",load("res://assets/meadow-variation.png"))
	yard_gravel_material.set_shader_parameter("gravel_tint",Color("#b3a38a"))
	# Two joined surfaces let the yard expand without drawing the locked area.
	for section in [[yard_apron_root,-7.8,-4.7],[yard_apron_extension,-10.85,-7.8]]:
		var parent: Node3D = section[0]
		var back := float(section[1])
		var front := float(section[2])
		var tool := SurfaceTool.new()
		tool.begin(Mesh.PRIMITIVE_TRIANGLES)
		for point: Vector3 in [Vector3(-5.6,-0.055,back),Vector3(5.6,-0.055,back),Vector3(-5.6,-0.055,front),
				Vector3(5.6,-0.055,back),Vector3(5.6,-0.055,front),Vector3(-5.6,-0.055,front)]:
			tool.set_normal(Vector3.UP)
			tool.add_vertex(point)
		var apron := MeshInstance3D.new()
		apron.mesh = tool.commit()
		apron.material_override = yard_gravel_material
		apron.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		parent.add_child(apron)
		# Loose stones break up the edge without making the yard a concrete slab.
		var rng := RandomNumberGenerator.new()
		rng.seed = 1791 if parent == yard_apron_root else 1792
		var stones: Array[Transform3D] = []
		for i in range(56):
			var x := rng.randf_range(-5.45,5.45)
			var z := rng.randf_range(back+0.08,front-0.08)
			if i < 30:
				x = (1.0 if i % 2 == 0 else -1.0) * rng.randf_range(5.20,5.53)
			elif i < 42 and parent == yard_apron_root:
				z = rng.randf_range(front-0.37,front-0.05)
			var radius := rng.randf_range(0.018,0.050)
			var basis := Basis(Vector3.UP,rng.randf_range(0,TAU)).scaled_local(Vector3(radius*1.4,radius*0.55,radius))
			stones.append(Transform3D(basis,Vector3(x,-0.054,z)))
		_instances(_aggregate_mesh(Color("#98866c")),stones,parent,false)
		var growth: Array[Transform3D] = []
		for cluster in range(24):
			var x := (1.0 if cluster % 2 == 0 else -1.0) * rng.randf_range(5.48,5.78)
			var z := rng.randf_range(back,front)
			if parent == yard_apron_root and cluster >= 14:
				x = rng.randf_range(-5.5,5.5)
				z = rng.randf_range(front-0.12,front+0.18)
			_append_yard_growth(growth,x,z,rng)
		_instances(meadow_tuft,growth,parent,false)
	var rear_growth: Array[Transform3D] = []
	var rear_rng := RandomNumberGenerator.new()
	rear_rng.seed = 1793
	for cluster in range(16):
		_append_yard_growth(rear_growth,rear_rng.randf_range(-5.5,5.5),rear_rng.randf_range(-7.93,-7.68),rear_rng)
	_instances(meadow_tuft,rear_growth,yard_apron_rear,false)
	var end_growth: Array[Transform3D] = []
	for cluster in range(16):
		_append_yard_growth(end_growth,rear_rng.randf_range(-5.5,5.5),rear_rng.randf_range(-10.96,-10.73),rear_rng)
	_instances(meadow_tuft,end_growth,yard_apron_extension,false)

func _append_yard_growth(batch: Array[Transform3D], x: float, z: float, rng: RandomNumberGenerator) -> void:
	for blade in range(rng.randi_range(2,4)):
		var px := x+rng.randf_range(-0.065,0.065)
		var pz := z+rng.randf_range(-0.065,0.065)
		var on_gravel := absf(px) < 5.6 and pz < -4.7 and pz > -10.85
		var height := -0.057 if on_gravel else -0.11
		var basis := Basis(Vector3.UP,rng.randf_range(0,TAU)).scaled(Vector3.ONE*rng.randf_range(0.45,0.85))
		batch.append(Transform3D(basis,Vector3(px,height,pz)))


func _track_strip(offset: float, half_width: float, height: float, mat: Material) -> void:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in range(64):
		var points: Array[Vector3] = []
		for step in [i,i+1]:
			var t: float = float(step)/64.0
			var x := -8.2 + t*15.6
			var end_distance := clampf(minf(t,1.0-t)*18.0,0.0,1.0)
			var taper := maxf(0.015,sqrt(1.0-pow(1.0-end_distance,2.0)))
			var center := 4.1 + 0.10*sin(x*0.72) + 0.035*sin(x*2.1)
			var width := half_width * taper * (1.0+0.035*sin(x*3.2)+0.022*sin(x*8.3))
			for side in [-1,1]:
				points.append(Vector3(x,height,center+offset*taper+side*width))
		for index in [0,2,1,2,3,1]:
			var p: Vector3 = points[index]
			tool.set_normal(Vector3.UP)
			tool.set_uv(Vector2(p.x*0.45,p.z*0.45))
			tool.add_vertex(p)
	var strip := MeshInstance3D.new()
	strip.mesh = tool.commit()
	strip.material_override = mat
	strip.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(strip)

## Worn footpaths use one surface and one batch of edge gravel per route.
func _footpath(points: Array, half_width: float, mat: Material, seed_value: int) -> void:
	# Round the corners before building the ribbon.
	var rounded: Array = [points[0]]
	for i in range(1,points.size()-1):
		var corner: Vector3 = points[i]
		var before: Vector3 = points[i-1]
		var after: Vector3 = points[i+1]
		var radius := minf(0.42,minf(corner.distance_to(before),corner.distance_to(after))*0.25)
		var entry := corner.move_toward(before,radius)
		var exit := corner.move_toward(after,radius)
		for step in range(5):
			var t := float(step)/4.0
			rounded.append(entry.lerp(corner,t).lerp(corner.lerp(exit,t),t))
	rounded.append(points.back())
	points = rounded
	var random := RandomNumberGenerator.new()
	random.seed = seed_value
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var stones: Array[Transform3D] = []
	for segment in range(points.size()-1):
		var a: Vector3 = points[segment]
		var b: Vector3 = points[segment+1]
		var side_a := _footpath_side(points,segment)
		var side_b := _footpath_side(points,segment+1)
		var steps := maxi(2,ceili(a.distance_to(b)*5.0))
		var previous: Array[Vector3] = []
		for i in range(steps+1):
			var t := float(i)/float(steps)
			var center := a.lerp(b,t)
			var side := side_a.lerp(side_b,t).normalized()
			var width := half_width * (0.93 + 0.10*sin(center.x*4.1+center.z*3.2))
			var row: Array[Vector3] = [center-side*width,center+side*width]
			if not previous.is_empty():
				var vertices := [previous[0],row[0],previous[1],row[0],row[1],previous[1]]
				var sides := [-1.0,-1.0,1.0,-1.0,1.0,1.0]
				var times := [float(i-1),float(i),float(i-1),float(i),float(i),float(i-1)]
				for v in range(vertices.size()):
					var vertex: Vector3 = vertices[v]
					var p: Vector3 = vertex
					tool.set_normal(Vector3.UP)
					tool.set_uv(Vector2(p.x,p.z)*0.65)
					tool.set_uv2(Vector2(sides[v],(float(segment)+times[v]/float(steps))/float(points.size()-1)))
					tool.add_vertex(p)
			if i > 0 and random.randf() < 0.35:
				var pos := center + side * width * random.randf_range(0.76,1.25) * (-1.0 if random.randf() < 0.5 else 1.0)
				var size := random.randf_range(0.012,0.029)
				var basis := Basis(Vector3.UP,random.randf_range(0,TAU)).scaled(Vector3(size,size*0.42,size*0.8))
				stones.append(Transform3D(basis,pos))
			previous = row
	var surface := MeshInstance3D.new()
	surface.mesh = tool.commit()
	surface.material_override = mat
	surface.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(surface)
	var pebble := SphereMesh.new()
	pebble.radius = 1.0
	pebble.height = 2.0
	pebble.radial_segments = 6
	pebble.rings = 3
	pebble.material = Models.material(Color("#827660"),0.98)
	_instances(pebble,stones,null,false)

func _footpath_side(points: Array, index: int) -> Vector3:
	var at: Vector3 = points[index]
	var incoming := (at-Vector3(points[index-1])).normalized() if index > 0 else (Vector3(points[1])-at).normalized()
	var outgoing := (Vector3(points[index+1])-at).normalized() if index < points.size()-1 else incoming
	var direction := (incoming+outgoing).normalized()
	return Vector3(-direction.z,0,direction.x)

func _create_target() -> void:
	target_marker.position = Vector3(-2.3,0,5.15)
	target_marker.hide()
	add_child(target_marker)
	var marker := Models.material(Color("#d39a37"),0.65)
	var base := Models.material(Color("#384339"),0.9)
	Models.cylinder(target_marker,0.20,0.08,Vector3(0,0,0),base)
	Models.cylinder(target_marker,0.07,0.65,Vector3(0,0.35,0),marker)
	Models.box(target_marker,Vector3(0.27,0.25,0.12),Vector3(0,0.65,0),marker)

## Bake repeated barn trim into a few meshes so the landmark stays cheap on phones.
func _barn_box(tool: SurfaceTool, unit: BoxMesh, size: Vector3, at: Vector3, angle: float = 0.0) -> void:
	var basis := Basis(Vector3.BACK, angle).scaled_local(size)
	tool.append_from(unit, 0, Transform3D(basis, at))

## Fine straw on the bale faces is baked into the barn's existing batches.
func _barn_straw_fibers(tools: Array[SurfaceTool], center: Vector3, random: RandomNumberGenerator) -> void:
	var faces := [
		[Vector3(0,0.161,0),Vector3.RIGHT,Vector3.BACK,Vector3.UP,0.14,0.24],
		[Vector3(0.181,0,0),Vector3.BACK,Vector3.UP,Vector3.RIGHT,0.24,0.12],
		[Vector3(-0.181,0,0),Vector3.BACK,Vector3.UP,Vector3.LEFT,0.24,0.12],
		[Vector3(0,0,0.291),Vector3.RIGHT,Vector3.UP,Vector3.BACK,0.14,0.12],
		[Vector3(0,0,-0.291),Vector3.RIGHT,Vector3.UP,Vector3.FORWARD,0.14,0.12]
	]
	for face in faces:
		var origin: Vector3 = center + face[0]
		var u: Vector3 = face[1]
		var v: Vector3 = face[2]
		var normal: Vector3 = face[3]
		for strand in range(22):
			var p := origin + u * random.randf_range(-float(face[4]),float(face[4])) + v * random.randf_range(-float(face[5]),float(face[5]))
			var along := u * random.randf_range(0.012,0.025) + v * random.randf_range(-0.008,0.008)
			var across := v * random.randf_range(0.0015,0.0035)
			var tool: SurfaceTool = tools[7 + strand % 2]
			for vertex: Vector3 in [p-along-across,p+along-across,p+along+across,p-along-across,p+along+across,p-along+across]:
				tool.set_normal(normal)
				tool.add_vertex(vertex)

func _create_barn(parent: Node3D, at: Vector3) -> void:
	_contact_shadow(parent,Vector3(at.x,-0.105,at.z),Vector2(2.15,1.7))
	var barn := Node3D.new()
	barn.position = at
	parent.add_child(barn)
	var siding := Models.surface(Models.material(Color.WHITE,0.87),"barn-wood.png","wood-normal.png",0.55)
	var trim := Models.material(Color("#d1b58d"),0.86)
	var roof := Models.surface(Models.material(Color.WHITE,0.58,0.55),"roof-albedo.png","roof-normal.png",0.4)
	var dark := Models.material(Color("#493527"),0.92)
	var stone := Models.surface(Models.material(Color("#a19c89"),0.98),"track-gravel.png","track-normal.png",0.65)
	var glass := Models.material(Color("#82aaa8"),0.27,0.25)
	var straw := Models.material(Color("#a88442"),0.97)
	var straw_light := Models.material(Color("#d2ad66"),0.97)
	var straw_dark := Models.material(Color("#806338"),0.97)
	var twine := Models.material(Color("#69532f"),0.96)
	straw_light.cull_mode = BaseMaterial3D.CULL_DISABLED
	straw_dark.cull_mode = BaseMaterial3D.CULL_DISABLED
	var unit := BoxMesh.new()
	unit.size = Vector3.ONE
	var tools: Array[SurfaceTool] = []
	var mats := [siding, trim, roof, dark, stone, glass, straw, straw_light, straw_dark, twine]
	for _i in range(mats.size()):
		var tool := SurfaceTool.new()
		tool.begin(Mesh.PRIMITIVE_TRIANGLES)
		tools.append(tool)
	_barn_box(tools[4],unit,Vector3(2.65,0.22,2.15),Vector3(0,0.02,0))
	_barn_box(tools[0],unit,Vector3(2.5,1.65,2),Vector3(0,0.88,0))
	var gables := SurfaceTool.new()
	gables.begin(Mesh.PRIMITIVE_TRIANGLES)
	for end in [-1,1]:
		var z: float = end * 1.002
		Models._triangle(gables,Vector3(-1.25,1.69,z),Vector3(1.25,1.69,z),Vector3(0,2.31,z))
	gables.generate_normals()
	var gable_mesh := gables.commit()
	var gable_mat := Models.material(Color("#994b35"),0.9)
	gable_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	gable_mesh.surface_set_material(0, gable_mat)
	var gable_instance := MeshInstance3D.new()
	gable_instance.mesh = gable_mesh
	barn.add_child(gable_instance)
	for i in range(12):
		_barn_box(tools[0],unit,Vector3(0.035,1.58,0.035),Vector3(-1.18+i*0.215,0.9,1.01))
	_barn_box(tools[3],unit,Vector3(1.14,1.42,0.08),Vector3(0,0.81,1.05))
	for side in [-1,1]:
		_barn_box(tools[1],unit,Vector3(0.075,1.48,0.09),Vector3(side*0.6,0.83,1.1))
		_barn_box(tools[1],unit,Vector3(0.055,1.36,0.07),Vector3(side*0.025,0.81,1.11))
		# Diagonal braces on the two sliding door leaves.
		_barn_box(tools[1],unit,Vector3(0.06,1.22,0.07),Vector3(side*0.31,0.82,1.12),side*0.36)
		_barn_box(tools[1],unit,Vector3(0.09,1.62,0.09),Vector3(side*1.22,0.9,1.04))
		_barn_box(tools[1],unit,Vector3(0.08,0.65,0.78),Vector3(side*1.26,1.13,0))
		_barn_box(tools[5],unit,Vector3(0.09,0.51,0.64),Vector3(side*1.29,1.13,0))
		_barn_box(tools[1],unit,Vector3(0.10,0.53,0.035),Vector3(side*1.31,1.13,0))
		# Hinged shutters and a sill frame each side window.
		for shutter in [-1,1]:
			_barn_box(tools[0],unit,Vector3(0.075,0.58,0.21),Vector3(side*1.31,1.13,shutter*0.48))
			for rail in [-1,1]:
				_barn_box(tools[1],unit,Vector3(0.085,0.045,0.20),Vector3(side*1.35,1.13+rail*0.19,shutter*0.48))
		_barn_box(tools[1],unit,Vector3(0.20,0.075,1.22),Vector3(side*1.30,0.79,0))
		# Raised flower boxes flank the entrance without blocking the door.
		var box_at := Vector3(side*0.99,0.18,1.36)
		_barn_box(tools[0],unit,Vector3(0.52,0.25,0.37),box_at)
		_barn_box(tools[1],unit,Vector3(0.57,0.055,0.41),box_at+Vector3.UP*0.13)
		_barn_box(tools[3],unit,Vector3(0.46,0.02,0.31),box_at+Vector3.UP*0.16)
	# Brass lamp beside the sliding door.
	_barn_box(tools[9],unit,Vector3(0.08,0.22,0.09),Vector3(0.84,1.36,1.09))
	_barn_box(tools[7],unit,Vector3(0.15,0.19,0.13),Vector3(0.84,1.33,1.17))
	_barn_box(tools[9],unit,Vector3(0.19,0.045,0.17),Vector3(0.84,1.44,1.17))
	_barn_box(tools[1],unit,Vector3(1.3,0.09,0.09),Vector3(0,1.57,1.1))
	_barn_box(tools[1],unit,Vector3(2.5,0.08,0.08),Vector3(0,1.72,1.04))
	# Loft opening under the roof ridge.
	_barn_box(tools[1],unit,Vector3(0.48,0.34,0.08),Vector3(0,1.91,1.04))
	_barn_box(tools[3],unit,Vector3(0.36,0.23,0.09),Vector3(0,1.91,1.08))
	for side in [-1,1]:
		_barn_box(tools[2],unit,Vector3(1.65,0.12,2.35),Vector3(side*0.69,2.02,0),-side*0.38)
		for j in range(7):
			_barn_box(tools[2],unit,Vector3(1.64,0.035,0.025),Vector3(side*0.69,2.095,-1.02+j*0.34),-side*0.38)
	# Bales beside the entrance give the yard a clear scale reference.
	var straw_random := RandomNumberGenerator.new()
	straw_random.seed = 724
	for i in range(3):
		var bale_at := Vector3(1.65 + float(i%2)*0.38,0.19+float(int(i/2))*0.32,0.5)
		_barn_box(tools[6],unit,Vector3(0.36,0.32,0.58),bale_at)
		_barn_straw_fibers(tools,bale_at,straw_random)
		for band in [-1,1]:
			var offset := Vector3(0,0,band*0.17)
			_barn_box(tools[9],unit,Vector3(0.365,0.009,0.018),bale_at+offset+Vector3.UP*0.162)
			for side in [-1,1]:
				_barn_box(tools[9],unit,Vector3(0.009,0.32,0.018),bale_at+offset+Vector3(side*0.182,0,0))
	for i in range(mats.size()):
		var mesh := tools[i].commit()
		mesh.surface_set_material(0, mats[i])
		var instance := MeshInstance3D.new()
		instance.mesh = mesh
		barn.add_child(instance)
	for side in [-1,1]:
		var blooms: Array[Transform3D] = []
		for i in range(3):
			var pos := Vector3(side*0.99+(i-1)*0.15,0.34,1.36+float(i%2)*0.07)
			blooms.append(Transform3D(Basis(Vector3.UP,i*1.7).scaled(Vector3.ONE*0.70),pos))
		_instances(Models.flower_mesh(Color("#d88957") if side < 0 else Color("#e3bf68")),blooms,barn,false)

## A small produce cart gives the barn entrance a readable working scale.
## Bake its timber, iron and crates into three meshes for mobile rendering.
func _create_handcart(at: Vector3) -> void:
	var cart := Node3D.new()
	cart.position = at
	cart.rotation.y = -0.18
	add_child(cart)
	_contact_shadow(self,at+Vector3(0,0.005,0),Vector2(0.65,1.05))
	var timber := SurfaceTool.new()
	var iron := SurfaceTool.new()
	var crate := SurfaceTool.new()
	for tool in [timber,iron,crate]:
		tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var box := BoxMesh.new()
	box.size = Vector3.ONE
	var wheel := CylinderMesh.new()
	wheel.top_radius = 0.5
	wheel.bottom_radius = 0.5
	wheel.height = 1.0
	wheel.radial_segments = 16
	wheel.rings = 0
	var across := Basis(Vector3.BACK,PI/2)
	# Deck planks and rails.
	for i in range(5):
		_barn_box(timber,box,Vector3(0.13,0.065,1.22),Vector3(-0.30+i*0.15,0.39,0))
	for side in [-1,1]:
		for z in [-0.53,0.53]:
			_barn_box(timber,box,Vector3(0.055,0.34,0.055),Vector3(side*0.36,0.54,z))
		for y in [0.49,0.64]:
			_barn_box(timber,box,Vector3(0.045,0.10,1.15),Vector3(side*0.36,y,0))
		_barn_box(timber,box,Vector3(0.055,0.055,0.85),Vector3(side*0.26,0.35,0.86))
		_barn_box(iron,box,Vector3(0.075,0.07,0.19),Vector3(side*0.26,0.35,1.23))
		# Iron rims, wooden wheel faces, hubs and six spokes.
		var hub := Vector3(side*0.46,0.28,-0.12)
		iron.append_from(wheel,0,Transform3D(across.scaled_local(Vector3(0.56,0.085,0.56)),hub))
		var face := hub+Vector3(side*0.045,0,0)
		timber.append_from(wheel,0,Transform3D(across.scaled_local(Vector3(0.46,0.018,0.46)),face))
		for spoke in range(6):
			var angle := float(spoke)*TAU/6.0
			var basis := Basis(Vector3.RIGHT,angle).scaled_local(Vector3(0.026,0.39,0.025))
			crate.append_from(box,0,Transform3D(basis,face+Vector3(side*0.012,0,0)))
		iron.append_from(wheel,0,Transform3D(across.scaled_local(Vector3(0.12,0.15,0.12)),hub))
	for y in [0.49,0.64]:
		_barn_box(timber,box,Vector3(0.72,0.10,0.045),Vector3(0,y,-0.56))
	# Two slatted produce boxes.
	for center in [Vector3(0,0.43,-0.28),Vector3(0,0.43,0.24)]:
		_barn_box(crate,box,Vector3(0.52,0.04,0.43),center)
		for height in [0.07,0.17,0.27]:
			for side in [-1,1]:
				_barn_box(crate,box,Vector3(0.52,0.07,0.035),center+Vector3(0,height,side*0.20))
				_barn_box(crate,box,Vector3(0.035,0.07,0.40),center+Vector3(side*0.245,height,0))
		for x in [-0.23,0.23]:
			for z in [-0.18,0.18]:
				_barn_box(timber,box,Vector3(0.045,0.32,0.045),center+Vector3(x,0.15,z))
	var materials := [
		Models.surface(Models.material(Color.WHITE,0.86),"timber-albedo.png","wood-normal.png",0.55),
		Models.material(Color("#4d5148"),0.63,0.55),
		Models.material(Color("#bd9559"),0.9)
	]
	var batches := [timber,iron,crate]
	for i in range(batches.size()):
		var mesh: ArrayMesh = batches[i].commit()
		mesh.surface_set_material(0,materials[i])
		var instance := MeshInstance3D.new()
		instance.mesh = mesh
		cart.add_child(instance)
	# Produce sits inside the slatted boxes; two small batches keep the colors
	# readable at the normal farm zoom.
	var fruit := SphereMesh.new()
	fruit.radius = 0.5
	fruit.height = 1.0
	fruit.radial_segments = 8
	fruit.rings = 4
	for color_index in range(2):
		var produce := SurfaceTool.new()
		produce.begin(Mesh.PRIMITIVE_TRIANGLES)
		var rng := RandomNumberGenerator.new()
		rng.seed = 77 + color_index
		for box_index in range(2):
			for row in range(2):
				for column in range(4):
					if (column+row+box_index)%2 != color_index:
						continue
					var point := Vector3(-0.165+column*0.11+rng.randf_range(-0.01,0.01),
						0.69+rng.randf_range(-0.015,0.015),-0.38+box_index*0.52+row*0.19)
					produce.append_from(fruit,0,Transform3D(Basis.IDENTITY.scaled(Vector3(0.12,0.11,0.12)),point))
		var mesh := produce.commit()
		mesh.surface_set_material(0,Models.material(Color("#cb5134") if color_index == 0 else Color("#d6a43d"),0.55))
		var instance := MeshInstance3D.new()
		instance.mesh = mesh
		cart.add_child(instance)

## Low detail fields beyond the playable boundary give the farm a regional
## landscape. Plants are batched and do not participate in farm collisions.
func _neighbor_crop_mesh(tint: Color) -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for leaf in range(5):
		var angle := float(leaf)*TAU/5.0
		var forward := Vector3(cos(angle),0,sin(angle))
		var side := Vector3(-forward.z,0,forward.x)*0.075
		var base := Vector3.UP*0.01
		var middle := forward*0.12 + Vector3.UP*(0.20+float(leaf%2)*0.04)
		var tip := forward*0.23 + Vector3.UP*(0.26+float(leaf%2)*0.04)
		for p: Vector3 in [base,middle-side,middle+side,middle-side,tip,middle+side]:
			tool.add_vertex(p)
	tool.generate_normals()
	var mesh := tool.commit()
	var mat := Models.material(tint,0.95)
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mesh.surface_set_material(0,mat)
	return mesh

func _create_neighbor_fields() -> void:
	var earth := soil_material.duplicate() as StandardMaterial3D
	earth.albedo_color = Color("#a99875")
	earth.uv1_scale = Vector3(5,5,1)
	var margin := Models.material(Color("#756746"),1.0)
	var crops := [_neighbor_crop_mesh(Color("#829654")),_neighbor_crop_mesh(Color("#b2a45e"))]
	var green_plants: Array[Transform3D] = []
	var gold_plants: Array[Transform3D] = []
	var plants := [green_plants,gold_plants]
	var rng := RandomNumberGenerator.new()
	rng.seed = 4917
	# Center X/Z, width, depth, crop palette.
	for field in [[-18.0,-3.0,9.0,12.0,0],[17.0,-5.0,9.0,12.0,1],
			[-8.0,-23.0,10.0,7.0,1],[5.0,-23.0,11.0,7.0,0]]:
		var center := Vector3(float(field[0]),0,float(field[1]))
		var width := float(field[2])
		var depth := float(field[3])
		var palette := int(field[4])
		Models.box(self,Vector3(width+0.16,0.025,depth+0.16),center+Vector3(0,-0.108,0),margin)
		Models.box(self,Vector3(width,0.025,depth),center+Vector3(0,-0.088,0),earth)
		var rows := floori(width/0.65)
		var columns := floori(depth/0.48)
		for row in range(rows):
			for col in range(columns):
				var pos := center+Vector3(-width*0.5+0.4+row*0.65+rng.randf_range(-0.025,0.025),
					-0.073,-depth*0.5+0.3+col*0.48+rng.randf_range(-0.03,0.03))
				var basis := Basis(Vector3.UP,rng.randf_range(0,TAU)).scaled(Vector3.ONE*rng.randf_range(0.85,1.16))
				plants[palette].append(Transform3D(basis,pos))
	for palette in range(crops.size()):
		_instances(crops[palette],plants[palette],null,false)

func _scatter_land() -> void:
	var trees := MultiMesh.new()
	trees.transform_format = MultiMesh.TRANSFORM_3D
	trees.mesh = Models.tree_mesh()
	var positions := [Vector3(-9,0,-5),Vector3(6.1,0,-5.6),Vector3(8,0,-4.4),Vector3(8.8,0,0.2)]
	var shadows: Array[Transform3D] = []
	trees.instance_count = positions.size()
	for i in range(positions.size()):
		var scale_factor := 0.88 + float(i%3)*0.12
		var basis := Basis(Vector3.UP,i*1.9).scaled(Vector3.ONE*scale_factor)
		trees.set_instance_transform(i,Transform3D(basis,positions[i]))
		var at: Vector3 = positions[i]
		shadows.append(Transform3D(Basis.IDENTITY.scaled(Vector3(scale_factor,1,scale_factor)),Vector3(at.x,-0.105,at.z)))
	var tree_instances := MultiMeshInstance3D.new()
	tree_instances.multimesh = trees
	add_child(tree_instances)
	_instances(contact_shadow_mesh,shadows,null,false)
	var random := RandomNumberGenerator.new()
	random.seed = 532
	var tufts := MultiMesh.new()
	tufts.transform_format = MultiMesh.TRANSFORM_3D
	tufts.mesh = meadow_tuft
	var transforms: Array[Transform3D] = []
	for cluster in range(260 if compact_rendering else 420):
		var center := Vector2(random.randf_range(-11,11),random.randf_range(-8,10))
		# Denser growth follows the fence; smaller clumps dot the open meadow.
		if cluster < 100:
			center.x = random.randf_range(6.0,6.9)
		var size := random.randf_range(0.65,1.25)
		for blade_clump in range(3):
			var x := center.x+random.randf_range(-0.23,0.23)
			var z := center.y+random.randf_range(-0.23,0.23)
			if (absf(x) < 4.5 and z > -4.2 and z < 2.0) or (absf(x) < 4.6 and z > 5.9 and z < 8.9) or (x > 4.2 and x < 5.3 and z > 4.8 and z < 8.5) or (absf(x) < 5.7 and z > -10.5 and z < -5.2) or (z > 3.1 and z < 5.2 and absf(x) < 8.2) or (x > -8.7 and x < -5.5 and z > -3.4 and z < -0.8):
				continue
			var basis := Basis(Vector3.UP,random.randf_range(0,TAU)).scaled(Vector3.ONE*size*random.randf_range(0.80,1.15))
			transforms.append(Transform3D(basis,Vector3(x,-0.11,z)))
	tufts.instance_count = transforms.size()
	for i in range(transforms.size()):
		tufts.set_instance_transform(i,transforms[i])
	var tuft_instances := MultiMeshInstance3D.new()
	tuft_instances.multimesh = tufts
	tuft_instances.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(tuft_instances)
	# Flower drifts along the verge give the farm a colorful edge. Keep them
	# outside the working beds and road, and batch each color into one instance.
	var drifts := [Vector2(-4.25,2.55),Vector2(-1.5,2.65),Vector2(2.3,2.65),
		Vector2(-3.8,5.55),Vector2(1.2,5.55),Vector2(-8.5,-3.7),Vector2(6.5,-2.6)]
	for tone in range(2):
		var flowers: Array[Transform3D] = []
		for drift in range(drifts.size()):
			if drift % 2 != tone:
				continue
			var center: Vector2 = drifts[drift]
			for stem in range(10 if compact_rendering else 16):
				var offset := Vector2(random.randf_range(-0.52,0.52),random.randf_range(-0.22,0.22))
				var at := center+offset
				var basis := Basis(Vector3.UP,random.randf_range(0,TAU)).scaled(Vector3.ONE*random.randf_range(0.78,1.20))
				flowers.append(Transform3D(basis,Vector3(at.x,-0.11,at.y)))
		_instances(Models.flower_mesh(Color("#e8bf58") if tone == 0 else Color("#d98761")),flowers,null,false)
	_scatter_field_verges(random)

## Short, broken grass along bed edges and stones on the track shoulders.
## Both are batched; the working surfaces and placement area stay clear.
func _scatter_field_verges(random: RandomNumberGenerator) -> void:
	var grass: Array[Transform3D] = []
	for plot in range(6):
		var center: Vector3 = PLOT_POS[plot]
		for edge in [-1.0,1.0]:
			for patch in range(5):
				var x := center.x + random.randf_range(-1.15,1.15)
				var z := center.z + float(edge) * random.randf_range(1.43,1.52)
				for blade in range(2):
					var basis := Basis(Vector3.UP,random.randf_range(0,TAU)).scaled(Vector3.ONE*random.randf_range(0.55,0.90))
					grass.append(Transform3D(basis,Vector3(x+random.randf_range(-0.08,0.08),-0.11,z)))
	_instances(meadow_tuft,grass,null,false)
	var stones: Array[Transform3D] = []
	for side in [-1.0,1.0]:
		for cluster in range(20):
			var x := random.randf_range(-7.6,7.0)
			var z := 4.1 + float(side) * random.randf_range(0.72,0.95)
			for pebble in range(3):
				var size := random.randf_range(0.025,0.065)
				var basis := Basis(Vector3.UP,random.randf_range(0,TAU)).scaled_local(Vector3(size,size*0.36,size*0.72))
				stones.append(Transform3D(basis,Vector3(x+random.randf_range(-0.12,0.12),-0.093,z+random.randf_range(-0.07,0.07))))
	_instances(_aggregate_mesh(Color("#a18a69")),stones,null,false)

## Batch static details so the farm boundary and flowers stay inexpensive.
func _contact_shadow(parent: Node3D, at: Vector3, radius: Vector2) -> void:
	var shadow := MeshInstance3D.new()
	shadow.mesh = contact_shadow_mesh
	shadow.position = at
	shadow.scale = Vector3(radius.x,1,radius.y)
	shadow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(shadow)

func _instances(mesh: Mesh, transforms: Array[Transform3D], parent: Node = null, cast_shadows: bool = true, material: Material = null) -> void:
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.mesh = mesh
	batch.instance_count = transforms.size()
	for i in range(transforms.size()):
		batch.set_instance_transform(i,transforms[i])
	var instance := MultiMeshInstance3D.new()
	instance.multimesh = batch
	instance.material_override = material
	if not cast_shadows:
		instance.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	(parent if parent != null else self).add_child(instance)

func _aggregate_mesh(tint: Color) -> SphereMesh:
	var mesh := SphereMesh.new()
	mesh.radius = 1.0
	mesh.height = 2.0
	mesh.radial_segments = 6
	mesh.rings = 2
	mesh.material = Models.material(tint, 0.98)
	return mesh

## One irregular surface reused in the low channels of every watered bed.
func _make_wet_furrow() -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in range(12):
		var a := float(i)*TAU/12.0
		var b := float(i+1)*TAU/12.0
		var ra := 0.88+0.10*sin(a*3.0)+0.04*cos(a*5.0)
		var rb := 0.88+0.10*sin(b*3.0)+0.04*cos(b*5.0)
		for p: Vector3 in [Vector3.ZERO,Vector3(cos(b)*rb,0,sin(b)*rb),Vector3(cos(a)*ra,0,sin(a)*ra)]:
			tool.set_normal(Vector3.UP)
			tool.add_vertex(p)
	var mesh := tool.commit()
	var damp := Models.material(Color("#59402b"),0.28)
	damp.cull_mode = BaseMaterial3D.CULL_DISABLED
	mesh.surface_set_material(0,damp)
	return mesh

func _create_farm_edges() -> void:
	var wood := BoxMesh.new()
	wood.size = Vector3.ONE
	wood.material = Models.surface(Models.material(Color("#d7b88b"),0.94),"barn-wood.png","wood-normal.png",0.5)
	var hardware := BoxMesh.new()
	hardware.size = Vector3.ONE
	hardware.material = Models.material(Color("#645d4d"),0.67,0.55)
	var fence: Array[Transform3D] = []
	var expansion_fence: Array[Transform3D] = []
	var fixings: Array[Transform3D] = []
	var expansion_fixings: Array[Transform3D] = []
	var sections := [
		[Vector3(-5.5,0,-11.3),Vector3(5.9,0,-11.3)],
		[Vector3(5.9,0,-11.3),Vector3(5.9,0,2.25)],
		[Vector3(-4.6,0,5.2),Vector3(-4.6,0,9.3)],
		[Vector3(-4.6,0,9.3),Vector3(4.0,0,9.3)],
		[Vector3(5.9,0,9.3),Vector3(5.9,0,5.2)]]
	for section in range(sections.size()):
		var segment: Array[Transform3D] = fence if section < 2 else expansion_fence
		var bolts: Array[Transform3D] = fixings if section < 2 else expansion_fixings
		var a: Vector3 = sections[section][0]
		var b: Vector3 = sections[section][1]
		var count := ceili(a.distance_to(b)/1.15)
		var direction := (b-a).normalized()
		var rotation := Basis(Vector3.UP,atan2(-direction.z,direction.x))
		for i in range(count+1):
			if section in [1,3,4] and i == 0:
				continue
			var at := a.lerp(b,float(i)/count)
			segment.append(Transform3D(Basis.IDENTITY.scaled(Vector3(0.13,0.84,0.13)),at+Vector3.UP*0.29))
			# A cap and two visible bolt heads distinguish posts from rails.
			segment.append(Transform3D(Basis.IDENTITY.scaled(Vector3(0.17,0.045,0.17)),at+Vector3.UP*0.72))
			for height in [0.24,0.50]:
				bolts.append(Transform3D(rotation * Basis.IDENTITY.scaled(Vector3(0.045,0.045,0.035)),
					at + rotation*Vector3(0,height,0.075)))
		for i in range(count):
			var at := a.lerp(b,(float(i)+0.5)/count)
			for height in [0.24,0.50]:
				var basis := rotation * Basis.IDENTITY.scaled(Vector3(a.distance_to(b)/count,0.08,0.065))
				segment.append(Transform3D(basis,at+Vector3.UP*height))
			# Brace end bays and occasional long runs of fence.
			if i == 0 or i == count-1 or i%4 == 0:
				var brace := rotation * Basis(Vector3.BACK,0.31 if i%2 == 0 else -0.31)
				segment.append(Transform3D(brace * Basis.IDENTITY.scaled(Vector3(a.distance_to(b)/count*0.92,0.055,0.055)),
					at+Vector3.UP*0.37+rotation*Vector3(0,0,-0.04)))
	_instances(wood,fence)
	_instances(wood,expansion_fence,expansion_root)
	_instances(hardware,fixings,null,false)
	_instances(hardware,expansion_fixings,expansion_root,false)
	# Extend the perimeter at the industrial stage, leaving the access lane open.
	var industrial_fence: Array[Transform3D] = []
	for section in [
		[Vector3(-4.6,0,9.3),Vector3(-4.6,0,15.4)],
		[Vector3(-4.6,0,15.4),Vector3(5.9,0,15.4)],
		[Vector3(5.9,0,15.4),Vector3(5.9,0,9.3)]]:
		var a: Vector3 = section[0]
		var b: Vector3 = section[1]
		var count := ceili(a.distance_to(b)/1.15)
		var direction := (b-a).normalized()
		var rotation := Basis(Vector3.UP,atan2(-direction.z,direction.x))
		for i in range(count):
			var at := a.lerp(b,float(i)/count)
			industrial_fence.append(Transform3D(Basis.IDENTITY.scaled(Vector3(0.13,0.84,0.13)),at+Vector3.UP*0.29))
			var midpoint := a.lerp(b,(float(i)+0.5)/count)
			for height in [0.24,0.50]:
				industrial_fence.append(Transform3D(rotation * Basis.IDENTITY.scaled(Vector3(a.distance_to(b)/count,0.08,0.065)),midpoint+Vector3.UP*height))
	_instances(wood,industrial_fence,industrial_root)
	var random := RandomNumberGenerator.new()
	random.seed = 8129
	# A small orchard beyond the boundary gives the farm a visible horizon
	# without adding physics bodies or competing with the playable plots.
	var orchard: Array[Transform3D] = []
	var orchard_shadows: Array[Transform3D] = []
	for row in range(2):
		for column in range(5):
			var at := Vector3(-5.4+column*2.7+row*0.4,-0.12,-13.4-row*2.5)
			var scale_factor := random.randf_range(0.68,0.86)
			var basis := Basis(Vector3.UP,random.randf_range(0,TAU)).scaled(Vector3.ONE*scale_factor)
			orchard.append(Transform3D(basis,at))
			orchard_shadows.append(Transform3D(Basis.IDENTITY.scaled(Vector3(scale_factor,1,scale_factor)),Vector3(at.x,-0.105,at.z)))
	var palette: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://orchard_material.json"))
	_instances(Models.orchard_tree_mesh(palette if palette is Dictionary else {}),orchard)
	_instances(contact_shadow_mesh,orchard_shadows,null,false)
	# A broken hedgerow behind the fence separates the farm from the orchard.
	# All segments share one mesh and do not need physics or shadow passes.
	var hedge: Array[Transform3D] = []
	for i in range(15):
		if i in [3,10]:
			continue
		var at := Vector3(-5.15+float(i)*0.74,-0.11,-11.86+random.randf_range(-0.07,0.07))
		var size := Vector3(random.randf_range(0.90,1.07),random.randf_range(0.86,1.15),random.randf_range(0.90,1.08))
		var basis := Basis(Vector3.UP,random.randf_range(-0.12,0.12)).scaled(size)
		hedge.append(Transform3D(basis,at))
	_instances(Models.hedge_mesh(vegetation_palette),hedge,null,false)
	for color in [Color("#e8c56a"),Color("#e4dfb9")]:
		var flowers: Array[Transform3D] = []
		for cluster in range(12):
			var center := Vector3(random.randf_range(6.3,7.3),-0.10,random.randf_range(-7.8,2.7))
			for j in range(4):
				var at := center+Vector3(random.randf_range(-0.22,0.22),0,random.randf_range(-0.24,0.24))
				var scale_factor := random.randf_range(0.75,1.20)
				var basis := Basis(Vector3.UP,random.randf_range(0,TAU)).scaled(Vector3.ONE*scale_factor)
				flowers.append(Transform3D(basis,at))
		_instances(Models.flower_mesh(color),flowers)

## Fixed landmarks sit outside the buildable yard. Their small parts are shared
## meshes; the rotor is the only animated scenery.
func _create_mill(parent: Node3D) -> void:
	_contact_shadow(parent,Vector3(-7.3,-0.105,-6.9),Vector2(1.05,1.05))
	var mill := Node3D.new()
	mill.position = Vector3(-7.3,-0.10,-6.9)
	parent.add_child(mill)
	var plaster := Models.mineral_surface(Color("#d4bd8e"),true)
	var timber := Models.surface(Models.material(Color("#805b39"),0.9),"barn-wood.png","wood-normal.png",0.45)
	var roof := Models.material(Color("#8f4f37"),0.84)
	var trim := Models.material(Color("#55402e"),0.86)
	var canvas := Models.material(Color("#e7d7ac"),0.96)
	var tower_mesh := CylinderMesh.new()
	tower_mesh.bottom_radius = 0.68
	tower_mesh.top_radius = 0.39
	tower_mesh.height = 1.65
	tower_mesh.radial_segments = 8
	var tower := MeshInstance3D.new()
	tower.mesh = tower_mesh
	tower.material_override = plaster
	tower.position.y = 0.83
	mill.add_child(tower)
	Models.cylinder(mill,0.73,0.17,Vector3(0,0.085,0),trim)
	Models.cylinder(mill,0.45,0.11,Vector3(0,1.58,0),trim)
	var cap_mesh := CylinderMesh.new()
	cap_mesh.bottom_radius = 0.55
	cap_mesh.top_radius = 0.10
	cap_mesh.height = 0.47
	cap_mesh.radial_segments = 8
	var cap := MeshInstance3D.new()
	cap.mesh = cap_mesh
	cap.material_override = roof
	cap.position.y = 1.86
	mill.add_child(cap)
	Models.box(mill,Vector3(0.29,0.53,0.08),Vector3(0,0.34,0.60),trim)
	Models.box(mill,Vector3(0.21,0.44,0.035),Vector3(0,0.32,0.65),timber)
	var face := Node3D.new()
	face.rotation.y = 0.52
	mill.add_child(face)
	wind_rotor = Node3D.new()
	wind_rotor.position = Vector3(0,1.56,0.53)
	face.add_child(wind_rotor)
	for blade in range(4):
		var sail := Node3D.new()
		sail.rotation.z = blade*PI/2.0 + 0.30
		wind_rotor.add_child(sail)
		Models.box(sail,Vector3(0.065,1.12,0.065),Vector3(0,0.56,0),timber)
		Models.box(sail,Vector3(0.25,0.60,0.025),Vector3(0.15,0.80,0),canvas)
		for rib in range(3):
			Models.box(sail,Vector3(0.34,0.035,0.045),Vector3(0.13,0.53+rib*0.27,0.025),timber)
	Models.cylinder(wind_rotor,0.12,0.18,Vector3.ZERO,trim).rotation.x = PI/2.0
func _pond_surface(parent: Node3D, at: Vector3, outer: float, inner: float, height: float, mat: Material, outer_drop: float = 0.0) -> void:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in range(28):
		var a := TAU*float(i)/28.0
		var b := TAU*float(i+1)/28.0
		var pa := 1.0 + 0.10*sin(a*3.0) + 0.05*cos(a*5.0)
		var pb := 1.0 + 0.10*sin(b*3.0) + 0.05*cos(b*5.0)
		var v0 := Vector3(cos(a)*1.65*outer*pa,height-outer_drop,sin(a)*1.05*outer*pa)
		var v1 := Vector3(cos(b)*1.65*outer*pb,height-outer_drop,sin(b)*1.05*outer*pb)
		var v2 := Vector3(cos(a)*1.65*inner*pa,height,sin(a)*1.05*inner*pa)
		var v3 := Vector3(cos(b)*1.65*inner*pb,height,sin(b)*1.05*inner*pb)
		for v in [v0,v1,v2,v1,v3,v2]:
			tool.set_normal(Vector3.UP)
			tool.set_uv(Vector2(v.x,v.z)/0.65)
			tool.add_vertex(v)
	var mesh := MeshInstance3D.new()
	mesh.mesh = tool.commit()
	mesh.material_override = mat
	mesh.position = at
	mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mesh)

func _update_pond_weather(weather: int) -> void:
	if not is_instance_valid(pond_material):
		return
	var profile: Dictionary = {}
	if weather >= 0 and weather < water_profiles.size() and water_profiles[weather] is Dictionary:
		profile = water_profiles[weather]
	pond_material.set_shader_parameter("wind",float(profile.get("wind",45))/100.0)
	pond_material.set_shader_parameter("rain",float(profile.get("ripple",0))/100.0)

func _create_pond(parent: Node3D, at: Vector3) -> void:
	var bank := Models.surface(Models.material(Color("#b5aa92"),0.98),"loam-albedo.png","loam-normal.png",0.7)
	bank.cull_mode = BaseMaterial3D.CULL_DISABLED
	var water := ShaderMaterial.new()
	water.shader = preload("res://pond.gdshader")
	pond_material = water
	var profiles: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://water_surfaces.json"))
	if profiles is Array:
		water_profiles = profiles
	_update_pond_weather(career.weather_for_day(career.day))
	_pond_surface(parent,at,1.13,0.91,0.035,bank,0.055)
	_pond_surface(parent,at,0.93,0.0,0.025,water)
	var reeds: Array[Transform3D] = []
	var random := RandomNumberGenerator.new()
	random.seed = 5401
	for cluster in range(6):
		var angle := TAU*float(cluster)/6.0 + 0.2
		var center := at+Vector3(cos(angle)*1.60,0.03,sin(angle)*1.0)
		for j in range(4):
			var pos := center + Vector3(random.randf_range(-0.12,0.12),0,random.randf_range(-0.12,0.12))
			var basis := Basis(Vector3.UP,random.randf_range(0,TAU)).scaled(Vector3.ONE*random.randf_range(1.3,2.2))
			reeds.append(Transform3D(basis,pos))
	_instances(meadow_tuft,reeds,parent)
	var stones := SphereMesh.new()
	stones.radius = 1.0
	stones.height = 2.0
	stones.radial_segments = 7
	stones.rings = 3
	stones.material = Models.material(Color("#777568"),0.97)
	var rocks: Array[Transform3D] = []
	for i in range(20):
		var angle := TAU*float(i)/20.0
		var pos := at + Vector3(cos(angle)*1.72,0.045,sin(angle)*1.10)
		var basis := Basis(Vector3.UP,random.randf_range(0,TAU)).scaled(Vector3(
			random.randf_range(0.06,0.14),random.randf_range(0.035,0.08),random.randf_range(0.06,0.12)))
		rocks.append(Transform3D(basis,pos))
	_instances(stones,rocks,parent)
	var stalk := CylinderMesh.new()
	stalk.top_radius = 0.016
	stalk.bottom_radius = 0.020
	stalk.height = 0.55
	stalk.radial_segments = 5
	stalk.material = Models.material(Color("#627b42"),0.96)
	var seed_head := CylinderMesh.new()
	seed_head.top_radius = 0.038
	seed_head.bottom_radius = 0.043
	seed_head.height = 0.18
	seed_head.radial_segments = 6
	seed_head.material = Models.material(Color("#795033"),0.95)
	var stems: Array[Transform3D] = []
	var heads: Array[Transform3D] = []
	for cluster in range(3):
		var center := at + Vector3(-1.45+cluster*1.35,0.29,-0.72+0.15*cluster)
		for j in range(3):
			var pos := center + Vector3(random.randf_range(-0.12,0.12),0,random.randf_range(-0.08,0.08))
			stems.append(Transform3D(Basis.IDENTITY,pos))
			heads.append(Transform3D(Basis.IDENTITY,pos+Vector3.UP*0.27))
	_instances(stalk,stems,parent)
	_instances(seed_head,heads,parent)
	var dock := Node3D.new()
	dock.position = at + Vector3(-0.45,0.07,0.90)
	parent.add_child(dock)
	var plank := Models.surface(Models.material(Color.WHITE,0.93),"timber-albedo.png","wood-normal.png",0.35)
	for i in range(6):
		Models.box(dock,Vector3(0.70,0.055,0.15),Vector3(0,0,-0.42+i*0.17),plank)
	for x in [-0.28,0.28]:
		Models.cylinder(dock,0.035,0.32,Vector3(x,-0.10,-0.38),plank)

func _clear(node: Node) -> void:
	for child in node.get_children():
		node.remove_child(child)
		child.queue_free()

func _refresh(note: String = "") -> void:
	_sync_tray_projects_button()
	_update_homestead_stage()
	if career.can_level_up():
		note += (" · " if not note.is_empty() else "") + "Level %d ready" % (career.level()+1)
	_draw_plots()
	_draw_infrastructure()
	_draw_buildings()
	if not driving and not farm_working:
		_draw_rover_preview()
	var weather: int = career.weather_for_day(career.day)
	var base := 0.75 if weather == Career.RAIN else (0.12 if weather == Career.HOT else 0.25)
	soil_moisture = minf(1.0,base + 0.65 * float(career.plots.count("watered")) / float(career.plots.size()))
	_update_soil()
	_update_track(base)
	_update_weather_scene()
	if overview_active:
		_draw_overview_markers()
		overview_focus = _overview_center()
		farm_focus = overview_focus
		overview_zoom_value = _overview_zoom()
		farm_zoom = overview_zoom_value
		_apply_farm_camera()
	_update_hud(note)

func _draw_infrastructure() -> void:
	var key := str(career.open_plots(),":",career.machines,":",career.buildings)
	if key == infrastructure_key:
		return
	infrastructure_key = key
	_clear(infrastructure)
	if career.open_plots() >= 3:
		var concrete := Models.mineral_surface(Color("#8d9289"))
		var metal := Models.material(Color("#879392"),0.42,0.7)
		for i in range(2 if career.open_plots() >= 5 else 1):
			var at := Vector3(7.1+i*1.35,0,-2.2)
			Models.cylinder(infrastructure,0.56,0.12,at+Vector3.UP*0.02,concrete)
			Models.cylinder(infrastructure,0.47,1.85,at+Vector3.UP*0.95,metal)
			var cap := SphereMesh.new()
			cap.radius = 0.47
			cap.height = 0.38
			var top := MeshInstance3D.new()
			top.mesh = cap
			top.material_override = metal
			top.position = at+Vector3.UP*1.88
			infrastructure.add_child(top)
	if career.has_farm_machine("pump"):
		var pipe := Models.material(Color("#477c8a"),0.55,0.35)
		Models.box(infrastructure,Vector3(9.1,0.06,0.06),Vector3(0,0.05,2.0),pipe)
		Models.box(infrastructure,Vector3(0.38,0.28,0.3),Vector3(-4.4,0.15,2.0),pipe)
	if career.has_farm_machine("harvester"):
		var paint := Models.material(Color("#c19a39"),0.53,0.35)
		var tire := Models.material(Color("#292e2c"),0.95)
		Models.box(infrastructure,Vector3(1.0,0.47,0.65),Vector3(-7.1,0.44,0.1),paint)
		Models.box(infrastructure,Vector3(0.43,0.38,0.55),Vector3(-7.0,0.83,0.1),paint)
		for z in [-0.29,0.49]:
			var wheel := Models.cylinder(infrastructure,0.23,0.14,Vector3(-7.1,0.23,z),tire)
			wheel.rotation.x = PI/2

func _visible_plot_count() -> int:
	return Career.PLOT_COUNT if career.level() >= 7 else (9 if career.level() >= 4 else 6)

## Larger holdings show denser rows while keeping the same bounded mesh budget.
func _crop_columns(plot: int) -> int:
	var columns := 3
	var capacity := 1
	while capacity < career.plot_yield(plot) and columns < 6:
		capacity *= 2
		columns += 1
	return columns

## Reuse a small palette of surface materials. Watering changes the selected
## bed immediately; rain affects every bed. The response comes from Blood.
func _plot_surfaces(state: String) -> Array:
	var weather: int = career.weather_for_day(career.day)
	var wetness := 0.75 if weather == Career.RAIN else (0.12 if weather == Career.HOT else 0.25)
	if state == "watered":
		wetness += 0.55
	elif state == "ripe":
		wetness += 0.10
	var index := clampi(roundi(wetness * 20.0) * 5, 0, 100)
	if plot_surface_cache.has(index):
		return plot_surface_cache[index]
	var shade := 1.0 - float(index) * 0.0048
	var roughness := 0.98 - float(index) * 0.0028
	var normal_strength := 0.75 - float(index) * 0.0035
	var chroma := 1.0 - float(index) * 0.0022
	var film := maxf(0.0,(float(index)-15.0)/85.0)
	if soil_response.size() == 101 and soil_response[index] is Dictionary:
		shade = float(soil_response[index].get("brightness", 100)) / 100.0
		roughness = float(soil_response[index].get("roughness", 98)) / 100.0
		normal_strength = float(soil_response[index].get("soil_normal", 75)) / 100.0
		chroma = float(soil_response[index].get("soil_chroma", 100)) / 100.0
		film = float(soil_response[index].get("soil_film", film*100.0)) / 100.0
	var surface := ShaderMaterial.new()
	surface.shader = preload("res://loam.gdshader")
	surface.set_shader_parameter("loam_color",load("res://assets/loam-albedo.png"))
	surface.set_shader_parameter("loam_normal",load("res://assets/loam-normal.png"))
	surface.set_shader_parameter("variation",load("res://assets/meadow-variation.png"))
	surface.set_shader_parameter("brightness",shade)
	surface.set_shader_parameter("chroma",chroma)
	surface.set_shader_parameter("surface_roughness",roughness)
	surface.set_shader_parameter("relief",normal_strength)
	surface.set_shader_parameter("wetness",film)
	var pair := [surface, surface]
	plot_surface_cache[index] = pair
	return pair

# Share draw calls for soil pieces with the same mesh and moisture material.
func _queue_plot_surface(groups: Dictionary, mesh: Mesh, material: Material, transform: Transform3D) -> void:
	var key := str(mesh.get_instance_id()) + ":" + str(material.get_instance_id())
	if not groups.has(key):
		groups[key] = {"mesh": mesh, "material": material, "transforms": []}
	groups[key].transforms.append(transform)

func _draw_plots() -> void:
	expansion_root.visible = career.level() >= 4
	industrial_root.visible = career.level() >= 7
	# Selection and camera movement do not change the crop or soil meshes.
	var geometry_key := str(career.plots,":",career.plot_crops,":",career.growth_left,":",career.plot_seed_choices,":",career.level(),":",
		career.weather_for_day(career.day),":",career.next_weather(),":",career.building_level("irrigation"),":",career.sales > 0,":",_first_harvest_plot())
	if geometry_key == plot_geometry_key:
		_draw_plot_selection()
		return
	plot_geometry_key = geometry_key
	_clear(plots_root)
	crop_motion_entries.clear()
	var border := Models.material(Color("#eacb76"),0.7)
	var lock_mat := Models.material(Color("#796742"),0.95)
	var survey_mat := Models.material(Color(0.78,0.65,0.34,0.32),0.95)
	survey_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	var next_locked := _next_locked()
	var task_markers := _task_badge_indices()
	var soil_groups: Dictionary = {}
	if plot_base_mesh == null:
		plot_base_mesh = BoxMesh.new()
		plot_base_mesh.size = Vector3.ONE
	var wild_grass: Array[Transform3D] = []
	var clods: Array[Transform3D] = []
	var mulch: Array[Transform3D] = []
	var stones: Array[Transform3D] = []
	var field_boards: Array[Transform3D] = []
	var field_caps: Array[Transform3D] = []
	var wet_channels: Array[Transform3D] = []
	var scatter := RandomNumberGenerator.new()
	scatter.seed = 704
	for i in range(_visible_plot_count()):
		var at: Vector3 = PLOT_POS[i]
		var state: String = career.plots[i]
		if state == "locked":
			# Untended land has grass until it is purchased and cultivated.
			for n in range(24):
				var pos := at + Vector3(scatter.randf_range(-1.13,1.13),-0.11,scatter.randf_range(-1.10,1.10))
				var basis := Basis(Vector3.UP,scatter.randf_range(0,TAU)).scaled(Vector3.ONE*scatter.randf_range(0.65,1.2))
				wild_grass.append(Transform3D(basis,pos))
			# Survey stakes mark future land without making it look cultivated.
			if i == next_locked:
				# A light survey overlay shows the footprint of the next expansion.
				Models.box(plots_root,Vector3(2.48,0.012,2.42),at+Vector3(0,-0.082,0),survey_mat)
				for side in [-1,1]:
					for n in range(5):
						var along := -1.05+float(n)*0.52
						Models.box(plots_root,Vector3(0.30,0.025,0.045),at+Vector3(along,-0.095,side*1.23),lock_mat)
						Models.box(plots_root,Vector3(0.045,0.025,0.30),at+Vector3(side*1.26,-0.095,along),lock_mat)
					for end in [-1,1]:
						Models.box(plots_root,Vector3(0.10,0.28,0.10),at+Vector3(side*1.19,0.01,end*1.16),lock_mat)
				var flag_at := at+Vector3(-1.18,-0.10,-1.15)
				Models.box(plots_root,Vector3(0.065,0.57,0.065),flag_at+Vector3.UP*0.23,lock_mat)
				Models.box(plots_root,Vector3(0.28,0.16,0.035),flag_at+Vector3(0.15,0.47,0),border)
		else:
			# Batch the timber edging and corner caps across owned beds.
			for side in [-1,1]:
				field_boards.append(Transform3D(Basis.from_scale(Vector3(2.72,0.105,0.075)),at+Vector3(0,0.012,side*1.30)))
				field_boards.append(Transform3D(Basis(Vector3.UP,PI/2).scaled_local(Vector3(2.60,0.105,0.075)),at+Vector3(side*1.36,0.012,0)))
				for end in [-1,1]:
					var corner := at+Vector3(side*1.36,0.025,end*1.30)
					field_boards.append(Transform3D(Basis.from_scale(Vector3(0.12,0.19,0.12)),corner))
					field_caps.append(Transform3D(Basis.from_scale(Vector3(0.13,0.025,0.13)),corner+Vector3.UP*0.10))
			if state == "empty" and career.plot_seed_choices.has(str(i)):
				_add_plot_plan_marker(at,career.crop_for_plot(i),lock_mat)
			var surfaces := _plot_surfaces(state)
			_queue_plot_surface(soil_groups,plot_base_mesh,surfaces[0],
				Transform3D(Basis.from_scale(Vector3(2.7,0.12,2.6)),at+Vector3(0,-0.045,0)))
			_queue_plot_surface(soil_groups,bank_meshes[i % bank_meshes.size()],surfaces[0],Transform3D(Basis.IDENTITY,at))
			_queue_plot_surface(soil_groups,bed_meshes[i % bed_meshes.size()],surfaces[1],Transform3D(Basis.IDENTITY,at))
			# Small aggregates catch the light at the ridge and in the furrows.
			# Batch them across plots instead of creating a node for each pebble.
			for n in range(36):
				var x := scatter.randf_range(-1.17, 1.17)
				var row := n % 3
				var z := -0.82 + row * 0.82 + scatter.randf_range(-0.36, 0.36)
				var height := Models.bed_height(x, z, row, i % bed_meshes.size())
				var radius := scatter.randf_range(0.013, 0.038)
				var basis := Basis(Vector3.UP, scatter.randf_range(0, TAU)).scaled_local(
					Vector3(radius * 1.35, radius * 0.48, radius))
				var detail := Transform3D(basis, at + Vector3(x, height + 0.002, z))
				if n % 7 == 0:
					stones.append(detail)
				else:
					clods.append(detail)
			if state in ["planted","watered","ripe"]:
				# Residue lies on the soil between plants. Keep its random stream
				# separate so adding detail never rearranges the rest of the field.
				var residue_rng := RandomNumberGenerator.new()
				residue_rng.seed = 8143 + i * 29
				for n in range(12):
					var row := n % 3
					var x := residue_rng.randf_range(-1.12, 1.12)
					var z := -0.82 + row * 0.82 + residue_rng.randf_range(-0.20, 0.20)
					var y := Models.bed_height(x, z, row, i % bed_meshes.size())
					var basis := Basis(Vector3.UP, residue_rng.randf_range(0, TAU)).scaled_local(
						Vector3.ONE * residue_rng.randf_range(0.72, 1.18))
					mulch.append(Transform3D(basis, at + Vector3(x, y + 0.003, z)))
				var multi := MultiMesh.new()
				multi.transform_format = MultiMesh.TRANSFORM_3D
				var crop: int = career.plot_crops[i]
				multi.mesh = seedling_meshes[crop] if state == "planted" else (crop_ripe_meshes[crop] if state == "ripe" else crop_small_meshes[crop])
				var columns := _crop_columns(i)
				multi.instance_count = columns * 3
				var scale_factor := 1.0 if state == "planted" else (0.68 if state == "watered" else 1.0)
				# Stable variation keeps each row natural as the crop grows.
				# Seed per plot so refreshing the scene never rearranges plants.
				var crop_rng := RandomNumberGenerator.new()
				var rest: Array[Transform3D] = []
				crop_rng.seed = 9013+i*137+crop*31
				for n in range(multi.instance_count):
					var angle := float(n)*2.4+crop_rng.randf_range(-0.35,0.35)
					var size := scale_factor*crop_rng.randf_range(0.90,1.08)
					var spread := 3.0 / float(columns)
					var basis := Basis(Vector3.UP,angle).scaled_local(Vector3(size*spread,size,size*spread))
					var local_x := lerpf(-0.79,0.79,float(n%columns)/float(columns-1)) + crop_rng.randf_range(-0.035,0.035)
					var row := int(n/columns)
					var local_z := -0.82+row*0.82+crop_rng.randf_range(-0.045,0.045)
					var soil_y := Models.bed_height(local_x,local_z,row,i % bed_meshes.size())
					var pos := at+Vector3(local_x,soil_y-0.015,local_z)
					var transform := Transform3D(basis,pos)
					rest.append(transform)
					multi.set_instance_transform(n,transform)
				var instance := MultiMeshInstance3D.new()
				instance.multimesh = multi
				plots_root.add_child(instance)
				crop_motion_entries.append({"mesh":multi,"rest":rest,"crop":crop,"position":at,"maturing":false,
					"watered":state == "watered","growth_days":int(career.crop_rule(crop).days),"growth_left":int(career.growth_left[i]),
					"angle":0.0,"velocity":0.0})
			if state == "watered":
				for channel in [-0.41,0.41]:
					for patch in range(3):
						var offset := Vector3(-0.78+float(patch)*0.78,0.024,float(channel))
						var size := Vector3(0.35+0.025*sin(float(i+patch)),1,0.065)
						wet_channels.append(Transform3D(Basis.IDENTITY.scaled(size),at+offset))
		if i in task_markers:
			# One marker per job keeps a large farm readable.
			var badge := Sprite3D.new()
			badge.texture = TASK_HARVEST if state == "ripe" else TASK_WATER
			badge.billboard = BaseMaterial3D.BILLBOARD_ENABLED
			badge.pixel_size = 0.0095
			badge.shaded = false
			badge.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			badge.position = at+TASK_BADGE_OFFSET
			plots_root.add_child(badge)
			var count: int = career.plots.count(state)
			if count > 1:
				var amount := Label3D.new()
				amount.text = "×%d" % count
				amount.font_size = 26
				amount.pixel_size = 0.007
				amount.outline_size = 6
				amount.billboard = BaseMaterial3D.BILLBOARD_ENABLED
				amount.modulate = Color("#fff1c6")
				amount.outline_modulate = Color("#34432d")
				amount.position = badge.position+Vector3.UP*0.32
				plots_root.add_child(amount)
	for group in soil_groups.values():
		var transforms: Array[Transform3D] = []
		transforms.assign(group.transforms)
		_instances(group.mesh,transforms,plots_root,true,group.material)
	if not wild_grass.is_empty():
		_instances(meadow_tuft,wild_grass,plots_root)
	if not clods.is_empty():
		_instances(soil_aggregate,clods,plots_root)
	if not mulch.is_empty():
		_instances(mulch_detail,mulch,plots_root,false)
	if not stones.is_empty():
		_instances(pale_aggregate,stones,plots_root)
	if not wet_channels.is_empty():
		_instances(wet_furrow,wet_channels,plots_root,false)
	if not field_boards.is_empty():
		if field_timber == null:
			field_timber = BoxMesh.new()
			field_timber.size = Vector3.ONE
			field_timber.material = Models.surface(Models.material(Color("#c8ab80"),0.94),"timber-albedo.png","wood-normal.png",0.45)
			field_fastener = BoxMesh.new()
			field_fastener.size = Vector3.ONE
			field_fastener.material = Models.material(Color("#695c47"),0.72,0.30)
		_instances(field_timber,field_boards,plots_root)
		_instances(field_fastener,field_caps,plots_root,false)
	_draw_plot_selection()

## A small crop sign marks a plot with an individual seed plan.
func _add_plot_plan_marker(at: Vector3, crop: int, timber: StandardMaterial3D) -> void:
	var corner := at + Vector3(1.12,0,-1.12)
	Models.box(plots_root,Vector3(0.055,0.42,0.055),corner+Vector3.UP*0.21,timber)
	var icon := Sprite3D.new()
	icon.texture = load("res://assets/crop-%s.png" % ["tomato","beans","rice"][crop]) as Texture2D
	icon.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	# Keep the plan readable when the farm map is zoomed out.
	icon.fixed_size = true
	icon.pixel_size = 0.0009
	icon.shaded = false
	icon.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	icon.position = corner+Vector3.UP*0.57
	plots_root.add_child(icon)

## Rebuild only the small selection layer when the player changes plots.
func _draw_plot_selection() -> void:
	if rover_target_id > 0:
		var target_key := "rover:%d:%d:%d:%s:%d" % [rover_target_id,rover_target_kind,rover_target_plot,str(career.plots),career.coins]
		if target_key == plot_selection_key:
			return
		plot_selection_key = target_key
		_clear(plot_selection_root)
		var eligible := Models.material(Color("#b6e46d"),0.8)
		var chosen := Models.material(Color("#edc45e"),0.8)
		for index in range(_visible_plot_count()):
			if not _rover_target_valid(index):
				continue
			var at: Vector3 = PLOT_POS[index]
			var border := chosen if index == rover_target_plot else eligible
			for side in [-1,1]:
				Models.box(plot_selection_root,Vector3(2.78,0.035,0.075),at+Vector3(0,0.045,side*1.32),border)
				Models.box(plot_selection_root,Vector3(0.075,0.035,2.65),at+Vector3(side*1.38,0.045,0),border)
		return
	if plot_group_mode:
		var group_key := "group:" + str(plot_group,":",selected,":",career.plot_seed_choices,":",career.selected_crop)
		if group_key == plot_selection_key:
			return
		plot_selection_key = group_key
		_clear(plot_selection_root)
		var marked := Models.material(Color("#b6e46d"),0.8)
		var cursor := Models.material(Color("#edc45e"),0.8)
		for index in range(_visible_plot_count()):
			if not index in plot_group and index != selected:
				continue
			var at: Vector3 = PLOT_POS[index]
			var border := marked if index in plot_group else cursor
			for side in [-1,1]:
				Models.box(plot_selection_root,Vector3(2.78,0.035,0.075),at+Vector3(0,0.045,side*1.32),border)
				Models.box(plot_selection_root,Vector3(0.075,0.035,2.65),at+Vector3(side*1.38,0.045,0),border)
			if index in plot_group and career.plots[index] == "empty":
				var seed := Sprite3D.new()
				seed.texture = load("res://assets/crop-%s.png" % ["tomato","beans","rice"][career.crop_for_plot(index)]) as Texture2D
				seed.billboard = BaseMaterial3D.BILLBOARD_ENABLED
				seed.pixel_size = 0.0038
				seed.shaded = false
				seed.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
				seed.position = at+TASK_BADGE_OFFSET
				plot_selection_root.add_child(seed)
		return
	var state := str(career.plots[selected]) if selected >= 0 and selected < career.plots.size() else ""
	var guide_plot := _first_harvest_plot()
	var key := str(selected,":",selected_yard_slot,":",selected_building_slot,":",state,":",career.level(),":",_next_locked(),":",career.building_level("irrigation"),":",career.sales > 0,":",guide_plot,":",career.lesson_step,":",manual_plot_selection)
	if state == "empty":
		key += ":%d:%s" % [career.crop_for_plot(selected),str(career.coins >= career.seed_cost(selected))]
	if key == plot_selection_key:
		return
	plot_selection_key = key
	_clear(plot_selection_root)
	if selected_yard_slot >= 0 or selected_building_slot >= 0 or state.is_empty():
		return
	if guide_plot >= 0:
		_add_harvest_guide(PLOT_POS[guide_plot],str(career.plots[guide_plot]))
	var at: Vector3 = PLOT_POS[selected]
	var border := Models.material(Color("#eacb76"),0.7)
	for side in [-1,1]:
		for end in [-1,1]:
			Models.box(plot_selection_root,Vector3(0.40,0.035,0.055),at+Vector3(side*1.30,0.045,end*1.42),border)
			Models.box(plot_selection_root,Vector3(0.055,0.035,0.38),at+Vector3(side*1.48,0.045,end*1.25),border)
	if state != "locked":
		_add_selected_plot_sign(at,selected+1)
	if state == "empty" and career.coins >= career.seed_cost(selected):
		_add_planting_preview(at,selected)
	if state == "empty" and manual_plot_selection and career.level() >= 2:
		# The selected bed exposes a seed handle for painting a planting plan.
		var seed := Sprite3D.new()
		seed.texture = load("res://assets/crop-%s.png" % ["tomato","beans","rice"][career.crop_for_plot(selected)]) as Texture2D
		seed.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		seed.pixel_size = 0.0038
		seed.shaded = false
		seed.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		seed.position = at+TASK_BADGE_OFFSET
		plot_selection_root.add_child(seed)
	# The guide or a job badge already identifies this task on the bed.
	var needs_task := (state == "ripe" or (state == "planted" and career.building_level("irrigation") < 2)) and guide_plot != selected and not selected in _task_badge_indices()
	if needs_task or state == "locked":
		var task := Label3D.new()
		if needs_task:
			task.text = "Harvest" if state == "ripe" else "Water"
		else:
			task.text = "Open in order" if selected != _next_locked() else ("Sell first" if career.sales < 1 else ("Level %d" % Career.PLOT_LEVELS[selected] if career.level() < Career.PLOT_LEVELS[selected] else "%d coins" % Career.PLOT_COSTS[selected]))
		task.font_size = 30 if needs_task else 40
		task.pixel_size = 0.008 if needs_task else 0.010
		task.outline_size = 7
		task.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		task.modulate = (Color("#ffe29a") if state == "ripe" else Color("#b7eaff")) if needs_task else Color("#fff1c6")
		task.outline_modulate = Color("#33432d")
		task.position = at + Vector3.UP*(0.52 if needs_task else 0.28)
		plot_selection_root.add_child(task)

## A translucent preview uses the same spacing and crop mesh as planting.
func _add_planting_preview(at: Vector3, plot: int) -> void:
	var crop := career.crop_for_plot(plot)
	if crop >= seedling_preview_meshes.size():
		return
	var transforms: Array[Transform3D] = []
	var columns := _crop_columns(plot)
	for row in range(3):
		for column in range(columns):
			var x := lerpf(-0.79,0.79,float(column)/float(columns-1))
			var z := -0.82+row*0.82
			var y := Models.bed_height(x,z,row,plot % bed_meshes.size())
			var basis := Basis(Vector3.UP,float(row*columns+column)*2.4).scaled_local(Vector3(3.0/columns,1.0,3.0/columns))
			transforms.append(Transform3D(basis,at+Vector3(x,y-0.015,z)))
	_instances(seedling_preview_meshes[crop],transforms,plot_selection_root,false)

## Mark one useful plot while the player explores during the first harvest.
func _first_harvest_plot() -> int:
	if career.level() != 1 or career.lesson_hidden or career.lesson_step > 3:
		return -1
	var wanted := ["empty","planted","","ripe"][career.lesson_step] as String
	if wanted.is_empty() or (wanted == "planted" and career.next_weather() == Career.RAIN):
		return -1
	for i in range(career.plots.size()):
		if career.plots[i] == wanted and (wanted != "empty" or career.coins >= career.seed_cost(i)):
			return i
	return -1

## Find the crop that the first growth step will advance, even if the player
## has since selected another plot.
func _first_growth_plot() -> int:
	if career.level() != 1 or career.lesson_hidden or career.lesson_step != 2:
		return -1
	var watered: int = career.plots.find("watered")
	if watered >= 0:
		return watered
	return career.plots.find("planted") if career.next_weather() == Career.RAIN else -1

func _add_harvest_guide(at: Vector3, state: String) -> void:
	var rim := Models.material(Color("#edc45e"),0.8)
	for side in [-1,1]:
		Models.box(plot_selection_root,Vector3(2.65,0.035,0.065),at+Vector3(0,0.055,side*1.30),rim)
		Models.box(plot_selection_root,Vector3(0.065,0.035,2.60),at+Vector3(side*1.32,0.055,0),rim)
	var label := Sprite3D.new()
	var plot := _first_harvest_plot()
	if state == "empty" and plot >= 0:
		label.texture = load("res://assets/crop-%s.png" % ["tomato","beans","rice"][career.crop_for_plot(plot)]) as Texture2D
	else:
		label.texture = TASK_WATER if state == "planted" else TASK_HARVEST
	label.pixel_size = 0.56 / maxf(1.0,float(label.texture.get_width()))
	label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	label.shaded = false
	label.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	label.render_priority = 2
	label.position = at + Vector3.UP*0.68
	plot_selection_root.add_child(label)
	var backing := Sprite3D.new()
	backing.texture = _guide_badge_texture()
	backing.pixel_size = 0.78 / 96.0
	backing.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	backing.shaded = false
	backing.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	backing.render_priority = 1
	label.add_child(backing)
	harvest_guide_label = label

## Cache the small map badge so changing plots does not allocate textures.
func _guide_badge_texture() -> ImageTexture:
	if guide_badge_texture != null:
		return guide_badge_texture
	var image := Image.create(96,96,false,Image.FORMAT_RGBA8)
	for y in range(96):
		for x in range(96):
			var radius := Vector2(float(x)-47.5,float(y)-47.5).length()
			var alpha := 1.0 - smoothstep(45.5,47.5,radius)
			var tint := Color("#edc45e") if radius > 39.0 else Color("#294331")
			tint.a = alpha
			image.set_pixel(x,y,tint)
	guide_badge_texture = ImageTexture.create_from_image(image)
	return guide_badge_texture

## The guide badge selects the action shown in the farm card.
func _harvest_guide_at_screen(screen: Vector2) -> int:
	if selected_yard_slot >= 0 or selected_building_slot >= 0 or plot_group_mode or not is_instance_valid(camera):
		return -1
	var index := _first_harvest_plot()
	if index < 0:
		return -1
	var sign: Vector3 = PLOT_POS[index] + Vector3.UP*0.68
	if camera.is_position_behind(sign):
		return -1
	var center := camera.unproject_position(sign)
	var width := 66.0 if portrait and career.plots[index] == "empty" else (44.0 if portrait else 36.0)
	return index if Rect2(center-Vector2(width,24),Vector2(width*2,48)).has_point(screen) else -1

## A single sign anchors the selected plot to its action bar at farm scale.
func _add_selected_plot_sign(at: Vector3, number: int) -> void:
	var sign := Node3D.new()
	sign.position = at + Vector3(-1.25,0.03,1.38)
	sign.rotation.y = 0.5
	plot_selection_root.add_child(sign)
	var timber := Models.material(Color("#705136"),0.9)
	var face := Models.material(Color("#344d38"),0.8)
	var rim := Models.material(Color("#e4bd61"),0.7)
	Models.box(sign,Vector3(0.07,0.52,0.07),Vector3(0,0.26,0),timber)
	Models.box(sign,Vector3(0.54,0.34,0.10),Vector3(0,0.53,0),rim)
	Models.box(sign,Vector3(0.47,0.27,0.025),Vector3(0,0.53,0.057),face)
	var label := Label3D.new()
	label.text = str(number)
	label.font_size = 28
	label.pixel_size = 0.007
	label.modulate = Color("#fff1c6")
	label.position = Vector3(0,0.53,0.076)
	label.outline_size = 0
	sign.add_child(label)

func _update_soil() -> void:
	var index := clampi(roundi(soil_moisture*100.0),0,100)
	var shade := lerpf(1.0,0.52,soil_moisture)
	var roughness := lerpf(0.98,0.70,soil_moisture)
	if soil_response.size() == 101 and soil_response[index] is Dictionary:
		shade = float(soil_response[index].get("brightness",100))/100.0
		roughness = float(soil_response[index].get("roughness",98))/100.0
	soil_material.albedo_color = Color(shade,shade,shade)
	soil_material.roughness = roughness
	var normal_strength := 0.75 - soil_moisture * 0.35
	if soil_response.size() == 101 and soil_response[index] is Dictionary:
		normal_strength = float(soil_response[index].get("soil_normal", 75))/100.0
	soil_material.normal_scale = normal_strength
	row_material.albedo_color = soil_material.albedo_color
	row_material.roughness = roughness
	row_material.normal_scale = normal_strength

func _update_track(wetness: float) -> void:
	if not is_instance_valid(track_material) or not is_instance_valid(farm_track_surface):
		return
	var index := clampi(roundi(wetness*100.0),0,100)
	var shade := lerpf(1.0,0.76,wetness)
	var roughness := lerpf(0.98,0.63,wetness)
	if is_instance_valid(meadow_tuft):
		var grass := meadow_tuft.surface_get_material(0) as ShaderMaterial
		if grass:
			var rain: bool = career.weather_for_day(career.day) == Career.RAIN
			grass.set_shader_parameter("breeze_strength",float(vegetation_palette.get("rain_breeze_mm" if rain else "breeze_mm",18))/1000.0)
	if soil_response.size() == 101 and soil_response[index] is Dictionary:
		shade = float(soil_response[index].get("track_brightness",100))/100.0
		roughness = float(soil_response[index].get("track_roughness",98))/100.0
	if is_instance_valid(meadow_material):
		var grass_shade := lerpf(1.0,0.86,wetness)
		var grass_roughness := lerpf(0.96,0.78,wetness)
		if soil_response.size() == 101 and soil_response[index] is Dictionary:
			grass_shade = float(soil_response[index].get("meadow_brightness",100))/100.0
			grass_roughness = float(soil_response[index].get("meadow_roughness",96))/100.0
		meadow_material.set_shader_parameter("tint",Color("#a9bd9e") * Color(grass_shade,grass_shade,grass_shade,1))
		meadow_material.set_shader_parameter("surface_roughness",grass_roughness)
		farm_track_surface.set_shader_parameter("meadow_tint",Color("#a9bd9e") * Color(grass_shade,grass_shade,grass_shade,1))
		if is_instance_valid(footpath_surface):
			footpath_surface.set_shader_parameter("meadow_tint",Color("#a9bd9e") * Color(grass_shade,grass_shade,grass_shade,1))
		if is_instance_valid(yard_gravel_material):
			yard_gravel_material.set_shader_parameter("meadow_tint",Color("#a9bd9e") * Color(grass_shade,grass_shade,grass_shade,1))
			yard_gravel_material.set_shader_parameter("meadow_roughness",grass_roughness)
			yard_gravel_material.set_shader_parameter("yard_back",-10.85 if career.open_build_slots() > 4 else -7.8)
	var tint := Color(shade,shade,shade,1.0)
	track_material.albedo_color = Color("#bdb29c") * tint
	track_material.roughness = roughness
	farm_track_surface.set_shader_parameter("gravel_tint",Color("#bdb29c") * tint)
	farm_track_surface.set_shader_parameter("gravel_roughness",roughness)
	if is_instance_valid(footpath_surface):
		footpath_surface.set_shader_parameter("gravel_tint",Color("#a5987e") * tint)
		footpath_surface.set_shader_parameter("gravel_roughness",roughness)

func _style(background: Color, radius: int) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = background
	box.set_corner_radius_all(radius)
	box.content_margin_left = 16
	box.content_margin_right = 16
	box.content_margin_top = 9
	box.content_margin_bottom = 9
	return box

func _button(text: String) -> Button:
	var button := Button.new()
	button.text = text
	if portrait:
		button.custom_minimum_size.y = 60
	button.add_theme_font_size_override("font_size", 18)
	button.add_theme_stylebox_override("normal",_style(Color("#e5e9d6"),12))
	button.add_theme_stylebox_override("hover",_style(Color("#d2dfb6"),12))
	button.add_theme_stylebox_override("pressed",_style(Color("#bdcf9d"),12))
	button.add_theme_color_override("font_color",Color("#203829"))
	button.add_theme_color_override("font_hover_color",Color("#203829"))
	button.add_theme_color_override("font_focus_color",Color("#203829"))
	button.add_theme_stylebox_override("disabled",_style(Color("#d9ddc9"),12))
	button.add_theme_color_override("font_disabled_color",Color("#59664e"))
	var focus := _style(Color(0,0,0,0),12)
	focus.border_color = Color("#967534")
	focus.set_border_width_all(2)
	button.add_theme_stylebox_override("focus",focus)
	return button

## Compact controls keep the farm visible on both narrow and wide screens.
func _hud_button(text: String, symbol: Texture2D) -> Button:
	var button := _button(text)
	button.icon = symbol
	button.add_theme_font_size_override("font_size",16)
	button.add_theme_constant_override("h_separation",5)
	for state in ["normal","hover","pressed","disabled","focus"]:
		var box := button.get_theme_stylebox(state).duplicate() as StyleBoxFlat
		box.content_margin_left = 8
		box.content_margin_right = 8
		box.content_margin_top = 7
		box.content_margin_bottom = 7
		button.add_theme_stylebox_override(state,box)
	return button

func _create_hud() -> void:
	add_child(hud)
	plot_quick_button = _button("Plant")
	plot_quick_button.focus_mode = Control.FOCUS_NONE
	plot_quick_button.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	plot_quick_button.pressed.connect(_use_plot_quick_action)
	plot_quick_button.hide()
	hud.add_child(plot_quick_button)
	var top := PanelContainer.new()
	top_panel = top
	top.add_theme_stylebox_override("panel",_style(Color("#243c30"),14))
	top.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	top.offset_left = 14
	top.offset_right = -14
	top.offset_top = 12
	top.offset_bottom = 68
	hud.add_child(top)
	var top_row := HBoxContainer.new()
	top.add_child(top_row)
	heading = Button.new()
	heading.flat = true
	heading.alignment = HORIZONTAL_ALIGNMENT_LEFT
	heading.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	heading.add_theme_font_size_override("font_size",21)
	heading.add_theme_color_override("font_color",Color("#fff1c6"))
	heading.add_theme_color_override("font_hover_color",Color("#ffe09a"))
	heading.add_theme_color_override("font_focus_color",Color("#ffe09a"))
	heading.pressed.connect(_open_goals)
	top_row.add_child(heading)
	wallet_button = _hud_button("30",HUD_COIN)
	wallet_button.tooltip_text = "Coins · open crop market"
	wallet_button.pressed.connect(_open_market)
	top_row.add_child(wallet_button)
	forecast_button = _hud_button("Day 1",HUD_SUN)
	forecast_button.tooltip_text = "Open the regional forecast"
	forecast_button.pressed.connect(_open_forecast)
	top_row.add_child(forecast_button)
	build_button = _hud_button("Build",HUD_BUILD)
	build_button.tooltip_text = "Build · B / controller X"
	build_button.pressed.connect(_open_build_hub)
	top_row.add_child(build_button)
	workshop = _hud_button("Studio",HUD_CREATE)
	workshop.tooltip_text = "Create crop products and design rovers · R / controller Y"
	workshop.pressed.connect(_open_create_tray)
	top_row.add_child(workshop)
	reset_view_button = _button("Map")
	reset_view_button.icon = preload("res://assets/ui-map.svg")
	reset_view_button.add_theme_constant_override("h_separation",4)
	reset_view_button.tooltip_text = "Show the whole farm"
	reset_view_button.pressed.connect(_toggle_farm_overview)
	office_button = _button("Farm office")
	office_button.pressed.connect(_open_office)
	# Office is available from the farm menu.
	office_button.visible = false
	top_row.add_child(office_button)
	level_progress = ProgressBar.new()
	level_progress.show_percentage = false
	level_progress.mouse_filter = Control.MOUSE_FILTER_IGNORE
	level_progress.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	level_progress.offset_left = 20
	level_progress.offset_right = -20
	level_progress.offset_top = 68
	level_progress.offset_bottom = 72
	var track := StyleBoxFlat.new()
	track.bg_color = Color("#344d3a")
	track.set_corner_radius_all(2)
	var fill := StyleBoxFlat.new()
	fill.bg_color = Color("#edc45e")
	fill.set_corner_radius_all(2)
	level_progress.add_theme_stylebox_override("background",track)
	level_progress.add_theme_stylebox_override("fill",fill)
	hud.add_child(level_progress)
	# A second, thin track shows the growing day while live time is running.
	# Parenting it to the level track keeps it hidden with the farm header.
	day_progress = ColorRect.new()
	day_progress.mouse_filter = Control.MOUSE_FILTER_IGNORE
	day_progress.anchor_right = 1.0
	day_progress.offset_top = 5
	day_progress.offset_bottom = 8
	day_progress.color = Color("#344d3a")
	day_progress_fill = ColorRect.new()
	day_progress_fill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	day_progress_fill.color = Color("#71c6d6")
	day_progress_fill.anchor_bottom = 1.0
	day_progress.add_child(day_progress_fill)
	day_progress.hide()
	level_progress.add_child(day_progress)
	var bottom := PanelContainer.new()
	bottom_panel = bottom
	# Keep the lower edge anchored while the action column changes height.
	bottom.grow_vertical = Control.GROW_DIRECTION_BEGIN
	bottom.add_theme_stylebox_override("panel",_style(Color("#f5f0dc"),16))
	bottom.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	bottom.offset_left = 14
	bottom.offset_right = -14
	bottom.offset_bottom = -12
	bottom.offset_top = -155
	hud.add_child(bottom)
	var column := VBoxContainer.new()
	action_column = column
	bottom.add_child(column)
	var status_row := HBoxContainer.new()
	column.add_child(status_row)
	hud_subject_icon = TextureRect.new()
	hud_subject_icon.custom_minimum_size = Vector2(48,48)
	hud_subject_icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	hud_subject_icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	hud_subject_icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud_subject_icon.hide()
	status_row.add_child(hud_subject_icon)
	instruction = Label.new()
	instruction.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	instruction.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	instruction.add_theme_font_size_override("font_size",20)
	instruction.add_theme_color_override("font_color",Color("#203829"))
	status_row.add_child(instruction)
	reset_view_button.add_theme_font_size_override("font_size",15)
	status_row.add_child(reset_view_button)
	hud_details_button = _button("Info")
	hud_details_button.add_theme_font_size_override("font_size",15)
	hud_details_button.tooltip_text = "Show or hide task details"
	hud_details_button.pressed.connect(func() -> void:
		hud_details_open = not hud_details_open
		_update_hud_details()
		_fit_farm_hud()
	)
	status_row.add_child(hud_details_button)
	plot_tools_button = _button("Plot tools")
	plot_tools_button.add_theme_font_size_override("font_size",15)
	plot_tools_button.tooltip_text = "Choose seeds or select several plots"
	plot_tools_button.hide()
	plot_tools_button.pressed.connect(func() -> void:
		var available: int = career.plots.count("empty") + career.plots.count("planted") + career.plots.count("ripe")
		if available >= 2 and career.level() >= 2:
			_begin_plot_group()
		else:
			_open_seed_picker()
	)
	status_row.add_child(plot_tools_button)
	single_plot_button = _button("One plot")
	single_plot_button.add_theme_font_size_override("font_size",15)
	single_plot_button.tooltip_text = "Work only the selected plot"
	single_plot_button.visible = false
	single_plot_button.pressed.connect(func() -> void:
		if plot_group_mode:
			_toggle_group_plot(selected)
		elif manual_plot_selection and single_plot_button.text.begins_with("Tend"):
			_tend_farm()
		else:
			_act(true)
	)
	status_row.add_child(single_plot_button)
	lesson_button = _button("Guide")
	lesson_button.add_theme_font_size_override("font_size",15)
	lesson_button.add_theme_stylebox_override("normal",_style(Color("#dce7c7"),10))
	lesson_button.pressed.connect(func() -> void:
		if lesson_button.text.begins_with("Next ·"):
			_open_goals()
		elif career.can_level_up() and selected_yard_slot < 0 and selected_building_slot < 0:
			_level_up()
		elif career.career_milestone_ready() and selected_yard_slot < 0 and selected_building_slot < 0:
			var note: String = career.claim_career_milestone()
			career.save_game()
			_refresh(note)
		elif not career.lesson_hidden and career.lesson_step < LESSON_TITLES.size() and selected_yard_slot < 0 and selected_building_slot < 0:
			_follow_guide()
		elif _product_hud_action() == "batches":
			_open_workshop_batches()
		elif _offer_first_blend() or _product_hud_action() == "make":
			_open_blend_workshop()
		else:
			var goal := _next_farm_goal()
			_go_to_farm_goal(str(goal.action))
	)
	status_row.add_child(lesson_button)
	harvest_progress = HBoxContainer.new()
	harvest_progress.add_theme_constant_override("separation",4)
	harvest_progress.mouse_filter = Control.MOUSE_FILTER_IGNORE
	column.add_child(harvest_progress)
	for i in range(5):
		var segment := ColorRect.new()
		segment.custom_minimum_size = Vector2(0,4)
		segment.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		segment.mouse_filter = Control.MOUSE_FILTER_IGNORE
		harvest_progress.add_child(segment)
	harvest_progress.hide()
	message = Label.new()
	message.add_theme_color_override("font_color",Color("#536444"))
	message.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	column.add_child(message)
	_create_yard_palette(column)
	var buttons := HBoxContainer.new()
	button_row = buttons
	column.add_child(buttons)
	action = _button("Plant seeds")
	action.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	action.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	action.tooltip_text = "Work selected plot · E / controller A"
	action.pressed.connect(_act)
	buttons.add_child(action)
	market_button = _button("Market")
	market_button.tooltip_text = "Sell crops or open the market"
	market_button.pressed.connect(_quick_sell_crops)
	buttons.add_child(market_button)
	land_expand_button = _button("Expand land")
	land_expand_button.visible = false
	land_expand_button.pressed.connect(_preview_next_land)
	buttons.add_child(land_expand_button)
	next_plot_button = _button("Select plots")
	next_plot_button.tooltip_text = "Select or drag across plots to work them together"
	next_plot_button.pressed.connect(func() -> void:
		if plot_group_mode:
			_select_ready_plots()
		else:
			_begin_plot_group()
	)
	buttons.add_child(next_plot_button)
	seeds_button = _button("Seeds")
	seeds_button.tooltip_text = "Choose the crop for the next planting"
	seeds_button.pressed.connect(_open_seed_picker)
	buttons.add_child(seeds_button)
	building_upgrade_button = _button("Upgrade")
	building_upgrade_button.visible = false
	building_upgrade_button.pressed.connect(_upgrade_selected_building)
	buttons.add_child(building_upgrade_button)
	building_design_button = _button("Design")
	building_design_button.tooltip_text = "Change fittings and paint on this building"
	building_design_button.hide()
	building_design_button.pressed.connect(func() -> void:
		if selected_yard_slot >= 0 and not yard_suggested_kind.is_empty():
			_preview_yard_choice(yard_suggested_kind,true)
		elif selected_building_slot >= 0 and not driving and not farm_working and pending_hint.is_empty():
			var index := career.slot_building(selected_building_slot)
			if index >= 0 and str(career.buildings[index].kind) == "workshop":
				if building_design_button.text.begins_with("Batches"):
					_open_workshop_batches()
				elif building_design_button.text == "Make product":
					_open_blend_workshop()
				elif building_design_button.text.begins_with("Make again") or building_design_button.text == "Repeat recipe":
					_repeat_workshop_product()
				else:
					_open_build_customization(selected_building_slot)
			else:
				_open_build_customization(selected_building_slot)
	)
	buttons.add_child(building_design_button)
	building_copy_quick = _button("Copy")
	building_copy_quick.hide()
	building_copy_quick.tooltip_text = "Preview a level 1 copy with the same fittings and paint"
	building_copy_quick.pressed.connect(_copy_selected_building)
	buttons.add_child(building_copy_quick)
	workshop_create_quick = _button("Make product")
	workshop_create_quick.hide()
	workshop_create_quick.tooltip_text = "Open the crop product designer"
	workshop_create_quick.pressed.connect(func() -> void:
		if driving or farm_working or not pending_hint.is_empty():
			return
		if selected_building_slot < 0 and selected_yard_slot < 0 and not farm_home_action.is_empty():
			if _product_hud_action() == "batches":
				_open_workshop_batches()
			elif _product_hud_action() == "make":
				_open_blend_workshop()
		elif selected_building_slot >= 0:
			if workshop_create_quick.text in ["Auto repeat","Repeat on"]:
				_open_workshop_repeat()
			else:
				_open_blend_workshop()
	)
	buttons.add_child(workshop_create_quick)
	building_manage_button = _button("Options")
	building_manage_button.tooltip_text = "Move, upgrade, copy or sell this building. Drag the selected building to move it."
	building_manage_button.visible = false
	building_manage_button.pressed.connect(func() -> void:
		if layout_editing:
			_undo_layout_move()
		elif plot_group_mode:
			_toggle_all_group_plots()
		elif selected_building_slot >= 0:
			var index := career.slot_building(selected_building_slot)
			if index >= 0 and int(career.buildings[index].get("days_left",0)) > 0:
				_confirm_selected_project_finish()
			else:
				building_tools_open = not building_tools_open
				building_extra_open = false
				_update_hud()
		elif selected_yard_slot >= 0:
			if not yard_palette_expanded:
				yard_palette_expanded = true
				_update_hud()
			else:
				_open_yard_build_picker()
	)
	buttons.add_child(building_manage_button)
	more_button = _button("More")
	_compact_button(more_button)
	more_button.pressed.connect(_hud_more_action)
	buttons.add_child(more_button)
	_create_project_notice()
	_create_level_notice()

## Compact visual choices stay on the farm while a yard spot is selected.
func _create_yard_palette(parent: Container) -> void:
	yard_palette = HBoxContainer.new()
	yard_palette.add_theme_constant_override("separation",6)
	yard_palette.hide()
	parent.add_child(yard_palette)
	yard_palette_buttons.clear()
	for kind in Career.BUILD_KINDS:
		var tile := VBoxContainer.new()
		tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		tile.add_theme_constant_override("separation",2)
		yard_palette.add_child(tile)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/build-%s.png" % kind) as Texture2D
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		picture.custom_minimum_size.y = 42
		picture.mouse_filter = Control.MOUSE_FILTER_IGNORE
		tile.add_child(picture)
		var choice := _button("")
		choice.add_theme_font_size_override("font_size",17)
		choice.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		# Open the same preview from the picture and the priced button.
		choice.pressed.connect(_select_yard_choice.bind(str(kind)))
		picture.mouse_filter = Control.MOUSE_FILTER_STOP
		picture.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
		picture.tooltip_text = "Tap to preview on this spot or drag into the yard"
		picture.gui_input.connect(_yard_picture_input.bind(str(kind),picture))
		tile.add_child(choice)
		yard_palette_buttons[kind] = choice
	yard_favorite_button = _button("Build favorite")
	yard_favorite_button.hide()
	yard_favorite_button.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	yard_favorite_button.pressed.connect(func() -> void:
		var index := career.pinned_plan_index()
		if index >= 0:
			_place_yard_plan(career.build_plans[index])
	)
	parent.add_child(yard_favorite_button)
	yard_designs_button = _button("My designs")
	yard_designs_button.icon = preload("res://assets/build-workshop.png")
	yard_designs_button.expand_icon = true
	yard_designs_button.add_theme_constant_override("icon_max_width",32)
	yard_designs_button.pressed.connect(_open_yard_designs)
	yard_designs_button.hide()
	parent.add_child(yard_designs_button)
	# Layout actions stay on the farm when a building is selected.
	building_tools_row = HFlowContainer.new()
	building_tools_row.hide()
	parent.add_child(building_tools_row)
	building_move_button = _button("Move building")
	building_move_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	building_move_button.pressed.connect(_move_selected_building)
	building_tools_row.add_child(building_move_button)
	building_rotate_button = _button("Rotate 90°")
	building_rotate_button.pressed.connect(_rotate_selected_building)
	building_tools_row.add_child(building_rotate_button)
	building_copy_button = _button("Build copy")
	building_copy_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	building_copy_button.pressed.connect(_copy_selected_building)
	building_tools_row.add_child(building_copy_button)
	building_save_design_button = _button("Save design")
	building_save_design_button.tooltip_text = "Save these fittings, paint and rotation for another build"
	building_save_design_button.pressed.connect(_save_selected_build_design)
	building_tools_row.add_child(building_save_design_button)
	building_extra_actions.append(building_save_design_button)
	building_fittings_button = _button("Fittings & finish")
	building_fittings_button.pressed.connect(func() -> void:
		if selected_building_slot >= 0:
			_open_build_customization(selected_building_slot)
	)
	building_tools_row.add_child(building_fittings_button)
	var arrange_building := _button("Arrange")
	arrange_building.pressed.connect(_begin_layout_mode)
	building_tools_row.add_child(arrange_building)
	building_extra_actions.append(arrange_building)
	var manage_building := _button("Manage / sell")
	manage_building.pressed.connect(func() -> void:
		if selected_building_slot >= 0:
			_open_build_catalog(selected_building_slot)
	)
	building_tools_row.add_child(manage_building)
	building_extra_actions.append(manage_building)
	var save_layout := _button("Save layout")
	save_layout.tooltip_text = "Save this building with other buildings as a reusable layout"
	save_layout.pressed.connect(func() -> void:
		_open_yard_layouts(selected_building_slot)
	)
	building_tools_row.add_child(save_layout)
	building_extra_actions.append(save_layout)
	building_extra_button = _button("More tools")
	building_extra_button.pressed.connect(func() -> void:
		building_extra_open = not building_extra_open
		_update_building_tools()
	)
	building_tools_row.add_child(building_extra_button)

## Building pictures can be dragged onto the map. The drop only positions a
## preview; the normal confirmation still controls spending.
func _yard_picture_input(event: InputEvent, kind: String, picture: TextureRect, select_content: Container = null) -> void:
	if not palette_drag_kind.is_empty() or (selected_yard_slot < 0 and not is_instance_valid(build_tray)):
		return
	var pointer := -1
	var local := Vector2.ZERO
	if event is InputEventScreenTouch and event.pressed:
		pointer = event.index
		local = event.position
	elif event is InputEventMouseButton and event.device != InputEvent.DEVICE_ID_EMULATION and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
		pointer = -2
		local = event.position
	else:
		return
	palette_drag_kind = kind
	palette_select_content = select_content
	palette_drag_pointer = pointer
	palette_drag_start = picture.get_global_transform_with_canvas() * local
	palette_drag_active = false
	picture.accept_event()

func _clear_palette_drag() -> void:
	palette_drag_kind = ""
	palette_select_content = null
	palette_drag_pointer = -1
	palette_drag_active = false

func _handle_palette_drag(event: InputEvent) -> bool:
	if event is InputEventMouse and event.device == InputEvent.DEVICE_ID_EMULATION:
		return palette_drag_pointer >= 0 or Time.get_ticks_msec() < palette_touch_suppress_until
	if palette_drag_kind.is_empty():
		return false
	if event.is_action_pressed("ui_cancel"):
		var was_placing := palette_drag_active
		_clear_palette_drag()
		if was_placing and not build_kind.is_empty():
			_end_placement()
		return true
	var point := Vector2.ZERO
	var released := false
	if palette_drag_pointer >= 0:
		if event is InputEventScreenDrag and event.index == palette_drag_pointer:
			point = event.position
		elif event is InputEventScreenTouch and event.index == palette_drag_pointer and not event.pressed:
			point = event.position
			released = true
		else:
			return false
	elif palette_drag_pointer == -2:
		if event is InputEventMouseMotion:
			point = event.position
		elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed:
			point = event.position
			released = true
		else:
			return false
	else:
		return false
	if not palette_drag_active and point.distance_to(palette_drag_start) > 14.0:
		if is_instance_valid(build_tray) and tray_can_place:
			if palette_drag_kind != tray_build_choice:
				_set_tray_build_kind(palette_drag_kind)
				tray_preview_position = null
				_update_tray_build_preview()
			palette_drag_active = true
		elif is_instance_valid(build_tray):
			_choose_tray_building(palette_drag_kind)
			palette_drag_active = not build_kind.is_empty()
		else:
			_preview_yard_choice(palette_drag_kind)
			palette_drag_active = not build_kind.is_empty()
	if palette_drag_active:
		if is_instance_valid(build_tray) and tray_can_place:
			_move_tray_drag_preview(point)
		else:
			_preview_building_at(point)
	if released:
		var kind := palette_drag_kind
		var was_active := palette_drag_active
		var select_content := palette_select_content
		if palette_drag_pointer >= 0:
			palette_touch_suppress_until = Time.get_ticks_msec()+150
		_clear_palette_drag()
		if was_active and is_instance_valid(build_tray) and tray_can_place:
			if _tray_world_point(point):
				_tray_place_at(point)
			elif is_instance_valid(tray_mobile_content):
				_fill_mobile_build_choices(tray_mobile_content)
		elif not was_active:
			if is_instance_valid(build_tray) and is_instance_valid(select_content):
				_select_mobile_build_choice(kind,select_content)
			elif is_instance_valid(build_tray):
				_choose_tray_building(kind)
			else:
				_select_yard_choice(kind)
	return true

## Move the existing preview while dragging; rebuild the controls only on release.
func _move_tray_drag_preview(screen: Vector2) -> void:
	if not is_instance_valid(tray_preview_model):
		return
	var hit: Variant = _ground_at(screen) if _tray_world_point(screen) else null
	var valid := false
	if hit is Vector3:
		var ground: Vector3 = hit
		var point := career.snap_yard(Vector2(ground.x,ground.z))
		valid = career.yard_position_valid(point,tray_rotation)
		# Show the proposed location even when blocked; spending still requires
		# a valid position and explicit confirmation.
		tray_preview_model.position = _yard_world(point)+Vector3.UP*0.025
		tray_preview_model.visible = true
		_update_tray_route(point,valid)
	else:
		tray_preview_model.visible = false
		if is_instance_valid(tray_preview_route):
			tray_preview_route.hide()
	if is_instance_valid(tray_preview_marker) and tray_preview_marker.get_child_count() > 0:
		var bracket := tray_preview_marker.get_child(0) as MeshInstance3D
		if bracket != null:
			bracket.material_override = yard_mark_materials["selected" if valid else "invalid"]

## Layout mode keeps the map open across moves and can undo each placement.
func _begin_layout_mode() -> void:
	if driving or farm_working or is_instance_valid(overlay) or not build_kind.is_empty() or career.buildings.is_empty():
		return
	layout_editing = true
	layout_history.clear()
	_reset_yard_selection()
	_update_hud()

func _end_layout_mode() -> void:
	layout_editing = false
	layout_history.clear()
	_update_hud("Layout saved.")

func _undo_layout_move() -> void:
	if not layout_editing or layout_history.is_empty() or not build_kind.is_empty():
		return
	var entry: Dictionary = layout_history.back()
	var slot := int(entry.slot)
	var index := career.slot_building(slot)
	if index < 0 or str(career.buildings[index].kind) != str(entry.kind):
		layout_history.clear()
		_update_hud("Building no longer available.")
		return
	var note: String = career.place_building(str(entry.kind),slot,int(entry.rotation),true,slot,[],"",entry.position)
	if note == "Building moved.":
		layout_history.pop_back()
		career.save_game()
		_refresh("Move undone.")
	else:
		_update_hud(note)

func _move_selected_building() -> void:
	if selected_building_slot < 0 or driving or farm_working or is_instance_valid(overlay):
		return
	var index := career.slot_building(selected_building_slot)
	if index >= 0:
		_start_placement(str(career.buildings[index].kind),true,selected_building_slot)

## Rotate in place when there is room; otherwise let the player reposition it.
func _rotate_selected_building() -> void:
	if selected_building_slot < 0 or driving or farm_working or is_instance_valid(overlay) or not build_kind.is_empty():
		return
	var index := career.slot_building(selected_building_slot)
	if index < 0:
		return
	var building: Dictionary = career.buildings[index]
	var point: Vector2 = career.building_position(selected_building_slot)
	var rotation := posmod(int(building.rotation)+1,4)
	if not career.yard_position_valid(point,rotation,selected_building_slot):
		_start_placement(str(building.kind),true,selected_building_slot)
		build_rotation = rotation
		_draw_placement()
		return
	var note: String = career.place_building(str(building.kind),selected_building_slot,rotation,true,selected_building_slot,[],"",point)
	if note == "Building moved.":
		career.save_game()
		_refresh("Building rotated.")
	else:
		_update_hud(note)

## Quote and locate a copy without charging or starting construction.
func _building_copy_info(slot: int) -> Dictionary:
	var index := career.slot_building(slot)
	var free_slot := _first_free_build_slot()
	if index < 0 or free_slot < 0:
		return {}
	var building: Dictionary = career.buildings[index]
	if int(building.get("days_left",0)) > 0 or int(building.level) < 1:
		return {}
	var cost: int = career.building_quote(str(building.kind),career.building_modules(building))
	var rotation := int(building.rotation)
	var point: Vector2 = career.available_yard_position(career.building_position(slot),rotation)
	return {"clear":career.yard_position_valid(point,rotation),
		"cost":cost,"point":point,"slot":free_slot}

func _copy_selected_building() -> void:
	if selected_building_slot < 0 or driving or farm_working or is_instance_valid(overlay) or is_instance_valid(build_tray) or not build_kind.is_empty():
		return
	var info := _building_copy_info(selected_building_slot)
	if not bool(info.get("clear",false)):
		return
	var index := career.slot_building(selected_building_slot)
	var building: Dictionary = career.buildings[index]
	var kind := str(building.kind)
	var modules: Array = career.building_modules(building)
	var rotation := int(building.rotation)
	var title := str(building.get("name",""))
	var plan := {"kind":kind,"modules":modules,"paint":str(building.get("paint","original")),
		"rotation":rotation,"name":title.left(25) + " copy" if not title.is_empty() else ""}
	_clear_yard_selection()
	_draw_plots()
	_open_tray_design_on_map(plan,false,info.point)

func _update_building_tools() -> void:
	if not is_instance_valid(building_tools_row):
		return
	var index := career.slot_building(selected_building_slot) if selected_building_slot >= 0 else -1
	building_tools_row.visible = building_tools_open and index >= 0 and not layout_editing and not driving and not farm_working and not is_instance_valid(overlay) and build_kind.is_empty()
	if not building_tools_row.visible:
		return
	var building: Dictionary = career.buildings[index]
	# Keep everyday placement controls visible; library and layout actions
	# expand only when requested, especially on a small screen.
	for tool in building_extra_actions:
		tool.visible = building_extra_open
	building_extra_button.text = "Less tools" if building_extra_open else "More tools"
	var turn := posmod(int(building.rotation)+1,4)
	building_rotate_button.tooltip_text = "Rotate in place" if career.yard_position_valid(career.building_position(selected_building_slot),turn,selected_building_slot) else "Choose a new position for the rotated building."
	building_fittings_button.visible = int(building.level) > 0 and int(building.get("days_left",0)) == 0
	var cost: int = career.building_quote(str(building.kind),career.building_modules(building))
	var free_slot := _first_free_build_slot()
	var point: Vector2 = career.available_yard_position(career.building_position(selected_building_slot),int(building.rotation)) if free_slot >= 0 else Vector2.ZERO
	var clear: bool = free_slot >= 0 and career.yard_position_valid(point,int(building.rotation))
	var pending := int(building.get("days_left",0)) > 0 or int(building.level) < 1
	var matching_plan: int = career.matching_build_plan(selected_building_slot)
	building_save_design_button.text = "Pin saved design" if matching_plan >= 0 else "Save design"
	building_save_design_button.disabled = pending or (matching_plan < 0 and career.build_plans.size() >= Career.MAX_BUILD_PLANS)
	building_save_design_button.tooltip_text = "Finish construction first." if pending else ("Design library full. Delete a saved design to make room." if building_save_design_button.disabled else "Reuse this design from the build tray.")
	building_copy_button.text = "Preview copy · %d" % cost
	building_copy_button.disabled = pending or not clear
	building_copy_button.tooltip_text = "Finish construction first." if pending else ("Expand the yard for more space." if not clear else "Preview a copy with the same fittings, paint and rotation.")

func _update_yard_palette() -> void:
	if not is_instance_valid(yard_palette):
		return
	var visible_now := selected_yard_slot >= 0 and selected_yard_slot < career.open_build_slots() and career.level() >= 2
	visible_now = visible_now and career.yard_position_valid(_selected_yard_point(),0) if visible_now else false
	yard_palette.visible = visible_now and yard_palette_expanded
	if is_instance_valid(yard_favorite_button):
		var favorite := career.pinned_plan_index()
		yard_favorite_button.visible = visible_now and yard_palette_expanded and favorite >= 0
		if favorite >= 0 and visible_now:
			var plan: Dictionary = career.build_plans[favorite]
			var cost: int = career.building_quote(str(plan.kind),plan.modules)
			yard_favorite_button.text = "%s %s · %d coins" % ["Queue" if career.builders_available() == 0 else "Build",plan.name,cost]
			yard_favorite_button.disabled = career.level() < int(Career.BUILDINGS[plan.kind].level) or career.coins < cost or not career.yard_position_valid(_selected_yard_point(),int(plan.rotation))
	if is_instance_valid(yard_designs_button):
		yard_designs_button.visible = visible_now and (yard_palette_expanded or not career.build_plans.is_empty())
		yard_designs_button.text = "My designs · %d" % career.build_plans.size() if not career.build_plans.is_empty() else "Design your own"
		yard_designs_button.disabled = driving or farm_working or not pending_hint.is_empty()
	if not visible_now:
		return
	var names := {"irrigation":"Water","harvest":"Harvest","workshop":"Workshop","silo":"Silo","nursery":"Nursery"}
	for kind in yard_palette_buttons:
		var choice: Button = yard_palette_buttons[kind]
		var spec: Dictionary = Career.BUILDINGS[kind]
		var unlocked := career.level() >= int(spec.level)
		(choice.get_parent() as Control).visible = unlocked
		var starter := _starter_build_plan(str(kind))
		var total: int = career.building_quote(str(kind),starter.modules)
		choice.text = "%s\n%d coins" % [names[kind],total] if unlocked else "%s\nLv %d" % [names[kind],int(spec.level)]
		choice.add_theme_stylebox_override("normal",_style(Color("#edc45e") if unlocked and kind == _selected_yard_kind() else Color("#e5e9d6"),12))
		choice.tooltip_text = "Preview at this spot · " + str(spec.effect)
		if not starter.modules.is_empty():
			choice.tooltip_text += " · Includes " + str(Career.BUILD_MODULES[kind][starter.modules[0]].name)
		choice.disabled = driving or farm_working or not pending_hint.is_empty() or not unlocked

## Compare designs on the selected footprint before committing construction.
func _select_yard_choice(kind: String) -> void:
	if selected_yard_slot < 0 or not Career.BUILDINGS.has(kind) or driving or farm_working or not pending_hint.is_empty():
		return
	if career.level() < int(Career.BUILDINGS[kind].level) or not career.yard_position_valid(_selected_yard_point(),0):
		return
	yard_chosen_kind = kind
	yard_palette_expanded = true
	_draw_yard_selection_marker()
	_update_hud()

func _selected_yard_kind() -> String:
	if Career.BUILDINGS.has(yard_chosen_kind):
		return yard_chosen_kind
	var suggestion := _suggested_yard_build(selected_yard_slot)
	return str(suggestion.kind) if not suggestion.is_empty() else ""

## Start the displayed design at the selected clear spot. Pictures still open
## the placement editor so players can move, rotate or customize first.
func _place_yard_plan(plan: Dictionary) -> void:
	if selected_yard_slot < 0 or driving or farm_working or not pending_hint.is_empty() or is_instance_valid(overlay) or not build_kind.is_empty():
		return
	var kind := str(plan.get("kind",""))
	if not Career.BUILDINGS.has(kind):
		return
	var slot := selected_yard_slot
	var point := _selected_yard_point()
	var note: String = career.place_building(kind,slot,int(plan.get("rotation",0)),false,-1,plan.get("modules",[]),str(plan.get("paint","original")),point,str(plan.get("name","")),true)
	if not note.ends_with("started. It will finish automatically.") and not note.ends_with("added to construction queue."):
		_update_hud(note)
		return
	_feedback_burst(_yard_world(point),"build","Queued" if note.ends_with("added to construction queue.") else "Started")
	career.save_game()
	_clear_yard_selection()
	_refresh(note)
	_select_building(slot)

func _preview_yard_choice(kind: String, customize: bool = false) -> void:
	if selected_yard_slot < 0 or not Career.BUILDINGS.has(kind) or driving or farm_working:
		return
	var spec: Dictionary = Career.BUILDINGS[kind]
	var point := _selected_yard_point()
	if career.level() < int(spec.level) or not career.yard_position_valid(point,0):
		return
	var starter := _starter_build_plan(kind)
	# Keep the map visible while positioning. Design opens the fitting editor.
	_start_placement(kind,false,-1,selected_yard_slot,starter,point,customize,false)

## Use the same building and fitting choices from the farm and from an empty spot.
func _open_yard_build_picker() -> void:
	if selected_yard_slot < 0:
		return
	_open_build_catalog(-1,-1,true,_selected_yard_point(),true)

## Choose a saved design directly from the selected building spot.
func _open_yard_designs() -> void:
	if selected_yard_slot < 0 or not _open_panel("My building designs"):
		return
	var slot := selected_yard_slot
	var point := _selected_yard_point()
	overlay_body.add_child(_catalog_label("Choose a design to preview on this spot."))
	var create := _button("＋ Create a design")
	create.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	create.disabled = career.build_plans.size() >= Career.MAX_BUILD_PLANS
	create.pressed.connect(func() -> void:
		_close_workshop()
		_open_build_plan_editor(-1,slot,"irrigation",point)
	)
	overlay_body.add_child(create)
	var order: Array[int] = []
	var pinned := career.pinned_plan_index()
	if pinned >= 0:
		order.append(pinned)
	for i in range(career.build_plans.size()):
		if i != pinned:
			order.append(i)
	for i in order:
		var plan: Dictionary = career.build_plans[i]
		var kind := str(plan.kind)
		var cost: int = career.building_quote(kind,plan.modules)
		var reason := ""
		if career.level() < int(Career.BUILDINGS[kind].level):
			reason = "Requires level %d" % int(Career.BUILDINGS[kind].level)
		elif not career.yard_position_valid(point,int(plan.rotation)):
			reason = "Needs another spot"
		elif career.coins < cost:
			reason = "Need more coins"
		var tile := PanelContainer.new()
		tile.add_theme_stylebox_override("panel",_style(Color("#dce7c7"),12))
		overlay_body.add_child(tile)
		var row := HBoxContainer.new()
		tile.add_child(row)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/build-%s.png" % kind) as Texture2D
		picture.custom_minimum_size = Vector2(76,76)
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		row.add_child(picture)
		var info := VBoxContainer.new()
		info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(info)
		var title := _catalog_label(str(plan.name) + (" · Favorite" if i == pinned else ""))
		title.add_theme_font_size_override("font_size",20)
		info.add_child(title)
		var description := str(Career.BUILDINGS[kind].name) + " · " + str(plan.paint).capitalize()
		for module in plan.modules:
			description += " · " + str(Career.BUILD_MODULES[kind][module].name)
		info.add_child(_catalog_label(description))
		var use := _button("Preview · %d coins" % cost if reason.is_empty() else reason)
		use.disabled = not reason.is_empty()
		use.pressed.connect(func() -> void:
			_close_workshop()
			_start_placement(kind,false,-1,slot,plan,point,false,false)
		)
		info.add_child(use)

func _create_level_notice() -> void:
	level_notice = PanelContainer.new()
	level_notice.add_theme_stylebox_override("panel",_style(Color("#243c30"),12))
	level_notice.anchor_top = 0
	level_notice.anchor_bottom = 0
	level_notice.offset_top = 80
	level_notice.offset_bottom = 140
	hud.add_child(level_notice)
	var row := HBoxContainer.new()
	level_notice.add_child(row)
	level_notice_picture = TextureRect.new()
	level_notice_picture.custom_minimum_size = Vector2(48,40)
	level_notice_picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	level_notice_picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	level_notice_picture.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(level_notice_picture)
	level_notice_label = Button.new()
	level_notice_label.flat = true
	level_notice_label.alignment = HORIZONTAL_ALIGNMENT_LEFT
	level_notice_label.clip_text = true
	level_notice_label.tooltip_text = "See level unlocks"
	level_notice_label.pressed.connect(_open_level_unlocks)
	level_notice_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	level_notice_label.add_theme_color_override("font_color",Color("#fff1c6"))
	level_notice_label.add_theme_color_override("font_hover_color",Color("#ffe09a"))
	row.add_child(level_notice_label)
	level_notice_action = _hud_button("Unlocks",HUD_CREATE)
	level_notice_action.pressed.connect(_use_level_notice)
	row.add_child(level_notice_action)
	var dismiss := _hud_button("×",HUD_COIN)
	dismiss.text = "×"
	dismiss.icon = null
	dismiss.tooltip_text = "Dismiss level notice"
	dismiss.pressed.connect(func() -> void:
		level_notice_time = 0
		level_notice_ranks.clear()
		level_notice.hide()
	)
	row.add_child(dismiss)
	level_notice.hide()
	_layout_level_notice()

func _layout_level_notice() -> void:
	if not is_instance_valid(level_notice):
		return
	level_notice.anchor_left = 0.0 if portrait else 0.5
	level_notice.anchor_right = 1.0 if portrait else 0.5
	level_notice.offset_left = 14 if portrait else -230
	level_notice.offset_right = -14 if portrait else 230

func _building_unlock(rank: int) -> String:
	for kind in Career.BUILDINGS:
		if int(Career.BUILDINGS[kind].level) == rank and not career.has_building(kind):
			return str(kind)
	return ""

func _queue_level_notice(ranks: Array[int]) -> void:
	for rank in ranks:
		if not rank in level_notice_ranks:
			level_notice_ranks.append(rank)
	if level_notice_ranks.is_empty():
		return
	level_notice_label.text = "Level %d unlocked" % level_notice_ranks.back()
	var latest: int = level_notice_ranks.back()
	var next := _next_locked()
	var land_ready: bool = next >= 0 and career.level() >= int(Career.PLOT_LEVELS[next])
	var kind := _building_unlock(latest)
	level_notice_picture.texture = (load("res://assets/build-%s.png" % kind) as Texture2D) if not kind.is_empty() else HUD_BUILD
	if not kind.is_empty():
		level_notice_label.text = "Level %d · %s" % [latest,Career.BUILDINGS[kind].name]
	level_notice_action.text = _unlock_action_label(kind) if not kind.is_empty() else ("Find land" if land_ready else "Goals")
	level_notice_action.icon = HUD_BUILD if not kind.is_empty() else null
	level_notice_action.tooltip_text = "Open the next farm action"
	level_notice_time = 20.0

func _unlock_action_label(kind: String) -> String:
	if _first_free_build_slot() < 0:
		return "Yard"
	if career.coins < int(Career.BUILDINGS[kind].cost):
		return "Market" if career.crates > 0 else "Farm"
	return "Build"

func _use_level_notice(rank: int = -1) -> void:
	var latest: int = rank if rank > 0 else (level_notice_ranks.back() if not level_notice_ranks.is_empty() else career.level())
	level_notice_time = 0
	level_notice_ranks.clear()
	level_notice.hide()
	var kind := _building_unlock(latest)
	if not kind.is_empty():
		match _unlock_action_label(kind):
			"Yard":
				if career.yard_expansions < Career.YARD_EXPANSION_COSTS.size():
					_open_yard_expansion()
				else:
					_open_build_catalog_hub()
			"Market": _open_market()
			"Farm":
				_focus_next_task()
				_refresh()
			"Projects": _open_build_projects()
			_: _preview_new_building(kind)
	else:
		var next := _next_locked()
		if next >= 0 and career.level() >= Career.PLOT_LEVELS[next]:
			_select_plot(next)
			_draw_plots()
			_update_hud()
		else:
			_open_goals()

func _tick_level_notice(delta: float) -> void:
	if not is_instance_valid(level_notice):
		return
	var visible_now := level_notice_time > 0 and not is_instance_valid(overlay) and not driving and not farm_working and build_kind.is_empty()
	level_notice.visible = visible_now
	if visible_now:
		level_notice_time = maxf(0,level_notice_time-delta)
		if level_notice_time == 0:
			level_notice.hide()
			level_notice_ranks.clear()

func _open_level_unlocks() -> void:
	if not _open_panel("Level unlocks"):
		return
	for rank in level_notice_ranks:
		var title := Label.new()
		title.text = "Level %d" % rank
		title.add_theme_font_size_override("font_size",22)
		title.add_theme_color_override("font_color",Color("#203829"))
		overlay_body.add_child(title)
		for kind in Career.BUILDINGS:
			var spec: Dictionary = Career.BUILDINGS[kind]
			if int(spec.level) != rank:
				continue
			var card := PanelContainer.new()
			card.add_theme_stylebox_override("panel",_style(Color("#dce7c7"),12))
			overlay_body.add_child(card)
			var row := HBoxContainer.new()
			card.add_child(row)
			var picture := TextureRect.new()
			picture.texture = load("res://assets/build-%s.png" % kind) as Texture2D
			picture.custom_minimum_size = Vector2(90,72)
			picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			picture.mouse_filter = Control.MOUSE_FILTER_IGNORE
			row.add_child(picture)
			var details := VBoxContainer.new()
			details.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			row.add_child(details)
			details.add_child(_catalog_label("%s · %d coins" % [str(spec.name),int(spec.cost)]))
			details.add_child(_catalog_label(str(spec.effect)))
		for unlock in _level_unlocks(rank):
			overlay_body.add_child(_catalog_label("• " + unlock))
	var latest: int = level_notice_ranks.back() if not level_notice_ranks.is_empty() else career.level()
	level_notice_time = 0
	level_notice_ranks.clear()
	var next := _next_locked()
	var land_ready: bool = next >= 0 and career.level() >= int(Career.PLOT_LEVELS[next])
	var kind := _building_unlock(latest)
	var build := _button(_unlock_action_label(kind) if not kind.is_empty() else ("Find next land" if land_ready else "Farm goals"))
	build.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	build.pressed.connect(func() -> void:
		_close_workshop()
		_use_level_notice(latest)
	)
	overlay_body.add_child(build)
	build.grab_focus()

func _create_project_notice() -> void:
	project_notice = PanelContainer.new()
	project_notice.add_theme_stylebox_override("panel",_style(Color("#243c30"),12))
	project_notice.anchor_top = 0
	project_notice.anchor_bottom = 0
	project_notice.offset_top = 80
	project_notice.offset_bottom = 140
	hud.add_child(project_notice)
	var row := HBoxContainer.new()
	project_notice.add_child(row)
	project_notice_label = Label.new()
	project_notice_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	project_notice_label.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	project_notice_label.add_theme_color_override("font_color",Color("#fff1c6"))
	row.add_child(project_notice_label)
	var view := _button("View")
	project_notice_action = view
	view.pressed.connect(func() -> void:
		if not project_notice_slots.is_empty():
			_view_completed_projects()
		elif project_tracker_slot >= 0:
			_open_project_detail(project_tracker_slot)
	)
	row.add_child(view)
	var dismiss := _button("×")
	project_notice_dismiss = dismiss
	dismiss.pressed.connect(func() -> void:
		project_notice_slots.clear()
		project_notice.hide()
	)
	row.add_child(dismiss)
	project_notice.hide()

func _queue_project_notice(slots: Array[int], celebrate: bool = false) -> void:
	for slot in slots:
		if not slot in project_notice_slots:
			project_notice_slots.append(slot)
		if celebrate and career.slot_building(slot) >= 0:
			_feedback_burst(_yard_world(career.building_position(slot)),"build","Ready")
	if project_notice_slots.is_empty():
		return
	var index := career.slot_building(project_notice_slots[0])
	project_notice_action.text = "View"
	if project_notice_slots.size() == 1 and index >= 0:
		var kind := str(career.buildings[index].kind)
		project_notice_label.text = "%s ready · Spot %d" % [Career.BUILDINGS[kind].name,project_notice_slots[0]+1]
		project_notice_action.text = "Create" if kind == "workshop" and not career.first_blend_started else "Use"
	else:
		project_notice_label.text = "%d buildings ready" % project_notice_slots.size()
	project_notice_time = 12.0

## Focus a completed building so its available action is on the farm HUD.
func _focus_completed_building(slot: int) -> void:
	var index := career.slot_building(slot)
	if index < 0:
		return
	if str(career.buildings[index].kind) == "workshop" and not career.first_blend_started:
		_open_blend_workshop()
	else:
		_select_building(slot,true)

func _view_completed_projects() -> void:
	var slots := project_notice_slots.duplicate()
	project_notice_slots.clear()
	project_notice.hide()
	if slots.size() == 1:
		_focus_completed_building(slots[0])
		return
	if slots.is_empty() or not _open_panel("Buildings ready"):
		return
	for slot in slots:
		var index := career.slot_building(slot)
		if index < 0:
			continue
		var kind := str(career.buildings[index].kind)
		var card := PanelContainer.new()
		card.add_theme_stylebox_override("panel",_style(Color("#dce7c7"),12))
		overlay_body.add_child(card)
		var row := HBoxContainer.new()
		card.add_child(row)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/build-%s.png" % kind) as Texture2D
		picture.custom_minimum_size = Vector2(64,56)
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		row.add_child(picture)
		var info := VBoxContainer.new()
		info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(info)
		info.add_child(_catalog_label("%s · Spot %d" % [Career.BUILDINGS[kind].name,slot+1]))
		info.add_child(_catalog_label(career.building_effect(kind,int(career.buildings[index].level))))
		var use := _button("Use building")
		use.pressed.connect(func() -> void:
			_close_workshop()
			_focus_completed_building(slot)
		)
		info.add_child(use)

func _tick_project_notice(delta: float) -> void:
	if not is_instance_valid(project_notice):
		return
	var can_show := level_notice_time <= 0 and not is_instance_valid(overlay) and not driving and not farm_working and build_kind.is_empty()
	if not project_notice_slots.is_empty():
		project_notice_dismiss.show()
		project_notice.visible = can_show
		if can_show:
			project_notice_time -= delta
			if project_notice_time <= 0:
				project_notice_slots.clear()
				project_notice.hide()
		return
	# Show the nearest completion while the player continues working the farm.
	var second := floori(Time.get_unix_time_from_system())
	if second != project_tracker_second:
		project_tracker_second = second
		project_tracker_slot = -1
		var remaining := 2147483647
		var count := 0
		for building in career.buildings:
			if int(building.get("days_left",0)) <= 0:
				continue
			count += 1
			if bool(building.get("queued",false)):
				continue
			var slot := int(building.slot)
			var seconds := career.project_seconds(slot)
			if seconds < remaining:
				remaining = seconds
				project_tracker_slot = slot
		if project_tracker_slot >= 0:
			var index := career.slot_building(project_tracker_slot)
			var kind := str(career.buildings[index].kind)
			project_notice_label.text = "%s · %s" % [Career.BUILDINGS[kind].name,_project_clock(project_tracker_slot)] if count == 1 else "%d projects · next %s" % [count,_project_clock(project_tracker_slot)]
			project_notice_action.text = "Track"
	project_notice_dismiss.hide()
	var visible_now := can_show and project_tracker_slot >= 0 and selected_building_slot != project_tracker_slot
	project_notice.visible = visible_now

## Cycle only usable land. Locked plots can still be tapped in the world.
func _cycle_open_plot(step: int = 1) -> void:
	for offset in range(1,career.plots.size()+1):
		var index := posmod(selected+offset*step,career.plots.size())
		if plot_group_mode and not _group_plot_available(index):
			continue
		if career.plots[index] != "locked":
			_select_plot(index)
			_refresh()
			return

func _farm_menu_tile(grid: GridContainer, title: String, icon: Texture2D, destination: Callable) -> void:
	var tile := _button(title)
	tile.icon = icon
	tile.alignment = HORIZONTAL_ALIGNMENT_LEFT
	tile.custom_minimum_size.y = 62
	tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	tile.add_theme_constant_override("icon_max_width",32)
	tile.add_theme_constant_override("h_separation",8)
	tile.add_theme_font_size_override("font_size",17)
	tile.pressed.connect(func() -> void:
		_close_workshop()
		destination.call()
	)
	grid.add_child(tile)

## Keep routine destinations on one screen; detailed controls live in Farm tools.
func _fill_farm_menu() -> void:
	if career.career_milestone_ready():
		var milestone: Dictionary = career.career_milestone()
		var claim := _button("Claim %d coins · %s" % [int(milestone.reward),str(milestone.title)])
		claim.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		claim.pressed.connect(func() -> void:
			var note: String = career.claim_career_milestone()
			career.save_game()
			_close_workshop()
			_refresh(note)
		)
		overlay_body.add_child(claim)
	else:
		var goal := _next_farm_goal()
		var next := _button("Next · %s" % str(goal.button))
		next.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		next.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		next.pressed.connect(func() -> void:
			_close_workshop()
			_go_to_farm_goal(str(goal.action))
		)
		overlay_body.add_child(next)
		var detail := _catalog_label(str(goal.detail))
		detail.add_theme_font_size_override("font_size",15)
		overlay_body.add_child(detail)
	var grid := GridContainer.new()
	grid.columns = 2 if portrait else 3
	grid.add_theme_constant_override("h_separation",8)
	grid.add_theme_constant_override("v_separation",8)
	overlay_body.add_child(grid)
	_farm_menu_tile(grid,"Goals · Lv %d" % career.level(),preload("res://assets/ui-goals.svg"),_open_goals)
	_farm_menu_tile(grid,"Market",HUD_COIN,_open_market)
	_farm_menu_tile(grid,"Farm map",preload("res://assets/ui-map.svg"),_toggle_farm_overview)
	var weather_icon := HUD_RAIN if career.weather_for_day(career.day) == Career.RAIN else HUD_SUN
	_farm_menu_tile(grid,"Day %d" % career.day,weather_icon,_open_forecast)
	_farm_menu_tile(grid,"Farm office",preload("res://assets/ui-office.svg"),_open_office)
	if career.level() >= 2:
		_farm_menu_tile(grid,"Seeds",preload("res://assets/crop-tomato.png"),_open_seed_picker)
	_farm_menu_tile(grid,"More tools",preload("res://assets/ui-tools.svg"),_open_more.bind(true))

## Preview a clear spot for the first workshop; payment happens on confirmation.
func _open_first_workshop() -> void:
	if driving or farm_working or not pending_hint.is_empty() or not build_kind.is_empty() or is_instance_valid(overlay):
		return
	if career.level() < 2 or career.has_building("workshop") or _building_in_progress("workshop"):
		_open_build_catalog_hub()
		return
	var slot := _first_free_build_slot()
	if slot < 0:
		_open_build_catalog_hub()
		return
	var point: Vector2 = career.available_yard_position(career.yard_center(slot),0)
	if not career.yard_position_valid(point,0):
		_open_build_catalog_hub()
		return
	if overview_active:
		_toggle_farm_overview()
	_start_placement("workshop",false,-1,slot,{},point,false)

func _open_more(all_tools: bool = false) -> void:
	if plot_group_mode:
		_end_plot_group()
		return
	if not _open_panel("Farm tools" if all_tools else "Farm menu"):
		return
	if not all_tools:
		overlay.anchor_top = 0.16 if portrait else 0.16
		overlay.anchor_bottom = 0.84 if portrait else 0.82
		_fill_farm_menu()
		return
	overlay.anchor_top = 0.30 if portrait else 0.22
	overlay.anchor_bottom = 0.96 if portrait else 0.72
	var sound := _button("Sound effects · On" if career.sound_enabled else "Sound effects · Off")
	sound.pressed.connect(func() -> void:
		career.sound_enabled = not career.sound_enabled
		farm_sounds.set_enabled(career.sound_enabled)
		career.save_game()
		sound.text = "Sound effects · On" if career.sound_enabled else "Sound effects · Off"
	)
	overlay_body.add_child(sound)
	if portrait:
		var details := _button("Hide plot details" if hud_details_open else "Show plot details")
		details.pressed.connect(func() -> void:
			_close_workshop()
			hud_details_open = not hud_details_open
			_update_hud()
			_fit_farm_hud()
		)
		overlay_body.add_child(details)
	var shift := career.tend_plan()
	var jobs := int(int(shift.harvest)>0)+int(int(shift.water)>0)+int(shift.seeds.size()>0)
	if career.level() >= 2 and jobs > 1:
		var tend := _button("Tend farm · %d seed coins" % int(shift.cost))
		tend.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		tend.tooltip_text = "Harvest %d · Water %d · Plant %d" % [shift.harvest,shift.water,shift.seeds.size()]
		tend.pressed.connect(func() -> void:
			_close_workshop()
			var note := career.tend_farm()
			career.save_game()
			_focus_next_task(true)
			_refresh(note)
		)
		overlay_body.add_child(tend)
		overlay_body.add_child(_catalog_label("Harvest %d · Water %d · Plant %d" % [shift.harvest,shift.water,shift.seeds.size()]))
	var studio := _button("Create products")
	studio.pressed.connect(func() -> void:
		_close_workshop()
		_open_workshop()
	)
	overlay_body.add_child(studio)
	if career.open_plots() > 1:
		var next := _button("Select next plot")
		next.pressed.connect(func() -> void:
			_close_workshop()
			_cycle_open_plot()
		)
		overlay_body.add_child(next)
	if career.level() >= 2:
		var select_plots := _button("Select several plots")
		select_plots.pressed.connect(func() -> void:
			_close_workshop()
			_begin_plot_group()
		)
		overlay_body.add_child(select_plots)
		var yard := _button("Select building spot")
		yard.pressed.connect(func() -> void:
			_close_workshop()
			var next_slot := (selected_yard_slot+1) % Career.BUILD_SLOTS
			for offset in range(Career.BUILD_SLOTS):
				var slot := (next_slot+offset) % Career.BUILD_SLOTS
				if career.slot_building(slot) < 0:
					_select_yard_slot(slot,true)
					break
		)
		overlay_body.add_child(yard)
	var market := _button("Crop market")
	market.pressed.connect(func() -> void:
		_close_workshop()
		_open_market()
	)
	overlay_body.add_child(market)
	var orders := _button("Crop orders")
	orders.pressed.connect(func() -> void:
		_close_workshop()
		_open_crop_orders()
	)
	overlay_body.add_child(orders)
	var office := _button("Farm office · expenses and land")
	office.pressed.connect(func() -> void:
		_close_workshop()
		_open_office()
	)
	overlay_body.add_child(office)
	if career.can_choose_region():
		var region := _button("Region · %s" % career.region)
		region.tooltip_text = "Compare regional prices and costs before starting farm work"
		region.pressed.connect(func() -> void:
			_close_workshop()
			_open_region_picker()
		)
		overlay_body.add_child(region)
	if career.lesson_step < LESSON_TITLES.size():
		var progress := _guide_progress(career.lesson_step)
		var guide := _button("Farm guide · %d/%d" % [progress.x,progress.y])
		guide.pressed.connect(func() -> void:
			career.lesson_hidden = false
			career.save_game()
			_close_workshop()
			_open_lesson()
		)
		overlay_body.add_child(guide)

	if career.plots[selected] == "empty" and career.level() >= 2:
		var seeds := _button("Choose seeds · %s" % Career.CROP_NAMES[career.selected_crop])
		seeds.pressed.connect(func() -> void:
			_close_workshop()
			_open_seed_picker()
		)
		overlay_body.add_child(seeds)
	var hint := _button("Hint" if not OS.has_feature("web") or _hint_offer()[0] in career.hint_keys else "Hint · watch one ad")
	hint.tooltip_text = "Open the current hint · H"
	hint.pressed.connect(func() -> void:
		_close_workshop()
		_request_hint()
	)
	overlay_body.add_child(hint)
	var controls := _button("Controls")
	controls.pressed.connect(func() -> void:
		_close_workshop()
		_open_controls()
	)
	overlay_body.add_child(controls)
	if OS.has_feature("web") and JavaScriptBridge.eval("window.parent !== window",true):
		var app_options := _button("App options")
		app_options.pressed.connect(func() -> void:
			_close_workshop()
			JavaScriptBridge.eval("parent.postMessage({type:'agrifarma-3d-app-menu'},location.origin)",true)
		)
		overlay_body.add_child(app_options)

## Keep the budget display tied to the same rates and discounts as settlement.
func _add_expense_summary(parent: Container) -> void:
	var monthly: Dictionary = career.next_monthly_charge()
	var ordinary: Dictionary = career.upkeep_quote(int(monthly.day)+1)
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel",_style(Color("#dce7c7"),12))
	parent.add_child(card)
	var rows := VBoxContainer.new()
	card.add_child(rows)
	var title := Label.new()
	title.text = "Farm expenses · %s" % career.region
	title.add_theme_font_size_override("font_size",19)
	title.add_theme_color_override("font_color",Color("#203829"))
	rows.add_child(title)
	rows.add_child(_catalog_label("%.2f ha · %d land units" % [career.area_hectares(),career.land_units()]))
	rows.add_child(_catalog_label("Daily: %d coins after savings" % int(ordinary.total)))
	rows.add_child(_catalog_label("Monthly fee: +%d coins on day %d" % [int(monthly.extra),int(monthly.day)]))
	rows.add_child(_catalog_label("Next 30 days: about %d coins at the current farm size." % (int(ordinary.total)*30+int(monthly.extra))))
	rows.add_child(_catalog_label("Sales tax: %d%%, deducted when selling." % int(career.region_rates().tax)))

func _open_forecast() -> void:
	if not _open_panel("Farm forecast"):
		return
	var preview: Dictionary = career.next_day_preview()
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel",_style(Color("#dce7c7"),12))
	overlay_body.add_child(card)
	var details := VBoxContainer.new()
	card.add_child(details)
	var title := Label.new()
	title.text = "Next day · %s" % Career.WEATHER_NAMES[int(preview.weather)]
	title.add_theme_font_size_override("font_size",22)
	title.add_theme_color_override("font_color",Color("#203829"))
	details.add_child(title)
	details.add_child(_catalog_label("Ready to harvest: %d · Auto collected: %d" % [preview.ripe,preview.collected]))
	if int(preview.replant_cost) > 0:
		details.add_child(_catalog_label("Replanting after collection: %d seed coins." % int(preview.replant_cost)))
	details.add_child(_catalog_label("Watered automatically: %d · Still need water: %d" % [preview.watered,preview.waiting]))
	if career.rover_shift_available(true):
		details.add_child(_catalog_label("A programmed rover has work after the next day transition. Fuel and seeds are charged when it works."))
	if int(preview.dried) > 0:
		details.add_child(_catalog_label("Heat will dry %d growing plots." % int(preview.dried)))
	details.add_child(_catalog_label("Expenses: %d coins%s" % [preview.upkeep," · %d added to debt" % int(preview.unpaid) if int(preview.unpaid) > 0 else ""]))
	_add_expense_summary(details)
	if not career.production_order.is_empty():
		details.add_child(_catalog_label("Workshop sale: %d coins when collected." % int(career.production_order.price)))
	var advance := _button("Advance day · %d coins" % int(preview.upkeep))
	advance.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	advance.pressed.connect(_advance_from_forecast)
	details.add_child(advance)
	for offset in range(4):
		var date: int = career.day + offset
		var condition: int = career.weather_for_day(date)
		var label := _catalog_label("%s · Day %d · %s" % ["Today" if offset == 0 else ("Tomorrow" if offset == 1 else "Later"),date,Career.WEATHER_NAMES[condition]])
		overlay_body.add_child(label)
	overlay_body.add_child(_catalog_label("Rain waters all planted plots on day advance. Hot weather dries crops that still need another day. Water them again to continue."))
	overlay_body.add_child(_catalog_label("Game forecast for %s · repeating regional weather cycle." % career.region))

func _advance_from_forecast() -> void:
	var previous: Array = career.plots.duplicate()
	var coins_before := career.coins
	var crates_before := career.crates
	var note: String = career.advance_day()
	career.save_game()
	_close_workshop()
	_reset_yard_selection()
	_focus_next_task()
	_refresh(note)
	_show_changes(previous,coins_before,crates_before)

## Warn before spending a day when work or money would be lost.
func _day_needs_decision() -> bool:
	var preview: Dictionary = career.next_day_preview()
	return int(preview.unpaid) > 0 or int(preview.dried) > 0 or (career.level() >= 2 and career.plots.has("ripe") and career.building_level("harvest") < 2)

func _open_day_decision() -> void:
	if not _open_panel("Before advancing"):
		return
	var preview: Dictionary = career.next_day_preview()
	var summary := _catalog_label("Day %d → %d · %s" % [career.day,career.day+1,Career.WEATHER_NAMES[int(preview.weather)]])
	overlay_body.add_child(summary)
	overlay_body.add_child(_catalog_label("Expenses: %d coins" % int(preview.upkeep)))
	if int(preview.replant_cost) > 0:
		overlay_body.add_child(_catalog_label("Replanting after collection: %d seed coins." % int(preview.replant_cost)))
	if int(preview.unpaid) > 0:
		overlay_body.add_child(_catalog_label("%d coins will be added to your debt." % int(preview.unpaid)))
	if int(preview.dried) > 0:
		overlay_body.add_child(_catalog_label("Heat will dry %d growing plots. Water them again afterward." % int(preview.dried)))
	if career.plots.has("ripe") and career.building_level("harvest") < 2:
		overlay_body.add_child(_catalog_label("Your ripe crops are ready to harvest now."))
	var work := _button("Return to farm")
	work.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	work.pressed.connect(func() -> void:
		_close_workshop()
		_focus_next_task()
		_refresh()
	)
	overlay_body.add_child(work)
	var advance := _button("Advance anyway · %d coins" % int(preview.upkeep))
	advance.pressed.connect(_advance_from_forecast)
	overlay_body.add_child(advance)
	work.grab_focus()

func _open_market(keep_mix: Array = [], upgrade_slot: int = -1) -> void:
	if _open_panel("Crop market"):
		market_upgrade_slot = upgrade_slot
		market_from_blend = not keep_mix.is_empty()
		market_from_studio = false
		market_keep_mix = keep_mix.duplicate() if market_from_blend else career.blend_mix.duplicate()
		_fill_market()

func _fill_market() -> void:
	_clear(overlay_body)
	if market_upgrade_slot >= 0 and career.slot_building(market_upgrade_slot) >= 0:
		var back_upgrade := _button("‹ Back to upgrade")
		back_upgrade.pressed.connect(func() -> void:
			var slot := market_upgrade_slot
			_close_workshop()
			_select_building(slot,true)
			_upgrade_selected_building()
		)
		overlay_body.add_child(back_upgrade)
	if market_from_blend:
		var back := _button("‹ Product editor")
		back.pressed.connect(_return_to_blend)
		overlay_body.add_child(back)
	overlay_body.add_child(_catalog_label("%s · Day %d. Prices follow a repeating game cycle." % [career.region,career.day]))
	var orders := _button("Crop delivery orders")
	orders.pressed.connect(func() -> void:
		_close_workshop()
		_open_crop_orders()
	)
	overlay_body.add_child(orders)
	if career.has_building("workshop") or not career.blend_lots.is_empty():
		var blends := _button("Produce workshop")
		blends.pressed.connect(func() -> void:
			_close_workshop()
			_open_blend_workshop()
		)
		overlay_body.add_child(blends)
	if career.holding_delivery():
		overlay_body.add_child(_catalog_label("Market sales use your stored order crops too. Deliver the order first to keep its premium."))
	var total: Dictionary = career.sale_quote()
	if int(total.count) > 0:
		if career.has_building("workshop") and not career.blend_quote(market_keep_mix,"standard","dried").is_empty():
			var surplus: Dictionary = career.blend_surplus_quote(market_keep_mix)
			if int(surplus.count) > 0:
				var sell_extra := _button("Sell surplus · %d coins" % int(surplus.net))
				sell_extra.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
				sell_extra.pressed.connect(_sell_surplus_from_market)
				overlay_body.add_child(sell_extra)
				overlay_body.add_child(_catalog_label("Keeps ingredients for the selected recipe and delivery orders."))
		var sell_all := _button("Sell all · %d coins" % int(total.net))
		if not career.has_building("workshop"):
			sell_all.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		sell_all.pressed.connect(func() -> void: _sell_from_market())
		overlay_body.add_child(sell_all)
		overlay_body.add_child(_catalog_label("All crates: %d gross · %d tax · %d debt." % [int(total.gross),int(total.tax),int(total.repayment)]))
	for crop in range(Career.CROP_NAMES.size()):
		var card := VBoxContainer.new()
		card.add_theme_constant_override("separation",4)
		overlay_body.add_child(card)
		var title := Label.new()
		title.text = Career.CROP_NAMES[crop]
		title.add_theme_font_size_override("font_size",20)
		title.add_theme_color_override("font_color",Color("#203829"))
		card.add_child(title)
		card.add_child(_catalog_label("Per crate before bonuses and tax: %.1f today · %.1f tomorrow" % [career.market_unit_price(crop),career.market_unit_price(crop,career.day+1)]))
		var quote: Dictionary = career.sale_quote(crop)
		if int(quote.count) > 0:
			var tomorrow: Dictionary = career.sale_quote(crop,career.day+1)
			card.add_child(_catalog_label("Stored: %d · Receive %d today · Est. %d tomorrow" % [int(quote.count),int(quote.net),int(tomorrow.net)]))
			var sell_crop := _button("Sell %s · %d coins" % [Career.CROP_NAMES[crop],int(quote.net)])
			sell_crop.pressed.connect(func() -> void: _sell_from_market(crop))
			card.add_child(sell_crop)
	overlay_body.add_child(_catalog_label("Estimates use current buildings and debt. Advancing the day also incurs farm expenses."))

func _blend_quote(mix: Array, pack: String = "standard", process: String = "fresh") -> Dictionary:
	return career.blend_quote(mix,pack,process,blend_workshop_slot if blend_panel_open else -1)

func _blend_batch_limit(mix: Array, pack: String, process: String) -> int:
	return career.blend_batch_limit(mix,pack,process,blend_workshop_slot if blend_panel_open else -1)

func _open_blend_workshop(from_studio: bool = false) -> void:
	if not _open_panel("Produce workshop"):
		return
	blend_footer = VBoxContainer.new()
	blend_footer.add_theme_constant_override("separation",4)
	(overlay.get_child(0) as VBoxContainer).add_child(blend_footer)
	blend_from_studio = from_studio
	blend_panel_open = true
	blend_workshop_slot = career.production_workshop(selected_building_slot)
	blend_notice = ""
	blend_library_open = false
	blend_share_open = false
	blend_share_text = ""
	blend_share_candidate.clear()
	blend_grow_plan.clear()
	blend_batches_open = false
	blend_options_open = false
	blend_customize_open = false
	blend_quick_finish_open = false
	blend_mix_open = false
	blend_design_open = false
	blend_choices_open = false
	blend_run_options_open = false
	blend_run_count = 1
	blend_draft_name = career.blend_name
	blend_draft_mix = career.blend_mix.duplicate()
	blend_name_custom = blend_draft_name != "Farm blend" and blend_draft_name != _suggest_blend_name(blend_draft_mix)
	blend_draft_pack = career.blend_pack
	blend_draft_process = career.blend_process
	blend_process_custom = career.blend_process == "dried" and _blend_crop_types() >= 2
	blend_draft_label = career.blend_label
	var current_quote: Dictionary = _blend_quote(blend_draft_mix,blend_draft_pack,blend_draft_process)
	if current_quote.is_empty() or not bool(current_quote.get("available",false)) or blend_draft_name == "Farm blend":
		# Start with a small recipe so the player can add their own ingredients.
		var suggested: Array = []
		for idea in _quick_blend_ideas():
			var quote: Dictionary = _blend_quote(idea.mix,blend_draft_pack,str(idea.process))
			if int(quote.fee) <= career.coins:
				suggested = idea.mix.duplicate()
				blend_draft_process = str(idea.process)
				break
		if suggested.is_empty():
			suggested = career.suggest_blend_mix(blend_draft_pack,blend_draft_process)
		if suggested.is_empty():
			suggested = career.suggest_blend_mix(blend_draft_pack,"dried",false)
			if not suggested.is_empty():
				blend_draft_process = "dried"
		if not suggested.is_empty():
			blend_draft_mix = suggested
			blend_draft_name = _suggest_blend_name(suggested)
			blend_name_custom = false
		else:
			blend_draft_mix = [0,0,0]
			_update_blend_auto_name()
	_fill_blend_workshop()

func _suggest_blend_name(mix: Array) -> String:
	var names: Array[String] = []
	for crop in range(Career.CROP_NAMES.size()):
		if int(mix[crop]) > 0:
			names.append(Career.CROP_NAMES[crop])
	if names.size() == 1:
		var crop := mix.find_custom(func(amount: Variant) -> bool: return int(amount) > 0)
		return ["Tomato powder","Bean meal","Rice flour"][crop]
	return ("%s blend" % " ".join(names)).left(24)

func _update_blend_auto_name() -> void:
	if not blend_name_custom:
		blend_draft_name = _suggest_blend_name(blend_draft_mix) if _blend_draft_units() > 0 else "Farm blend"

func _blend_crop_types() -> int:
	var types := 0
	for amount in blend_draft_mix:
		if int(amount) > 0:
			types += 1
	return types

## Ingredient edits choose a valid process automatically until the player
## explicitly selects one. A fresh blend needs two different crops.
func _sync_blend_process() -> void:
	var types := _blend_crop_types()
	if types < 2 and blend_draft_process == "fresh":
		blend_draft_process = "dried"
		blend_process_custom = false
	elif not blend_process_custom:
		blend_draft_process = "fresh" if types >= 2 else "dried"

func _choose_milled_crop(crop: int) -> void:
	if career.blend_available(crop) < 2:
		return
	blend_draft_mix = [0,0,0]
	blend_draft_mix[crop] = mini(3,career.blend_available(crop))
	blend_draft_process = "dried"
	blend_draft_name = _suggest_blend_name(blend_draft_mix)
	blend_name_custom = false
	blend_choices_open = false
	blend_notice = "Milled product selected."
	_fill_blend_workshop()

func _jar_name(value: String, branded: bool) -> String:
	var title := value.strip_edges().replace("\n"," ")
	var width := 9 if branded else 6
	if title.length() <= width:
		return title
	var space := title.rfind(" ",width)
	var split := space if space > 0 else width
	var rest := title.substr(split+1 if space > 0 else split).strip_edges()
	return title.left(split) + "\n" + (rest.left(width-1)+"…" if rest.length() > width else rest)

func _blend_jar(mix: Array, pack: String, label: String, product_name: String = "", process: String = "fresh", art_scale: float = 1.0) -> Control:
	var jar := BlendJarArt.new()
	jar.art_scale = art_scale
	jar.mix = mix.duplicate()
	jar.dried = process == "dried"
	var tint := career.blend_label_color(label) if pack == "branded" else Color("#a88a55")
	jar.lid_color = tint
	jar.label_color = tint if pack == "branded" else Color("#f4e6b8")
	jar.custom_minimum_size = Vector2(66,82)*art_scale
	jar.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	jar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var printed := Label.new()
	printed.name = "ProductName"
	printed.position = Vector2(16,40)*art_scale
	printed.size = Vector2(34,15)*art_scale
	printed.text = _jar_name(product_name,pack == "branded")
	printed.clip_text = true
	printed.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	printed.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	printed.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	printed.add_theme_font_size_override("font_size",roundi(6*art_scale))
	printed.add_theme_color_override("font_color",Color("#fff1c6") if pack == "branded" else Color("#534527"))
	printed.mouse_filter = Control.MOUSE_FILTER_IGNORE
	jar.add_child(printed)
	return jar

## Change ingredients directly on the product page. Each card shows stock and
## the amount going into this recipe; reserved delivery crops stay protected.
## Keep the ingredient controls in view when their preview is rebuilt.
func _refresh_blend_draft(crop: int = -1, adding: bool = true) -> void:
	var scroll := overlay_body.get_parent() as ScrollContainer
	var previous := scroll.scroll_vertical if is_instance_valid(scroll) else 0
	_fill_blend_workshop()
	if crop >= 0:
		_focus_blend_quantity(crop,adding)
	# Container sizes settle on the next frame, after the old cards are freed.
	await get_tree().process_frame
	if is_instance_valid(scroll) and is_instance_valid(overlay_body) and overlay_body.get_parent() == scroll:
		scroll.scroll_vertical = previous

## Opening Finish on a phone should reveal the choices immediately.
func _scroll_to_blend_finish() -> void:
	var anchor := blend_finish_anchor
	await get_tree().process_frame
	if not is_instance_valid(anchor) or not is_instance_valid(overlay_body):
		return
	var scroll := overlay_body.get_parent() as ScrollContainer
	if is_instance_valid(scroll):
		scroll.scroll_vertical = maxi(0,scroll.scroll_vertical + int(anchor.global_position.y-scroll.global_position.y) - 8)

func _add_blend_ingredients(compact: bool = false) -> void:
	if compact and portrait:
		_add_portrait_blend_cards()
		return
	if compact:
		var heading := HBoxContainer.new()
		overlay_body.add_child(heading)
		var count := _catalog_label("Tap crops to mix · %d/%d crates" % [_blend_draft_units(),Career.MAX_BLEND_UNITS])
		count.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		heading.add_child(count)
		var suggestion := _best_available_blend_idea()
		var suggest := _button("Suggest")
		_compact_button(suggest)
		suggest.tooltip_text = "Suggest a two-crate recipe using available crops and coins."
		suggest.disabled = suggestion.is_empty() or (suggestion.mix == blend_draft_mix and str(suggestion.process) == blend_draft_process)
		suggest.pressed.connect(func() -> void:
			if suggestion.is_empty():
				return
			blend_draft_mix = suggestion.mix.duplicate()
			blend_draft_process = str(suggestion.process)
			blend_process_custom = false
			_update_blend_auto_name()
			blend_notice = ""
			_refresh_blend_draft()
		)
		heading.add_child(suggest)
		if _blend_draft_units() > 0:
			var clear := _button("Clear mix")
			_compact_button(clear)
			clear.pressed.connect(func() -> void:
				blend_draft_mix = [0,0,0]
				blend_process_custom = false
				_sync_blend_process()
				_update_blend_auto_name()
				blend_notice = ""
				_refresh_blend_draft()
			)
			heading.add_child(clear)
	else:
		overlay_body.add_child(_catalog_label("Ingredients · 2 crops for a blend, or 1 for milling"))
	# On phones each crop gets a full row so its touch controls remain
	# reachable without horizontal scrolling.
	var cards: Container = VBoxContainer.new() if portrait else HBoxContainer.new()
	cards.add_theme_constant_override("separation",6)
	overlay_body.add_child(cards)
	var images := ["tomato","beans","rice"]
	var next_unlock := 0
	for crop in range(Career.CROP_NAMES.size()):
		if compact and career.level() < int(career.crop_rule(crop).level):
			if next_unlock == 0:
				next_unlock = int(career.crop_rule(crop).level)
			continue
		var tile := PanelContainer.new()
		tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var missing: bool = int(blend_draft_mix[crop]) > career.blend_available(crop)
		var tint := Color("#f0d6b6") if missing else (Color("#dce7c7") if int(blend_draft_mix[crop]) > 0 else Color("#e5e9d6"))
		tile.add_theme_stylebox_override("panel",_style(tint,10))
		cards.add_child(tile)
		var stack: Container = HBoxContainer.new() if portrait else VBoxContainer.new()
		stack.add_theme_constant_override("separation",2)
		tile.add_child(stack)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/crop-%s.png" % images[crop]) as Texture2D
		picture.custom_minimum_size = Vector2(44,44) if portrait else Vector2(0,48)
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		picture.mouse_filter = Control.MOUSE_FILTER_IGNORE
		stack.add_child(picture)
		var caption := Label.new()
		caption.text = "%s\n%d stock" % [Career.CROP_NAMES[crop],career.blend_available(crop)] if compact else "%s · %d stock" % [Career.CROP_NAMES[crop],career.blend_available(crop)]
		caption.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT if portrait else HORIZONTAL_ALIGNMENT_CENTER
		caption.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		caption.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		caption.add_theme_font_size_override("font_size",16 if portrait else 14)
		caption.add_theme_color_override("font_color",Color("#36503c"))
		stack.add_child(caption)
		var controls := HBoxContainer.new()
		controls.alignment = BoxContainer.ALIGNMENT_CENTER
		stack.add_child(controls)
		var less := _button("−")
		_compact_button(less)
		if portrait:
			less.custom_minimum_size.y = 60
			less.custom_minimum_size.x = 48
			less.add_theme_font_size_override("font_size",20)
		less.name = "BlendRemove%d" % crop
		less.tooltip_text = "Remove %s" % Career.CROP_NAMES[crop]
		less.disabled = int(blend_draft_mix[crop]) <= 0
		less.pressed.connect(func() -> void:
			blend_draft_mix[crop] = int(blend_draft_mix[crop])-1
			_sync_blend_process()
			_update_blend_auto_name()
			blend_notice = ""
			_refresh_blend_draft(crop,false)
		)
		controls.add_child(less)
		var amount := Label.new()
		amount.text = str(blend_draft_mix[crop])
		amount.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		amount.add_theme_font_size_override("font_size",20 if portrait else 16)
		amount.add_theme_color_override("font_color",Color("#203829"))
		controls.add_child(amount)
		var grow_crop := compact and career.blend_available(crop) == 0
		var more := _button("Grow" if grow_crop else "+")
		_compact_button(more)
		if portrait:
			more.custom_minimum_size.y = 60
			more.custom_minimum_size.x = 48
			more.add_theme_font_size_override("font_size",20)
		more.name = "BlendAdd%d" % crop
		more.tooltip_text = "Add %s" % Career.CROP_NAMES[crop]
		if grow_crop:
			more.tooltip_text = "Select %s seeds on the farm" % Career.CROP_NAMES[crop]
			more.pressed.connect(_plan_blend_crop.bind(crop))
		else:
			more.disabled = int(blend_draft_mix[crop]) >= mini(3,career.blend_available(crop)) or _blend_draft_units() >= Career.MAX_BLEND_UNITS
			more.pressed.connect(func() -> void:
				blend_draft_mix[crop] = int(blend_draft_mix[crop])+1
				_sync_blend_process()
				_update_blend_auto_name()
				blend_notice = ""
				_refresh_blend_draft(crop,true)
			)
		controls.add_child(more)
		_picture_selects(picture,more)
	if compact and next_unlock > 0:
		overlay_body.add_child(_catalog_label("More crops unlock at level %d." % next_unlock))

## The phone bench keeps the whole recipe visible in a row of touch cards.
func _add_portrait_blend_cards() -> void:
	var heading := HBoxContainer.new()
	overlay_body.add_child(heading)
	var count := _catalog_label("Tap or drag crops · %d/%d" % [_blend_draft_units(),Career.MAX_BLEND_UNITS])
	count.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	heading.add_child(count)
	var suggestion := _best_available_blend_idea()
	var suggest := _button("Best mix")
	_compact_button(suggest)
	suggest.disabled = suggestion.is_empty() or (suggestion.mix == blend_draft_mix and str(suggestion.process) == blend_draft_process)
	suggest.visible = not suggest.disabled
	suggest.pressed.connect(func() -> void:
		if suggestion.is_empty():
			return
		blend_draft_mix = suggestion.mix.duplicate()
		blend_draft_process = str(suggestion.process)
		blend_process_custom = false
		_update_blend_auto_name()
		blend_notice = ""
		_refresh_blend_draft()
	)
	heading.add_child(suggest)
	if _blend_draft_units() > 0:
		var clear := _button("Clear")
		_compact_button(clear)
		clear.tooltip_text = "Start a new mix without spending crops or coins"
		clear.pressed.connect(func() -> void:
			blend_draft_mix = [0,0,0]
			blend_process_custom = false
			_sync_blend_process()
			_update_blend_auto_name()
			blend_notice = ""
			_refresh_blend_draft()
		)
		heading.add_child(clear)
	var cards := HBoxContainer.new()
	cards.add_theme_constant_override("separation",6)
	overlay_body.add_child(cards)
	var images := ["tomato","beans","rice"]
	var next_unlock := 0
	for crop in range(Career.CROP_NAMES.size()):
		var unlock_level := int(career.crop_rule(crop).level)
		if career.level() < unlock_level:
			if next_unlock == 0:
				next_unlock = unlock_level
			continue
		var tile := PanelContainer.new()
		tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var tile_style := _style(Color("#dce7c7") if int(blend_draft_mix[crop]) > 0 else Color("#e5e9d6"),10)
		tile_style.content_margin_left = 5
		tile_style.content_margin_right = 5
		tile.add_theme_stylebox_override("panel",tile_style)
		cards.add_child(tile)
		var column := VBoxContainer.new()
		column.add_theme_constant_override("separation",3)
		tile.add_child(column)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/crop-%s.png" % images[crop]) as Texture2D
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		picture.custom_minimum_size.y = 48
		column.add_child(picture)
		var caption := Label.new()
		caption.text = "%s · %d" % [Career.CROP_NAMES[crop],career.blend_available(crop)]
		caption.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		caption.add_theme_font_size_override("font_size",13)
		caption.add_theme_color_override("font_color",Color("#203829"))
		column.add_child(caption)
		var amount := Label.new()
		amount.text = "%d in mix" % int(blend_draft_mix[crop])
		amount.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		amount.add_theme_font_size_override("font_size",14)
		amount.add_theme_color_override("font_color",Color("#36503c"))
		column.add_child(amount)
		var controls := HBoxContainer.new()
		controls.add_theme_constant_override("separation",3)
		column.add_child(controls)
		var less := _button("−")
		_compact_button(less)
		_compact_blend_card_button(less)
		less.name = "BlendRemove%d" % crop
		less.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		less.custom_minimum_size.y = 44
		less.disabled = int(blend_draft_mix[crop]) == 0
		less.tooltip_text = "Remove %s" % Career.CROP_NAMES[crop]
		less.pressed.connect(func() -> void:
			blend_draft_mix[crop] = int(blend_draft_mix[crop])-1
			_sync_blend_process()
			_update_blend_auto_name()
			blend_notice = ""
			_refresh_blend_draft(crop,false)
		)
		controls.add_child(less)
		var grow := career.blend_available(crop) == 0
		var more := _button("Grow" if grow else "+")
		_compact_button(more)
		_compact_blend_card_button(more)
		more.name = "BlendAdd%d" % crop
		more.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		more.custom_minimum_size.y = 44
		more.tooltip_text = "%s %s" % ["Grow" if grow else "Add",Career.CROP_NAMES[crop]]
		if grow:
			more.pressed.connect(_plan_blend_crop.bind(crop))
		else:
			more.disabled = int(blend_draft_mix[crop]) >= mini(3,career.blend_available(crop)) or _blend_draft_units() >= Career.MAX_BLEND_UNITS
			more.pressed.connect(func() -> void:
				blend_draft_mix[crop] = int(blend_draft_mix[crop])+1
				_sync_blend_process()
				_update_blend_auto_name()
				blend_notice = ""
				_refresh_blend_draft(crop,true)
			)
		controls.add_child(more)
		_bind_blend_drag(picture,more,career.blend_available(crop) > 0)
	if next_unlock > 0:
		overlay_body.add_child(_catalog_label("More crops unlock at level %d." % next_unlock))

## Pictures support a tap or a drag into the live jar.
func _bind_blend_drag(picture: Control, button: Button, can_drag: bool) -> void:
	if not can_drag:
		_picture_selects(picture,button)
		return
	picture.mouse_filter = Control.MOUSE_FILTER_STOP
	picture.gui_input.connect(func(event: InputEvent) -> void:
		if button.disabled or blend_drag_pointer != -3:
			return
		var touch: bool = event is InputEventScreenTouch and event.pressed
		var mouse: bool = event is InputEventMouseButton and event.device != InputEvent.DEVICE_ID_EMULATION and event.button_index == MOUSE_BUTTON_LEFT and event.pressed
		if touch or mouse:
			picture.accept_event()
			blend_drag_pointer = event.index if touch else -2
			blend_drag_start = picture.get_global_transform_with_canvas() * event.position
			blend_drag_button = button
			blend_drag_source = picture
	)

func _clear_blend_drag() -> void:
	if is_instance_valid(blend_drag_ghost):
		blend_drag_ghost.hide()
		blend_drag_ghost.queue_free()
	if is_instance_valid(blend_drop_jar):
		blend_drop_jar.modulate = Color.WHITE
	blend_drag_ghost = null
	blend_drag_button = null
	blend_drag_source = null
	blend_drag_pointer = -3

func _handle_blend_drag(event: InputEvent) -> bool:
	if blend_drag_pointer == -3:
		return false
	if not is_instance_valid(blend_drag_source) or not is_instance_valid(blend_drag_button) or not is_instance_valid(blend_drop_jar):
		_clear_blend_drag()
		return false
	if event.is_action_pressed("ui_cancel"):
		_clear_blend_drag()
		return true
	if event is InputEventMouse and event.device == InputEvent.DEVICE_ID_EMULATION:
		return true
	var motion: bool = (event is InputEventScreenDrag and event.index == blend_drag_pointer) or (event is InputEventMouseMotion and blend_drag_pointer == -2)
	var release: bool = (event is InputEventScreenTouch and event.index == blend_drag_pointer and not event.pressed) or (event is InputEventMouseButton and blend_drag_pointer == -2 and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed)
	if not motion and not release:
		return false
	var point: Vector2 = event.position
	var moved := point.distance_to(blend_drag_start) >= 12.0 or is_instance_valid(blend_drag_ghost)
	if motion and moved:
		if not is_instance_valid(blend_drag_ghost):
			blend_drag_ghost = Label.new()
			blend_drag_ghost.mouse_filter = Control.MOUSE_FILTER_IGNORE
			blend_drag_ghost.text = "+ Ingredient"
			blend_drag_ghost.add_theme_color_override("font_color",Color("#fff1c6"))
			blend_drag_ghost.add_theme_stylebox_override("normal",_style(Color("#243c30"),10))
			hud.add_child(blend_drag_ghost)
		blend_drag_ghost.position = point + Vector2(12,-36)
		blend_drop_jar.modulate = Color("#b9ef87") if blend_drop_jar.get_global_rect().has_point(point) else Color.WHITE
	if release:
		var button := blend_drag_button
		var apply := blend_drop_jar.get_global_rect().has_point(point) if moved else blend_drag_source.get_global_rect().has_point(point)
		_clear_blend_drag()
		if apply and not button.disabled:
			button.pressed.emit()
	return true

func _compact_blend_card_button(button: Button) -> void:
	button.custom_minimum_size = Vector2(36,44)
	button.add_theme_font_size_override("font_size",14)
	for state in ["normal","hover","pressed","disabled"]:
		var style := button.get_theme_stylebox(state).duplicate() as StyleBoxFlat
		style.content_margin_left = 3
		style.content_margin_right = 3
		button.add_theme_stylebox_override(state,style)

## Rank only recipes that can be produced with the current stock and coins.
func _best_available_blend_idea() -> Dictionary:
	for idea in _quick_blend_ideas():
		var quote: Dictionary = _blend_quote(idea.mix,blend_draft_pack,str(idea.process))
		if not quote.is_empty() and int(quote.fee) <= career.coins:
			return idea
	return {}

## Each segment represents one crate in the recipe, using the jar's pigments.
func _add_blend_composition(parent: Container) -> void:
	var colors := [Color("#cc4931"),Color("#779c3c"),Color("#dbab3b")]
	var bar := HBoxContainer.new()
	bar.add_theme_constant_override("separation",3)
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(bar)
	var portions: Array[int] = []
	for crop in range(Career.CROP_NAMES.size()):
		for unit in range(int(blend_draft_mix[crop])):
			portions.append(crop)
	for i in range(Career.MAX_BLEND_UNITS):
		var segment := ColorRect.new()
		segment.custom_minimum_size.y = 9
		segment.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		segment.color = colors[portions[i]] if i < portions.size() else Color("#cbd4bb")
		segment.tooltip_text = str(Career.CROP_NAMES[portions[i]]) if i < portions.size() else "Empty crate slot"
		bar.add_child(segment)

## Packaging and processing are available from the simple product view.
func _add_quick_blend_finish() -> void:
	var heading := _catalog_label("Processing · cost per batch")
	blend_finish_anchor = heading
	overlay_body.add_child(heading)
	var row := HBoxContainer.new()
	overlay_body.add_child(row)
	for process in ["fresh","dried"]:
		var quote: Dictionary = _blend_quote(blend_draft_mix,blend_draft_pack,str(process))
		var name_text := "Fresh blend" if process == "fresh" else "Mill / dry"
		var cost_text := "\n%d coins" % int(quote.fee) if not quote.is_empty() else ("\nNeeds 2 crop types" if process == "fresh" else "\nAdd 2 crates")
		var option := _button(name_text + cost_text)
		option.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		option.tooltip_text = "Fresh blends use two crop types." if process == "fresh" else "Mill one crop type or dry a blend."
		if blend_draft_process == process:
			option.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		option.pressed.connect(func() -> void:
			blend_draft_process = str(process)
			blend_process_custom = true
			_refresh_blend_draft()
		)
		row.add_child(option)
	overlay_body.add_child(_catalog_label("Packaging · estimated sale"))
	var packs := HBoxContainer.new()
	overlay_body.add_child(packs)
	for pack in ["standard","branded"]:
		var quote: Dictionary = _blend_quote(blend_draft_mix,str(pack),blend_draft_process)
		var name_text := "Standard jar" if pack == "standard" else "Branded jar"
		var option := _button(name_text + ("\n%d coins" % int(quote.sale.net) if not quote.is_empty() else ""))
		option.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if blend_draft_pack == pack:
			option.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		option.pressed.connect(func() -> void:
			blend_draft_pack = str(pack)
			_refresh_blend_draft()
		)
		packs.add_child(option)
	if blend_draft_pack == "branded":
		var labels := HFlowContainer.new()
		overlay_body.add_child(labels)
		for color_id in Career.BLEND_LABELS:
			var option := _button(str(color_id).capitalize())
			_compact_button(option)
			var tint := Color(str(Career.BLEND_LABELS[color_id]))
			var swatch := _style(tint,10)
			if blend_draft_label == color_id:
				swatch.border_color = Color("#edc45e")
				swatch.set_border_width_all(3)
			option.add_theme_stylebox_override("normal",swatch)
			option.add_theme_color_override("font_color",Color.WHITE)
			option.tooltip_text = "Use this label color" if blend_draft_label != color_id else "Selected label color"
			option.pressed.connect(func() -> void:
				blend_draft_label = str(color_id)
				_refresh_blend_draft()
			)
			labels.add_child(option)
		_add_custom_blend_color()

## Keep the simple finish screen compact until a custom label is requested.
func _add_custom_blend_color() -> void:
	var custom := _button("Custom label color" if not blend_draft_label.begins_with("#") else "Edit custom color")
	_compact_button(custom)
	overlay_body.add_child(custom)
	var row := HBoxContainer.new()
	row.visible = blend_draft_label.begins_with("#")
	overlay_body.add_child(row)
	var hex := LineEdit.new()
	hex.placeholder_text = "#RRGGBB"
	hex.max_length = 7
	hex.text = blend_draft_label if blend_draft_label.begins_with("#") else ""
	hex.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(hex)
	var apply := _button("Use color")
	_compact_button(apply)
	row.add_child(apply)
	var error := _catalog_label("")
	error.hide()
	overlay_body.add_child(error)
	var apply_color := func() -> void:
		var value := hex.text.strip_edges().to_lower()
		if value.length() != 7 or not value.begins_with("#") or not Color.html_is_valid(value):
			error.text = "Enter a color like #467a52."
			error.show()
			return
		blend_draft_label = value
		_refresh_blend_draft()
	apply.pressed.connect(apply_color)
	hex.text_submitted.connect(func(_value: String) -> void: apply_color.call())
	custom.pressed.connect(func() -> void:
		row.visible = not row.visible
		if row.visible:
			hex.grab_focus()
	)

func _compact_button(button: Button) -> void:
	button.custom_minimum_size = Vector2(48,60) if portrait else Vector2(38,40)
	for state in ["normal","hover","pressed","disabled"]:
		var style := button.get_theme_stylebox(state).duplicate() as StyleBoxFlat
		style.content_margin_left = 7
		style.content_margin_right = 7
		style.content_margin_top = 5
		style.content_margin_bottom = 5
		button.add_theme_stylebox_override(state,style)

## Choose from recipes that can be made with unreserved harvest.
func _select_recipe_idea(mix: Array, process: String, pack: String, keep_name: bool = false) -> void:
	blend_draft_mix = mix.duplicate()
	blend_draft_process = process
	blend_process_custom = true
	blend_draft_pack = pack
	if not keep_name:
		blend_draft_name = _suggest_blend_name(mix)
		blend_name_custom = false
	blend_choices_open = false
	blend_design_open = false
	blend_mix_open = false
	blend_notice = ""
	_fill_blend_workshop()

## Cycle through recipes the player can make from current stock.
func _next_blend_idea() -> Dictionary:
	var ideas := _quick_blend_ideas()
	if ideas.is_empty():
		return {}
	var current := -1
	for i in range(ideas.size()):
		if ideas[i].mix == blend_draft_mix and str(ideas[i].process) == blend_draft_process:
			current = i
			break
	for offset in range(1,ideas.size()+1):
		var idea: Dictionary = ideas[posmod(current+offset,ideas.size())]
		if idea.mix != blend_draft_mix or str(idea.process) != blend_draft_process:
			return idea
	return {}

## Offer a ready-to-edit buyer recipe without spending ingredients or coins.
func _add_blend_buyer_shortcut() -> void:
	var request := career.blend_request()
	if request.is_empty():
		return
	var draft := {"mix":blend_draft_mix,"pack":blend_draft_pack}
	if not _blend_quote(blend_draft_mix,blend_draft_pack,blend_draft_process).is_empty() and career.matches_blend_request(draft):
		var selected := _catalog_label("Buyer match · Deliver the finished batch for +20%.")
		selected.add_theme_color_override("font_color",Color("#365c38"))
		overlay_body.add_child(selected)
		return
	var mix: Array = career.requested_blend()
	if mix.is_empty():
		return
	var pack := str(request.pack)
	var quote := _blend_quote(mix,pack,"fresh")
	if quote.is_empty() or not bool(quote.available) or int(quote.fee) > career.coins:
		return
	var sale := career.blend_delivery_quote(quote)
	var offer := _button("Buyer request · %s\nPreview · %d to make · %d on delivery" % [Career.CROP_NAMES[int(request.crop)],int(quote.fee),int(sale.net)])
	offer.tooltip_text = "Load this recipe for review. You can change its ingredients before production."
	offer.pressed.connect(_select_recipe_idea.bind(mix,"fresh",pack))
	overlay_body.add_child(offer)

## Two-crate ideas make the first choice quick; the ingredient editor supports
## larger, original recipes. Rank only harvests the player can actually use.
func _quick_blend_ideas() -> Array[Dictionary]:
	var ideas: Array[Dictionary] = []
	for first in range(Career.CROP_NAMES.size()):
		for second in range(first,Career.CROP_NAMES.size()):
			var mix: Array = [0,0,0]
			mix[first] += 1
			mix[second] += 1
			var process := "dried" if first == second else "fresh"
			var quote := _blend_quote(mix,blend_draft_pack,process)
			if quote.is_empty() or not bool(quote.available):
				continue
			var title := _suggest_blend_name(mix) if first == second else "%s + %s" % [Career.CROP_NAMES[first],Career.CROP_NAMES[second]]
			ideas.append({"mix":mix,"process":process,"title":title,"gain":int(quote.extra_value)})
	ideas.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return int(a.gain) > int(b.gain))
	return ideas

func _fill_recipe_choices() -> void:
	if not career.has_building("workshop"):
		overlay_body.add_child(_catalog_label("Build a produce workshop to make products."))
		return
	overlay_body.add_child(_catalog_label("Choose a recipe from your harvest, or mix your own."))
	var custom := _button("Mix my own")
	custom.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	custom.pressed.connect(func() -> void:
		blend_choices_open = false
		blend_design_open = false
		blend_mix_open = false
		_fill_blend_workshop()
	)
	overlay_body.add_child(custom)
	var request := career.blend_request()
	var requested: Array = career.requested_blend()
	if not request.is_empty() and not requested.is_empty():
		var buyer := _button("Buyer request · %s · +20%%" % Career.CROP_NAMES[int(request.crop)])
		buyer.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		buyer.pressed.connect(_select_recipe_idea.bind(requested,"fresh",str(request.pack)))
		overlay_body.add_child(buyer)
	overlay_body.add_child(_catalog_label("Added value includes processing costs compared with selling the raw crops."))
	var grid := GridContainer.new()
	grid.columns = 2
	grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	grid.add_theme_constant_override("h_separation",8)
	grid.add_theme_constant_override("v_separation",8)
	overlay_body.add_child(grid)
	var ideas := _quick_blend_ideas()
	for idea_index in range(ideas.size()):
		var idea: Dictionary = ideas[idea_index]
		var mix: Array = idea.mix
		var process := str(idea.process)
		var label := str(idea.title)
		var quote: Dictionary = _blend_quote(mix,blend_draft_pack,process)
		if quote.is_empty():
			continue
		var card := PanelContainer.new()
		card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		card.add_theme_stylebox_override("panel",_style(Color("#dce7c7"),12))
		grid.add_child(card)
		var stack := VBoxContainer.new()
		card.add_child(stack)
		var art := HBoxContainer.new()
		art.alignment = BoxContainer.ALIGNMENT_CENTER
		stack.add_child(art)
		art.add_child(_blend_jar(mix,blend_draft_pack,blend_draft_label,label,process,1.25))
		var sale := _catalog_label("Sale ~%d coins" % int(quote.sale.net))
		sale.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		stack.add_child(sale)
		var gain := int(quote.extra_value)
		var value := _catalog_label("%s%d coins vs raw" % ["+" if gain >= 0 else "−",absi(gain)])
		value.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		stack.add_child(value)
		var option := _button("%s\nChoose · %d coins" % [label,int(quote.fee)])
		option.add_theme_font_size_override("font_size",16)
		option.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		option.tooltip_text = "Preview and edit this recipe. Estimated sale: %d coins." % int(quote.sale.net)
		option.pressed.connect(_select_recipe_idea.bind(mix,process,blend_draft_pack))
		stack.add_child(option)
	if ideas.is_empty():
		overlay_body.add_child(_catalog_label("Harvest two unreserved crates to see recipe ideas."))
	if not career.blend_recipes.is_empty():
		var saved := _button("Saved recipes · %d" % career.blend_recipes.size())
		saved.pressed.connect(func() -> void:
			blend_choices_open = false
			blend_library_open = true
			_fill_blend_workshop()
		)
		overlay_body.add_child(saved)

func _saved_blend_index(title: String) -> int:
	var clean := title.strip_edges().left(24)
	for index in range(career.blend_recipes.size()):
		if str(career.blend_recipes[index].name).nocasecmp_to(clean) == 0:
			return index
	return -1

func _save_blend_design() -> void:
	blend_notice = career.save_blend_recipe(blend_draft_name,blend_draft_mix,blend_draft_pack,blend_draft_label,blend_draft_process)
	career.save_game()
	_fill_blend_workshop()

## The everyday product bench keeps the jar, ingredients and make action together.
## Detailed controls remain available from the header.
func _fill_simple_product() -> void:
	var bench: Container = overlay_body
	if portrait:
		# Keep the named jar and live sale estimate visible while ingredients
		# scroll. Rebuild this small section with each recipe change.
		blend_pinned_preview = VBoxContainer.new()
		blend_pinned_preview.add_theme_constant_override("separation",4)
		var layout := overlay.get_child(0) as VBoxContainer
		layout.add_child(blend_pinned_preview)
		layout.move_child(blend_pinned_preview,1)
		bench = blend_pinned_preview
	var header := HBoxContainer.new()
	bench.add_child(header)
	var title := _catalog_label("Product bench")
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.add_theme_font_size_override("font_size",22)
	header.add_child(title)
	var recipes := _button("Recipes")
	_compact_button(recipes)
	recipes.pressed.connect(func() -> void:
		blend_choices_open = true
		blend_notice = ""
		_fill_blend_workshop()
	)
	header.add_child(recipes)
	var batches := _button("Batches · %d" % (career.blend_jobs.size()+career.blend_lots.size()))
	_compact_button(batches)
	batches.visible = not career.blend_jobs.is_empty() or not career.blend_lots.is_empty()
	batches.pressed.connect(func() -> void:
		blend_batches_open = true
		blend_notice = ""
		_fill_blend_workshop()
	)
	header.add_child(batches)
	_add_simple_product_sale()
	var seconds := _next_workshop_seconds(blend_workshop_slot)
	if seconds > 0:
		var progress := _catalog_label("Production finishes in %ds" % seconds)
		progress.name = "SimpleProductProgress"
		overlay_body.add_child(progress)
	var preview := HBoxContainer.new()
	bench.add_child(preview)
	var jar := _blend_jar(blend_draft_mix,blend_draft_pack,blend_draft_label,blend_draft_name,blend_draft_process,1.15)
	blend_drop_jar = jar
	preview.add_child(jar)
	var info := VBoxContainer.new()
	info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	preview.add_child(info)
	# Naming is part of making a product. Keep it beside the live jar so a
	# player can create a named recipe without opening the settings screen.
	var product_title := LineEdit.new()
	product_title.text = blend_draft_name
	product_title.placeholder_text = "Name your product"
	product_title.accessibility_name = "Product name"
	product_title.tooltip_text = "Tap to name your product"
	product_title.max_length = 24
	product_title.add_theme_stylebox_override("normal",_style(Color("#e5e9d6"),10))
	product_title.add_theme_color_override("font_color",Color("#203829"))
	product_title.text_changed.connect(func(value: String) -> void:
		blend_draft_name = value
		blend_name_custom = not value.strip_edges().is_empty()
		(jar.get_node("ProductName") as Label).text = _jar_name(value,blend_draft_pack == "branded")
	)
	info.add_child(product_title)
	var portions: Array[String] = []
	for crop in range(Career.CROP_NAMES.size()):
		if int(blend_draft_mix[crop]) > 0:
			portions.append("%d %s" % [int(blend_draft_mix[crop]),Career.CROP_NAMES[crop]])
	var ingredients := _catalog_label((", ".join(portions) if not portions.is_empty() else "No ingredients") + "\n" +
		("%s · %s jar" % ["Mill / dry" if blend_draft_process == "dried" else "Fresh blend","Branded" if blend_draft_pack == "branded" else "Standard"]))
	info.add_child(ingredients)
	_add_blend_composition(info)
	var product_quote := _blend_quote(blend_draft_mix,blend_draft_pack,blend_draft_process)
	if not product_quote.is_empty():
		var gain := int(product_quote.extra_value)
		var buyer_match := career.matches_blend_request({"mix":blend_draft_mix,"pack":blend_draft_pack})
		var sale: Dictionary = career.blend_request_sale(product_quote) if buyer_match else product_quote.sale
		if buyer_match:
			gain += int(sale.net)+int(sale.repayment)-int(product_quote.sale.net)-int(product_quote.sale.repayment)
		var value := _catalog_label("%s ~%d · %s%d vs raw" % ["Buyer" if buyer_match else "Sale",int(sale.net),"+" if gain >= 0 else "−",absi(gain)])
		value.add_theme_color_override("font_color",Color("#365c38") if gain >= 0 else Color("#a54832"))
		info.add_child(value)
	# Keep routine production short. Players can edit every portion in place.
	var edit_mix := _button("Hide ingredients" if blend_mix_open else "Mix my own")
	edit_mix.visible = not product_quote.is_empty()
	edit_mix.pressed.connect(func() -> void:
		blend_mix_open = not blend_mix_open
		_fill_blend_workshop()
	)
	overlay_body.add_child(edit_mix)
	if blend_mix_open or product_quote.is_empty():
		_add_blend_ingredients(true)
	else:
		_add_simple_recipe_choices()
	_add_blend_buyer_shortcut()
	if _blend_draft_units() >= 2 and _blend_quote(blend_draft_mix,blend_draft_pack,blend_draft_process).is_empty():
		overlay_body.add_child(_catalog_label("Add a second crop type or open Finish & label to choose Mill / dry."))
	var options := HBoxContainer.new()
	overlay_body.add_child(options)
	var finish := _button("Hide options" if blend_quick_finish_open else "Finish & options")
	finish.tooltip_text = "Change the name, packaging, processing and batch count"
	finish.pressed.connect(func() -> void:
		blend_quick_finish_open = not blend_quick_finish_open
		_fill_blend_workshop()
		if blend_quick_finish_open:
			_scroll_to_blend_finish()
	)
	options.add_child(finish)
	if blend_quick_finish_open:
		var save := _button("Update recipe" if _saved_blend_index(blend_draft_name) >= 0 else "Save recipe")
		save.disabled = blend_draft_name.strip_edges().is_empty() or product_quote.is_empty()
		save.pressed.connect(_save_blend_design)
		options.add_child(save)
		product_title.text_changed.connect(func(value: String) -> void:
			save.text = "Update recipe" if _saved_blend_index(value) >= 0 else "Save recipe"
			save.disabled = value.strip_edges().is_empty() or product_quote.is_empty()
		)
		_add_quick_blend_finish()
		var advanced := _button("More settings")
		advanced.pressed.connect(func() -> void:
			blend_design_open = true
			blend_mix_open = false
			blend_quick_finish_open = false
			_fill_blend_workshop()
		)
		overlay_body.add_child(advanced)
	var quote: Dictionary = _blend_quote(blend_draft_mix,blend_draft_pack,blend_draft_process)
	if blend_quick_finish_open:
		_add_product_market_preview(quote)
	if not is_instance_valid(blend_footer):
		return
	var limit := _blend_batch_limit(blend_draft_mix,blend_draft_pack,blend_draft_process)
	blend_run_count = clampi(blend_run_count,1,maxi(1,limit))
	# One batch is the default. Keep production controls out of the main
	# ingredient flow until the player opens product options.
	if limit > 1 and blend_quick_finish_open:
		var quantity := HBoxContainer.new()
		blend_footer.add_child(quantity)
		var count := _catalog_label("Batches · %d" % blend_run_count)
		count.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		quantity.add_child(count)
		for change in [-1,1]:
			var adjust := _button("−" if change < 0 else "+")
			_compact_button(adjust)
			adjust.disabled = blend_run_count <= 1 if change < 0 else blend_run_count >= limit
			adjust.pressed.connect(func() -> void:
				blend_run_count = clampi(blend_run_count+int(change),1,limit)
				_fill_blend_workshop()
			)
			quantity.add_child(adjust)
	var make := _button("Make product")
	if int(career.finished_blend_sale_quote(blend_workshop_slot).count) == 0:
		make.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	if career.workshop_job_count(blend_workshop_slot) >= 3:
		make.text = "Collect a batch"
		make.pressed.connect(func() -> void:
			blend_batches_open = true
			_fill_blend_workshop()
		)
	elif quote.is_empty():
		blend_footer.add_child(_catalog_label("Add two crates, then choose a valid processing method."))
		make.disabled = true
	elif not bool(quote.get("available",false)):
		blend_footer.add_child(_catalog_label("This recipe needs more harvest. Reserved delivery crops are excluded."))
		make.text = "Plan ingredient crops"
		make.pressed.connect(func() -> void:
			_open_blend_grow_plan(blend_draft_mix,blend_draft_name)
		)
	elif career.coins < int(quote.fee):
		blend_footer.add_child(_catalog_label("Need %d more coins for processing." % (int(quote.fee)-career.coins)))
		make.text = "Sell crops"
		make.pressed.connect(_open_market_for_blend)
	else:
		var sale := int(quote.sale.net)*blend_run_count
		var buyer_match := career.matches_blend_request({"mix":blend_draft_mix,"pack":blend_draft_pack})
		if buyer_match:
			sale = int(career.blend_delivery_quote(quote,blend_run_count).net)
		if blend_quick_finish_open and blend_run_count > 1:
			blend_footer.add_child(_catalog_label("%s ~%d coins · %ds per batch" % ["Buyer delivery" if buyer_match else "Sale",sale,int(quote.seconds)]))
		else:
			blend_footer.add_child(_catalog_label("Ready in %ds" % int(quote.seconds)))
		make.text = "Make %s · %d coins" % ["product" if blend_run_count == 1 else "%d batches" % blend_run_count,int(quote.fee)*blend_run_count]
		make.pressed.connect(_make_blend)
	blend_footer.add_child(make)

## Offer two recipes using available stock; the full recipe book remains optional.
func _add_simple_recipe_choices() -> void:
	var ideas := _quick_blend_ideas()
	if ideas.is_empty():
		return
	var row := HFlowContainer.new()
	row.add_theme_constant_override("h_separation",6)
	overlay_body.add_child(row)
	for i in range(mini(2,ideas.size())):
		var idea: Dictionary = ideas[i]
		var selected: bool = idea.mix == blend_draft_mix and str(idea.process) == blend_draft_process
		var choice := _button(("✓ " if selected else "") + str(idea.title))
		choice.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_compact_button(choice)
		if selected:
			choice.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		choice.tooltip_text = "Load this recipe for review"
		choice.pressed.connect(_select_recipe_idea.bind(idea.mix,str(idea.process),blend_draft_pack))
		row.add_child(choice)

## Sell finished work directly from the bench, preserving the buyer bonus.
func _add_simple_product_sale() -> void:
	var sale := career.finished_blend_sale_quote(blend_workshop_slot)
	if int(sale.count) == 0:
		return
	var buyer := _workshop_buyer_batch(blend_workshop_slot)
	var button: Button
	if not buyer.is_empty():
		var count := int(career.blend_jobs[int(buyer.index)].count) if bool(buyer.ready) else 1
		var offer := career.blend_delivery_quote(buyer.lot,count)
		button = _button("Deliver %s · +%d coins" % [str(buyer.lot.name),int(offer.net)])
	else:
		button = _button("Sell finished products · +%d coins" % int(sale.net))
	button.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	button.pressed.connect(func() -> void:
		var current := _workshop_buyer_batch(blend_workshop_slot)
		if not current.is_empty():
			blend_notice = career.deliver_ready_blend(int(current.index)) if bool(current.ready) else career.deliver_blend(int(current.index))
		else:
			blend_notice = career.sell_finished_blends(blend_workshop_slot)
		career.save_game()
		_refresh(blend_notice)
		_fill_blend_workshop()
	)
	overlay_body.add_child(button)

## Show what today's market rewards while the player edits the product.
## Suggestions preserve batch size, processing and packaging until tapped.
func _add_product_market_preview(quote: Dictionary) -> void:
	var demand := career.blend_demand(blend_draft_mix,blend_draft_process)
	var panel := PanelContainer.new()
	panel.add_theme_stylebox_override("panel",_style(Color("#dce7c7"),12))
	overlay_body.add_child(panel)
	var stack := VBoxContainer.new()
	stack.add_theme_constant_override("separation",4)
	panel.add_child(stack)
	var headline := _catalog_label("Today's market · %s preferred" % Career.CROP_NAMES[int(demand.crop)])
	headline.add_theme_color_override("font_color",Color("#284834"))
	stack.add_child(headline)
	stack.add_child(_catalog_label("Buyers prefer %s processing." % ("milling" if demand.process == "dried" else "fresh blends")))
	if quote.is_empty():
		return
	var gain := int(quote.extra_value)
	stack.add_child(_catalog_label("%s%d coins per batch vs selling raw · %d%% demand bonus" % ["+" if gain >= 0 else "−",absi(gain),int(demand.bonus)]))
	var alternative := career.best_blend_adjustment(int(quote.units),blend_draft_pack,blend_draft_process,blend_workshop_slot)
	if alternative.is_empty() or int(alternative.quote.extra_value) <= gain:
		return
	var improvement := int(alternative.quote.extra_value)-gain
	var adjust := _button("Try a better mix · +%d coins" % improvement)
	adjust.tooltip_text = "Use available crops to improve value at the same batch size and finish."
	adjust.pressed.connect(func() -> void:
		blend_draft_mix = alternative.mix.duplicate()
		_update_blend_auto_name()
		blend_notice = ""
		_refresh_blend_draft()
	)
	stack.add_child(adjust)

## Each workshop has its own level, fittings and nearby silo connection.
func _add_production_workshop_picker() -> void:
	var stations: Array = []
	for building in career.buildings:
		if str(building.kind) == "workshop" and int(building.get("level",0)) > 0:
			stations.append(building)
	if stations.size() < 2:
		return
	overlay_body.add_child(_catalog_label("Production workshop"))
	var choices := HFlowContainer.new()
	overlay_body.add_child(choices)
	var detail_text := ""
	for station in stations:
		var slot := int(station.slot)
		var name_value := str(station.get("name",""))
		var pick := _button("%s · Lv %d" % [name_value if not name_value.is_empty() else "Workshop %d" % (slot+1),int(station.level)])
		_compact_button(pick)
		if slot == blend_workshop_slot:
			pick.add_theme_stylebox_override("normal",_style(Color("#edc45e"),10))
		pick.pressed.connect(func() -> void:
			blend_workshop_slot = slot
			blend_run_count = 1
			_fill_blend_workshop()
		)
		choices.add_child(pick)
		if slot == blend_workshop_slot:
			var features: Array[String] = []
			for fitting in career.building_modules(station):
				features.append(str(Career.BUILD_MODULES.workshop[fitting].name))
			if career.logistics_neighbor("workshop",career.building_position(slot),slot) >= 0:
				features.append("Silo linked")
			detail_text = " · ".join(features) if not features.is_empty() else "Basic equipment"
	if not detail_text.is_empty():
		overlay_body.add_child(_catalog_label(detail_text))

func _fill_blend_workshop() -> void:
	if is_instance_valid(overlay):
		if is_instance_valid(blend_pinned_preview):
			blend_pinned_preview.hide()
			blend_pinned_preview.queue_free()
			blend_pinned_preview = null
		var simple := not (blend_design_open or blend_choices_open or blend_library_open or blend_batches_open)
		overlay.anchor_top = 0.07 if simple else (0.16 if blend_choices_open else 0.12)
		overlay.anchor_bottom = (0.90 if portrait else 0.88) if simple else (0.82 if blend_choices_open else 0.90)
	_clear(overlay_body)
	if is_instance_valid(blend_footer):
		_clear(blend_footer)
		blend_footer.visible = career.has_building("workshop") and not blend_library_open and not blend_share_open and not blend_batches_open and not blend_choices_open
	blend_job_labels.clear()
	blend_ready_count = 0
	if not blend_grow_plan.is_empty():
		_fill_blend_grow_plan()
		return
	if blend_from_studio and not blend_batches_open and (portrait or blend_library_open):
		var back := _button("‹ Studio")
		back.pressed.connect(func() -> void:
			_close_workshop()
			_open_workshop()
		)
		overlay_body.add_child(back)
	if not blend_notice.is_empty():
		var feedback := _catalog_label(blend_notice)
		feedback.add_theme_color_override("font_color",Color("#365c38"))
		overlay_body.add_child(feedback)
	if blend_share_open:
		_fill_blend_share()
		return
	if blend_library_open:
		_fill_blend_library()
		return
	if blend_batches_open:
		_fill_blend_batches()
		return
	if not blend_choices_open and career.has_building("workshop"):
		_add_production_workshop_picker()
	if not blend_design_open and not blend_choices_open and career.has_building("workshop"):
		_fill_simple_product()
		return
	var navigation := HBoxContainer.new()
	overlay_body.add_child(navigation)
	if blend_from_studio and not portrait:
		var back := _button("‹ Studio")
		_compact_button(back)
		back.pressed.connect(func() -> void:
			_close_workshop()
			_open_workshop()
		)
		navigation.add_child(back)
	var heading_label := Label.new()
	heading_label.text = "Recipes" if blend_choices_open else ("Product" if portrait else "Your product")
	heading_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	heading_label.add_theme_font_size_override("font_size",22)
	heading_label.add_theme_color_override("font_color",Color("#203829"))
	navigation.add_child(heading_label)
	if not blend_design_open and not blend_choices_open and career.has_building("workshop"):
		var options := _button("Customize")
		_compact_button(options)
		options.pressed.connect(func() -> void:
			blend_design_open = true
			blend_mix_open = false
			_fill_blend_workshop()
		)
		navigation.add_child(options)
	var ideas_button := _button("Recipes" if not blend_choices_open else "‹ Product")
	if portrait:
		_compact_button(ideas_button)
	ideas_button.pressed.connect(func() -> void:
		blend_choices_open = not blend_choices_open
		blend_customize_open = false
		blend_mix_open = false
		blend_design_open = false
		blend_notice = ""
		_fill_blend_workshop()
	)
	navigation.add_child(ideas_button)
	if not blend_choices_open and blend_design_open:
		var collection := _button("My products · %d" % career.blend_recipes.size())
		_compact_button(collection)
		collection.pressed.connect(func() -> void:
			blend_library_open = true
			blend_notice = ""
			_fill_blend_workshop()
		)
		navigation.add_child(collection)
	var batches := _button("Batches · %d" % (career.blend_jobs.size()+career.blend_lots.size()))
	if portrait:
		_compact_button(batches)
	batches.pressed.connect(func() -> void:
		blend_batches_open = true
		blend_notice = ""
		_fill_blend_workshop()
	)
	batches.visible = not career.blend_jobs.is_empty() or not career.blend_lots.is_empty()
	navigation.add_child(batches)
	if not career.blend_repeat_for(blend_workshop_slot).is_empty():
		var repeat_status := _button("Repeat on")
		repeat_status.pressed.connect(func() -> void:
			blend_library_open = true
			_fill_blend_workshop()
		)
		overlay_body.add_child(repeat_status)
	if blend_choices_open:
		_fill_recipe_choices()
		return
	if career.has_building("workshop"):
		var preview := HBoxContainer.new()
		overlay_body.add_child(preview)
		var preview_jar := _blend_jar(blend_draft_mix,blend_draft_pack,blend_draft_label,blend_draft_name,blend_draft_process,1.35)
		preview.add_child(preview_jar)
		var preview_text := _catalog_label("%s · %d crates" % [blend_draft_name,_blend_draft_units()])
		var ingredients: Array[String] = []
		for crop in range(Career.CROP_NAMES.size()):
			if int(blend_draft_mix[crop]) > 0:
				ingredients.append("%d %s" % [int(blend_draft_mix[crop]),Career.CROP_NAMES[crop]])
		preview_text.text += "\n" + ", ".join(ingredients) + " · " + ("Branded jar" if blend_draft_pack == "branded" else "Standard jar") + " · " + blend_draft_process.capitalize()
		preview_text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if not blend_design_open:
			var preview_info := VBoxContainer.new()
			preview_info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			preview.add_child(preview_info)
			var name_row := HBoxContainer.new()
			preview_info.add_child(name_row)
			var quick_name := LineEdit.new()
			quick_name.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			quick_name.placeholder_text = "Name your product"
			quick_name.max_length = 24
			quick_name.text = blend_draft_name
			quick_name.add_theme_stylebox_override("normal",_style(Color("#e5e9d6"),10))
			quick_name.add_theme_color_override("font_color",Color("#203829"))
			var save_design := _button("Update" if _saved_blend_index(blend_draft_name) >= 0 else "Save")
			_compact_button(save_design)
			save_design.tooltip_text = "Save this product in My products"
			save_design.disabled = _blend_quote(blend_draft_mix,blend_draft_pack,blend_draft_process).is_empty() or blend_draft_name.strip_edges().is_empty()
			save_design.pressed.connect(_save_blend_design)
			quick_name.text_changed.connect(func(value: String) -> void:
				blend_draft_name = value
				blend_name_custom = true
				save_design.text = "Update" if _saved_blend_index(value) >= 0 else "Save"
				save_design.disabled = value.strip_edges().is_empty() or _blend_quote(blend_draft_mix,blend_draft_pack,blend_draft_process).is_empty()
				(preview_jar.get_node("ProductName") as Label).text = _jar_name(value,blend_draft_pack == "branded")
				preview_text.text = (", ".join(ingredients) if not ingredients.is_empty() else "No ingredients") + " · " + ("Branded jar" if blend_draft_pack == "branded" else "Standard jar")
			)
			name_row.add_child(quick_name)
			name_row.add_child(save_design)
			preview_text.text = (", ".join(ingredients) if not ingredients.is_empty() else "No ingredients") + " · " + ("Branded jar" if blend_draft_pack == "branded" else "Standard jar")
			preview_info.add_child(preview_text)
			_add_blend_composition(preview_info)
		else:
			preview.add_child(preview_text)
		if not blend_design_open and not blend_choices_open:
			_add_blend_buyer_shortcut()
		if not blend_choices_open:
			if not blend_design_open:
				_add_blend_ingredients(true)
				var types := 0
				for amount in blend_draft_mix:
					if int(amount) > 0:
						types += 1
				if _blend_draft_units() < 2:
					overlay_body.add_child(_catalog_label("Add at least two crates to make a product."))
				elif types == 1 and blend_draft_process == "fresh":
					var mill := _button("Mill this crop instead")
					mill.pressed.connect(func() -> void:
						blend_draft_process = "dried"
						_refresh_blend_draft()
					)
					overlay_body.add_child(mill)
					overlay_body.add_child(_catalog_label("Fresh blends need two crop types. You can also add another crop."))
				var options := _button("Hide finish" if blend_quick_finish_open else "Finish · %s · %s" % [
					"Mill / dry" if blend_draft_process == "dried" else "Fresh blend",
					"Branded jar" if blend_draft_pack == "branded" else "Standard jar"])
				options.tooltip_text = "Choose processing, packaging and label color"
				options.pressed.connect(func() -> void:
					blend_quick_finish_open = not blend_quick_finish_open
					_fill_blend_workshop()
					if blend_quick_finish_open:
						_scroll_to_blend_finish()
				)
				overlay_body.add_child(options)
				if blend_quick_finish_open:
					_add_quick_blend_finish()
			else:
				var ingredients_button := _button("Hide ingredients" if blend_mix_open else "Edit ingredients")
				ingredients_button.pressed.connect(func() -> void:
					blend_mix_open = not blend_mix_open
					_fill_blend_workshop()
				)
				overlay_body.add_child(ingredients_button)
			var edit := _button("Simple view" if blend_design_open else "More product options")
			edit.pressed.connect(func() -> void:
				blend_design_open = not blend_design_open
				blend_mix_open = blend_design_open
				blend_customize_open = false
				blend_options_open = false
				blend_quick_finish_open = false
				blend_run_options_open = false
				_fill_blend_workshop()
			)
			if blend_design_open:
				overlay_body.add_child(edit)
		if not blend_choices_open and blend_design_open and blend_mix_open:
			_add_blend_ingredients()
			var mix_actions := HFlowContainer.new()
			overlay_body.add_child(mix_actions)
			var clear_mix := _button("Clear")
			clear_mix.disabled = _blend_draft_units() == 0
			clear_mix.pressed.connect(func() -> void:
				blend_draft_mix = [0,0,0]
				blend_process_custom = false
				_sync_blend_process()
				_update_blend_auto_name()
				blend_notice = ""
				_fill_blend_workshop()
			)
			mix_actions.add_child(clear_mix)
			var suggest := _button("Fill from harvest")
			var suggested: Array = career.suggest_blend_mix(blend_draft_pack,blend_draft_process,false)
			suggest.disabled = suggested.is_empty()
			suggest.pressed.connect(func() -> void:
				blend_draft_mix = suggested.duplicate()
				_sync_blend_process()
				_update_blend_auto_name()
				blend_notice = ""
				_fill_blend_workshop()
			)
			mix_actions.add_child(suggest)
		if blend_design_open:
			var name_field := LineEdit.new()
			name_field.placeholder_text = "Name your product"
			name_field.max_length = 24
			name_field.text = blend_draft_name
			name_field.add_theme_stylebox_override("normal",_style(Color("#e5e9d6"),10))
			name_field.add_theme_color_override("font_color",Color("#203829"))
			name_field.text_changed.connect(func(value: String) -> void:
				blend_draft_name = value
				blend_name_custom = true
				(preview_jar.get_node("ProductName") as Label).text = _jar_name(value,blend_draft_pack == "branded")
				preview_text.text = "%s · %d crates\n%s · %s" % [value if not value.is_empty() else "Your product",_blend_draft_units(),", ".join(ingredients),("Branded jar" if blend_draft_pack == "branded" else "Standard jar") + " · " + blend_draft_process.capitalize()]
			)
			overlay_body.add_child(name_field)
			overlay_body.add_child(_catalog_label("Processing"))
			var process_choices := HBoxContainer.new()
			overlay_body.add_child(process_choices)
			for process in ["fresh","dried"]:
				var option := _button("Fresh blend" if process == "fresh" else "Mill / dry · +2 per crate")
				option.size_flags_horizontal = Control.SIZE_EXPAND_FILL
				option.disabled = process == "fresh" and _blend_crop_types() < 2
				if blend_draft_process == process:
					option.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
				option.pressed.connect(func() -> void:
					blend_draft_process = str(process)
					blend_process_custom = true
					_fill_blend_workshop()
				)
				process_choices.add_child(option)
		var quote: Dictionary = _blend_quote(blend_draft_mix,blend_draft_pack,blend_draft_process)
		var run_limit: int = _blend_batch_limit(blend_draft_mix,blend_draft_pack,blend_draft_process)
		blend_run_count = clampi(blend_run_count,1,maxi(1,run_limit))
		var details := VBoxContainer.new()
		details.visible = blend_design_open
		if not quote.is_empty():
			var gain := int(quote.extra_value)*blend_run_count
			if is_instance_valid(blend_footer):
				var buyer_match: bool = career.matches_blend_request({"mix":blend_draft_mix,"pack":blend_draft_pack})
				var sale_value := _catalog_label("Estimated sale · %d coins" % (int(quote.sale.net)*blend_run_count))
				if buyer_match:
					var delivery := career.blend_delivery_quote(quote,blend_run_count)
					sale_value.text = "Buyer delivery · %d coins" % int(delivery.net)
					gain += int(delivery.net)-int(quote.sale.net)*blend_run_count
				sale_value.add_theme_font_size_override("font_size",20 if portrait else 18)
				sale_value.add_theme_color_override("font_color",Color("#203829"))
				blend_footer.add_child(sale_value)
				blend_footer.add_child(_catalog_label("Processing %d coins · %ds/batch · %s%d vs selling crops" % [int(quote.fee)*blend_run_count,int(quote.seconds),"+" if gain >= 0 else "−",absi(gain)]))
			var timing := "Production · %d sec" % int(quote.seconds)
			if int(quote.pack_discount) > 0:
				timing += " · Packing saves %d coins" % int(quote.pack_discount)
			details.add_child(_catalog_label(timing))
			var preferred := str(quote.demand.process)
			if preferred == blend_draft_process:
				details.add_child(_catalog_label("Buyer preference · +6% base value"))
			elif not _blend_quote(blend_draft_mix,blend_draft_pack,preferred).is_empty():
				var switch_process := _button("Use %s mix · buyer +6%%" % preferred)
				switch_process.pressed.connect(func() -> void:
					blend_draft_process = preferred
					_fill_blend_workshop()
				)
				details.add_child(switch_process)
			if not bool(quote.available):
				overlay_body.add_child(_catalog_label("Harvest more crops or reduce the mix. Delivery crops are reserved."))
				var grow_plan := _button("Plan ingredient crops")
				grow_plan.pressed.connect(func() -> void:
					_open_blend_grow_plan(blend_draft_mix,blend_draft_name)
				)
				overlay_body.add_child(grow_plan)
		if quote.is_empty() or not bool(quote.get("available",false)):
			var available_mix := career.suggest_blend_mix(blend_draft_pack,blend_draft_process,false)
			if not available_mix.is_empty():
				var use_mix := _button("Use available ingredients")
				use_mix.pressed.connect(func() -> void:
					blend_draft_mix = available_mix.duplicate()
					_update_blend_auto_name()
					blend_notice = "Mix adjusted to your available harvest."
					_fill_blend_workshop()
				)
				overlay_body.add_child(use_mix)
			else:
				var crop := _next_blend_crop()
				if crop >= 0:
					var grow := _button("Grow %s" % Career.CROP_NAMES[crop])
					grow.pressed.connect(_plan_blend_crop.bind(crop))
					overlay_body.add_child(grow)
				else:
					overlay_body.add_child(_catalog_label("Unlock another crop to make a blend."))
		var run_row := HBoxContainer.new()
		var run_options := _button("Batch quantity · %d" % blend_run_count)
		run_options.pressed.connect(func() -> void:
			blend_run_options_open = not blend_run_options_open
			_fill_blend_workshop()
		)
		run_options.visible = blend_design_open
		overlay_body.add_child(run_options)
		run_row.visible = blend_design_open and blend_run_options_open
		overlay_body.add_child(run_row)
		var run_label := _catalog_label("Batches")
		run_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		run_row.add_child(run_label)
		var fewer := _button("−")
		fewer.name = "FewerBatches"
		fewer.tooltip_text = "Remove one batch"
		fewer.disabled = blend_run_count <= 1
		fewer.pressed.connect(func() -> void:
			blend_run_count -= 1
			_fill_blend_workshop()
			_focus_blend_run(false)
		)
		run_row.add_child(fewer)
		var count_label := Label.new()
		count_label.text = str(blend_run_count)
		count_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		count_label.add_theme_color_override("font_color",Color("#203829"))
		run_row.add_child(count_label)
		var more := _button("+")
		more.name = "MoreBatches"
		more.tooltip_text = "Add one batch"
		more.disabled = blend_run_count >= run_limit
		more.pressed.connect(func() -> void:
			blend_run_count += 1
			_fill_blend_workshop()
			_focus_blend_run(true)
		)
		run_row.add_child(more)
		var make := _button("Start %d %s · %d coins" % [blend_run_count,"batch" if blend_run_count == 1 else "batches",int(quote.get("fee",0))*blend_run_count] if not quote.is_empty() else "Start production")
		if not blend_design_open and not quote.is_empty():
			make.text = "Make product · %d coins" % int(quote.fee) if blend_run_count == 1 else "Make %d batches · %d coins" % [blend_run_count,int(quote.fee)*blend_run_count]
			if run_limit > 1 and is_instance_valid(blend_footer):
				var quantity := HBoxContainer.new()
				blend_footer.add_child(quantity)
				var caption := _catalog_label("Batches · %d" % blend_run_count)
				caption.size_flags_horizontal = Control.SIZE_EXPAND_FILL
				quantity.add_child(caption)
				for change in [-1,1]:
					var adjust := _button("−" if change < 0 else "+")
					_compact_button(adjust)
					adjust.disabled = blend_run_count <= 1 if change < 0 else blend_run_count >= run_limit
					adjust.pressed.connect(func() -> void:
						blend_run_count = clampi(blend_run_count+int(change),1,run_limit)
						_fill_blend_workshop()
					)
					quantity.add_child(adjust)
		make.disabled = run_limit < 1
		if career.workshop_job_count(blend_workshop_slot) >= 3:
			make.text = "Queue full · collect a batch"
		elif quote.is_empty() or not bool(quote.get("available",false)):
			make.text = "Adjust ingredients"
			make.disabled = true
		elif career.crates < int(quote.units):
			make.text = "Harvest %d more crates" % (int(quote.units)-career.crates)
			make.disabled = false
		elif career.coins < int(quote.fee):
			make.text = "Need %d more coins" % (int(quote.fee)-career.coins)
			if int(career.blend_surplus_quote(blend_draft_mix).count) > 0:
				var market := _button("Sell surplus for processing")
				market.pressed.connect(_open_market_for_blend)
				overlay_body.add_child(market)
		var next_crop := _next_blend_crop()
		if career.workshop_job_count(blend_workshop_slot) >= 3:
			make.disabled = false
			make.pressed.connect(func() -> void:
				blend_batches_open = true
				_fill_blend_workshop()
			)
		elif not quote.is_empty() and career.crates < int(quote.units):
			make.pressed.connect(_close_workshop)
		elif (quote.is_empty() or not bool(quote.get("available",false))) and next_crop >= 0 and career.suggest_blend_mix(blend_draft_pack,blend_draft_process,false).is_empty():
			make.text = "Grow %s" % Career.CROP_NAMES[next_crop]
			make.disabled = false
			make.pressed.connect(_plan_blend_crop.bind(next_crop))
		elif not quote.is_empty() and bool(quote.available) and career.coins < int(quote.fee) and int(career.blend_surplus_quote(blend_draft_mix).count) > 0:
			make.text = "Sell surplus for processing"
			make.disabled = false
			make.pressed.connect(_open_market_for_blend)
		else:
			make.pressed.connect(_make_blend)
		make.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		if is_instance_valid(blend_footer):
			blend_footer.add_child(make)
		else:
			overlay_body.add_child(make)
		overlay_body.add_child(details)
		if blend_customize_open:
			overlay_body.add_child(_catalog_label("Use two to six crates. Mill one crop or blend multiple crops."))
		var suggestion: Array = career.suggest_blend_mix(blend_draft_pack,blend_draft_process)
		var demand: Dictionary = career.blend_demand()
		var demand_label := _catalog_label("Today's buyers favor %s · up to 12%% extra on base value." % Career.CROP_NAMES[int(demand.crop)])
		demand_label.visible = blend_design_open
		overlay_body.add_child(demand_label)
		var fill := _button("Suggest best mix")
		fill.disabled = suggestion.is_empty()
		fill.tooltip_text = "Compare available recipes with selling the crops directly."
		fill.pressed.connect(func() -> void:
			blend_draft_mix = suggestion.duplicate()
			if blend_draft_name == "Farm blend":
				blend_draft_name = _suggest_blend_name(suggestion)
			blend_notice = "Mix filled from available harvest."
			_fill_blend_workshop()
			var target := _find_page_button(overlay_body,"Suggest best mix")
			if target != null:
				target.grab_focus()
		)
		fill.visible = blend_design_open
		overlay_body.add_child(fill)
		var customize := _button("Hide options" if blend_customize_open else "Packaging & label")
		customize.pressed.connect(func() -> void:
			blend_customize_open = not blend_customize_open
			blend_choices_open = false
			_fill_blend_workshop()
		)
		customize.visible = blend_design_open
		overlay_body.add_child(customize)
		if blend_design_open and blend_customize_open:
			var packaging := _button(("Hide packaging" if blend_options_open else "Packaging") + " · " + ("Branded jar" if blend_draft_pack == "branded" else "Standard jar"))
			packaging.pressed.connect(func() -> void:
				blend_options_open = not blend_options_open
				_fill_blend_workshop()
				var title := ("Hide packaging" if blend_options_open else "Packaging") + " · " + ("Branded jar" if blend_draft_pack == "branded" else "Standard jar")
				var target := _find_page_button(overlay_body,title)
				if target != null:
					target.grab_focus()
			)
			overlay_body.add_child(packaging)
			if blend_options_open:
				var pack_row := HBoxContainer.new()
				overlay_body.add_child(pack_row)
				for pack in ["standard","branded"]:
					var packaging_cost := 2 if career.workshop_fitting(blend_workshop_slot,"packer") else 4
					var option := _button("Standard jar" if pack == "standard" else "Branded jar · +%d coins, +8%% value" % packaging_cost)
					option.disabled = blend_draft_pack == pack
					option.pressed.connect(func() -> void:
						blend_draft_pack = pack
						_fill_blend_workshop()
					)
					pack_row.add_child(option)
				if blend_draft_pack == "branded":
					overlay_body.add_child(_catalog_label("Label color"))
					var colors := HFlowContainer.new()
					overlay_body.add_child(colors)
					var group := ButtonGroup.new()
					for color_id in Career.BLEND_LABELS:
						var swatch := _button(str(color_id).capitalize())
						var tint := Color(str(Career.BLEND_LABELS[color_id]))
						swatch.toggle_mode = true
						swatch.button_group = group
						swatch.add_theme_stylebox_override("normal",_style(tint,12))
						swatch.add_theme_stylebox_override("hover",_style(tint.lightened(0.12),12))
						swatch.add_theme_stylebox_override("pressed",_style(Color("#edc45e"),12))
						swatch.add_theme_stylebox_override("hover_pressed",_style(Color("#edc45e"),12))
						swatch.add_theme_color_override("font_color",Color.WHITE)
						swatch.add_theme_color_override("font_hover_color",Color.WHITE)
						swatch.add_theme_color_override("font_pressed_color",Color("#203829"))
						swatch.add_theme_color_override("font_hover_pressed_color",Color("#203829"))
						swatch.button_pressed = blend_draft_label == color_id
						swatch.pressed.connect(func() -> void:
							blend_draft_label = str(color_id)
							_fill_blend_workshop()
							var target := _find_page_button(overlay_body,str(color_id).capitalize())
							if target != null:
								target.grab_focus()
						)
						colors.add_child(swatch)
					_add_custom_blend_color()
		var save := _button("Save recipe")
		save.disabled = quote.is_empty()
		save.pressed.connect(_save_blend_design)
		save.visible = blend_design_open
		overlay_body.add_child(save)
		if blend_design_open:
			var repeat := _button("Start repeat · %d coins/batch" % int(quote.get("fee",0)))
			repeat.disabled = quote.is_empty() or not career.blend_repeat_for(blend_workshop_slot).is_empty()
			repeat.tooltip_text = "Save this recipe and make it repeatedly while crops and coins are available. Finished batches go to storage."
			repeat.pressed.connect(func() -> void:
				blend_notice = career.enable_draft_blend_repeat(blend_draft_name,blend_draft_mix,blend_draft_pack,blend_draft_label,blend_draft_process,blend_workshop_slot)
				career.save_game()
				_refresh(blend_notice)
				if not career.blend_repeat_for(blend_workshop_slot).is_empty():
					blend_batches_open = true
				_fill_blend_workshop()
			)
			overlay_body.add_child(repeat)
			overlay_body.add_child(_catalog_label("Repeat uses crops and coins per batch. Finished products go to storage."))
		if blend_choices_open and not career.blend_recipes.is_empty():
			var library := _button("Saved recipes · %d" % career.blend_recipes.size())
			library.pressed.connect(func() -> void:
				blend_library_open = true
				blend_notice = ""
				_fill_blend_workshop()
			)
			overlay_body.add_child(library)
	else:
		overlay_body.add_child(_catalog_label("Build a produce workshop to make new blends."))

func _fill_blend_batches() -> void:
	_add_production_workshop_picker()
	var navigation := HFlowContainer.new()
	overlay_body.add_child(navigation)
	var back := _button("Back to Studio" if blend_from_studio else "Back to farm")
	_compact_button(back)
	back.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	back.pressed.connect(func() -> void:
		var return_to_studio := blend_from_studio
		_close_workshop()
		if return_to_studio:
			_open_workshop()
	)
	navigation.add_child(back)
	var create := _button("Back to product")
	_compact_button(create)
	create.pressed.connect(func() -> void:
		blend_batches_open = false
		blend_notice = ""
		_fill_blend_workshop()
	)
	navigation.add_child(create)
	_add_blend_repeat_status()
	var recipes := _button("Saved recipes")
	_compact_button(recipes)
	recipes.pressed.connect(func() -> void:
		blend_batches_open = false
		blend_library_open = true
		_fill_blend_workshop()
	)
	navigation.add_child(recipes)
	var ready: int = career.ready_blend_batches(-1.0,blend_workshop_slot)
	var stored: int = career.stored_blend_count(blend_workshop_slot)
	var finished: int = ready + stored
	var buyer_offer := _workshop_buyer_batch(blend_workshop_slot)
	if not buyer_offer.is_empty():
		var count := int(career.blend_jobs[int(buyer_offer.index)].count) if bool(buyer_offer.ready) else 1
		var quote := career.blend_delivery_quote(buyer_offer.lot,count)
		var deliver := _button("Deliver %s · +%d coins" % [buyer_offer.lot.name,int(quote.net)])
		if count > 1:
			deliver.tooltip_text = "One batch earns the buyer bonus; the rest sell at market price."
		deliver.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		deliver.pressed.connect(func() -> void:
			var current := _workshop_buyer_batch(blend_workshop_slot)
			if current.is_empty():
				_fill_blend_workshop()
				return
			blend_notice = career.deliver_ready_blend(int(current.index)) if bool(current.ready) else career.deliver_blend(int(current.index))
			career.save_game()
			_refresh(blend_notice)
			_fill_blend_workshop()
		)
		overlay_body.add_child(deliver)
	if finished > 0:
		var sale := career.finished_blend_sale_quote(blend_workshop_slot)
		var sell_finished := _button("Sell all · +%d coins" % int(sale.net))
		sell_finished.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		sell_finished.tooltip_text = "%d batches · %d tax · %d debt. Buyer bonuses are available separately." % [finished,int(sale.tax),int(sale.repayment)]
		sell_finished.pressed.connect(func() -> void:
			blend_notice = career.sell_finished_blends(blend_workshop_slot)
			career.save_game()
			_refresh(blend_notice)
			_fill_blend_workshop()
		)
		overlay_body.add_child(sell_finished)
	if ready > 1:
		var fits: int = career.collectible_blend_batches(blend_workshop_slot)
		var collect_all := _button("Collect to storage · %d" % fits)
		collect_all.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		collect_all.disabled = fits == 0
		collect_all.pressed.connect(func() -> void:
			blend_notice = career.collect_ready_blends(blend_workshop_slot)
			career.save_game()
			_refresh(blend_notice)
			_fill_blend_workshop()
		)
		overlay_body.add_child(collect_all)
		overlay_body.add_child(_catalog_label("Ready · %d / Storage free · %d" % [ready,Career.MAX_BLEND_LOTS-career.blend_lots.size()]))
	if career.workshop_job_count(blend_workshop_slot) == 0 and stored == 0:
		overlay_body.add_child(_catalog_label("No batches at this workshop yet. Start a product to begin production."))
	for index in range(career.blend_jobs.size()):
		var job: Dictionary = career.blend_jobs[index]
		if blend_workshop_slot >= 0 and int(job.get("workshop_slot",career.production_workshop())) != blend_workshop_slot:
			continue
		var seconds := maxi(0,ceili(float(job.ready_at)-Time.get_unix_time_from_system()))
		if seconds == 0:
			blend_ready_count += 1
		var product_row := HBoxContainer.new()
		overlay_body.add_child(product_row)
		var lot: Dictionary = job.lot
		product_row.add_child(_blend_jar(lot.mix,str(lot.get("pack","standard")),str(lot.get("label","forest")),str(lot.name),str(lot.get("process","fresh"))))
		var status := VBoxContainer.new()
		status.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		product_row.add_child(status)
		status.add_child(_catalog_label("%s · %d batch(es)" % [lot.name,int(job.count)]))
		var station_slot := int(job.get("workshop_slot",-1))
		if station_slot >= 0:
			status.add_child(_catalog_label("Workshop %d" % (station_slot+1)))
		var clock := _catalog_label("Ready to collect" if seconds == 0 else "Finishes in %ds" % seconds)
		status.add_child(clock)
		blend_job_labels.append(clock)
		_add_repeat_lot_button(status,lot)
		if seconds == 0:
			if career.matches_blend_request(job.lot):
				var buyer := _button("Deliver to buyer · +%d coins" % int(career.blend_request_sale(job.lot).net) if int(job.count) == 1 else "Deliver 1, sell rest")
				buyer.tooltip_text = "The buyer pays a bonus on one batch. Remaining batches sell at market price."
				buyer.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
				buyer.pressed.connect(func() -> void:
					blend_notice = career.deliver_ready_blend(index)
					career.save_game()
					_refresh(blend_notice)
					_fill_blend_workshop()
				)
				overlay_body.add_child(buyer)
			var quote := career.settle_sale(int(lot.gross),int(lot.units))
			var balance := int(quote.repayment)
			var net := int(quote.net)
			for batch in range(1,int(job.count)):
				var next := career.settle_sale(int(lot.gross),int(lot.units),career.debt-balance)
				net += int(next.net)
				balance += int(next.repayment)
			var sell := _button("Collect and sell · +%d" % net)
			sell.pressed.connect(_collect_blend.bind(index,true))
			overlay_body.add_child(sell)
			var collect := _button("Collect to storage")
			collect.disabled = career.blend_lots.size()+int(job.count) > Career.MAX_BLEND_LOTS
			collect.pressed.connect(_collect_blend.bind(index,false))
			overlay_body.add_child(collect)
	if stored > 0:
		overlay_body.add_child(_catalog_label("Finished here · %d / Shared storage %d/%d" % [stored,career.blend_lots.size(),Career.MAX_BLEND_LOTS]))
		for index in range(career.blend_lots.size()):
			var lot: Dictionary = career.blend_lots[index]
			if blend_workshop_slot >= 0 and int(lot.get("workshop_slot",career.production_workshop())) != blend_workshop_slot:
				continue
			var sale: Dictionary = career.settle_sale(int(lot.gross),int(lot.units))
			var ingredients: Array[String] = []
			for crop in range(Career.CROP_NAMES.size()):
				if int(lot.mix[crop]) > 0:
					ingredients.append("%d %s" % [int(lot.mix[crop]),Career.CROP_NAMES[crop]])
			var packaging := "%s label" % career.blend_label_name(lot.get("label","forest")) if lot.get("pack","") == "branded" else "Standard jar"
			var product_row := HBoxContainer.new()
			overlay_body.add_child(product_row)
			product_row.add_child(_blend_jar(lot.mix,str(lot.get("pack","standard")),str(lot.get("label","forest")),str(lot.name),career.clean_blend_process(lot.get("process","fresh"))))
			var product_caption := _catalog_label("%s · %s · %s · %s" % [lot.name,packaging,career.clean_blend_process(lot.get("process","fresh")).capitalize(),", ".join(ingredients)])
			var product_info := VBoxContainer.new()
			product_info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			product_row.add_child(product_info)
			product_info.add_child(product_caption)
			_add_repeat_lot_button(product_info,lot)
			if career.matches_blend_request(lot):
				var deliver := _button("Deliver to buyer · %d coins" % int(career.blend_request_sale(lot).net))
				deliver.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
				deliver.pressed.connect(func() -> void:
					var note: String = career.deliver_blend(index)
					blend_notice = note
					career.save_game()
					_refresh(note)
					_fill_blend_workshop()
				)
				overlay_body.add_child(deliver)
			var sell := _button("Sell batch · %d coins" % int(sale.net))
			sell.pressed.connect(func() -> void:
				var note: String = career.sell_blend(index)
				blend_notice = note
				career.save_game()
				_refresh(note)
				_fill_blend_workshop()
			)
			overlay_body.add_child(sell)

## Open a separate design from a batch or saved recipe. The original stays intact.
func _open_product_variant(lot: Dictionary) -> void:
	var original := str(lot.get("name","Farm blend")).strip_edges()
	var candidate := ""
	for version in range(2,Career.MAX_BLEND_RECIPES + career.product_showcase.size() + 4):
		var suffix := " v%d" % version
		candidate = original.left(24-suffix.length()).strip_edges() + suffix
		var taken := _saved_blend_index(candidate) >= 0 or candidate.nocasecmp_to(original) == 0
		for product in career.product_showcase:
			taken = taken or str(product.name).nocasecmp_to(candidate) == 0
		if not taken:
			break
	blend_draft_name = candidate
	blend_name_custom = true
	blend_draft_mix = lot.get("mix",[]).duplicate()
	blend_draft_pack = "branded" if lot.get("pack","") == "branded" else "standard"
	blend_draft_process = career.clean_blend_process(lot.get("process","fresh"))
	blend_draft_label = career.clean_blend_label(lot.get("label","forest"))
	blend_batches_open = false
	blend_library_open = false
	blend_choices_open = false
	blend_design_open = false
	blend_customize_open = false
	blend_quick_finish_open = false
	blend_run_count = 1
	blend_notice = "Variant ready. Change ingredients or packaging, then save or make it."
	_fill_blend_workshop()

## Reuse the exact product shown in a batch without rebuilding its recipe.
func _add_repeat_lot_button(parent: Container, lot: Dictionary) -> void:
	var mix: Array = lot.get("mix",[])
	var pack := str(lot.get("pack","standard"))
	var process := str(lot.get("process","fresh"))
	var quote: Dictionary = _blend_quote(mix,pack,process)
	if quote.is_empty():
		return
	var again := _button("Make again · %d" % int(quote.fee))
	_compact_button(again)
	again.disabled = _blend_batch_limit(mix,pack,process) < 1
	again.tooltip_text = "Start another batch with the same ingredients, processing and label." if not again.disabled else "Requires ingredients, coins and a free production slot."
	again.pressed.connect(func() -> void:
		blend_notice = career.queue_blend_run(str(lot.name),mix,pack,str(lot.get("label","forest")),process,1,blend_workshop_slot)
		career.save_game()
		_refresh(blend_notice)
		_fill_blend_workshop()
	)
	var actions := HBoxContainer.new()
	parent.add_child(actions)
	actions.add_child(again)
	var variant := _button("Make variant")
	_compact_button(variant)
	variant.tooltip_text = "Copy this product into the editor with a new name."
	variant.pressed.connect(_open_product_variant.bind(lot))
	actions.add_child(variant)

func _focus_blend_run(adding: bool) -> void:
	var target := overlay_body.find_child("MoreBatches" if adding else "FewerBatches",true,false) as Button
	if target == null or target.disabled:
		target = overlay_body.find_child("FewerBatches" if adding else "MoreBatches",true,false) as Button
	if target != null and not target.disabled:
		target.grab_focus()

func _focus_blend_quantity(crop: int, adding: bool) -> void:
	var target := overlay_body.find_child(("BlendAdd%d" if adding else "BlendRemove%d") % crop,true,false) as Button
	if target == null or target.disabled:
		target = overlay_body.find_child(("BlendRemove%d" if adding else "BlendAdd%d") % crop,true,false) as Button
	if target != null and not target.disabled:
		target.grab_focus()

func _next_blend_crop() -> int:
	var fallback := -1
	for crop in range(Career.CROP_NAMES.size()):
		if career.level() < int(career.crop_rule(crop).level) or career.blend_available(crop) > 0:
			continue
		if crop < blend_draft_mix.size() and int(blend_draft_mix[crop]) > 0:
			return crop
		if fallback < 0:
			fallback = crop
	return fallback

## Select seeds and a plot without spending coins or consuming reserved crops.
func _plan_blend_crop(crop: int) -> void:
	var plot := career.plots.find("empty")
	if plot < 0:
		for state in ["ripe","planted","watered"]:
			plot = career.plots.find(state)
			if plot >= 0:
				break
	if plot < 0 or not career.select_crop(crop):
		return
	if career.plots[plot] == "empty":
		career.set_plot_seed(plot,crop)
	career.save_game()
	_close_workshop()
	_select_plot(plot)
	_refresh("Selected %s seeds for your next empty plot." % Career.CROP_NAMES[crop])

func _make_blend() -> void:
	var previous := career.blend_jobs.size()
	var note: String = career.queue_blend_run(blend_draft_name,blend_draft_mix,blend_draft_pack,blend_draft_label,blend_draft_process,blend_run_count,blend_workshop_slot)
	if career.blend_jobs.size() > previous:
		blend_batches_open = blend_design_open
		blend_run_count = 1
		# Keep a successful custom product available for the next production run.
		# Never replace a different design that already uses the same name.
		var existing := _saved_blend_index(blend_draft_name)
		var label: String = career.clean_blend_label(blend_draft_label) if blend_draft_pack == "branded" else "forest"
		if existing < 0:
			var saved: String = career.save_blend_recipe(blend_draft_name,blend_draft_mix,blend_draft_pack,label,blend_draft_process)
			note += " " + saved
		else:
			var recipe: Dictionary = career.blend_recipes[existing]
			if recipe.mix != blend_draft_mix or str(recipe.pack) != blend_draft_pack or str(recipe.label) != label or str(recipe.process) != blend_draft_process:
				note += " Name already saved for another recipe; use Update to replace it."
	blend_notice = note
	career.save_game()
	_refresh(note)
	_fill_blend_workshop()

func _collect_blend(index: int, sell_now: bool) -> void:
	var note: String = career.collect_blend(index,sell_now)
	blend_notice = note
	career.save_game()
	_refresh(note)
	_fill_blend_workshop()

func _add_blend_repeat_status() -> void:
	var order := career.blend_repeat_for(blend_workshop_slot)
	if order.is_empty():
		return
	overlay_body.add_child(_catalog_label("Repeat · %s · %s" % [order.name,career.blend_repeat_status(blend_workshop_slot)]))
	var stop := _button("Stop repeat")
	stop.pressed.connect(func() -> void:
		blend_notice = career.stop_blend_repeat(blend_workshop_slot)
		career.save_game()
		_fill_blend_workshop()
	)
	overlay_body.add_child(stop)

func _open_blend_share(code: String = "") -> void:
	blend_share_open = true
	blend_share_text = code
	blend_share_candidate = career.read_product_blueprint(code) if not code.is_empty() else {}
	_fill_blend_workshop()

func _fill_blend_share() -> void:
	var back := _button("‹ My products")
	back.pressed.connect(func() -> void:
		blend_share_open = false
		blend_share_candidate.clear()
		_fill_blend_workshop()
	)
	overlay_body.add_child(back)
	overlay_body.add_child(_catalog_label("Share or import a product design"))
	overlay_body.add_child(_catalog_label("Codes contain the recipe and packaging. Importing saves a design without spending crops or coins."))
	var input := LineEdit.new()
	input.placeholder_text = "Paste an AFP1 product code"
	input.max_length = Career.PRODUCT_CODE_LIMIT
	input.text = blend_share_text
	overlay_body.add_child(input)
	var actions := HFlowContainer.new()
	overlay_body.add_child(actions)
	var copy := _button("Copy code")
	copy.disabled = blend_share_text.is_empty()
	copy.pressed.connect(func() -> void:
		DisplayServer.clipboard_set(input.text)
		input.grab_focus()
		input.select_all()
		copy.text = "Code selected"
	)
	actions.add_child(copy)
	var review := _button("Review code")
	review.pressed.connect(func() -> void:
		blend_share_text = input.text
		blend_share_candidate = career.read_product_blueprint(blend_share_text)
		_fill_blend_workshop()
	)
	actions.add_child(review)
	var preview := VBoxContainer.new()
	overlay_body.add_child(preview)
	if blend_share_candidate.has("error"):
		preview.add_child(_catalog_label(str(blend_share_candidate.error)))
	elif not blend_share_candidate.is_empty():
		var recipe := blend_share_candidate
		var row := HBoxContainer.new()
		preview.add_child(row)
		row.add_child(_blend_jar(recipe.mix,str(recipe.pack),str(recipe.label),str(recipe.name),str(recipe.process),1.35))
		var details := VBoxContainer.new()
		details.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(details)
		details.add_child(_catalog_label(str(recipe.name)))
		var ingredients: Array[String] = []
		for crop in range(Career.CROP_NAMES.size()):
			if int(recipe.mix[crop]) > 0:
				ingredients.append("%d %s" % [int(recipe.mix[crop]),Career.CROP_NAMES[crop]])
		details.add_child(_catalog_label(", ".join(ingredients)))
		details.add_child(_catalog_label("%s · %s" % [str(recipe.process).capitalize(),"Branded jar" if recipe.pack == "branded" else "Standard jar"]))
		var existing := _saved_blend_index(str(recipe.name))
		var save := _button("Replace saved design" if existing >= 0 else "Save to my products")
		save.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		save.disabled = existing < 0 and career.blend_recipes.size() >= Career.MAX_BLEND_RECIPES
		save.pressed.connect(func() -> void:
			blend_notice = career.save_blend_recipe(str(recipe.name),recipe.mix,str(recipe.pack),str(recipe.label),str(recipe.process))
			career.save_game()
			blend_share_open = false
			blend_share_candidate.clear()
			_fill_blend_workshop()
		)
		preview.add_child(save)
		if save.disabled:
			preview.add_child(_catalog_label("Product library full. Remove a saved design first."))
	input.text_changed.connect(func(value: String) -> void:
		blend_share_text = value
		blend_share_candidate.clear()
		preview.hide()
		copy.disabled = value.strip_edges().is_empty()
	)

func _fill_blend_library() -> void:
	var back := _button("‹ Product editor")
	_compact_button(back)
	back.pressed.connect(func() -> void:
		blend_library_open = false
		blend_notice = ""
		_fill_blend_workshop()
	)
	overlay_body.add_child(back)
	_add_blend_repeat_status()
	if not blend_notice.is_empty():
		overlay_body.add_child(_catalog_label(blend_notice))
	overlay_body.add_child(_catalog_label("My products · %d saved" % career.blend_recipes.size()))
	var import_code := _button("Import product code")
	import_code.pressed.connect(func() -> void: _open_blend_share())
	overlay_body.add_child(import_code)
	if career.blend_recipes.is_empty():
		overlay_body.add_child(_catalog_label("Save a blend in the workshop to reuse it here."))
	for index in range(career.blend_recipes.size()):
		var recipe: Dictionary = career.blend_recipes[index]
		var ingredients: Array[String] = []
		for crop in range(Career.CROP_NAMES.size()):
			if int(recipe.mix[crop]) > 0:
				ingredients.append("%d %s" % [int(recipe.mix[crop]),Career.CROP_NAMES[crop]])
		var packaging := "%s label" % career.blend_label_name(recipe.get("label","forest")) if recipe.get("pack","") == "branded" else "Standard jar"
		var pack: String = "branded" if recipe.get("pack","") == "branded" else "standard"
		var process: String = career.clean_blend_process(recipe.get("process","fresh"))
		var quote: Dictionary = _blend_quote(recipe.mix,pack,process)
		var card := PanelContainer.new()
		card.add_theme_stylebox_override("panel",_style(Color("#dce7c7"),12))
		overlay_body.add_child(card)
		var contents := VBoxContainer.new()
		card.add_child(contents)
		var header := HBoxContainer.new()
		contents.add_child(header)
		header.add_child(_blend_jar(recipe.mix,pack,str(recipe.get("label","forest")),str(recipe.name),process))
		var info := VBoxContainer.new()
		info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		header.add_child(info)
		var title := Label.new()
		title.text = str(recipe.name)
		title.add_theme_font_size_override("font_size",20)
		title.add_theme_color_override("font_color",Color("#203829"))
		info.add_child(title)
		info.add_child(_catalog_label("%s · %s · %s" % [packaging,process.capitalize(),", ".join(ingredients)]))
		if not quote.is_empty():
			info.add_child(_catalog_label("Sale ~%d coins · %ds" % [int(quote.sale.net),int(quote.seconds)]))
		var row := HFlowContainer.new()
		contents.add_child(row)
		var extra := HFlowContainer.new()
		extra.visible = false
		contents.add_child(extra)
		var repeat := _button("Produce · %d coins" % int(quote.get("fee",0)))
		repeat.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		repeat.disabled = quote.is_empty() or not bool(quote.get("available",false)) or career.coins < int(quote.get("fee",0)) or career.workshop_job_count(blend_workshop_slot) >= 3
		repeat.tooltip_text = "Queue this saved recipe using available crops."
		repeat.pressed.connect(func() -> void:
			blend_notice = career.make_blend(str(recipe.name),recipe.mix,pack,str(recipe.get("label","forest")),false,true,process,blend_workshop_slot)
			career.save_game()
			_refresh(blend_notice)
			if blend_notice.begins_with("Production started:"):
				blend_library_open = false
				blend_batches_open = true
			_fill_blend_workshop()
		)
		row.add_child(repeat)
		if not bool(quote.get("available",false)):
			var grow := _button("Plan crops")
			grow.pressed.connect(func() -> void:
				_open_blend_grow_plan(recipe.mix,str(recipe.name))
			)
			row.add_child(grow)
		var use := _button("Edit")
		use.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		use.pressed.connect(func() -> void:
			blend_draft_name = str(recipe.name)
			blend_name_custom = true
			blend_draft_mix = recipe.mix.duplicate()
			blend_draft_pack = "branded" if recipe.get("pack","") == "branded" else "standard"
			blend_draft_process = process
			blend_draft_label = career.clean_blend_label(recipe.get("label","forest"))
			blend_library_open = false
			blend_notice = "Recipe loaded."
			_fill_blend_workshop()
		)
		row.add_child(use)
		var share := _button("Share")
		share.pressed.connect(func() -> void:
			_open_blend_share(career.product_blueprint(recipe))
		)
		row.add_child(share)
		var more := _button("More")
		more.pressed.connect(func() -> void:
			extra.visible = not extra.visible
			more.text = "Less" if extra.visible else "More"
		)
		row.add_child(more)
		var variant := _button("Make variant")
		variant.pressed.connect(_open_product_variant.bind(recipe))
		extra.add_child(variant)
		var repeat_order := _button("Repeat · %d coins/batch" % int(quote.get("fee",0)))
		repeat_order.disabled = not career.blend_repeat_for(blend_workshop_slot).is_empty() or not career.has_building("workshop")
		repeat_order.tooltip_text = "Make this recipe repeatedly using available crops and coins. Batches go to storage."
		repeat_order.pressed.connect(func() -> void:
			blend_notice = career.enable_blend_repeat(index,blend_workshop_slot)
			career.save_game()
			_refresh(blend_notice)
			_fill_blend_workshop()
		)
		extra.add_child(repeat_order)
		var remove := _button("Remove")
		remove.pressed.connect(func() -> void:
			var confirm := ConfirmationDialog.new()
			confirm.title = "Remove recipe?"
			confirm.dialog_text = "Remove %s from saved recipes?" % recipe.name
			confirm.confirmed.connect(func() -> void:
				blend_notice = career.delete_blend_recipe(index)
				career.save_game()
				_fill_blend_workshop()
			)
			confirm.canceled.connect(confirm.queue_free)
			confirm.confirmed.connect(confirm.queue_free)
			hud.add_child(confirm)
			confirm.popup_centered()
		)
		extra.add_child(remove)


## Connect a product recipe to empty plots without spending or replacing plans.
func _open_blend_grow_plan(mix: Array, title: String) -> void:
	blend_grow_plan = {"mix":mix.duplicate(),"name":title}
	_fill_blend_workshop()

func _fill_blend_grow_plan() -> void:
	var mix: Array = blend_grow_plan.mix
	var plan: Dictionary = career.blend_grow_plan(mix)
	var back := _button("‹ Back to product")
	back.pressed.connect(func() -> void:
		blend_grow_plan.clear()
		_fill_blend_workshop()
	)
	overlay_body.add_child(back)
	var heading_label := Label.new()
	heading_label.text = "Grow for %s" % str(blend_grow_plan.name)
	heading_label.add_theme_font_size_override("font_size",22)
	heading_label.add_theme_color_override("font_color",Color("#203829"))
	heading_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	overlay_body.add_child(heading_label)
	overlay_body.add_child(_catalog_label("Existing harvest and growing crops count toward this plan. Seed choices are free to set; planting costs coins."))
	if plan.is_empty():
		return
	for assignment in plan.assignments:
		overlay_body.add_child(_catalog_label("Plot %d · %s · ~%d crates · %d seed coins" % [
			int(assignment.plot)+1,Career.CROP_NAMES[int(assignment.crop)],assignment.yield,assignment.cost]))
	for crop in range(Career.CROP_NAMES.size()):
		var missing := int(plan.missing[crop])
		if missing > 0:
			var reason := "Unlock at level %d" % int(career.crop_rule(crop).level) if career.level() < int(career.crop_rule(crop).level) else "Need more free land"
			overlay_body.add_child(_catalog_label("%s · %d crates still missing · %s" % [Career.CROP_NAMES[crop],missing,reason]))
	if plan.assignments.is_empty():
		overlay_body.add_child(_catalog_label("No new plots can be planned right now. Harvest growing crops or open more land."))
		return
	var apply := _button("Set seeds on %d plots · %d coins when planted" % [plan.assignments.size(),plan.cost])
	apply.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	apply.pressed.connect(func() -> void:
		var updated: Dictionary = career.apply_blend_grow_plan(mix)
		if updated.is_empty() or updated.assignments.is_empty():
			_fill_blend_workshop()
			return
		var first := int(updated.assignments[0].plot)
		career.save_game()
		blend_grow_plan.clear()
		_close_workshop()
		_select_plot(first)
		_begin_plot_group()
		plot_group.clear()
		for assignment in updated.assignments:
			plot_group.append(int(assignment.plot))
		_refresh("Product plots selected. Review the seed cost before planting.")
	)
	overlay_body.add_child(apply)


func _blend_draft_units() -> int:
	var units := 0
	for amount in blend_draft_mix:
		units += int(amount)
	return units

func _open_market_for_blend() -> void:
	var keep := blend_draft_mix.duplicate()
	var from_studio := blend_from_studio
	_close_workshop()
	_open_market(keep)
	market_from_studio = from_studio

func _return_to_blend() -> void:
	var draft_name := blend_draft_name
	var draft_mix := blend_draft_mix.duplicate()
	var draft_pack := blend_draft_pack
	var draft_process := blend_draft_process
	var draft_label := blend_draft_label
	var from_studio := market_from_studio
	_close_workshop()
	_open_blend_workshop(from_studio)
	blend_draft_name = draft_name
	blend_name_custom = true
	blend_draft_mix = draft_mix
	blend_draft_pack = draft_pack
	blend_draft_process = draft_process
	blend_draft_label = draft_label
	_fill_blend_workshop()

func _sell_surplus_from_market() -> void:
	var note: String = career.sell_blend_surplus(market_keep_mix)
	career.save_game()
	_refresh(note)
	_fill_market()

func _sell_from_market(crop: int = -1) -> void:
	var note: String = career.sell(crop)
	career.save_game()
	if career.crates == 0 and not market_from_blend and market_upgrade_slot < 0:
		_close_workshop()
		_focus_next_task(true)
		_refresh(note)
	else:
		_refresh(note)
		_fill_market()
		var first := _find_page_button(overlay_body,"")
		if first != null:
			first.grab_focus()

func _open_crop_orders() -> void:
	if not _open_panel("Crop delivery orders"):
		return
	if career.level() < 2:
		overlay_body.add_child(_catalog_label("Reach farm level 2 to accept crop orders. Sell harvests to level up."))
		return
	if not career.crop_delivery.is_empty():
		var order: Dictionary = career.crop_delivery
		var crop := int(order.crop)
		var quote: Dictionary = career.settle_sale(int(order.gross),int(order.units))
		overlay_body.add_child(_catalog_label("%s · %d/%d crates · due day %d" % [Career.CROP_NAMES[crop],career.delivery_stock(),int(order.units),int(order.due)]))
		overlay_body.add_child(_catalog_label("Locked price: %d gross · %d tax · %d debt · %d coins to receive." % [int(quote.gross),int(quote.tax),int(quote.repayment),int(quote.net)]))
		var deliver := _button("Deliver order · %d coins" % int(quote.net))
		deliver.disabled = not career.delivery_ready()
		deliver.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		deliver.pressed.connect(func() -> void:
			_close_workshop()
			_complete_crop_delivery()
		)
		overlay_body.add_child(deliver)
		var seeds := _button("Choose %s seeds" % Career.CROP_NAMES[crop])
		seeds.pressed.connect(func() -> void:
			career.select_crop(crop)
			career.save_game()
			_close_workshop()
			_focus_next_task()
			_refresh("Selected %s seeds." % Career.CROP_NAMES[crop])
		)
		overlay_body.add_child(seeds)
		var cancel := _button("Cancel order")
		cancel.pressed.connect(func() -> void:
			var note: String = career.cancel_crop_delivery()
			career.save_game()
			_close_workshop()
			_refresh(note)
		)
		overlay_body.add_child(cancel)
		return
	if career.day < career.delivery_next_day:
		overlay_body.add_child(_catalog_label("New offers open on day %d." % career.delivery_next_day))
		return
	overlay_body.add_child(_catalog_label("Choose one order. Its price locks today; deliver within four farm days. Silo bonuses apply only to market sales."))
	for crop in range(Career.CROP_NAMES.size()):
		var offer: Dictionary = career.delivery_offer(crop)
		var quote: Dictionary = career.settle_sale(int(offer.gross),int(offer.units))
		var card := VBoxContainer.new()
		overlay_body.add_child(card)
		card.add_child(_catalog_label("%s · %d crates · +%d%% buyer premium · %d coins after tax and debt" % [Career.CROP_NAMES[crop],int(offer.units),int(offer.premium)-100,int(quote.net)]))
		var accept := _button("Accept %s order" % Career.CROP_NAMES[crop])
		accept.disabled = career.level() < int(career.crop_rule(crop).level)
		if accept.disabled:
			accept.text = "Unlock at level %d" % int(career.crop_rule(crop).level)
		accept.pressed.connect(func() -> void:
			var note: String = career.accept_crop_delivery(crop)
			career.select_crop(crop)
			career.save_game()
			_close_workshop()
			_focus_next_task()
			_refresh(note)
		)
		card.add_child(accept)

func _complete_crop_delivery() -> void:
	var previous_level: int = career.level()
	var note: String = career.deliver_crops()
	if career.level() > previous_level:
		note += " Farm level %d reached." % career.level()
	career.save_game()
	_focus_next_task(true)
	_refresh(note)

func _hud_more_action() -> void:
	if rover_target_id > 0:
		_end_rover_target()
	elif upgrade_preview_slot >= 0:
		_clear_upgrade_preview()
		_update_hud()
	elif plot_group_mode:
		_end_plot_group()
	elif selected_yard_slot >= 0 or selected_building_slot >= 0:
		_reset_yard_selection()
	elif manual_plot_selection and career.level() >= 2 and not layout_editing:
		manual_plot_selection = false
		plot_quick_requested = false
		_update_hud()
	else:
		_open_more()

func _open_controls() -> void:
	if not _open_panel("Farm controls"):
		return
	for line in [
		"Touch · Tap a plot to work it. Drag from the selected plot to mark several, or hold another plot first. Hold a building to move it. Drag empty ground to pan. Pinch to zoom. Mouse · Drag a building to move it.",
		"Keyboard · E works the plot, Q selects the next plot, B opens Build, R opens Studio, M opens More. Arrow keys select a plot.",
		"Controller · A works the plot, X opens Build, Y opens Studio, B opens More. Shoulders cycle plots. The D-pad selects a direction and the left stick pans.",
		"Placement · Tap or drag to move. Arrows / D-pad move one grid step. E / A places, Esc / B cancels, R / X rotates, Q / Y finds the next spot. Ctrl+Z / left shoulder undoes a move."
	]:
		overlay_body.add_child(_catalog_label(line))

func _apply_layout() -> void:
	if not is_instance_valid(camera) or not is_instance_valid(bottom_panel):
		return
	var window := get_window()
	var dimensions := Vector2(window.size)
	var ratio := dimensions.x / maxf(1.0,dimensions.y)
	var is_portrait := ratio < 1.05
	portrait = is_portrait
	# The main action is created before the first layout pass. Give it a
	# comfortable touch target in portrait and restore its size on desktop.
	action.custom_minimum_size.y = 64 if portrait else 0
	more_button.custom_minimum_size.y = 56 if portrait else 0
	_layout_level_notice()
	if is_instance_valid(project_notice):
		project_notice.anchor_left = 0.0 if portrait else 0.5
		project_notice.anchor_right = 1.0 if portrait else 0.5
		project_notice.offset_left = 14 if portrait else -220
		project_notice.offset_right = -14 if portrait else 220
	office_button.text = "Office" if portrait else "Farm office"
	# Use larger logical touch targets and text on narrow screens.
	var scale_size := Vector2i(460,800) if portrait else Vector2i(1024,640)
	if window.content_scale_size != scale_size:
		window.content_scale_size = scale_size
	# Leave the farm visible beside the HUD on larger screens.
	top_panel.anchor_right = 1.0 if portrait else 0.0
	top_panel.offset_right = -14 if portrait else 560
	level_progress.anchor_right = 1.0 if portrait else 0.0
	level_progress.offset_right = -20 if portrait else 546
	bottom_panel.anchor_right = 1.0 if portrait else 0.0
	bottom_panel.offset_right = -14 if portrait else 540
	# Frame the playable plots more tightly on phones. The yard and outer
	# fields remain reachable by panning or opening the farm map.
	farm_camera_size = maxf(19.5,12.2/maxf(0.35,ratio)) if portrait else 15.5 * maxf(1.0,1.6 / maxf(0.35,ratio))
	if overview_active:
		overview_focus = _overview_center()
		farm_focus = overview_focus
		overview_zoom_value = _overview_zoom()
		farm_zoom = overview_zoom_value
	if not driving and not farm_working and not camera_returning:
		_apply_farm_camera()
	var target_parent: Node = action_column if portrait else button_row
	if action.get_parent() != target_parent:
		action.reparent(target_parent)
		if portrait:
			action_column.move_child(action,action_column.get_child_count()-2)
		else:
			button_row.move_child(action,0)
	var more_parent: Node = instruction.get_parent() if portrait else button_row
	if more_button.get_parent() != more_parent:
		more_button.reparent(more_parent)
	if is_instance_valid(build_ui):
		build_ui.offset_top = -145 if portrait else -105
		_sync_placement_controls()
	if is_instance_valid(placement_drawer):
		_fit_placement_drawer()
	if is_instance_valid(overlay):
		overlay.anchor_left = 0.025 if portrait else (0.06 if panel_is_workshop else 0.18)
		overlay.anchor_right = 0.975 if portrait else (0.94 if panel_is_workshop else 0.82)
		if is_instance_valid(plan_world_preview):
			_layout_plan_world_preview()
	if is_instance_valid(workshop_columns) and panel_is_workshop:
		workshop_columns.columns = 1 if portrait else 2
	_update_hud()

func _hint_offer() -> Array:
	if selected_building_slot >= 0:
		var index := career.slot_building(selected_building_slot)
		if index >= 0:
			var building: Dictionary = career.buildings[index]
			var kind := str(building.kind)
			var text := "Open construction to see its progress." if int(building.get("days_left",0)) > 0 else career.building_effect(kind,int(building.level)) + " Use the main action on this building."
			return ["building_%d_%d" % [selected_building_slot,int(building.level)],text]
	if selected_yard_slot >= 0:
		return ["yard_%d" % selected_yard_slot,"Choose a building, preview its fittings and position, then confirm placement."]
	if career.can_level_up():
		return ["level_%d" % career.level(),"Your sales qualify for the next farm level. Use Level up to unlock new options."]
	if _must_sell_crops():
		return ["sell","Sell the stored crates using the main action. The office shows the regional tax."]
	var state: String = career.plots[selected]
	match state:
		"empty":
			if career.sales > 0 and career.assembly.is_empty() and career.coins >= 24:
				return ["workshop","Start with a center frame. Add one wheel above and one below it, then place a camera on the frame."]
			return ["plot_%d_empty" % selected,"Choose seeds to grow another ingredient. Stored crops remain available for the workshop." if career.crates > 0 else "Plant seeds, then water the plot. Advance the day to make the crop ready."]
		"planted":
			if career.building_level("irrigation") >= 2:
				return ["auto_water","Advance the day to water planted crops and grow them automatically."]
			return ["plot_%d_planted" % selected,"Water this plot, then advance the day. Harvest when the crop is ripe."]
		"watered":
			return ["plot_%d_watered" % selected,"Advance the day to grow watered crops. The farm pays daily upkeep."]
		"ripe":
			return ["plot_%d_ripe" % selected,"Harvest the ripe crop. Use Market to sell it or keep it for a product."]
		"locked":
			return ["plot_%d_locked" % selected,"Open plots in order. Sell harvests to raise your level and save the expansion cost."]
	return ["general","Select a plot and follow the main action. Open the workshop to build a rover."]

func _request_hint() -> void:
	if not pending_hint.is_empty() or driving or is_instance_valid(overlay):
		return
	var offer := _hint_offer()
	var destination := _hint_destination(offer)
	if offer[0] in career.hint_keys:
		_show_hint(str(offer[1]),destination)
		return
	if not OS.has_feature("web"):
		career.hint_keys.append(offer[0])
		career.save_game()
		_show_hint(str(offer[1]),destination)
		return
	var embedded: Variant = JavaScriptBridge.eval("window.parent !== window",true)
	if not embedded:
		message.text = "Open the 3D farm inside AgriFarma to request an ad."
		return
	if not _open_panel("Unlock one hint"):
		return
	overlay_body.add_child(_catalog_label("Watch one rewarded ad to reveal this solution for the selected task. You can keep playing without it."))
	var watch := _button("Watch 1 ad · unlock 1 hint")
	watch.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	watch.pressed.connect(func() -> void:
		_close_workshop()
		_begin_hint_request(offer,destination)
	)
	overlay_body.add_child(watch)
	watch.grab_focus()
	var cancel := _button("Not now")
	cancel.pressed.connect(_close_workshop)
	overlay_body.add_child(cancel)

func _hint_destination(offer: Array) -> Dictionary:
	var key := str(offer[0])
	if key.begins_with("building_"):
		return {"kind":"building","index":selected_building_slot}
	if key.begins_with("yard_"):
		return {"kind":"yard","index":selected_yard_slot}
	if key == "sell":
		return {"kind":"market"}
	if key == "workshop":
		return {"kind":"studio"}
	if key.begins_with("level_"):
		return {"kind":"goals"}
	return {"kind":"plot","index":selected}

func _begin_hint_request(offer: Array, destination: Dictionary) -> void:
	if not pending_hint.is_empty() or is_instance_valid(overlay):
		return
	pending_hint = str(offer[0])
	pending_hint_text = str(offer[1])
	pending_hint_destination = destination
	hint_id += 1
	hint_wait = 0.0
	hint_poll = 0.0
	_update_hud("Requesting one rewarded ad for this hint…")
	JavaScriptBridge.eval("window.__agriHintResult = 0; parent.postMessage({type:'agrifarma-3d-hint-request',id:%d}, location.origin);" % hint_id,true)

func _show_hint(text: String, destination: Dictionary) -> void:
	if not _open_panel("Farm hint"):
		return
	var hint := Label.new()
	hint.text = text
	hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hint.add_theme_font_size_override("font_size",22)
	hint.add_theme_color_override("font_color",Color("#203829"))
	overlay_body.add_child(hint)
	var go := _button("Show task")
	go.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	go.pressed.connect(func() -> void:
		_close_workshop()
		match str(destination.get("kind","")):
			"market": _open_market()
			"studio": _open_workshop(false)
			"goals": _open_goals()
			"building":
				var slot := int(destination.index)
				if career.slot_building(slot) >= 0:
					_select_building(slot,true)
			"yard":
				var slot := int(destination.index)
				if slot >= 0 and slot < career.open_build_slots() and career.slot_building(slot) < 0:
					_select_yard_slot(slot,true)
			"plot":
				var index := int(destination.index)
				if index >= 0 and index < career.plots.size():
					_select_plot(index)
		_refresh()
	)
	overlay_body.add_child(go)

func _project_clock(slot: int) -> String:
	var index := career.slot_building(slot)
	if index >= 0 and bool(career.buildings[index].get("queued",false)):
		return "Queued"
	var seconds: int = career.project_seconds(slot)
	return "%d:%02d" % [floori(float(seconds)/60.0),seconds%60]

func _project_phase(building: Dictionary) -> String:
	if bool(building.get("queued",false)):
		return "Waiting for builder"
	var names := ["Setup","Fitting","Finishing"] if int(building.get("level",0)) > 0 else ["Foundation","Frame","Finishing"]
	return names[career.project_stage(building)]

func _project_tag_text(slot: int) -> String:
	var index := career.slot_building(slot)
	if index < 0:
		return ""
	if bool(career.buildings[index].get("queued",false)):
		return "Waiting for builder"
	return "%s · %s" % [_project_phase(career.buildings[index]),_project_clock(slot)]

## Show construction progress on the selected building's farm card.
func _update_selected_project_progress() -> void:
	if selected_building_slot < 0 or not is_instance_valid(harvest_progress):
		return
	var index := career.slot_building(selected_building_slot)
	if index < 0 or int(career.buildings[index].get("days_left",0)) <= 0:
		return
	var progress := career.project_progress(career.buildings[index])
	harvest_progress.show()
	for i in range(harvest_progress.get_child_count()):
		(harvest_progress.get_child(i) as ColorRect).color = Color("#bd9340") if progress*5.0 >= float(i+1) else Color("#d2d8ba")
	message.text = _project_tag_text(selected_building_slot)
	if is_instance_valid(building_manage_button):
		if bool(career.buildings[index].get("queued",false)):
			building_manage_button.hide()
			return
		var cost := career.project_rush_cost(selected_building_slot)
		building_manage_button.text = "Finish · %d" % cost
		building_manage_button.disabled = career.coins < cost or driving or farm_working or not pending_hint.is_empty()

func _confirm_selected_project_finish() -> void:
	var slot := selected_building_slot
	var index := career.slot_building(slot)
	if index < 0 or int(career.buildings[index].get("days_left",0)) <= 0:
		return
	if bool(career.buildings[index].get("queued",false)):
		_open_project_detail(slot)
		return
	var cost := career.project_rush_cost(slot)
	if career.coins < cost:
		return
	var confirm := ConfirmationDialog.new()
	confirm.title = "Finish construction?"
	confirm.dialog_text = "Finish %s now for up to %d coins?" % [Career.BUILDINGS[str(career.buildings[index].kind)].name,cost]
	confirm.confirmed.connect(func() -> void:
		var note: String = career.rush_project(slot,cost)
		if note.ends_with(" is ready."):
			var finished: Array[int] = [slot]
			_queue_project_notice(finished,true)
		career.save_game()
		_refresh(note)
		confirm.queue_free()
	)
	confirm.canceled.connect(confirm.queue_free)
	hud.add_child(confirm)
	confirm.popup_centered()

## Keep a construction tap focused on this project and its next benefit.
func _open_project_detail(slot: int) -> void:
	if career.slot_building(slot) < 0 or not _open_panel("Construction"):
		return
	project_detail_slot = slot
	project_cancel_confirm = false
	_fill_project_detail()

func _fill_project_detail() -> void:
	if not is_instance_valid(overlay_body) or project_detail_slot < 0:
		return
	_clear(overlay_body)
	project_detail_rush = null
	var index := career.slot_building(project_detail_slot)
	if index < 0:
		overlay_body.add_child(_catalog_label("This project is no longer available."))
		return
	var building: Dictionary = career.buildings[index]
	var kind := str(building.kind)
	var pending := int(building.get("days_left",0)) > 0
	var target := int(building.get("pending_level",0)) if pending else int(building.level)
	overlay_body.add_child(_catalog_label("%s · Level %d" % [Career.BUILDINGS[kind].name,target]))
	overlay_body.add_child(_catalog_label(career.building_effect(kind,target)))
	if not pending:
		overlay_body.add_child(_catalog_label("Construction complete."))
		var view := _button("Make products" if kind == "workshop" else "View building")
		view.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		var slot := project_detail_slot
		view.pressed.connect(func() -> void:
			_close_workshop()
			if kind == "workshop":
				_open_blend_workshop()
			else:
				_select_building(slot,true)
		)
		overlay_body.add_child(view)
		return
	project_detail_label = _catalog_label("")
	overlay_body.add_child(project_detail_label)
	project_detail_bar = ProgressBar.new()
	project_detail_bar.show_percentage = true
	project_detail_bar.custom_minimum_size.y = 22
	project_detail_bar.add_theme_color_override("font_color",Color("#263d31"))
	project_detail_bar.add_theme_stylebox_override("background",_style(Color("#d2d8ba"),8))
	project_detail_bar.add_theme_stylebox_override("fill",_style(Color("#edc45e"),8))
	overlay_body.add_child(project_detail_bar)
	var wait := _button("Back to farm")
	wait.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	wait.pressed.connect(_close_workshop)
	overlay_body.add_child(wait)
	var locate := _button("Find on farm")
	locate.pressed.connect(func() -> void:
		var slot := project_detail_slot
		_close_workshop()
		_select_building(slot,true)
	)
	overlay_body.add_child(locate)
	var other_slot := -1
	var distance := Career.BUILD_SLOTS + 1
	for item in career.buildings:
		if int(item.slot) != project_detail_slot and int(item.get("days_left",0)) > 0:
			var step := posmod(int(item.slot)-project_detail_slot,Career.BUILD_SLOTS)
			if step < distance:
				distance = step
				other_slot = int(item.slot)
	if other_slot >= 0:
		var next := _button("Other project")
		next.pressed.connect(func() -> void:
			_close_workshop()
			_open_project_detail(other_slot)
		)
		overlay_body.add_child(next)
	project_detail_rush = _button("Finish now")
	project_detail_rush.pressed.connect(func() -> void:
		if not is_instance_valid(project_detail_rush):
			return
		var note: String = career.rush_project(project_detail_slot,int(project_detail_rush.get_meta("cost")))
		career.save_game()
		_refresh(note)
		_fill_project_detail()
	)
	overlay_body.add_child(project_detail_rush)
	var cancel := _button("Confirm cancel and refund" if project_cancel_confirm else "Cancel project")
	cancel.pressed.connect(func() -> void:
		if not project_cancel_confirm:
			project_cancel_confirm = true
			_fill_project_detail()
			return
		var note: String = career.cancel_project(project_detail_slot)
		career.save_game()
		_close_workshop()
		_refresh(note)
	)
	overlay_body.add_child(cancel)
	if project_cancel_confirm:
		var keep := _button("Keep project")
		keep.pressed.connect(func() -> void:
			project_cancel_confirm = false
			_fill_project_detail()
		)
		overlay_body.add_child(keep)
	_update_project_detail()

func _update_project_detail() -> void:
	if project_detail_slot < 0 or not is_instance_valid(overlay):
		return
	var index := career.slot_building(project_detail_slot)
	if index < 0:
		return
	var building: Dictionary = career.buildings[index]
	if int(building.get("days_left",0)) == 0:
		if is_instance_valid(project_detail_rush):
			_fill_project_detail()
		return
	if is_instance_valid(project_detail_label) and is_instance_valid(project_detail_bar):
		project_detail_label.text = _project_tag_text(project_detail_slot)
		project_detail_bar.value = career.project_progress(building)*100.0
	if is_instance_valid(project_detail_rush):
		_update_rush_button(project_detail_rush,project_detail_slot)

## Two shared quads per project keep progress readable above the scaffold.
func _add_project_bar(slot: int, at: Vector3) -> void:
	if project_bar_track == null:
		project_bar_track = QuadMesh.new()
		project_bar_track.size = Vector2(0.88,0.10)
		project_bar_fill = QuadMesh.new()
		project_bar_fill.size = Vector2(0.80,0.055)
		project_bar_track_mat = Models.material(Color("#34432d"),1.0)
		project_bar_fill_mat = Models.material(Color("#edc45e"),1.0)
		for mat in [project_bar_track_mat,project_bar_fill_mat]:
			mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			mat.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
			mat.billboard_keep_scale = true
			mat.no_depth_test = true
		project_bar_fill_mat.render_priority = 1
	var root := Node3D.new()
	building_root.add_child(root)
	var up := camera.global_transform.basis.y if is_instance_valid(camera) else Vector3.UP
	root.position = at-up*0.15
	var track := MeshInstance3D.new()
	track.mesh = project_bar_track
	track.material_override = project_bar_track_mat
	track.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(track)
	var fill := MeshInstance3D.new()
	fill.mesh = project_bar_fill
	fill.material_override = project_bar_fill_mat
	fill.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(fill)
	project_bars[slot] = fill
	_update_project_bar(slot)

func _update_project_bar(slot: int) -> void:
	var fill: MeshInstance3D = project_bars.get(slot)
	var index := career.slot_building(slot)
	if not is_instance_valid(fill) or index < 0:
		return
	var progress: float = career.project_progress(career.buildings[index])
	var right := camera.global_transform.basis.x if is_instance_valid(camera) else Vector3.RIGHT
	var front := camera.global_transform.basis.z if is_instance_valid(camera) else Vector3.FORWARD
	fill.scale.x = maxf(0.001,progress)
	fill.position = right*(-0.4+0.4*progress)+front*0.01
	fill.visible = progress > 0.0

func _construction_stages() -> String:
	var now := Time.get_unix_time_from_system()
	var key := ""
	for building in career.buildings:
		if int(building.get("days_left",0)) > 0:
			key += "%d:%d;" % [int(building.slot),career.project_stage(building,now)]
	return key

## Move each plant around its own root. Limit batched uploads on touch devices.
func _update_crop_motion(delta: float) -> void:
	crop_motion_clock = fmod(crop_motion_clock + delta, 3600.0)
	crop_motion_tick += delta
	if crop_motion_tick < 1.0 / (10.0 if compact_rendering else 15.0) or crop_motion_profiles.size() != 3:
		return
	var h := minf(crop_motion_tick,0.25)
	crop_motion_tick = 0.0
	var strength := 1.0 if displayed_weather == Career.RAIN else (0.25 if displayed_weather == Career.HOT else 0.5)
	var axis := Vector3(0.25,0.0,-1.0).normalized()
	for entry in crop_motion_entries:
		var profile: Dictionary = crop_motion_profiles[int(entry.crop)]
		var at: Vector3 = entry.position
		var gust := 0.58 + 0.42 * sin(crop_motion_clock * float(profile.frequency_centi) / 100.0 + at.x * 1.3 + at.z * 1.9)
		var target := strength * float(profile.amplitude_mrad) / 1000.0 * gust
		var rate := float(profile.rate_centi) / 100.0
		var offset := float(entry.angle) - target
		var impulse := float(entry.velocity) + rate * offset
		var decay := exp(-rate * h)
		var angle := target + (offset + impulse * h) * decay
		entry.angle = angle
		entry.velocity = (float(entry.velocity) - rate * impulse * h) * decay
		var tilt := Basis(axis,angle)
		var growth_scale := 1.0
		var days := maxi(1,int(entry.growth_days))
		var progress := clampf((days-int(entry.growth_left)+(career.day_elapsed/Career.LIVE_DAY_SECONDS if career.live_days else 0.0))/days,0.0,1.0)
		var maturing := bool(entry.watered) and progress >= 0.5
		var mesh: MultiMesh = entry.mesh
		if maturing != bool(entry.maturing):
			entry.maturing = maturing
			mesh.mesh = crop_maturing_meshes[int(entry.crop)] if maturing else crop_small_meshes[int(entry.crop)]
		if career.live_days and bool(entry.watered):
			growth_scale += 0.47*progress
		var rest: Array = entry.rest
		for i in range(rest.size()):
			var base: Transform3D = rest[i]
			mesh.set_instance_transform(i,Transform3D((tilt * base.basis).scaled(Vector3.ONE*growth_scale),base.origin))

## Size the action bar to its visible controls, leaving more of the farm visible.
func _fit_farm_hud() -> void:
	if not is_instance_valid(bottom_panel) or not is_instance_valid(action_column) or not is_instance_valid(button_row) or not bottom_panel.visible:
		return
	_update_hud_details()
	var row_needed := false
	for child in button_row.get_children():
		if child is Control and child.visible:
			row_needed = true
			break
	button_row.visible = row_needed
	var height := ceilf(action_column.get_combined_minimum_size().y) + 22.0
	var top := -12.0-height
	if not is_equal_approx(bottom_panel.offset_top,top):
		bottom_panel.offset_top = top

## Keep the map visible. Details expand on demand and briefly after an action.
func _update_hud_details() -> void:
	if not is_instance_valid(message) or not is_instance_valid(hud_details_button):
		return
	var contextual := selected_yard_slot >= 0 or selected_building_slot >= 0 or layout_editing or plot_group_mode or driving or farm_working or farm_home_action == "tend" or not pending_hint.is_empty()
	var notice := Time.get_ticks_msec() < hud_notice_until
	var beginner := career.level() == 1 and not career.lesson_hidden and career.lesson_step < LESSON_TITLES.size()
	if is_instance_valid(reset_view_button):
		reset_view_button.visible = overview_active or (not contextual and build_kind.is_empty() and not farm_working and not driving)
		reset_view_button.text = "Close" if overview_active else "Map"
		reset_view_button.tooltip_text = "Return to the previous view" if overview_active else "Show the whole farm"
	message.visible = overview_active or hud_details_open or contextual or notice or (beginner and _lesson_matches_plot(career.plots[selected]))
	hud_details_button.visible = not portrait and not overview_active and not contextual and not beginner
	hud_details_button.text = "Less" if hud_details_open else "Info"

## Keep the primary action in the card for touch, mouse and controller users.
func _sync_world_action_layout() -> void:
	if not is_instance_valid(action) or not is_instance_valid(more_button) or not is_instance_valid(instruction):
		return
	# Keep the menu beside the title on phones, leaving the full action row
	# for the current task. A separate full-width menu wastes map space.
	var parent: Node = instruction.get_parent() if portrait else button_row
	var changed := not action.visible
	action.show()
	if more_button.get_parent() != parent:
		more_button.reparent(parent)
		changed = true
	var manage_parent: Node = instruction.get_parent() if portrait and (selected_building_slot >= 0 or selected_yard_slot >= 0) else button_row
	if is_instance_valid(building_manage_button) and building_manage_button.get_parent() != manage_parent:
		building_manage_button.reparent(manage_parent)
		changed = true
	# On phones, copying a selected structure belongs beside its name.
	# The placement preview shows the full cost before any coins are spent.
	if is_instance_valid(building_copy_quick):
		var copy_parent: Node = instruction.get_parent() if portrait and selected_building_slot >= 0 else button_row
		if building_copy_quick.get_parent() != copy_parent:
			building_copy_quick.reparent(copy_parent)
			changed = true
	if is_instance_valid(next_plot_button):
		var select_parent: Node = instruction.get_parent() if portrait and plot_group_mode else button_row
		if next_plot_button.get_parent() != select_parent:
			next_plot_button.reparent(select_parent)
			changed = true
	# Keep upgrades reachable from the selected building, including on phones.
	# Move the button into the tools tray only while that tray is open.
	if is_instance_valid(building_tools_row) and is_instance_valid(building_upgrade_button):
		var in_tools := selected_building_slot >= 0
		var upgrade_parent: Node = building_tools_row if in_tools else button_row
		if building_upgrade_button.get_parent() != upgrade_parent:
			building_upgrade_button.reparent(upgrade_parent)
			if upgrade_parent == building_tools_row:
				building_tools_row.move_child(building_upgrade_button,0)
			changed = true
		var repeat_parent: Node = building_tools_row if in_tools and workshop_create_quick.text in ["Auto repeat","Repeat on"] else button_row
		if workshop_create_quick.get_parent() != repeat_parent:
			workshop_create_quick.reparent(repeat_parent)
			if repeat_parent == building_tools_row:
				building_tools_row.move_child(workshop_create_quick,0)
			changed = true
	if changed:
		_fit_farm_hud()

func _farm_world_safe_rect(viewport_size: Vector2) -> Rect2:
	var bottom := bottom_panel.get_global_rect().position.y if is_instance_valid(bottom_panel) and bottom_panel.visible else viewport_size.y
	return Rect2(24,100,maxf(1,viewport_size.x-48),maxf(1,bottom-112))

## Keep world actions fully inside the playable area, including their button height.
func _position_world_action(button: Button, screen: Vector2, viewport_size: Vector2, safe: Rect2) -> bool:
	var y := screen.y-button.size.y-12
	# Fall back to the action bar when the marker would cover the HUD or the map.
	if y < safe.position.y or y+button.size.y > safe.end.y or viewport_size.x < button.size.x + 16.0:
		button.hide()
		return false
	button.position = Vector2(clampf(screen.x-button.size.x*0.5,8,maxf(8,viewport_size.x-button.size.x-8)),y)
	button.show()
	return true

## Show the farm clock independently of the selected plot.
func _update_day_progress() -> void:
	if not is_instance_valid(day_progress):
		return
	var active := career.live_day_active()
	day_progress.visible = active
	if active:
		day_progress_fill.anchor_right = clampf(career.day_elapsed / Career.LIVE_DAY_SECONDS,0.0,1.0)
	if is_instance_valid(forecast_button):
		var weather: int = career.weather_for_day(career.day)
		var detail := " · %ds to next day" % career.live_day_seconds_left() if active else ""
		forecast_button.tooltip_text = "%s%s · open forecast" % [["Clear","Rain","Hot"][weather],detail]

func _update_live_day_caption() -> void:
	if not career.live_day_active() or not is_instance_valid(instruction) or is_instance_valid(overlay) or not build_kind.is_empty() or selected_yard_slot >= 0 or selected_building_slot >= 0 or driving or farm_working or layout_editing or plot_group_mode or overview_active:
		return
	if selected < 0 or selected >= career.plots.size():
		return
	var state: String = career.plots[selected]
	if state == "watered":
		instruction.text = "Plot %d · Growing · %ds" % [selected+1,career.live_day_seconds_left()]
	elif state == "planted" and (career.next_weather() == Career.RAIN or career.building_level("irrigation") >= 2):
		instruction.text = "Plot %d · Water in %ds" % [selected+1,career.live_day_seconds_left()]

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_APPLICATION_PAUSED:
		live_focused = false
		if field_command_pointer != -3:
			_clear_field_command()
		if task_swipe_pointer != -3:
			_end_task_swipe(false)
		if is_node_ready() and career.day_elapsed > 0:
			career.save_game()
	elif what == NOTIFICATION_APPLICATION_FOCUS_IN or what == NOTIFICATION_APPLICATION_RESUMED:
		live_focused = true

func _process(delta: float) -> void:
	# Pause the farm clock during editing and while the app is in the background.
	if live_focused and task_swipe_pointer == -3 and not is_instance_valid(overlay) and not is_instance_valid(build_tray) and build_kind.is_empty() and not driving and not farm_working and not layout_editing and not path_active and not decor_active and not plot_group_mode and pending_hint.is_empty():
		var previous: Array = career.plots.duplicate() if career.day_elapsed+minf(delta,0.25) >= Career.LIVE_DAY_SECONDS else []
		var coins_before: int = career.coins
		var crates_before: int = career.crates
		var note: String = career.tick_live_day(delta)
		if not note.is_empty():
			career.save_game()
			_focus_next_task()
			_refresh(note)
			_show_changes(previous,coins_before,crates_before)
		elif career.live_day_active():
			live_clock_save += delta
			if live_clock_save >= 10.0:
				live_clock_save = 0.0
				career.save_game()
	_update_placement_mount_markers()
	_update_plot_hold()
	# A short hold distinguishes moving a building from panning on touch.
	if building_touch >= 0 and not touch_moved and not touch_move_armed and build_kind.is_empty() and not is_instance_valid(overlay):
		if Time.get_ticks_msec()-touch_build_pressed_at >= 450:
			touch_move_armed = true
			_select_building(touch_build_slot)
			message.text = "Drag to move this building · release to preview."
	hud_fit_tick += delta
	if hud_fit_tick >= 0.2:
		hud_fit_tick = 0.0
		_fit_farm_hud()
		if is_instance_valid(placement_drawer) and is_instance_valid(build_ui):
			var bottom := _placement_drawer_bottom()
			if not is_equal_approx(placement_drawer.offset_bottom,bottom):
				placement_drawer.offset_bottom = bottom
	_update_plot_quick_button()
	_sync_world_action_layout()
	for rotor in production_rotors:
		if is_instance_valid(rotor):
			rotor.rotation.y = fmod(rotor.rotation.y + delta*2.4,TAU)
	# Show working mechanisms on active buildings and demonstrate them in the
	# design preview. Idle buildings keep their fittings still.
	for fitting in fitting_rotors:
		var rotor: Variant = fitting.node
		var slot := int(fitting.slot)
		if is_instance_valid(rotor) and rotor.is_visible_in_tree() and (slot == selected_building_slot or running_fitting_slots.has(slot)):
			rotor.rotation.y = fmod(rotor.rotation.y + delta*3.0,TAU)
	for rotor in placement_fitting_rotors:
		if is_instance_valid(rotor) and rotor.is_visible_in_tree():
			rotor.rotation.y = fmod(rotor.rotation.y + delta*2.0,TAU)
	for rotor in tray_fitting_rotors:
		if is_instance_valid(rotor) and rotor.is_visible_in_tree():
			rotor.rotation.y = fmod(rotor.rotation.y + delta*2.0,TAU)
	if not construction_cranes.is_empty():
		var clock := float(Time.get_ticks_msec())*0.001
		for slot in construction_cranes:
			var boom: Node3D = construction_cranes[slot]
			if is_instance_valid(boom):
				boom.rotation.y = sin(clock*0.9+float(slot))*0.14
	if not construction_arms.is_empty():
		var clock := float(Time.get_ticks_msec())*0.001
		for slot in construction_arms:
			var arm: Node3D = construction_arms[slot]
			if is_instance_valid(arm):
				arm.rotation.z = -0.18 + (0.5+0.5*sin(clock*5.0+float(slot)))*0.95
	_update_crop_motion(delta)
	if is_instance_valid(rain_scene) and rain_scene.visible:
		rain_clock += delta
		rain_tick += delta
		if rain_tick >= 0.08:
			rain_tick = 0.0
			_update_rain_instances()
	_pan_with_controller(delta)
	if is_instance_valid(wind_rotor):
		wind_rotor.rotation.z = fmod(wind_rotor.rotation.z + delta*0.16,TAU)
	project_poll += delta
	if project_poll >= 1.0:
		project_poll = 0.0
		_update_day_progress()
		_update_live_day_caption()
		if quick_sale and sale_preview_index < 0 and is_instance_valid(rover_sale_status) and not rover_sale_status.is_queued_for_deletion() and not career.production_order.is_empty():
			_update_rover_sale_status()
		if is_instance_valid(action) and action.text == "View production" and selected_building_slot >= 0:
			var seconds := _next_workshop_seconds()
			if seconds >= 0:
				message.text = "Next batch finishes in %ds." % seconds
		if career.sync_blend_repeat():
			career.save_game()
			_refresh()
			if blend_panel_open and (blend_batches_open or blend_library_open) and is_instance_valid(overlay_body):
				_fill_blend_workshop()
		var ready_blends := _ready_blend_orders()
		if ready_blends != farm_ready_blends:
			farm_ready_blends = ready_blends
			_draw_buildings()
			if selected_building_slot >= 0:
				_refresh()
			if blend_panel_open and not (blend_design_open or blend_choices_open or blend_library_open or blend_batches_open or blend_share_open) and blend_grow_plan.is_empty() and is_instance_valid(overlay_body):
				if blend_notice.begins_with("Production started:"):
					blend_notice = ""
				_fill_blend_workshop()
		if blend_panel_open and is_instance_valid(overlay_body):
			var progress := overlay_body.get_node_or_null("SimpleProductProgress") as Label
			if progress != null:
				progress.text = "Production finishes in %ds" % maxi(0,_next_workshop_seconds(blend_workshop_slot))
		if blend_panel_open and blend_batches_open and is_instance_valid(overlay_body):
			var ready_count := 0
			for index in range(career.blend_jobs.size()):
				var seconds := maxi(0,ceili(float(career.blend_jobs[index].ready_at)-Time.get_unix_time_from_system()))
				if seconds == 0:
					ready_count += 1
				if index < blend_job_labels.size() and is_instance_valid(blend_job_labels[index]):
					blend_job_labels[index].text = "Ready to collect" if seconds == 0 else "Finishes in %ds" % seconds
			if ready_count != blend_ready_count:
				_fill_blend_workshop()
		var pending: Array[int] = []
		for building in career.buildings:
			if int(building.get("days_left",0)) > 0:
				pending.append(int(building.slot))
		var changed: int = career.sync_projects()
		if changed > 0:
			var finished: Array[int] = []
			for slot in pending:
				var index := career.slot_building(slot)
				if index >= 0 and int(career.buildings[index].get("days_left",0)) == 0:
					finished.append(slot)
			if not finished.is_empty():
				_queue_project_notice(finished,true)
			career.save_game()
			_refresh()
			if not build_kind.is_empty() and is_instance_valid(build_confirm):
				_draw_placement()
			if catalog_open and is_instance_valid(overlay_body):
				_fill_build_catalog()
			if is_instance_valid(tray_mobile_content) and is_instance_valid(build_tray):
				_fill_mobile_build_choices(tray_mobile_content)
				_update_tray_build_preview()
		_update_project_detail()
		if _construction_stages() != construction_stage_key:
			_draw_buildings()
		for slot in project_tags:
			var tag: Label3D = project_tags[slot]
			if is_instance_valid(tag) and not tag.is_queued_for_deletion():
				tag.text = _project_tag_text(int(slot))
				_update_project_bar(int(slot))
		_update_selected_project_progress()
		for slot in catalog_project_tags:
			var tag: Label = catalog_project_tags[slot]
			if is_instance_valid(tag) and not tag.is_queued_for_deletion():
				var index := career.slot_building(int(slot))
				var status := "Ready" if index >= 0 and int(career.buildings[index].get("days_left",0)) == 0 else _project_clock(int(slot))
				tag.text = str(tag.get_meta("prefix")) + status
				if index >= 0 and tag.has_meta("bar"):
					var bar: ProgressBar = tag.get_meta("bar") as ProgressBar
					if is_instance_valid(bar):
						bar.value = 100.0 if status == "Ready" else career.project_progress(career.buildings[index])*100.0
		for slot in catalog_rush_buttons:
			var button: Button = catalog_rush_buttons[slot]
			if is_instance_valid(button) and not button.is_queued_for_deletion():
				_update_rush_button(button,int(slot))
	_tick_level_notice(delta)
	_tick_project_notice(delta)
	if OS.has_feature("web"):
		web_command_poll += delta
		if web_command_poll >= 0.3:
			web_command_poll = 0.0
			var command: Variant = JavaScriptBridge.eval("window.__agriFarmCommand || ''",true)
			if command in ["build","market","goals","studio","controls"]:
				JavaScriptBridge.eval("window.__agriFarmCommand = ''",true)
				if driving or farm_working or not pending_hint.is_empty() or not build_kind.is_empty():
					JavaScriptBridge.eval("parent.postMessage({type:'agrifarma-3d-navigation-status',busy:true},location.origin)",true)
				else:
					if is_instance_valid(overlay):
						_close_workshop()
					match command:
						"build": _open_build_hub()
						"market": _open_market()
						"goals": _open_goals()
						"studio": _open_workshop()
						"controls": _open_controls()
					JavaScriptBridge.eval("parent.postMessage({type:'agrifarma-3d-navigation-status',busy:false},location.origin)",true)
	if pending_hint.is_empty():
		return
	hint_wait += delta
	hint_poll += delta
	if hint_poll < 0.25:
		return
	hint_poll = 0.0
	var result: Variant = JavaScriptBridge.eval("window.__agriHintResult || 0",true)
	var unlocked: bool = result == hint_id
	if unlocked:
		career.hint_keys.append(pending_hint)
		career.save_game()
	elif result != -hint_id and hint_wait <= 410.0:
		return
	var text := pending_hint_text
	var destination := pending_hint_destination
	pending_hint = ""
	pending_hint_text = ""
	pending_hint_destination = {}
	_update_hud("Hint unlocked." if unlocked else "Ad unavailable or incomplete. No hint was unlocked.")
	if unlocked:
		_show_hint(text,destination)

func _next_locked() -> int:
	return career.plots.find("locked")

## Choose the next useful task after a completed action. Tapping the world
## still selects any plot directly; this never performs a task for the player.
func _select_plot(index: int, reveal: bool = true) -> void:
	# Suggested tasks stay actionable on the map after the previous task ends.
	manual_plot_selection = false
	plot_quick_requested = index >= 0 and index < career.plots.size() and career.plots[index] in ["empty","watered","locked"]
	plot_quick_batch = true
	plot_caption_dirty = true
	_clear_yard_selection()
	selected = index
	if not is_instance_valid(camera) or not camera.is_inside_tree():
		return
	if reveal:
		_reveal_farm_area(PLOT_POS[index],Vector2(1.5,1.45),0.65)

## Pan only as far as needed to keep the selected object's footprint and its
## label clear of the header and action bar. The orthographic camera makes
## screen displacement on the ground independent of the object's position.
func _reveal_farm_area(point: Vector3, half: Vector2, height: float) -> void:
	if not is_instance_valid(camera) or not camera.is_inside_tree() or overview_active or camera_returning:
		return
	var safe := _farm_world_safe_rect(get_viewport().get_visible_rect().size).grow(-12.0)
	if safe.size.x <= 0 or safe.size.y <= 0:
		return
	var bounds := Rect2()
	var first := true
	for x in [-1,1]:
		for z in [-1,1]:
			for y in [0.0,height]:
				var corner := point + Vector3(half.x*x,y,half.y*z)
				if camera.is_position_behind(corner):
					return
				var screen := camera.unproject_position(corner)
				bounds = Rect2(screen,Vector2.ZERO) if first else bounds.expand(screen)
				first = false
	var shift := Vector2.ZERO
	for axis in range(2):
		if bounds.size[axis] > safe.size[axis]:
			shift[axis] = safe.get_center()[axis] - bounds.get_center()[axis]
		else:
			shift[axis] = clampf(0.0,safe.position[axis]-bounds.position[axis],safe.end[axis]-bounds.end[axis])
	if shift.length_squared() < 1.0:
		return
	var origin := safe.get_center()
	var before: Variant = _ground_at(origin)
	var after: Variant = _ground_at(origin+shift)
	if before is Vector3 and after is Vector3:
		_move_farm_focus(Vector3(before)-Vector3(after))

func _clear_yard_selection() -> void:
	_clear_upgrade_preview()
	building_tools_open = false
	building_extra_open = false
	if selected_yard_slot < 0 and selected_building_slot < 0:
		return
	selected_yard_slot = -1
	yard_palette_expanded = false
	yard_chosen_kind = ""
	selected_yard_position = null
	selected_building_slot = -1
	_clear(yard_selection)

func _reset_yard_selection() -> void:
	if selected_yard_slot >= 0 or selected_building_slot >= 0:
		_clear_yard_selection()
		_draw_plots()
		_update_hud()

## Select an existing building in the world and show its actions on the HUD.
func _select_building(slot: int, focus_view: bool = false) -> void:
	var index := career.slot_building(slot)
	if index < 0 or driving or farm_working or is_instance_valid(overlay):
		return
	_focus_from_overview(_yard_world(career.building_position(slot)))
	_clear_yard_selection()
	manual_plot_selection = false
	selected_building_slot = slot
	var pos := _yard_world(career.building_position(slot))
	var half: Vector2 = career.yard_half_size(int(career.buildings[index].rotation))
	var edge := Models.material(Color("#edc45e"),0.8)
	for side in [-1,1]:
		Models.box(yard_selection,Vector3(half.x*2.0,0.04,0.08),pos+Vector3(0,0.075,side*half.y),edge)
		Models.box(yard_selection,Vector3(0.08,0.04,half.y*2.0),pos+Vector3(side*half.x,0.075,0),edge)
	if focus_view and is_instance_valid(camera):
		_reveal_farm_area(pos,half,2.0)
	_draw_plots()
	_update_hud()

## Select land in the world before opening a building catalog.
func _selected_yard_point() -> Vector2:
	if selected_yard_position is Vector2:
		return selected_yard_position
	return career.yard_center(selected_yard_slot)

func _select_yard_slot(slot: int, focus_view: bool = false, position: Variant = null) -> void:
	if slot < 0 or slot >= Career.BUILD_SLOTS or career.slot_building(slot) >= 0:
		return
	var focus_point: Vector2 = position if position is Vector2 else career.yard_center(slot)
	_focus_from_overview(_yard_world(focus_point))
	_clear_yard_selection()
	manual_plot_selection = false
	selected_yard_slot = slot
	selected_yard_position = career.snap_yard(position) if position is Vector2 else career.yard_center(slot)
	# Show the visual choices on wide screens; phones can open them with Browse.
	yard_palette_expanded = not portrait
	yard_chosen_kind = ""
	var at := _yard_world(_selected_yard_point())
	_draw_yard_selection_marker()
	if focus_view:
		_reveal_farm_area(at,Vector2(1.1,1.0),0.4)
	_draw_plots()
	_update_hud()

func _draw_yard_selection_marker() -> void:
	_clear(yard_selection)
	var at := _yard_world(_selected_yard_point())
	var valid := selected_yard_slot < career.open_build_slots() and career.yard_position_valid(_selected_yard_point(),0)
	var marker := Models.material(Color("#285d43") if valid else Color("#783e30"),0.8)
	var edge := Models.material(Color("#b6e46d") if valid else Color("#f09667"),0.75)
	for side in [-1,1]:
		Models.box(yard_selection,Vector3(2.12,0.055,0.11),at+Vector3(0,0.075,side*0.94),marker)
		Models.box(yard_selection,Vector3(0.11,0.055,1.88),at+Vector3(side*1.01,0.075,0),marker)
		Models.box(yard_selection,Vector3(2.04,0.02,0.035),at+Vector3(0,0.11,side*0.94),edge)
		Models.box(yard_selection,Vector3(0.035,0.02,1.88),at+Vector3(side*1.01,0.11,0),edge)
	# Show the same starting design offered by the action card. It moves with
	# the footprint and disappears when the player cancels or chooses a design.
	if valid and career.level() >= 2:
		var kind := _selected_yard_kind()
		if not kind.is_empty():
			var plan := _starter_build_plan(kind)
			var preview := Buildings.create(kind,str(plan.paint))
			_add_build_fittings(preview,{"kind":kind,"modules":plan.modules})
			preview.position = at + Vector3.UP*0.025
			yard_selection.add_child(preview)
			var tag := Label3D.new()
			tag.text = str(Career.BUILDINGS[kind].name) + " · Preview"
			tag.font_size = 26
			tag.pixel_size = 0.007
			tag.billboard = BaseMaterial3D.BILLBOARD_ENABLED
			tag.modulate = Color("#fff1c6")
			tag.outline_size = 7
			tag.position.y = 2.1
			preview.add_child(tag)

## Move the existing footprint while dragging; rebuild only when its validity changes.
func _move_yard_selection(point: Vector2) -> void:
	var previous := _selected_yard_point()
	if previous == point:
		return
	var was_valid := selected_yard_slot < career.open_build_slots() and career.yard_position_valid(previous,0)
	selected_yard_position = point
	var is_valid := selected_yard_slot < career.open_build_slots() and career.yard_position_valid(point,0)
	if was_valid != is_valid:
		_draw_yard_selection_marker()
	else:
		var offset := _yard_world(point)-_yard_world(previous)
		for child in yard_selection.get_children():
			if child is Node3D:
				child.position += offset

## Grab the selected footprint without changing the camera or spending coins.
func _begin_yard_drag(screen: Vector2) -> bool:
	if selected_yard_slot < 0 or selected_yard_slot >= career.open_build_slots() or not build_kind.is_empty():
		return false
	var hit: Variant = _ground_at(screen)
	if hit == null:
		return false
	var ground: Vector2 = Vector2(hit.x,hit.z)
	var center := _selected_yard_point()
	var delta := ground - center
	if absf(delta.x) > 1.1 or absf(delta.y) > 1.05 or not career.yard_position_valid(center,0):
		return false
	yard_drag_origin = center
	yard_drag_offset = center - ground
	return true

func _drag_yard_to(screen: Vector2) -> void:
	if selected_yard_slot < 0:
		return
	var hit: Variant = _ground_at(screen)
	if hit == null:
		return
	var point: Vector2 = career.snap_yard(Vector2(hit.x,hit.z) + yard_drag_offset)
	if point != _selected_yard_point():
		_move_yard_selection(point)

func _finish_yard_drag() -> void:
	if selected_yard_slot >= 0 and not career.yard_position_valid(_selected_yard_point(),0):
		_move_yard_selection(yard_drag_origin)
	yard_drag_mouse = false
	yard_drag_touch = -1
	_update_hud()

func _focus_next_task(after_sale: bool = false) -> void:
	if _must_sell_crops():
		return
	var next := _next_locked()
	if after_sale and next >= 0 and career.sales > 0 and career.level() >= Career.PLOT_LEVELS[next] and career.coins >= Career.PLOT_COSTS[next]:
		_select_plot(next,career.level() < 2)
		return
	# Finish existing work before advancing time or buying more seeds.
	for state in ["ripe","planted","watered","empty"]:
		for i in range(career.plots.size()):
			if career.plots[i] == state and (state != "empty" or career.coins >= career.seed_cost(i)):
				_select_plot(i,career.level() < 2)
				return
	# An empty starter plot lets the player claim supplies if funds ran out.
	var empty: int = career.plots.find("empty")
	if empty >= 0:
		_select_plot(empty,career.level() < 2)

## The first lesson asks for a sale. Later, crops can stay in stock for products.
func _must_sell_crops() -> bool:
	return career.crates > 0 and not career.holding_delivery() and career.level() < 2

func _batch_action() -> Dictionary:
	if _must_sell_crops():
		return {}
	var state: String = career.plots[selected]
	if career.level() < 2 and not (state == "empty" and _can_rover_work(2)):
		return {}
	if state == "empty":
		var plan: Array[int] = career.planting_plan(selected)
		if plan.size() > 1 or (not plan.is_empty() and _can_rover_work(2)):
			var cost := 0
			for index in plan:
				cost += career.seed_cost(index)
			return {"state":state,"count":plan.size(),"cost":cost,"rover":_can_rover_work(2)}
	elif state == "planted" and career.next_weather() != Career.RAIN and career.building_level("irrigation") < 2 and not career.has_farm_machine("pump") and not _can_rover_work(0):
		var count: int = career.plots.count(state)
		if count > 1:
			return {"state":state,"count":count}
	elif state == "ripe" and not career.has_farm_machine("harvester") and not _can_rover_work(1):
		var count: int = career.plots.count(state)
		if count > 1:
			var ripe: Array[int] = []
			for i in range(career.plots.size()):
				if career.plots[i] == "ripe":
					ripe.append(i)
			return {"state":state,"count":count,"cost":career.harvest_replant_cost(ripe,career.coins)}
	return {}

func _batch_label(batch: Dictionary) -> String:
	match batch.state:
		"empty":
			if bool(batch.get("rover",false)):
				return "Rover sow · %d plots · %d coins" % [batch.count,batch.cost]
			return "Plant %d plots · %d coins" % [batch.count,batch.cost]
		"planted":
			return "Water %d plots" % batch.count
		"ripe":
			return "Harvest %d · replant %d coins" % [batch.count,batch.cost] if int(batch.get("cost",0)) > 0 else "Harvest %d plots" % batch.count
	return ""

## Offer a direct route to the first product once ingredients and a workshop exist.
func _offer_first_blend() -> bool:
	if career.first_blend_started or not career.has_building("workshop") or selected_yard_slot >= 0 or selected_building_slot >= 0:
		return false
	var crates := 0
	for crop in range(Career.CROP_NAMES.size()):
		crates += mini(3,career.blend_available(crop))
	return crates >= 2

## Surface one product action on the farm when it can be used immediately.
func _product_hud_action() -> String:
	if not career.has_building("workshop") or selected_yard_slot >= 0 or selected_building_slot >= 0 or plot_group_mode or driving or farm_working or layout_editing or not pending_hint.is_empty():
		return ""
	if career.ready_blend_batches() > 0 or not career.blend_lots.is_empty():
		return "batches"
	if career.workshop_job_count(_selected_production_slot()) >= 3:
		return ""
	# Two crates can be blended, or milled if they are the same crop.
	for first in range(Career.CROP_NAMES.size()):
		for second in range(first, Career.CROP_NAMES.size()):
			var mix: Array = [0,0,0]
			mix[first] += 1
			mix[second] += 1
			var process := "dried" if first == second else "fresh"
			var quote: Dictionary = career.blend_quote(mix,"standard",process)
			if not quote.is_empty() and bool(quote.available) and career.coins >= int(quote.fee):
				return "make"
	return ""

## Keep the hint beside the action it describes as players explore other plots.
func _lesson_matches_plot(state: String) -> bool:
	match career.lesson_step:
		0: return state == "empty"
		1: return state == "planted"
		2: return state == "watered" or (state == "planted" and career.next_weather() == Career.RAIN)
		3: return state == "ripe"
		4: return career.crates > 0
		5: return state == "locked" and selected == _next_locked()
		6, 7, 8: return true
	return false

## Show the selected object beside its action so the card matches the map.
## Offer one tap to make the last finished product at a selected workshop.
func _workshop_repeat_available() -> bool:
	var index := career.slot_building(selected_building_slot) if selected_building_slot >= 0 else -1
	if index < 0 or str(career.buildings[index].kind) != "workshop" or int(career.buildings[index].get("days_left",0)) > 0 or int(career.buildings[index].level) < 1:
		return false
	if career.workshop_job_count(_selected_production_slot()) >= 3:
		return false
	return _available_saved_product() >= 0

func _available_saved_product() -> int:
	var available := _available_saved_products()
	return available[0] if not available.is_empty() else -1

## Quick actions use the workshop selected on the farm, just like the designer.
func _selected_production_slot() -> int:
	return career.production_workshop(selected_building_slot)

func _available_saved_products() -> Array[int]:
	var available: Array[int] = []
	for i in range(career.product_showcase.size()):
		var product: Dictionary = career.product_showcase[i]
		var quote := career.blend_quote(product.mix,str(product.pack),str(product.process),_selected_production_slot())
		if not quote.is_empty() and bool(quote.available) and career.coins >= int(quote.fee):
			available.append(i)
	return available

func _repeat_workshop_product() -> void:
	if not _workshop_repeat_available():
		_update_hud()
		return
	var available := _available_saved_products()
	# The farm action already shows the fee and the product name. Queue it
	# directly when there is only one affordable recipe to choose from.
	if available.size() == 1:
		_queue_saved_product(available[0])
		return
	if not _open_panel("Make a saved product"):
		return
	overlay_body.add_child(_catalog_label("Choose a product to queue. Crops and processing coins are used when you confirm."))
	for i in range(career.product_showcase.size()):
		var product: Dictionary = career.product_showcase[i]
		var quote := career.blend_quote(product.mix,str(product.pack),str(product.process),_selected_production_slot())
		if quote.is_empty():
			continue
		var card := PanelContainer.new()
		card.add_theme_stylebox_override("panel",_style(Color("#dce7c7"),12))
		overlay_body.add_child(card)
		var row := HBoxContainer.new()
		card.add_child(row)
		row.add_child(_blend_jar(product.mix,str(product.pack),str(product.label),str(product.name),str(product.process)))
		var info := VBoxContainer.new()
		info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(info)
		info.add_child(_catalog_label(str(product.name)))
		var ingredients: Array[String] = []
		for crop in range(Career.CROP_NAMES.size()):
			if int(product.mix[crop]) > 0:
				ingredients.append("%d %s" % [int(product.mix[crop]),Career.CROP_NAMES[crop]])
		info.add_child(_catalog_label(", ".join(ingredients) + " · " + str(product.process).capitalize()))
		info.add_child(_catalog_label("Fee: %d · %ds · Est. sale: %d coins" % [int(quote.fee),int(quote.seconds),int(quote.sale.net)]))
		var make := _button("Queue · %d coins" % int(quote.fee))
		make.disabled = not bool(quote.available) or career.coins < int(quote.fee) or career.workshop_job_count(_selected_production_slot()) >= 3
		if not bool(quote.available):
			info.add_child(_catalog_label("Harvest more ingredients first."))
		elif career.coins < int(quote.fee):
			info.add_child(_catalog_label("Need %d more coins." % (int(quote.fee)-career.coins)))
		make.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		make.pressed.connect(_queue_saved_product.bind(i))
		info.add_child(make)

func _queue_saved_product(index: int) -> void:
	if index < 0 or index >= career.product_showcase.size() or not career.has_building("workshop"):
		return
	_queue_product_design(career.product_showcase[index])

func _queue_product_design(product: Dictionary) -> void:
	if not career.has_building("workshop"):
		return
	var previous_jobs := career.blend_jobs.size()
	var note: String = career.make_blend(str(product.name),product.mix,str(product.pack),str(product.label),false,true,str(product.process),_selected_production_slot())
	career.save_game()
	if blend_panel_open:
		_close_workshop()
	elif selected_building_slot >= 0 and career.blend_jobs.size() > previous_jobs:
		_feedback_burst(_yard_world(career.building_position(selected_building_slot)),"ready","Queued")
	_refresh(note)

func _update_hud_subject() -> void:
	if not is_instance_valid(hud_subject_icon):
		return
	var asset := ""
	if career.level() >= 2 and not layout_editing and not plot_group_mode and not driving and not farm_working:
		if selected_building_slot >= 0:
			var index := career.slot_building(selected_building_slot)
			if index >= 0:
				asset = "build-%s.png" % str(career.buildings[index].kind)
		elif selected_yard_slot >= 0 and selected_yard_slot < career.open_build_slots():
			asset = "build-%s.png" % _recommended_building()
		elif selected >= 0 and selected < career.plots.size() and career.plots[selected] != "locked":
			var crop: int = career.crop_for_plot(selected) if career.plots[selected] == "empty" else int(career.plot_crops[selected])
			asset = "crop-%s.png" % ["tomato","beans","rice"][clampi(crop,0,2)]
	hud_subject_icon.visible = not asset.is_empty()
	if not asset.is_empty():
		var path := "res://assets/" + asset
		if hud_subject_icon.texture == null or hud_subject_icon.texture.resource_path != path:
			hud_subject_icon.texture = load(path) as Texture2D

func _update_hud(note: String = "") -> void:
	plot_caption_dirty = true
	message.autowrap_mode = TextServer.AUTOWRAP_OFF
	message.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	message.custom_minimum_size.y = 0
	farm_home_action = ""
	if is_instance_valid(land_expand_button):
		land_expand_button.hide()
	building_primary_upgrade = false
	if is_instance_valid(harvest_progress):
		harvest_progress.hide()
	if is_instance_valid(building_copy_quick):
		building_copy_quick.hide()
	if is_instance_valid(workshop_create_quick):
		workshop_create_quick.hide()
		workshop_create_quick.text = "Make product"
		workshop_create_quick.tooltip_text = "Open the crop product designer"
	_update_hud_subject()
	if not note.is_empty():
		hud_notice_text = note
		hud_notice_until = Time.get_ticks_msec()+3500
	yard_suggested_kind = ""
	_update_yard_palette()
	_update_building_tools()
	if is_instance_valid(building_upgrade_button):
		building_upgrade_button.hide()
	if is_instance_valid(next_plot_button):
		next_plot_button.hide()
	if is_instance_valid(plot_tools_button):
		plot_tools_button.hide()
	if is_instance_valid(building_design_button):
		building_design_button.hide()
		building_design_button.text = "Design"
		building_design_button.tooltip_text = "Change fittings and paint on this building"
		building_design_button.disabled = driving or farm_working or not pending_hint.is_empty()
	if is_instance_valid(single_plot_button):
		single_plot_button.hide()
		tend_shortcut = false
	if is_instance_valid(forecast_button):
		var weather: int = career.weather_for_day(career.day)
		forecast_button.text = "Day %d" % career.day
		forecast_button.icon = HUD_RAIN if weather == Career.RAIN else HUD_SUN
		forecast_button.tooltip_text = "%s · open forecast" % ["Clear","Rain","Hot"][weather]
		# The forecast is available from the farm menu on every screen.
		forecast_button.visible = false
		forecast_button.disabled = driving or farm_working or not pending_hint.is_empty() or not build_kind.is_empty()
	if is_instance_valid(wallet_button):
		wallet_button.text = str(career.coins)
		wallet_button.disabled = driving or farm_working or not pending_hint.is_empty() or not build_kind.is_empty()
	var daily_mark := " •" if career.claimable_daily_count() > 0 or career.career_milestone_ready() else ""
	heading.text = (("Lv %d · D%d" % [career.level(),career.day]) + daily_mark + " ›") if portrait else (("AgriFarma · Lv %d · Day %d" % [career.level(),career.day]) + daily_mark + " ›")
	_update_day_progress()
	var rank: int = career.level()
	if portrait:
		# Before building unlocks, keep the header around the two useful controls.
		top_panel.anchor_right = 0.0 if rank == 1 else 1.0
		top_panel.offset_right = 245 if rank == 1 else -14
		level_progress.anchor_right = 0.0 if rank == 1 else 1.0
		level_progress.offset_right = 235 if rank == 1 else -20
	else:
		# Fit the header to the controls available at the current level.
		top_panel.offset_right = 350 if rank == 1 else 560
		level_progress.offset_right = 336 if rank == 1 else 546
	# Introduce the construction and studio controls after the first crop sales.
	# Studio remains reachable from the farm menu and the guide.
	build_button.visible = rank >= 2
	workshop.visible = rank >= 2
	workshop.text = "Studio"
	var last_rank: int = Career.LEVEL_SALES.size()
	if is_instance_valid(level_progress):
		var start: int = int(Career.LEVEL_SALES[mini(rank,last_rank)-1])
		var target: int = int(Career.LEVEL_SALES[rank]) if rank < last_rank else start
		level_progress.max_value = maxi(1,target-start)
		level_progress.value = clampi(career.sales-start,0,target-start) if rank < last_rank else 1
		heading.tooltip_text = "Farm goals · %d / %d crates sold for level %d" % [career.sales,target,rank+1] if rank < last_rank else "Farm goals · Maximum farm level"
		var project: Dictionary = career.next_level_project()
		if not project.is_empty():
			heading.tooltip_text += " · " + str(project.title)
	var state: String = career.plots[selected]
	instruction.tooltip_text = ""
	if selected_yard_slot < 0 and selected_building_slot < 0:
		instruction.tooltip_text = "%s ha · %d land units" % [String.num(float(career.plot_yield(selected))*0.25,2),career.plot_yield(selected)]
	var show_lesson: bool = selected_yard_slot < 0 and selected_building_slot < 0 and not career.lesson_hidden and career.lesson_step < LESSON_TITLES.size()
	if is_instance_valid(lesson_button):
		# The main action already performs these steps. Show a shortcut only when
		# the player needs to find something or open another screen.
		var needs_shortcut: bool = show_lesson and (career.lesson_step >= 4 and career.lesson_step != 5 or not _lesson_matches_plot(state))
		var reward_ready: bool = career.career_milestone_ready() and selected_yard_slot < 0 and selected_building_slot < 0
		var level_ready: bool = career.can_level_up() and selected_yard_slot < 0 and selected_building_slot < 0
		var product_action := _product_hud_action()
		lesson_button.visible = level_ready or reward_ready or needs_shortcut or _offer_first_blend() or not product_action.is_empty()
		if level_ready:
			lesson_button.text = "Level up"
			lesson_button.tooltip_text = "Advance to level %d" % (career.level()+1)
		elif reward_ready:
			var step: Dictionary = career.career_milestone()
			lesson_button.text = "Claim +%d" % int(step.reward)
			lesson_button.tooltip_text = str(step.title)
		elif show_lesson:
			var step: int = career.lesson_step
			if step == 6:
				lesson_button.text = "Build workshop"
			elif step == 7:
				lesson_button.text = "Make product"
			elif step == 8:
				lesson_button.text = "Sell product"
			elif step == 4 and career.crates > 0:
				lesson_button.text = "Open Market"
			elif step == 5 and not _lesson_matches_plot(state):
				lesson_button.text = "Find plot"
			elif not _lesson_matches_plot(state):
				lesson_button.text = "Find task"
			else:
				lesson_button.text = "Find next action"
			lesson_button.tooltip_text = LESSON_TITLES[career.lesson_step]
		elif product_action == "batches":
			lesson_button.text = "Sell products"
			lesson_button.tooltip_text = "Collect, deliver or sell finished batches"
		elif _offer_first_blend() or product_action == "make":
			lesson_button.text = "Make product"
			lesson_button.tooltip_text = "Turn your harvested crops into a product"
		else:
			var goal := _next_farm_goal()
			var labels := {"level":"Level up","market":"Market","build":"Manage yard","workshop":"Place workshop",
				"blend":"Make product","seeds":"Choose seeds","rover":"Rover studio","project":"View workshop","field":"Find farm work","batches":"Product batches"}
			var goal_action := str(goal.action)
			lesson_button.text = str(goal.button) if goal_action in ["construct","land","construction"] or goal_action.begins_with("place:") or goal_action.begins_with("project:") else str(labels.get(goal_action,"Next goal"))
			lesson_button.tooltip_text = str(goal.detail)
		# On phones, expose only the next meaningful career destination. Routine
		# plot work stays on the main action, and the map stays visible.
		if portrait:
			var destination := _next_farm_goal()
			var action_id := str(destination.action)
			# Level up is already the main action; rewards are collected from Goals.
			var useful := not level_ready and not reward_ready and (not product_action.is_empty() or _offer_first_blend() or needs_shortcut or action_id in ["workshop","blend","rover","project","batches","construct","land","route","layout","construction"] or action_id.begins_with("place:") or action_id.begins_with("project:"))
			lesson_button.visible = useful and selected_yard_slot < 0 and selected_building_slot < 0 and not plot_group_mode and not driving and not farm_working and not layout_editing and not overview_active and pending_hint.is_empty()
			if lesson_button.visible and not level_ready and not reward_ready and not show_lesson and not _offer_first_blend() and product_action.is_empty():
				var short_labels := {"workshop":"Workshop","blend":"Product","rover":"Rover","project":"Project","batches":"Batches","route":"Link yard","layout":"Yard layout"}
				lesson_button.text = str(destination.button) if action_id in ["construct","land","construction"] or action_id.begins_with("place:") or action_id.begins_with("project:") else str(short_labels.get(action_id,"Next"))
		# The action card already performs the matching first-harvest step.
		# Keep the guide shortcut only when the player needs to find that step.
		if career.level() == 1 and show_lesson and career.lesson_step <= 5 and _lesson_matches_plot(state) and not level_ready and not reward_ready:
			lesson_button.hide()
	workshop.add_theme_stylebox_override("normal",_style(Color("#e5e9d6"),12))
	var crop_label := " · " + str(Career.CROP_NAMES[int(career.plot_crops[selected])]) if state in ["planted","watered","ripe"] else ""
	instruction.text = "Plot %d  •  %s%s" % [selected+1,state.capitalize(),crop_label]
	if career.level() >= 2:
		instruction.text = "Plot %d · %s" % [selected+1,state.capitalize()]
	if is_instance_valid(harvest_progress):
		var first_harvest := show_lesson and career.level() == 1 and career.lesson_step < 5 and not layout_editing and not plot_group_mode
		harvest_progress.visible = first_harvest
		if first_harvest:
			var steps := ["Plant crop","Water crop","Grow crop","Harvest crop","Sell crates"]
			instruction.text = "%s · %d/5" % [steps[career.lesson_step],career.lesson_step+1]
			for i in range(5):
				(harvest_progress.get_child(i) as ColorRect).color = Color("#bd9340") if i <= career.lesson_step else Color("#d2d8ba")
	message.text = _plot_tip(state) if _must_sell_crops() or (not career.crop_delivery.is_empty() and note.is_empty()) else (note if not note.is_empty() else (LESSON_NUDGES[career.lesson_step] if show_lesson and _lesson_matches_plot(state) else _plot_tip(state)))
	if note.is_empty() and manual_plot_selection and state == "empty" and career.level() >= 2 and not _must_sell_crops() and selected_yard_slot < 0 and selected_building_slot < 0 and not plot_group_mode:
		message.text = "Tap the crop marker to plant, or drag it across empty beds to plan a batch."
	if note.is_empty() and Time.get_ticks_msec() < hud_notice_until and selected_yard_slot < 0 and selected_building_slot < 0 and not plot_group_mode:
		message.text = hud_notice_text
	_update_hud_details()
	if note.is_empty() and career.weather_for_day(career.day) == Career.RAIN:
		var tool := 0 if state == "planted" else (1 if state == "ripe" else (2 if state == "empty" else -1))
		if tool >= 0 and career.deployed_tool(tool) and not _can_rover_work(tool):
			message.text = "Rain limits camera range. Work manually or deploy a lidar rover."
	var busy := driving or farm_working or not pending_hint.is_empty()
	heading.disabled = busy or not build_kind.is_empty()
	if is_instance_valid(building_manage_button):
		building_manage_button.visible = false
		building_manage_button.text = "Options"
		building_manage_button.tooltip_text = "Move, upgrade, copy or sell this building. Drag the selected building to move it."
		building_manage_button.disabled = busy
	var seed_tools := career.level() >= 2 and state == "empty" and selected_yard_slot < 0 and selected_building_slot < 0 and not career.can_level_up() and not career.delivery_ready()
	var work_count: int = career.plots.count("empty") + career.plots.count("planted") + career.plots.count("ripe")
	var group_tools := career.level() >= 2 and work_count >= 2 and selected_yard_slot < 0 and selected_building_slot < 0 and not plot_group_mode and not overview_active
	if is_instance_valid(plot_tools_button):
		# Routine work has a primary action. Show plot tools on phones when
		# the player explicitly selects a plot; they also live in the farm menu.
		plot_tools_button.visible = portrait and manual_plot_selection and (seed_tools or group_tools) and selected_yard_slot < 0 and selected_building_slot < 0 and not plot_group_mode and not overview_active and not busy and build_kind.is_empty()
		plot_tools_button.text = "Select" if portrait and group_tools else ("Seeds" if portrait else ("Select plots" if group_tools else "Seeds"))
		plot_tools_button.tooltip_text = "Select several plots to harvest, water or plant together" if group_tools else "Choose seeds for the next planting"
	if is_instance_valid(seeds_button):
		seeds_button.visible = seed_tools and manual_plot_selection and not portrait
		seeds_button.text = "Seeds · %s" % Career.CROP_NAMES[career.crop_for_plot(selected)]
		seeds_button.disabled = busy or not build_kind.is_empty()
	action.disabled = busy and not farm_working
	if is_instance_valid(reset_view_button):
		reset_view_button.disabled = busy
	workshop.disabled = busy or not build_kind.is_empty()
	if is_instance_valid(market_button):
		market_button.visible = career.level() >= 2 and career.crates > 0 and selected_yard_slot < 0 and selected_building_slot < 0
		var keep_options: bool = career.holding_delivery() or career.has_building("workshop")
		market_button.text = "Market · %d" % career.crates if keep_options else "Sell · +%d" % int(career.sale_quote().net)
		market_button.tooltip_text = "Compare prices and reserve crops" if keep_options else "Sell all crops at today's price after tax and debt. Tap coins to compare prices."
		market_button.disabled = busy or not build_kind.is_empty()
	if is_instance_valid(next_plot_button):
		next_plot_button.text = "Select plots"
		next_plot_button.tooltip_text = "Select or drag across plots to work them together"
		next_plot_button.visible = group_tools and manual_plot_selection and not portrait
		next_plot_button.disabled = busy or not build_kind.is_empty()
	office_button.disabled = busy or not build_kind.is_empty()
	build_button.disabled = busy or not build_kind.is_empty()
	build_button.tooltip_text = "Build in the yard · %d/%d builders free" % [career.builders_available(),career.builder_capacity()]
	more_button.disabled = busy or not build_kind.is_empty()
	more_button.text = "Cancel" if plot_group_mode else ("Close" if selected_yard_slot >= 0 or selected_building_slot >= 0 or (manual_plot_selection and career.level() >= 2) else "More")
	# On phones the tools panel already has a Done button. Give the building
	# name the space otherwise occupied by a second close control.
	more_button.visible = not layout_editing and not (portrait and selected_building_slot >= 0 and building_tools_open)
	if rover_target_id > 0:
		var valid := _rover_target_valid(rover_target_plot)
		instruction.text = "%s · Plot %d" % [["Water","Harvest","Sow"][rover_target_kind],rover_target_plot+1] if valid else "%s · Choose plot" % ["Water","Harvest","Sow"][rover_target_kind]
		message.text = "Tap a green plot. Gold marks your selection." if not valid else "Tap another green plot to change, or confirm."
		message.show()
		action.text = "Choose a plot" if not valid else ("Sow plot · %d coins" % career.seed_cost(rover_target_plot) if rover_target_kind == 2 else ["Water plot","Harvest plot"][rover_target_kind])
		action.disabled = not valid
		more_button.text = "Cancel"
		more_button.show()
		lesson_button.hide()
		seeds_button.hide()
		build_button.disabled = true
		workshop.disabled = true
		forecast_button.disabled = true
		wallet_button.disabled = true
		heading.disabled = true
		office_button.disabled = true
		if is_instance_valid(market_button):
			market_button.hide()
		if is_instance_valid(hud_subject_icon):
			hud_subject_icon.hide()
		return
	if layout_editing:
		instruction.text = "Arrange farm"
		message.text = "Drag a building to move it, or tap to rotate. Confirm to save."
		action.text = "Done arranging"
		action.disabled = false
		seeds_button.hide()
		lesson_button.hide()
		building_manage_button.text = "Undo move"
		building_manage_button.tooltip_text = "Undo the last move · Ctrl+Z / left shoulder"
		building_manage_button.disabled = layout_history.is_empty()
		building_manage_button.show()
		build_button.disabled = true
		workshop.disabled = true
		forecast_button.disabled = true
		wallet_button.disabled = true
		heading.disabled = true
		if is_instance_valid(market_button):
			market_button.hide()
		return
	if plot_group_mode:
		var plan: Dictionary = career.selected_plot_plan(plot_group)
		var count: int = plan.harvest.size()+plan.water.size()+plan.plant.size()
		instruction.text = "%d %s selected" % [count,"plot" if count == 1 else "plots"]
		var jobs: Array[String] = []
		if not plan.harvest.is_empty():
			jobs.append("Harvest %d" % plan.harvest.size())
		if not plan.water.is_empty():
			jobs.append("Water %d" % plan.water.size())
		if not plan.plant.is_empty():
			jobs.append("Plant %d" % plan.plant.size())
		message.text = "Tap or drag plots" + (" · " + " · ".join(jobs) if not jobs.is_empty() else "")
		if plan.harvest.is_empty() and plan.water.is_empty() and not plan.plant.is_empty():
			action.text = "Plant %d · %d coins" % [plan.plant.size(),int(plan.cost)]
		elif plan.plant.is_empty() and plan.water.is_empty() and not plan.harvest.is_empty():
			action.text = "Harvest %d · replant %d coins" % [plan.harvest.size(),int(plan.replant_cost)] if int(plan.replant_cost) > 0 else "Harvest %d plots" % plan.harvest.size()
		elif plan.plant.is_empty() and plan.harvest.is_empty() and not plan.water.is_empty():
			action.text = "Water %d plots" % plan.water.size()
		else:
			action.text = "Work selected · %d coins" % int(plan.cost)
		action.disabled = count == 0 or career.coins < int(plan.cost)
		if career.coins < int(plan.cost):
			message.text += " · Need %d more coins" % (int(plan.cost)-career.coins)
		single_plot_button.text = "Toggle cursor"
		single_plot_button.visible = not portrait
		building_manage_button.text = "All plots" if plot_group.is_empty() else "Toggle all"
		building_manage_button.visible = not portrait
		next_plot_button.text = "Ready" if portrait else "Select ready"
		next_plot_button.tooltip_text = "Select planted and ripe plots, or affordable empty plots"
		next_plot_button.show()
		next_plot_button.disabled = busy
		seeds_button.text = "Choose crops"
		seeds_button.tooltip_text = "Assign a crop to the selected empty plots"
		seeds_button.visible = not portrait or not plan.plant.is_empty()
		build_button.disabled = true
		workshop.disabled = true
		forecast_button.disabled = true
		wallet_button.disabled = true
		heading.disabled = true
		if is_instance_valid(market_button):
			market_button.hide()
		return
	if farm_working:
		instruction.text = "Rover · plot %d  •  %d/%d" % [work_index+1,work_cursor+1,work_targets.size()]
		action.text = "Finish rover work now"
		return
	if driving:
		action.text = "Rover running…"
		return
	if overview_active:
		instruction.text = "Farm map"
		message.text = "Tap a numbered plot or open the list."
		message.show()
		hud_subject_icon.hide()
		lesson_button.hide()
		more_button.hide()
		action.text = "Farm list"
		return
	if upgrade_preview_slot >= 0 and selected_building_slot == upgrade_preview_slot:
		var index := career.slot_building(upgrade_preview_slot)
		if index >= 0:
			var building: Dictionary = career.buildings[index]
			var kind := str(building.kind)
			var current := int(building.level)
			var cost := career.upgrade_cost(kind,upgrade_preview_slot)
			var title := str(building.get("name",""))
			instruction.text = "%s · Lv %d → %d" % [title if not title.is_empty() else str(Career.BUILDINGS[kind].name),current,current+1]
			message.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			message.text_overrun_behavior = TextServer.OVERRUN_NO_TRIMMING
			message.custom_minimum_size.y = 42 if portrait else 0
			message.text = career.building_effect(kind,current+1).trim_suffix(".") + " · %d coins · %ds" % [cost,int(Career.BUILD_DAYS[current+1])*Career.BUILD_SECONDS_PER_DAY]
			if career.level() < current+2:
				message.text += " · Reach farm level %d" % (current+2)
			elif career.coins < cost:
				message.text += " · Need %d more coins" % (cost-career.coins)
			elif career.builders_available() == 0:
				message.text += " · Starts when a builder is free"
			message.show()
			if career.level() < current+2:
				action.text = "View level goals"
			elif career.coins < cost:
				action.text = "Sell crops · need %d coins" % (cost-career.coins) if career.crates > 0 else "Find farm work · need %d coins" % (cost-career.coins)
			else:
				action.text = "%s upgrade · %d coins" % ["Queue" if career.builders_available() == 0 else "Start",cost]
			action.disabled = false
			more_button.text = "Cancel"
			more_button.show()
			build_button.disabled = true
			workshop.disabled = true
			forecast_button.disabled = true
			wallet_button.disabled = true
			heading.disabled = true
			office_button.disabled = true
			if is_instance_valid(hud_subject_icon):
				hud_subject_icon.texture = load("res://assets/build-%s-level-%d.png" % [kind,current+1]) as Texture2D
			return
	if selected_building_slot >= 0:
		var index := career.slot_building(selected_building_slot)
		if index >= 0:
			var building: Dictionary = career.buildings[index]
			var kind := str(building.kind)
			var current := int(building.level)
			var pending := int(building.get("days_left",0)) > 0
			var title := str(building.get("name",""))
			var short_titles := {"workshop":"Workshop","irrigation":"Water","harvest":"Harvest","silo":"Silo","nursery":"Nursery"}
			var default_title := str(short_titles.get(kind,Career.BUILDINGS[kind].name)) if portrait else str(Career.BUILDINGS[kind].name)
			instruction.text = "%s · Lv %d" % [title if not title.is_empty() else default_title,current]
			if pending:
				var pending_names := {"workshop":"Workshop","irrigation":"Water","harvest":"Harvest","silo":"Silo"}
				var pending_name := str(pending_names.get(kind,Career.BUILDINGS[kind].name)) if portrait and title.is_empty() else (title if not title.is_empty() else str(Career.BUILDINGS[kind].name))
				instruction.text = "%s · %s" % [pending_name,"Building" if current == 0 else "Upgrading"]
			message.text = _project_tag_text(selected_building_slot) if pending else career.building_effect(kind,current)
			building_manage_button.visible = not pending
			if not pending:
				building_manage_button.text = "Done" if building_tools_open else "Options"
				building_manage_button.tooltip_text = "Show or hide upgrades, movement and design tools"
			if not pending and kind in ["workshop","silo"] and career.logistics_neighbor(kind,career.building_position(selected_building_slot),selected_building_slot) >= 0:
				message.text += " · Transfer route linked"
			if not pending and kind in ["irrigation","harvest"] and career.yard_link_neighbor(kind,career.building_position(selected_building_slot),selected_building_slot) >= 0:
				message.text += " · %d shared routes · %d upkeep saved/day before minimum" % [career.field_service_routes(),career.field_service_routes()]
			if not pending and current > 0 and kind == "irrigation" and career.plots.count("planted") > 0:
				action.text = "Water · %d plots" % career.plots.count("planted")
				building_manage_button.visible = true
			elif not pending and current > 0 and kind == "harvest" and career.plots.count("ripe") > 0:
				action.text = "Harvest · %d plots" % career.plots.count("ripe")
				building_manage_button.visible = true
			elif not pending and current > 0 and kind == "silo" and career.crates > 0:
				action.text = "Open crop market" if career.holding_delivery() else "Sell crops · +%d" % int(career.sale_quote().net)
				building_manage_button.visible = true
			elif not pending and kind == "workshop" and current > 0:
				var batches: int = career.workshop_job_count(selected_building_slot) + career.stored_blend_count(selected_building_slot)
				var finished: int = career.ready_blend_batches(-1.0,selected_building_slot) + career.stored_blend_count(selected_building_slot)
				var buyer := _workshop_buyer_batch(selected_building_slot) if finished > 0 else {}
				action.text = "Make product"
				building_design_button.text = "Batches · %d" % batches if batches > 0 else "Fittings"
				building_design_button.tooltip_text = "Collect, sell or deliver products" if batches > 0 else "Customize workshop fittings and paint"
				if finished > 0:
					workshop_create_quick.show()
					var sale := career.finished_blend_sale_quote(selected_building_slot)
					var buyer_count := int(career.blend_jobs[int(buyer.index)].count) if not buyer.is_empty() and bool(buyer.ready) else 1
					var buyer_sale := career.blend_delivery_quote(buyer.lot,buyer_count) if not buyer.is_empty() else {}
					action.text = ("Deliver + sell · +%d" if buyer_count > 1 else "Deliver buyer · +%d") % int(buyer_sale.net) if not buyer.is_empty() else "Sell all · +%d" % int(sale.net)
					building_design_button.text = "Batches · %d" % finished
					building_design_button.tooltip_text = "Keep, collect or sell individual products"
					message.text = ("%s · Buyer bonus on one batch" % str(buyer.lot.name)) if not buyer.is_empty() else "%d batches · %d tax · %d debt" % [finished,int(sale.tax),int(sale.repayment)]
				elif batches == 0 and _workshop_repeat_available():
					var available := _available_saved_products()
					var product: Dictionary = career.product_showcase[available[0]]
					var quote := career.blend_quote(product.mix,str(product.pack),str(product.process))
					if available.size() == 1:
						building_design_button.text = "Make again · %d" % int(quote.fee)
						building_design_button.tooltip_text = "Queue %s for %d coins" % [str(product.name),int(quote.fee)]
						message.text = "Make %s again · %d crates." % [str(product.name),int(quote.units)]
					else:
						building_design_button.text = "Repeat recipe"
						building_design_button.tooltip_text = "Choose an affordable recipe to queue"
						message.text = "%d recipes ready to repeat." % available.size()
				elif batches > 0 and _next_workshop_seconds(selected_building_slot) > 0:
					message.text = "Next batch finishes in %ds." % _next_workshop_seconds(selected_building_slot)
				var repeat := career.blend_repeat_for(selected_building_slot)
				if finished == 0 and (not repeat.is_empty() or not career.product_showcase.is_empty()):
					workshop_create_quick.text = "Repeat on" if not repeat.is_empty() else "Auto repeat"
					workshop_create_quick.tooltip_text = "Manage automatic production of a saved product"
					workshop_create_quick.show()
					if not repeat.is_empty():
						message.text = "%s · %s" % [str(repeat.name),career.blend_repeat_status(selected_building_slot)]
				building_manage_button.visible = true
			else:
				if pending:
					action.text = "Project details"
					building_manage_button.text = "Finish · %d" % career.project_rush_cost(selected_building_slot)
					building_manage_button.tooltip_text = "Finish construction early with coins"
					building_manage_button.visible = true
					building_manage_button.disabled = busy or career.coins < career.project_rush_cost(selected_building_slot)
					_update_selected_project_progress()
				else:
					if current > 0 and current < 3 and career.level() >= current+2:
						building_primary_upgrade = true
						action.text = "Preview upgrade · %d" % career.upgrade_cost(kind,selected_building_slot)
						message.text = "Next level · " + career.building_effect(kind,current+1)
					else:
						action.text = "Customize" if portrait else "Customize building"
			# Keep the main task and Options on the farm. Workshop batches and
			# repeat recipes remain one tap away; fittings live in Options.
			if not pending and current > 0 and kind == "workshop" and building_design_button.text != "Fittings" and not action.text.begins_with("Customize"):
				building_design_button.show()
			if not pending and current > 0 and current < 3 and not building_primary_upgrade:
				var cost := career.upgrade_cost(kind,selected_building_slot)
				building_upgrade_button.text = "Upgrade · %d" % cost
				building_upgrade_button.tooltip_text = "Preview level %d for %d coins" % [current+1,cost]
				building_upgrade_button.disabled = busy
				building_upgrade_button.show()
			return
		_clear_yard_selection()
	if selected_yard_slot >= 0:
		var locked := selected_yard_slot >= career.open_build_slots()
		instruction.text = "Expand yard" if locked else ("Yard spot" if portrait else "Build in yard")
		message.text = "Expand the yard to open more spots." if locked else "Choose a building for this spot."
		action.text = "View yard expansion" if locked else "Choose building"
		if career.level() < 2:
			message.text = "Sell your first harvest to unlock farm buildings."
			action.text = "View building unlock"
			return
		if not locked and not career.yard_position_valid(_selected_yard_point(),0):
			message.text = "This spot overlaps a structure or the yard edge. Tap open ground."
			action.text = "Find clear spot"
			return
		var choice := _selected_yard_kind() if not locked else ""
		if not choice.is_empty():
			yard_suggested_kind = choice
			var spec: Dictionary = Career.BUILDINGS[choice]
			var starter := _starter_build_plan(yard_suggested_kind)
			var total: int = career.building_quote(yard_suggested_kind,starter.modules)
			# Selecting ground should never commit a purchase. Open the live
			# design first so the player can change parts and review the price.
			action.text = "Preview %s · %d" % [spec.name,total]
			action.disabled = busy
			message.text = str(spec.effect)
			if not starter.modules.is_empty():
				var fitting: Dictionary = Career.BUILD_MODULES[yard_suggested_kind][starter.modules[0]]
				message.text = "Includes %s · +%d coins" % [str(fitting.name),int(fitting.cost)]
			if career.builders_available() == 0:
				message.text += " · Queues for next builder"
			elif career.coins < career.building_quote(yard_suggested_kind,starter.modules):
				message.text += " · Save more coins to place"
			building_manage_button.text = "Catalog" if yard_palette_expanded else ("Browse" if portrait else "Other buildings")
			building_manage_button.tooltip_text = "Browse buildings, saved designs and yard tools" if yard_palette_expanded else "Show building choices on the farm"
			building_manage_button.visible = true
			# The placement preview already contains the parts editor. Keep the
			# map focused on one primary action and the optional catalog.
			building_design_button.hide()
		return
	if career.can_level_up():
		action.text = "Level up · %d" % (career.level()+1)
		message.text = "New farm features are ready to unlock."
		return
	if career.delivery_ready():
		action.text = "Deliver crop order"
		return
	# After the first harvest, the map is home. Plot actions appear when a
	# player selects a plot; routine work here is an explicit farm-wide action.
	if career.level() >= 2 and not manual_plot_selection and selected_yard_slot < 0 and selected_building_slot < 0 and not busy and build_kind.is_empty():
		_update_farm_home()
		return
	# The first growth action advances the day, regardless of the selected plot.
	if _first_growth_plot() >= 0 and selected_yard_slot < 0 and selected_building_slot < 0 and not busy and build_kind.is_empty():
		action.text = "Advance day · %d coins" % career.upkeep_today()
		message.text = LESSON_NUDGES[2]
		message.show()
		lesson_button.hide()
		return
	if _must_sell_crops():
		action.text = "Sell %d crate(s)" % career.crates
	elif state == "empty":
		var cost: int = career.seed_cost(selected)
		action.text = "Plant %s · %d coins" % [Career.CROP_NAMES[career.crop_for_plot(selected)],cost]
		if career.coins < cost:
			if career.crates > 0:
				action.text = "Market · sell for seed money"
			elif not career.plots.has("planted") and not career.plots.has("watered") and not career.plots.has("ripe"):
				action.text = "Claim starter supplies" if career.coins < 4 else "Choose cheaper seeds"
			else:
				action.text = "Find affordable plot"
	elif state == "planted":
		if career.next_weather() == Career.RAIN:
			action.text = "Advance day · rain waters"
		elif career.building_level("irrigation") >= 2:
			action.text = "Advance day · auto water"
		else:
			action.text = "Rover water · %d plot(s)" % _work_target_count(0) if not manual_plot_selection and _can_rover_work(0) else ("Water all · pump" if not manual_plot_selection and career.has_farm_machine("pump") else "Water plot")
	elif state == "watered":
		action.text = "Grow now · %d coins" % career.upkeep_today() if career.live_days else "Advance day · %d coins" % career.upkeep_today()
	elif state == "ripe":
		var replant_cost := career.harvest_replant_cost([selected],career.coins)
		action.text = "Rover harvest · %d plot(s)" % _work_target_count(1) if not manual_plot_selection and _can_rover_work(1) else ("Harvest all · machine" if not manual_plot_selection and career.has_farm_machine("harvester") else ("Harvest · replant %d coins" % replant_cost if replant_cost > 0 else "Harvest crop"))
	elif state == "locked":
		var next := _next_locked()
		if selected == next:
			message.text = "New farmland · %d coins · Level %d required" % [Career.PLOT_COSTS[selected],Career.PLOT_LEVELS[selected]]
			message.show()
		if selected != next:
			action.text = "Select next plot"
		elif career.sales < 1:
			action.text = "Return to plot 1"
		elif career.level() < Career.PLOT_LEVELS[selected]:
			action.text = "Find farm work"
		elif career.coins < Career.PLOT_COSTS[selected]:
			action.text = "Sell crops · need %d coins" % (Career.PLOT_COSTS[selected] - career.coins) if career.crates > 0 else "Find farm work · need %d coins" % (Career.PLOT_COSTS[selected] - career.coins)
		else:
			action.text = "Expand farm  ·  %d coins" % Career.PLOT_COSTS[selected]
	var batch := _batch_action() if not manual_plot_selection else {}
	if not batch.is_empty():
		action.text = _batch_label(batch)
		if is_instance_valid(single_plot_button):
			single_plot_button.text = "One plot"
			single_plot_button.tooltip_text = "Work only the selected plot"
			single_plot_button.visible = selected_yard_slot < 0 and selected_building_slot < 0
			single_plot_button.disabled = busy
	if career.level() >= 2 and selected_yard_slot < 0 and selected_building_slot < 0 and not busy and not career.can_level_up() and not career.delivery_ready() and state in ["empty","planted","ripe","watered"]:
		var shift := career.tend_plan()
		var jobs := int(int(shift.harvest)>0)+int(int(shift.water)>0)+int(shift.seeds.size()>0)
		# A watered selection should not force a day change while other plots need work.
		if manual_plot_selection and (int(shift.harvest)+int(shift.water)+int(shift.seeds.size()) > 1 or (state == "watered" and jobs > 0)):
			single_plot_button.text = "Tend · %d coins" % int(shift.cost) if int(shift.cost) > 0 else "Tend farm"
			single_plot_button.tooltip_text = "Harvest %d · Water %d · Plant %d" % [shift.harvest,shift.water,shift.seeds.size()]
			single_plot_button.show()
			single_plot_button.disabled = false
		elif not manual_plot_selection and (jobs > 1 or (state == "watered" and jobs > 0)) and is_instance_valid(single_plot_button):
			tend_shortcut = true
			action.text = "Tend farm · %d seed coins" % int(shift.cost) if int(shift.cost) > 0 else "Tend farm"
			single_plot_button.text = "One plot"
			single_plot_button.tooltip_text = "Work only the selected plot"
			single_plot_button.show()
			single_plot_button.disabled = false
			message.text = "Harvest %d · Water %d · Plant %d" % [shift.harvest,shift.water,shift.seeds.size()]

## Keep the farm visible between selections. Buildings and plots can still be
## tapped directly; this card offers one farm-wide action.
func _update_farm_home() -> void:
	var plots := career.open_plots()
	instruction.text = "Farm · %d %s" % [plots,"plot" if plots == 1 else "plots"]
	hud_subject_icon.hide()
	lesson_button.hide()
	# The level preview opens the same goals screen as the header. Keep it
	# separate from the main farm action and hide it at the final level.
	var rank := career.level()
	var next_land := _next_locked()
	if is_instance_valid(land_expand_button) and next_land >= 0 and career.sales > 0 and rank >= Career.PLOT_LEVELS[next_land]:
		land_expand_button.text = "Expand · %d" % Career.PLOT_COSTS[next_land]
		land_expand_button.tooltip_text = "Preview the next plot · %d coins" % Career.PLOT_COSTS[next_land]
		land_expand_button.disabled = driving or farm_working or not build_kind.is_empty()
		land_expand_button.show()
	if rank < Career.LEVEL_SALES.size():
		var target := int(Career.LEVEL_SALES[rank])
		var project := career.next_level_project()
		lesson_button.text = "Next · %d/%d" % [mini(career.sales,target),target] if career.sales < target else "Next · Task"
		lesson_button.tooltip_text = "Level %d · %d/%d sold" % [rank+1,mini(career.sales,target),target]
		if not project.is_empty():
			lesson_button.tooltip_text += " · " + str(project.title)
		lesson_button.show()
	var shift := career.tend_plan()
	var work := int(shift.harvest)+int(shift.water)+int(shift.seeds.size())
	var detail := ""
	var needs_workshop := not career.has_building("workshop") and not _building_in_progress("workshop")
	if needs_workshop and career.coins >= int(Career.BUILDINGS.workshop.cost):
		farm_home_action = "workshop"
		action.text = "Build workshop · %d" % int(Career.BUILDINGS.workshop.cost)
	elif needs_workshop and career.crates > 0:
		farm_home_action = "market"
		action.text = "Crop market · %d crates" % career.crates
		if is_instance_valid(market_button):
			market_button.hide()
	elif work > 0:
		farm_home_action = "tend"
		action.text = "Tend farm · %d seed coins" % int(shift.cost) if int(shift.cost) > 0 else "Tend farm"
		detail = "Harvest %d · Water %d · Plant %d" % [shift.harvest,shift.water,shift.seeds.size()]
	elif _product_hud_action() == "batches":
		farm_home_action = "batches"
		action.text = "Collect products"
	elif _product_hud_action() == "make":
		farm_home_action = "product"
		action.text = "Make a product"
	elif career.crates > 0:
		farm_home_action = "market"
		action.text = "Crop market · %d crates" % career.crates
		if is_instance_valid(market_button):
			market_button.hide()
	elif career.plots.has("watered") or (career.plots.has("planted") and (career.next_weather() == Career.RAIN or career.building_level("irrigation") >= 2)):
		farm_home_action = "grow"
		action.text = "Advance day · %d coins" % career.upkeep_today()
	else:
		var empty := career.plots.find("empty")
		if empty >= 0 and career.coins < 4:
			farm_home_action = "supplies"
			action.text = "Claim starter supplies"
		elif empty >= 0:
			farm_home_action = "seeds"
			action.text = "Choose seeds"
		else:
			farm_home_action = "build"
			action.text = "Build"
	# Product work remains one tap away while the main action handles crops.
	var product := _product_hud_action()
	if is_instance_valid(workshop_create_quick) and farm_home_action not in ["product","batches"] and not product.is_empty():
		workshop_create_quick.text = "Products" if product == "batches" else "Make product"
		workshop_create_quick.tooltip_text = "Sell finished products" if product == "batches" else "Open the product bench"
		workshop_create_quick.show()
	if not detail.is_empty() and Time.get_ticks_msec() >= hud_notice_until:
		message.text = detail
		message.show()

## Select the next parcel without spending coins until the player confirms.
func _preview_next_land() -> void:
	var next := _next_locked()
	if next >= 0:
		_tap_plot(next)

## Sell directly while there is no workshop or delivery stock to preserve.
func _quick_sell_crops() -> void:
	if driving or farm_working or is_instance_valid(overlay) or not build_kind.is_empty() or career.crates <= 0:
		return
	if career.holding_delivery() or career.has_building("workshop"):
		_open_market()
		return
	var previous: Array = career.plots.duplicate()
	var coins_before := career.coins
	var crates_before := career.crates
	var note: String = career.sell()
	career.save_game()
	_focus_next_task(true)
	_refresh(note)
	_show_changes(previous,coins_before,crates_before)

func _tend_farm() -> void:
	var previous: Array = career.plots.duplicate()
	var coins_before := career.coins
	var crates_before := career.crates
	var note := career.tend_farm()
	career.save_game()
	_focus_next_task(true)
	_refresh(note)
	_show_changes(previous,coins_before,crates_before)

## Upgrades use the same construction rules as the building menu.
func _building_upgrade_ready(index: int) -> bool:
	if index < 0 or index >= career.buildings.size():
		return false
	var building: Dictionary = career.buildings[index]
	var current := int(building.level)
	return current > 0 and current < 3 and int(building.get("days_left",0)) == 0 and career.level() >= current+2 and career.coins >= career.upgrade_cost(str(building.kind),int(building.slot))

## Preview the next level on the farm. No coins are spent until Start.
func _upgrade_selected_building() -> void:
	if driving or farm_working or is_instance_valid(overlay) or not build_kind.is_empty():
		return
	var index := career.slot_building(selected_building_slot) if selected_building_slot >= 0 else -1
	if index < 0:
		return
	var building: Dictionary = career.buildings[index]
	var current := int(building.level)
	if current < 1 or current >= 3 or int(building.get("days_left",0)) > 0:
		return
	_clear_upgrade_preview()
	upgrade_preview_slot = selected_building_slot
	building_tools_open = false
	var kind := str(building.kind)
	upgrade_preview_model = Buildings.create(kind,str(building.get("paint","original")),current+1)
	_add_build_fittings(upgrade_preview_model,building)
	upgrade_preview_model.position = _yard_world(career.building_position(upgrade_preview_slot))
	upgrade_preview_model.rotation.y = float(building.rotation)*PI/2.0
	_contact_shadow(upgrade_preview_model,Vector3(0,-0.045,0),Vector2(1.4,1.25))
	placement_root.add_child(upgrade_preview_model)
	if is_instance_valid(building_models.get(upgrade_preview_slot)):
		building_models[upgrade_preview_slot].hide()
	_update_hud()

func _clear_upgrade_preview() -> void:
	if upgrade_preview_slot < 0:
		return
	if is_instance_valid(upgrade_preview_model):
		upgrade_preview_model.hide()
		upgrade_preview_model.queue_free()
	upgrade_preview_model = null
	if is_instance_valid(building_models.get(upgrade_preview_slot)) and custom_slot != upgrade_preview_slot:
		building_models[upgrade_preview_slot].show()
	upgrade_preview_slot = -1

func _confirm_upgrade_preview() -> void:
	var slot := upgrade_preview_slot
	var index := career.slot_building(slot) if slot >= 0 else -1
	if index < 0 or not _building_upgrade_ready(index):
		_update_hud()
		return
	var kind := str(career.buildings[index].kind)
	var note: String = career.upgrade_building(kind,slot)
	_clear_upgrade_preview()
	career.save_game()
	_refresh(note)

func _level_up() -> void:
	if not career.can_level_up():
		return
	var starter_view := career.level() == 1 and farm_focus.distance_squared_to(_home_focus()) < 0.01 and absf(farm_zoom-_home_zoom()) < 0.01
	var note: String = career.level_up()
	if starter_view:
		farm_zoom = _home_zoom()
		farm_focus = _home_focus()
		_apply_farm_camera()
	var ranks: Array[int] = [career.level()]
	_queue_level_notice(ranks)
	var unlocks := _level_unlocks(career.level())
	if not unlocks.is_empty():
		note += " " + " · ".join(unlocks)
	career.save_game()
	_focus_next_task(true)
	_refresh(note)

func _plot_tip(state: String) -> String:
	if not career.crop_delivery.is_empty():
		var order: Dictionary = career.crop_delivery
		return "Order: %d/%d %s · due day %d" % [career.delivery_stock(),int(order.units),Career.CROP_NAMES[int(order.crop)],int(order.due)]
	if _must_sell_crops():
		var quote := career.sale_quote()
		return "Sell all for %d coins after tax and debt. Compare in Market." % int(quote.net)
	match state:
		"empty":
			var crop: Dictionary = career.crop_rule(career.crop_for_plot(selected))
			var amount: int = career.harvest_amount(selected)
			var days := int(crop.days)
			return "%d %s · grows in %d %s" % [amount,"crate" if amount == 1 else "crates",days,"day" if days == 1 else "days"]
		"planted": return "Rain will water all plots tomorrow." if career.next_weather() == Career.RAIN else "Water to start growing."
		"watered":
			var days := int(career.growth_left[selected])
			var preview: Dictionary = career.next_day_preview()
			if int(preview.dried) > 0:
				return "Heat dries %d plots next day · %d upkeep" % [preview.dried,preview.upkeep]
			return "%d %s to harvest · %d ready next day · %d upkeep" % [days,"day" if days == 1 else "days",preview.ripe,preview.upkeep]
		"ripe":
			var amount: int = career.harvest_amount(selected)
			return "Harvest %d %s." % [amount,"crate" if amount == 1 else "crates"]
		"locked":
			return "Level %d · %d coins to expand" % [Career.PLOT_LEVELS[selected],Career.PLOT_COSTS[selected]]
	return "Tap a plot to select it."

func _act(single_plot: bool = false) -> void:
	single_plot = single_plot or manual_plot_selection
	plot_quick_requested = false
	if overview_active and not is_instance_valid(overlay):
		_open_farm_map_list()
		return
	if farm_working:
		_finish_farm_work()
		return
	if driving:
		return
	if is_instance_valid(overlay):
		return
	if not single_plot and not farm_home_action.is_empty():
		match farm_home_action:
			"tend": _tend_farm()
			"workshop": _open_first_workshop()
			"market": _open_market()
			"product": _open_blend_workshop()
			"batches": _open_workshop_batches()
			"build": _open_build_hub()
			"grow":
				var growing := career.plots.find("watered")
				if growing < 0:
					growing = career.plots.find("planted")
				if growing >= 0:
					_select_plot(growing,false)
					_act(true)
			"supplies","seeds":
				var empty := career.plots.find("empty")
				if empty >= 0:
					_select_plot(empty,false)
					if farm_home_action == "supplies":
						_act(true)
					else:
						_open_seed_picker()
		return
	if not single_plot and selected_yard_slot < 0 and selected_building_slot < 0 and not layout_editing and not plot_group_mode and build_kind.is_empty():
		var growth_plot := _first_growth_plot()
		if growth_plot >= 0:
			_select_plot(growth_plot)
			_act(true)
			return
	# The first-harvest action follows the guide even if the camera was panned
	# away or a different plot was selected earlier.
	var guide := _first_harvest_plot()
	if not single_plot and guide >= 0 and selected_yard_slot < 0 and selected_building_slot < 0 and rover_target_id == 0 and upgrade_preview_slot < 0 and not layout_editing and not plot_group_mode and build_kind.is_empty():
		if career.plots[guide] == "empty":
			_select_plot(guide)
			_act(true)
		else:
			_tap_plot(guide)
		return
	if rover_target_id > 0:
		_confirm_rover_target()
		return
	if upgrade_preview_slot >= 0:
		var index := career.slot_building(upgrade_preview_slot)
		if index < 0:
			_clear_upgrade_preview()
			_update_hud()
			return
		var building: Dictionary = career.buildings[index]
		var kind := str(building.kind)
		if career.level() < int(building.level)+2:
			_clear_upgrade_preview()
			_update_hud()
			_open_goals()
		elif career.coins < career.upgrade_cost(kind,upgrade_preview_slot):
			_clear_upgrade_preview()
			if career.crates > 0:
				_update_hud()
				_open_market([],int(building.slot))
			else:
				_focus_next_task(true)
				_refresh("Harvest and sell crops to fund the upgrade.")
		else:
			_confirm_upgrade_preview()
		return
	if layout_editing:
		_end_layout_mode()
		return
	if plot_group_mode:
		_apply_plot_group()
		return
	if tend_shortcut and not single_plot:
		_tend_farm()
		return
	if selected_building_slot >= 0:
		var index := career.slot_building(selected_building_slot)
		if index < 0:
			_reset_yard_selection()
			return
		if building_primary_upgrade:
			_upgrade_selected_building()
			return
		var building: Dictionary = career.buildings[index]
		var kind := str(building.kind)
		var can_use_building: bool = int(building.get("days_left",0)) == 0 and int(building.level) > 0
		if can_use_building and ((kind == "irrigation" and career.plots.has("planted")) or (kind == "harvest" and career.plots.has("ripe"))):
			_run_building_field_task(selected_building_slot)
		elif can_use_building and kind == "silo" and career.crates > 0:
			if career.holding_delivery():
				_open_market()
			else:
				var note: String = career.sell()
				career.save_game()
				_refresh(note)
		elif can_use_building and kind == "workshop":
			if career.ready_blend_batches(-1.0,selected_building_slot) > 0 or career.stored_blend_count(selected_building_slot) > 0:
				_sell_from_workshop(selected_building_slot)
			else:
				_open_blend_workshop()
		elif int(building.get("days_left",0)) > 0:
			_open_project_detail(selected_building_slot)
		elif can_use_building:
			_open_build_customization(selected_building_slot)
		else:
			_open_build_catalog(selected_building_slot)
		return
	if selected_yard_slot >= 0:
		if career.level() < 2:
			_open_build_catalog(-1,selected_yard_slot,true,_selected_yard_point())
		elif selected_yard_slot >= career.open_build_slots():
			_open_yard_expansion()
		elif not career.yard_position_valid(_selected_yard_point(),0):
			var point := career.available_yard_position(_selected_yard_point(),0)
			if career.yard_position_valid(point,0):
				_select_yard_slot(selected_yard_slot,true,point)
			else:
				message.text = "No clear space remains in the yard. Expand the yard or move a building."
		elif not yard_suggested_kind.is_empty():
			_preview_yard_choice(yard_suggested_kind)
		else:
			_open_build_catalog(-1,selected_yard_slot,true,_selected_yard_point())
		return
	if career.can_level_up():
		_level_up()
		return
	if career.delivery_ready():
		_complete_crop_delivery()
		return
	if career.plots[selected] == "locked" and selected == _next_locked() and career.sales > 0 and career.level() >= Career.PLOT_LEVELS[selected] and career.coins < Career.PLOT_COSTS[selected]:
		if career.crates > 0:
			_open_market()
		else:
			_focus_next_task(true)
			_refresh("Harvest and sell crops to fund the next plot.")
		return
	if career.crates > 0 and career.plots[selected] == "empty" and career.coins < career.seed_cost(selected) and not _must_sell_crops():
		_open_market()
		return
	if not _must_sell_crops():
		if not single_plot and career.plots[selected] == "empty" and _can_rover_work(2) and not career.planting_plan(selected).is_empty():
			_start_farm_work(2,selected)
			return
		if not single_plot and career.plots[selected] == "planted" and career.next_weather() != Career.RAIN and career.building_level("irrigation") < 2 and _can_rover_work(0):
			_start_farm_work(0,selected)
			return
		if not single_plot and career.plots[selected] == "ripe" and _can_rover_work(1):
			_start_farm_work(1,selected)
			return
	var state: String = career.plots[selected]
	var advances_day := state == "watered" or (state == "planted" and (career.next_weather() == Career.RAIN or career.building_level("irrigation") >= 2))
	if advances_day and _day_needs_decision():
		_open_day_decision()
		return
	var note := ""
	var previous_level: int = career.level()
	var before := [career.plots.duplicate(),career.coins,career.crates,career.sales]
	var batch := _batch_action()
	if not single_plot and not batch.is_empty():
		if batch.state == "empty":
			note = career.plant_plan(selected)
		else:
			note = career.work_plots(batch.state)
	elif _must_sell_crops():
		note = career.sell()
	else:
		match career.plots[selected]:
			"empty":
				if career.coins >= career.seed_cost(selected):
					note = career.plant(selected)
				elif career.coins < 4 and not career.plots.has("planted") and not career.plots.has("watered") and not career.plots.has("ripe"):
					note = career.recover()
				else:
					var candidate := -1
					for i in range(career.plots.size()):
						if career.plots[i] in ["ripe","watered","planted"] or (career.plots[i] == "empty" and career.coins >= career.seed_cost(i)):
							candidate = i
							break
					if candidate >= 0:
						selected = candidate
						note = "Selected a plot you can work."
					else:
						_open_seed_picker()
						return
			"planted":
				if career.next_weather() == Career.RAIN or career.building_level("irrigation") >= 2:
					note = career.advance_day()
				else:
					note = career.run_machine("pump") if not single_plot and career.has_farm_machine("pump") else career.water(selected)
			"watered":
				note = career.advance_day()
			"ripe":
				note = career.run_machine("harvester") if not single_plot and career.has_farm_machine("harvester") else career.harvest(selected)
			"locked":
				var next := _next_locked()
				if career.sales < 1:
					selected = 0
					note = "Sell your first harvest to expand."
				elif selected != next:
					selected = next
					note = "Open plots in order."
				elif career.level() < Career.PLOT_LEVELS[selected]:
					_focus_next_task()
					note = "Sell more harvests to reach level %d." % Career.PLOT_LEVELS[next]
				elif career.coins < Career.PLOT_COSTS[selected]:
					_focus_next_task()
					note = "Sell crops to earn coins for expansion."
				else:
					note = career.unlock(selected)
	var just_expanded: bool = before[0][selected] == "locked" and career.plots[selected] == "empty"
	if not just_expanded and before != [career.plots,career.coins,career.crates,career.sales] and (not manual_plot_selection or career.sales > int(before[3])):
		_focus_next_task(career.sales > int(before[3]))
	if previous_level < 2 and career.level() >= 2:
		note += " Build, bean seeds and Crop orders in More are unlocked."
	if previous_level < 3 and career.level() >= 3:
		note += " Rice seeds are unlocked."
	if previous_level < career.level() and career.level() >= 5:
		note += " New farm land is available."
	career.save_game()
	_refresh(note)
	_show_changes(before[0],int(before[1]),int(before[2]))

## Brief, batched effects keep the farm readable during multi-plot actions.
func _feedback_burst(at: Vector3, kind: String, caption: String = "") -> void:
	if not is_instance_valid(feedback_root) or not feedback_root.is_inside_tree():
		return
	if not caption.is_empty():
		farm_sounds.play_cue(kind)
	if feedback_root.get_child_count() >= 12:
		var oldest := feedback_root.get_child(0)
		oldest.free()
	var burst := Node3D.new()
	feedback_root.add_child(burst)
	burst.position = at + Vector3.UP*0.20
	var particles := MultiMesh.new()
	particles.transform_format = MultiMesh.TRANSFORM_3D
	particles.mesh = feedback_particle
	particles.instance_count = 8
	for i in range(8):
		var angle := TAU * float(i) / 8.0
		var offset := Vector3(cos(angle)*0.36,0.06+float(i%3)*0.07,sin(angle)*0.36)
		particles.set_instance_transform(i,Transform3D(Basis.IDENTITY,offset))
	var scatter := MultiMeshInstance3D.new()
	scatter.multimesh = particles
	scatter.material_override = Models.material(FEEDBACK_COLORS[kind],0.65)
	scatter.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	scatter.scale = Vector3.ONE*0.35
	burst.add_child(scatter)
	var tween := burst.create_tween().set_parallel(true)
	tween.tween_property(scatter,"scale",Vector3.ONE*1.25,0.32)
	tween.tween_property(scatter,"position:y",0.38,0.65)
	tween.tween_property(scatter,"scale",Vector3.ONE*0.08,0.32).set_delay(0.32)
	if kind == "build":
		var ring := MeshInstance3D.new()
		var shape := TorusMesh.new()
		shape.inner_radius = 0.54
		shape.outer_radius = 0.58
		shape.rings = 24
		shape.ring_segments = 6
		ring.mesh = shape
		var glow := StandardMaterial3D.new()
		glow.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		glow.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		glow.albedo_color = Color("#edc45e")
		ring.material_override = glow
		ring.position.y = -0.12
		ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		burst.add_child(ring)
		tween.tween_property(ring,"scale",Vector3(2.4,1,2.4),0.8).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		tween.tween_property(glow,"albedo_color:a",0.0,0.55).set_delay(0.25)
	if not caption.is_empty():
		# Rapid actions on the same bed should replace the previous caption.
		# Keep its particles alive, but avoid stacking unreadable world text.
		if is_instance_valid(camera):
			var screen_at := camera.unproject_position(burst.position + Vector3.UP*0.65)
			for previous in feedback_root.get_children():
				if previous == burst:
					continue
				var old_caption := previous.get_node_or_null("Caption") as Label3D
				if is_instance_valid(old_caption) and old_caption.visible:
					var old_screen := camera.unproject_position(old_caption.global_position)
					if old_screen.distance_to(screen_at) < 105.0:
						old_caption.hide()
		var label := Label3D.new()
		label.name = "Caption"
		label.text = caption
		label.font_size = 28
		label.pixel_size = 0.012
		label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		label.modulate = Color("#fff1c6")
		label.outline_modulate = Color("#36432b")
		label.outline_size = 6
		label.position.y = 0.65
		burst.add_child(label)
		tween.tween_property(label,"position:y",1.30,0.85)
		tween.tween_property(label,"modulate:a",0.0,0.35).set_delay(0.50)
	tween.finished.connect(burst.queue_free)

func _show_changes(previous: Array, previous_coins: int, previous_crates: int, origin: Variant = null) -> void:
	var events: Array = []
	var counts := {}
	for i in range(mini(previous.size(),career.plots.size())):
		var old: String = previous[i]
		var now: String = career.plots[i]
		var kind := ""
		if old == "locked" and now == "empty":
			kind = "expand"
		elif old == "empty" and now in ["planted","watered"]:
			kind = "plant"
		elif old == "planted" and now == "watered":
			kind = "water"
		elif old == "watered" and now == "ripe":
			kind = "ready"
		elif old == "ripe" and now == "empty":
			kind = "harvest"
		if not kind.is_empty():
			events.append({"slot":i,"kind":kind})
			counts[kind] = int(counts.get(kind,0))+1
	# Building work spreads outward from the machine across the field.
	if origin is Vector3:
		events.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
			var distance_a: float = PLOT_POS[int(a.slot)].distance_squared_to(origin)
			var distance_b: float = PLOT_POS[int(b.slot)].distance_squared_to(origin)
			return int(a.slot) < int(b.slot) if is_equal_approx(distance_a,distance_b) else distance_a < distance_b
		)
	var names := {"plant":"Planted","water":"Watered","ready":"Ready","harvest":"Harvested","expand":"Plot open"}
	var labeled := {}
	var wave: Tween
	if events.size() > 1:
		wave = create_tween()
	var beat := 0
	for event in events:
		var kind: String = event.kind
		var caption := ""
		if not labeled.has(kind):
			caption = str(names[kind]) + (" ×%d" % counts[kind] if counts[kind] > 1 else "")
			labeled[kind] = true
		var at: Vector3 = PLOT_POS[int(event.slot)]
		if beat == 0:
			_feedback_burst(at,kind,caption)
		else:
			# A short wave makes bulk work readable without delaying the actual
			# farm operation or creating a timer for each plot.
			if beat <= 8:
				wave.tween_interval(0.065)
			wave.tween_callback(_feedback_burst.bind(at,kind,caption))
		beat += 1
	if previous_crates > 0 and career.crates == 0:
		_feedback_burst(PLOT_POS[selected],"sale","+%d coins" % maxi(0,career.coins-previous_coins))

func _ground_at(screen: Vector2) -> Variant:
	return Plane(Vector3.UP,0).intersects_ray(camera.project_ray_origin(screen),camera.project_ray_normal(screen))

func _building_at_screen(screen: Vector2) -> int:
	# The small type markers are tappable as well as the building itself.
	var badge_slot := -1
	var badge_distance := 19.0
	for slot in range(Career.BUILD_SLOTS):
		var model: Node3D = building_models.get(slot)
		if not is_instance_valid(model) or not model.is_visible_in_tree() or not model.has_node("TypeBadge"):
			continue
		var at := model.to_global(BUILD_BADGE_OFFSET)
		if camera.is_position_behind(at):
			continue
		var distance := camera.unproject_position(at).distance_to(screen)
		if distance < badge_distance:
			badge_distance = distance
			badge_slot = slot
	if badge_slot >= 0:
		return badge_slot
	var origin := camera.project_ray_origin(screen)
	var direction := camera.project_ray_normal(screen)
	var nearest := INF
	var found := -1
	# Sample roof and wall heights as well as the base of each building.
	for height in [1.9,1.4,0.9,0.4,0.0]:
		var hit: Variant = Plane(Vector3.UP,float(height)).intersects_ray(origin,direction)
		if not hit is Vector3:
			continue
		for slot in range(Career.BUILD_SLOTS):
			var index := career.slot_building(slot)
			if index < 0:
				continue
			var pos: Vector2 = career.building_position(slot)
			var offset: Vector3 = hit-Vector3(pos.x,0,pos.y)
			var rotated := int(career.buildings[index].rotation)%2 == 1
			var half_x := 0.85 if rotated else 0.98
			var half_z := 0.98 if rotated else 0.85
			var distance := origin.distance_to(hit)
			if absf(offset.x) <= half_x and absf(offset.z) <= half_z and distance < nearest:
				nearest = distance
				found = slot
	return found

func _yard_world(pos: Vector2) -> Vector3:
	return Vector3(pos.x,0,pos.y)

## Drag the preview from its current position, keeping the grab offset.
func _begin_preview_drag(screen: Vector2) -> bool:
	if build_kind.is_empty():
		return false
	var origin := camera.project_ray_origin(screen)
	var direction := camera.project_ray_normal(screen)
	var half: Vector2 = career.yard_half_size(build_rotation)
	var bounds := AABB(_yard_world(build_position)-Vector3(half.x,0,half.y),Vector3(half.x*2,1.85,half.y*2))
	var hit: Variant = _ground_at(screen)
	if bounds.intersects_ray(origin,direction) == null or not hit is Vector3:
		return false
	preview_drag_offset = _yard_world(build_position)-Vector3(hit)
	preview_drag_recorded = false
	return true

func _remember_build_position() -> void:
	build_position_history.append({"position":build_position,"rotation":build_rotation})
	if build_position_history.size() > 16:
		build_position_history.pop_front()

func _undo_build_position() -> void:
	if build_position_history.is_empty() or build_kind.is_empty():
		return
	var previous: Dictionary = build_position_history.pop_back()
	build_position = previous.position
	build_rotation = int(previous.rotation)
	_focus_build_position()
	_draw_placement()

func _set_build_position(point: Vector3, remember: bool = true, snap_to_clear: bool = true) -> bool:
	var snapped: Vector2 = career.snap_yard(Vector2(point.x,point.z))
	var ignore := build_source_slot if build_moving else -1
	placement_aligned = false
	if snap_to_clear:
		var aligned: Vector2 = career.aligned_yard_position(snapped,build_rotation,ignore)
		placement_aligned = aligned != snapped
		snapped = aligned
	if snap_to_clear and not career.yard_position_valid(snapped,build_rotation,ignore):
		var nearby: Vector2 = career.available_yard_position(snapped,build_rotation,ignore)
		if nearby.distance_to(snapped) <= 0.9 and career.yard_position_valid(nearby,build_rotation,ignore):
			snapped = nearby
			placement_aligned = false
	if snapped != build_position:
		if remember:
			_remember_build_position()
		build_position = snapped
		_draw_placement()
		return true
	return false

## Move one grid cell in the direction seen on screen. Keep blocked positions
## visible so a controller player can move through a crowded yard deliberately.
func _nudge_placement(direction: Vector2) -> void:
	if build_kind.is_empty():
		return
	var origin := _yard_world(build_position)
	var screen_origin := camera.unproject_position(origin)
	var best := Vector3.RIGHT
	var score := -INF
	for axis: Vector3 in [Vector3.RIGHT,Vector3.LEFT,Vector3.FORWARD,Vector3.BACK]:
		var screen_axis := (camera.unproject_position(origin+axis)-screen_origin).normalized()
		var alignment := screen_axis.dot(direction)
		if alignment > score:
			score = alignment
			best = axis
	var point := origin+best*Career.YARD_GRID
	point.x = clampf(point.x,-4.5,4.5)
	point.z = clampf(point.z,-9.75 if career.open_build_slots() > 4 else -6.75,-5.75)
	if _set_build_position(point,true,false):
		_focus_build_position()

func _preview_building_at(screen: Vector2, use_drag_offset: bool = false) -> void:
	var hit: Variant = _ground_at(screen)
	if not hit is Vector3:
		return
	var point: Vector3 = hit
	if use_drag_offset:
		point += preview_drag_offset
	if _set_build_position(point,not use_drag_offset or not preview_drag_recorded) and use_drag_offset:
		preview_drag_recorded = true

func _home_zoom() -> float:
	if career.level() == 1:
		var size := get_window().size
		# Frame the first bed closely enough to see its crop and tap the soil.
		return 0.52 if size.x < size.y else START_ZOOM
	return HOME_ZOOM

func _home_focus() -> Vector3:
	if career.level() == 1:
		var size := get_window().size
		return Vector3(-3.8,0,-3.6) if size.x < size.y else START_HOME
	return FARM_HOME

## Frame every visible plot, including surveyed land, and the available yard.
func _overview_bounds() -> Rect2:
	var low := Vector2(INF,INF)
	var high := Vector2(-INF,-INF)
	for i in range(_visible_plot_count()):
		var point := Vector2(PLOT_POS[i].x,PLOT_POS[i].z)
		low = low.min(point-Vector2(1.6,1.5))
		high = high.max(point+Vector2(1.6,1.5))
	# Keep the homestead visible as a landmark when framing the playable land.
	low = low.min(Vector2(-8.6,-3.3))
	if career.level() >= 2:
		low = low.min(Vector2(-10.0,-10.9 if career.open_build_slots() > 4 else -7.8))
		high = high.max(Vector2(6.1,-4.7))
	return Rect2(low,high-low)

func _overview_center() -> Vector3:
	var bounds := _overview_bounds()
	var center := bounds.position + bounds.size * 0.5
	return Vector3(center.x,0,center.y)

## Fit the playable yard and fields inside the visible camera width and height.
func _overview_zoom() -> float:
	var viewport_size := get_viewport().get_visible_rect().size
	var aspect := viewport_size.x / maxf(1.0,viewport_size.y)
	var right := camera.global_basis.x
	var up := camera.global_basis.y
	var extent := _overview_bounds().size
	var width := absf(right.x)*extent.x + absf(right.z)*extent.y
	var height := absf(up.x)*extent.x + absf(up.z)*extent.y
	var size_needed := maxf(width / maxf(0.35,aspect) / 0.92,height / 0.72)
	return maxf(0.75,size_needed / farm_camera_size)

func _toggle_farm_overview() -> void:
	if driving or farm_working or not build_kind.is_empty() or is_instance_valid(overlay):
		return
	if overview_active:
		overview_active = false
		farm_zoom = previous_view_zoom
		farm_focus = previous_view_focus
	else:
		previous_view_zoom = farm_zoom
		previous_view_focus = farm_focus
		overview_focus = _overview_center()
		farm_focus = overview_focus
		overview_zoom_value = _overview_zoom()
		farm_zoom = overview_zoom_value
		overview_active = true
		_draw_overview_markers()
	_apply_farm_camera()
	_update_hud()

## Number the visible plots and survey future land in the map view.
func _draw_overview_markers() -> void:
	_clear(overview_markers)
	var borders: Array[Transform3D] = []
	for index in range(_visible_plot_count()):
		var at: Vector3 = PLOT_POS[index]
		if career.plots[index] == "locked" and index != _next_locked():
			for side in [-1,1]:
				borders.append(Transform3D(Basis.from_scale(Vector3(2.5,0.025,0.045)),at+Vector3(0,-0.075,side*1.20)))
				borders.append(Transform3D(Basis.from_scale(Vector3(0.045,0.025,2.4)),at+Vector3(side*1.25,-0.075,0)))
		var number := Label3D.new()
		number.text = str(index+1)
		number.font_size = 30
		number.pixel_size = 0.014
		number.outline_size = 7
		number.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		number.modulate = Color("#ffe09a") if career.plots[index] == "locked" else Color("#fff1c6")
		number.outline_modulate = Color("#294331")
		number.position = at+Vector3.UP*0.36
		number.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		overview_markers.add_child(number)
	if not borders.is_empty():
		var unit := BoxMesh.new()
		unit.size = Vector3.ONE
		unit.material = Models.material(Color("#82764d"),0.95)
		_instances(unit,borders,overview_markers,false)

## Find places even when their markers are small on a phone.
func _open_farm_map_list() -> void:
	if not overview_active or not _open_panel("Farm places"):
		return
	overlay_body.add_child(_catalog_label("Choose a numbered plot or building to bring it into view."))
	for state in ["ripe", "planted", "watered", "empty", "locked"]:
		for i in range(career.plots.size()):
			if career.plots[i] != state or (state == "locked" and i != _next_locked()):
				continue
			var status := {"ripe":"Ready to harvest", "planted":"Needs water", "watered":"Growing", "empty":"Ready to plant", "locked":"Next expansion"}
			var row := _button("Plot %d · %s" % [i+1, status[state]])
			row.pressed.connect(_focus_map_plot.bind(i))
			overlay_body.add_child(row)
	if not career.buildings.is_empty():
		overlay_body.add_child(_catalog_label("Buildings"))
		for building in career.buildings:
			var slot := int(building.slot)
			var kind := str(building.kind)
			var row := _button("%s · Spot %d" % [Career.BUILDINGS[kind].name, slot+1])
			row.pressed.connect(_focus_map_building.bind(slot))
			overlay_body.add_child(row)
	var back := _button("Return to previous view")
	back.pressed.connect(func() -> void:
		_close_workshop()
		_toggle_farm_overview()
	)
	overlay_body.add_child(back)

func _focus_map_plot(index: int) -> void:
	_close_workshop()
	_focus_from_overview(PLOT_POS[index])
	_select_plot(index)
	_refresh()

func _focus_map_building(slot: int) -> void:
	_close_workshop()
	_select_building(slot, true)
	_refresh()

## A tap in the overview opens a closer view of that object.
func _focus_from_overview(point: Vector3) -> void:
	if not overview_active:
		return
	overview_active = false
	farm_zoom = clampf(previous_view_zoom,0.55,0.9)
	farm_focus = Vector3(clampf(point.x,-8,8),0,clampf(point.z,-12,18))
	_apply_farm_camera()

func _apply_farm_camera() -> void:
	if not is_instance_valid(camera):
		return
	camera.position = farm_focus + Vector3(10,14,18)
	camera.size = farm_camera_size * farm_zoom
	camera_look = farm_focus
	camera.look_at(camera_look,Vector3.UP)
	var left_overview := overview_active and (farm_focus.distance_squared_to(overview_focus) > 0.01 or absf(farm_zoom-overview_zoom_value) > 0.01)
	if left_overview:
		overview_active = false
		_update_hud_details()
	overview_markers.visible = overview_active
	if left_overview:
		_update_hud()

func _move_farm_focus(delta: Vector3) -> void:
	farm_focus.x = clampf(farm_focus.x+delta.x,-8.0,8.0)
	farm_focus.z = clampf(farm_focus.z+delta.z,-12.0,18.0)
	_apply_farm_camera()

func _pan_farm(from: Vector2, to: Vector2) -> void:
	var a: Variant = _ground_at(from)
	var b: Variant = _ground_at(to)
	if a is Vector3 and b is Vector3:
		_move_farm_focus(a-b)

func _zoom_farm(factor: float, anchor: Vector2) -> void:
	if factor <= 0:
		return
	var before: Variant = _ground_at(anchor)
	farm_zoom = clampf(farm_zoom*factor,0.55,maxf(1.55,_overview_zoom()))
	_apply_farm_camera()
	var after: Variant = _ground_at(anchor)
	if before is Vector3 and after is Vector3:
		_move_farm_focus(before-after)

func _draw_yard_decor(skip: int = -1) -> void:
	var items: Array = []
	for i in range(career.yard_decor.size()):
		if i != skip:
			items.append(career.yard_decor[i])
	decor_surface.mesh = YardDecor.mesh_for(items)

func _open_yard_decor() -> void:
	if career.level() < 2 or decor_active or path_active:
		return
	if is_instance_valid(overlay):
		_close_workshop()
	_reset_yard_selection()
	if overview_active:
		_toggle_farm_overview()
	decor_old_focus = farm_focus
	decor_old_zoom = farm_zoom
	decor_active = true
	decor_mode = "planter"
	decor_styled_mode = ""
	decor_source = -1
	decor_point = null
	decor_rotation = 0
	decor_pointer = -2
	decor_pan_last = Vector2.INF
	farm_focus = Vector3(0,0,-7.4)
	farm_zoom = 0.85 if portrait else 0.72
	_apply_farm_camera()
	top_panel.hide()
	level_progress.hide()
	bottom_panel.hide()
	plot_selection_root.hide()
	plot_quick_button.hide()
	if is_instance_valid(yard_markers_root):
		yard_markers_root.hide()
	decor_panel = PanelContainer.new()
	decor_panel.add_theme_stylebox_override("panel",_style(Color("#f5f0dc"),16))
	decor_panel.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	decor_panel.offset_left = 14
	decor_panel.offset_right = -14
	decor_panel.offset_bottom = -12
	decor_panel.offset_top = -190
	decor_panel.grow_vertical = Control.GROW_DIRECTION_BEGIN
	hud.add_child(decor_panel)
	var column := VBoxContainer.new()
	decor_panel.add_child(column)
	decor_status = _catalog_label("")
	column.add_child(decor_status)
	var choices := HFlowContainer.new()
	column.add_child(choices)
	decor_choices.clear()
	for mode in ["planter","lamp","fence","move","remove","pan"]:
		var caption := str(YardDecor.SPECS[mode].name) if YardDecor.SPECS.has(mode) else str(mode).capitalize()
		var choice := _button(caption)
		_compact_button(choice)
		choice.pressed.connect(_set_decor_mode.bind(mode))
		choices.add_child(choice)
		decor_choices[mode] = choice
	var actions := HBoxContainer.new()
	column.add_child(actions)
	var done := _button("Done")
	done.pressed.connect(_close_yard_decor)
	actions.add_child(done)
	decor_turn = _button("Rotate")
	decor_turn.pressed.connect(func() -> void:
		decor_rotation = (decor_rotation+1)%4
		_update_decor_preview()
	)
	actions.add_child(decor_turn)
	decor_action = _button("Place")
	decor_action.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	decor_action.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	decor_action.pressed.connect(_commit_decor)
	actions.add_child(decor_action)
	_update_decor_preview()

func _set_decor_mode(mode: String) -> void:
	decor_mode = mode
	decor_source = -1
	decor_point = null
	decor_rotation = 0
	decor_pan_last = Vector2.INF
	_draw_yard_decor()
	_update_decor_preview()

func _decor_kind() -> String:
	if YardDecor.SPECS.has(decor_mode):
		return decor_mode
	if decor_source >= 0 and decor_source < career.yard_decor.size():
		return str(career.yard_decor[decor_source].kind)
	return ""

func _update_decor_preview() -> void:
	var kind := _decor_kind()
	var visible_now := not kind.is_empty() and decor_point is Vector2 and decor_mode != "pan"
	decor_ghost.visible = visible_now
	decor_ground.visible = visible_now
	var valid := false
	if visible_now:
		valid = career.decor_valid(kind,decor_point,decor_rotation,decor_source if decor_mode in ["move","remove"] else -1)
		if decor_ghost_kind != kind:
			decor_ghost.mesh = YardDecor.mesh_for([{"kind":kind,"position":Vector2.ZERO,"rotation":0}])
			decor_ghost_kind = kind
		var at: Vector2 = decor_point
		decor_ghost.position = Vector3(at.x,0,at.y)
		decor_ghost.rotation.y = float(decor_rotation)*PI/2.0
		var half: Vector2 = YardDecor.SPECS[kind].half
		decor_ground.scale = Vector3(half.x*2+0.08,0.015,half.y*2+0.08)
		decor_ground.position = Vector3(at.x,-0.015,at.y)
		decor_ground.rotation.y = decor_ghost.rotation.y
		decor_ground.material_override = decor_good if valid else decor_bad
	if not is_instance_valid(decor_status):
		return
	if decor_styled_mode != decor_mode:
		for mode in decor_choices:
			var button: Button = decor_choices[mode]
			button.add_theme_stylebox_override("normal",_style(Color("#edc45e") if mode == decor_mode else Color("#e5e9d6"),12))
		decor_styled_mode = decor_mode
	decor_turn.disabled = not visible_now or decor_mode == "remove"
	var placing := YardDecor.SPECS.has(decor_mode)
	var cost := int(YardDecor.SPECS[kind].cost) if not kind.is_empty() else 0
	decor_action.text = "Place · %d coins" % cost if placing else ("Move" if decor_mode == "move" else "Remove")
	decor_action.visible = decor_mode != "pan"
	decor_action.disabled = not visible_now or (decor_mode != "remove" and not valid) or (placing and (career.coins < cost or career.yard_decor.size() >= YardDecor.LIMIT))
	if decor_mode == "pan":
		decor_status.text = "Drag to move the view."
	elif decor_mode in ["move","remove"]:
		decor_status.text = "Tap a decoration to select it." if not visible_now else ("Drag to move the preview." if decor_mode == "move" else "Remove for %d coins back." % floori(cost/2.0))
	elif career.yard_decor.size() >= YardDecor.LIMIT:
		decor_status.text = "Decoration limit reached · remove one to place another."
	elif career.coins < cost:
		decor_status.text = "Need %d more coins." % (cost-career.coins)
	else:
		decor_status.text = "Tap or drag to position · %d coins each." % cost

func _commit_decor() -> void:
	if not decor_active or decor_action.disabled:
		return
	var note: String
	if decor_mode == "remove":
		note = career.remove_decor(decor_source)
	else:
		note = career.place_decor(_decor_kind(),decor_point,decor_rotation,decor_source if decor_mode == "move" else -1)
	career.save_game()
	decor_source = -1
	decor_point = null
	_draw_yard_decor()
	_update_decor_preview()
	decor_status.text = note

func _close_yard_decor() -> void:
	decor_active = false
	decor_pointer = -2
	decor_panel.queue_free()
	decor_panel = null
	decor_status = null
	decor_action = null
	decor_turn = null
	decor_choices.clear()
	decor_ghost.hide()
	decor_ground.hide()
	_draw_yard_decor()
	farm_focus = decor_old_focus
	farm_zoom = decor_old_zoom
	_apply_farm_camera()
	top_panel.show()
	level_progress.show()
	bottom_panel.show()
	plot_selection_root.show()
	if is_instance_valid(yard_markers_root):
		yard_markers_root.show()
	_draw_buildings()
	_update_hud()

func _decor_pointer_to(screen: Vector2, first: bool = false) -> void:
	if is_instance_valid(decor_panel) and decor_panel.get_global_rect().has_point(screen):
		decor_pan_last = Vector2.INF
		return
	if decor_mode == "pan":
		if decor_pan_last != Vector2.INF:
			_pan_farm(decor_pan_last,screen)
		decor_pan_last = screen
		return
	var hit: Variant = _ground_at(screen)
	if not hit is Vector3:
		return
	var point := career.snap_yard(Vector2(hit.x,hit.z))
	if decor_mode in ["move","remove"] and decor_source < 0:
		if not first:
			return
		var best := INF
		for i in range(career.yard_decor.size()):
			var item: Dictionary = career.yard_decor[i]
			if YardDecor.footprint(str(item.kind),item.position,int(item.rotation),0.16).has_point(Vector2(hit.x,hit.z)):
				var distance: float = Vector2(hit.x,hit.z).distance_squared_to(item.position)
				if distance < best:
					best = distance
					decor_source = i
		if decor_source >= 0:
			var selected_decor: Dictionary = career.yard_decor[decor_source]
			decor_point = selected_decor.position
			decor_rotation = int(selected_decor.rotation)
			_draw_yard_decor(decor_source if decor_mode == "move" else -1)
	elif decor_mode != "remove":
		decor_point = point
	_update_decor_preview()

func _draw_yard_paths(cells: Dictionary) -> void:
	path_surface.mesh = YardPaths.mesh_for(cells)

## Paint a draft on the real yard. Coins are charged only when it is applied.
func _open_yard_paths() -> void:
	if career.level() < 2 or path_active:
		return
	if is_instance_valid(overlay):
		_close_workshop()
	_reset_yard_selection()
	if overview_active:
		_toggle_farm_overview()
	path_old_focus = farm_focus
	path_old_zoom = farm_zoom
	path_active = true
	path_draft = career.yard_paths.duplicate()
	path_style = YardPaths.BRICK
	path_pointer = -2
	path_last = Vector2i(-1,-1)
	farm_focus = Vector3(0,0,-7.4)
	farm_zoom = 0.85 if portrait else 0.72
	_apply_farm_camera()
	top_panel.hide()
	level_progress.hide()
	bottom_panel.hide()
	plot_selection_root.hide()
	if is_instance_valid(yard_markers_root):
		yard_markers_root.hide()
	plot_quick_button.hide()
	path_panel = PanelContainer.new()
	path_panel.add_theme_stylebox_override("panel",_style(Color("#f5f0dc"),16))
	path_panel.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	path_panel.offset_left = 14
	path_panel.offset_right = -14
	path_panel.offset_bottom = -12
	path_panel.offset_top = -155
	path_panel.grow_vertical = Control.GROW_DIRECTION_BEGIN
	hud.add_child(path_panel)
	var column := VBoxContainer.new()
	path_panel.add_child(column)
	path_status = _catalog_label("")
	column.add_child(path_status)
	var styles := HBoxContainer.new()
	column.add_child(styles)
	path_styles.clear()
	for style in range(4):
		var choice := _button(["Brick","Stone","Erase","Pan"][style])
		choice.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		choice.pressed.connect(func() -> void:
			path_style = style
			path_pan_last = Vector2.INF
			_update_path_panel()
		)
		styles.add_child(choice)
		path_styles.append(choice)
	var actions := HBoxContainer.new()
	column.add_child(actions)
	var cancel := _button("Cancel")
	cancel.pressed.connect(_close_yard_paths.bind(false))
	actions.add_child(cancel)
	path_apply = _button("Apply paths")
	path_apply.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	path_apply.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	path_apply.pressed.connect(_close_yard_paths.bind(true))
	actions.add_child(path_apply)
	_update_path_panel()

func _path_cost() -> int:
	var changed := 0
	for id in path_draft:
		if not career.yard_paths.has(id) or int(career.yard_paths[id]) != int(path_draft[id]):
			changed += 1
	return changed * YardPaths.CELL_COST

func _update_path_panel() -> void:
	if not is_instance_valid(path_status):
		return
	var cost := _path_cost()
	path_status.text = ("Drag to move the view · %d coins" % cost if path_style == 3 else "Drag to paint · %d coins per tile · %d total" % [YardPaths.CELL_COST,cost]) if career.coins >= cost else "Need %d more coins · erase some tiles" % (cost-career.coins)
	path_apply.disabled = path_draft == career.yard_paths or cost > career.coins
	for i in range(path_styles.size()):
		path_styles[i].add_theme_stylebox_override("normal",_style(Color("#edc45e") if i == path_style else Color("#e5e9d6"),12))

func _close_yard_paths(apply: bool) -> void:
	if not path_active:
		return
	var cost := _path_cost()
	if apply and cost > career.coins:
		return
	if apply:
		career.coins -= cost
		career.yard_paths = path_draft.duplicate()
		career.save_game()
	path_active = false
	path_pointer = -2
	path_last = Vector2i(-1,-1)
	path_panel.queue_free()
	path_panel = null
	path_status = null
	path_apply = null
	path_styles.clear()
	_draw_yard_paths(career.yard_paths)
	_draw_buildings()
	farm_focus = path_old_focus
	farm_zoom = path_old_zoom
	_apply_farm_camera()
	top_panel.show()
	level_progress.show()
	bottom_panel.show()
	plot_selection_root.show()
	if is_instance_valid(yard_markers_root):
		yard_markers_root.visible = build_kind.is_empty()
	_update_hud("Paths updated · %d coins" % cost if apply else "Path editing canceled.")

func _paint_path(screen: Vector2) -> void:
	if is_instance_valid(path_panel) and path_panel.get_global_rect().has_point(screen):
		path_last = Vector2i(-1,-1)
		path_pan_last = Vector2.INF
		return
	if path_style == 3:
		if path_pan_last != Vector2.INF:
			_pan_farm(path_pan_last,screen)
		path_pan_last = screen
		return
	var hit: Variant = _ground_at(screen)
	if not hit is Vector3:
		path_last = Vector2i(-1,-1)
		return
	var point: Vector3 = hit
	var cell := YardPaths.cell_at(Vector2(point.x,point.z),career.open_build_slots() > 4)
	if cell.x < 0:
		path_last = Vector2i(-1,-1)
		return
	var start := path_last if path_last.x >= 0 else cell
	var steps := maxi(1,absi(cell.x-start.x)+absi(cell.y-start.y))
	var changed := false
	for i in range(steps+1):
		var at := Vector2(start).lerp(Vector2(cell),float(i)/steps).round()
		var id := YardPaths.key(Vector2i(at))
		if path_style == 2:
			changed = path_draft.erase(id) or changed
		elif int(path_draft.get(id,-1)) != path_style:
			path_draft[id] = path_style
			changed = true
	path_last = cell
	if changed:
		_draw_yard_paths(path_draft)
		_update_path_panel()

## Capture the rest of a stroke even if the pointer crosses the HUD.
func _capture_path_stroke(event: InputEvent) -> void:
	if path_pointer >= 0:
		if event is InputEventScreenDrag and event.index == path_pointer:
			_paint_path(event.position)
			get_viewport().set_input_as_handled()
		elif event is InputEventScreenTouch and event.index == path_pointer and not event.pressed:
			path_pointer = -2
			path_last = Vector2i(-1,-1)
			path_pan_last = Vector2.INF
			get_viewport().set_input_as_handled()
	elif path_pointer == -1:
		if event is InputEventMouseMotion:
			_paint_path(event.position)
			get_viewport().set_input_as_handled()
		elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed:
			path_pointer = -2
			path_last = Vector2i(-1,-1)
			path_pan_last = Vector2.INF
			get_viewport().set_input_as_handled()

func _unhandled_input(event: InputEvent) -> void:
	if is_instance_valid(build_tray):
		return
	if decor_active:
		if event is InputEventScreenTouch and event.pressed and decor_pointer == -2:
			decor_pointer = event.index
			_decor_pointer_to(event.position,true)
			get_viewport().set_input_as_handled()
		elif event is InputEventMouseButton and event.device != InputEvent.DEVICE_ID_EMULATION and event.pressed:
			if event.button_index == MOUSE_BUTTON_LEFT and decor_pointer == -2:
				decor_pointer = -1
				_decor_pointer_to(event.position,true)
			elif event.button_index in [MOUSE_BUTTON_WHEEL_UP,MOUSE_BUTTON_WHEEL_DOWN]:
				_zoom_farm(0.87 if event.button_index == MOUSE_BUTTON_WHEEL_UP else 1.15,event.position)
			get_viewport().set_input_as_handled()
		return
	if path_active:
		if event is InputEventScreenTouch and event.pressed and path_pointer == -2:
			path_pointer = event.index
			_paint_path(event.position)
			get_viewport().set_input_as_handled()
		elif event is InputEventMouseButton and event.device != InputEvent.DEVICE_ID_EMULATION and event.pressed:
			if event.button_index == MOUSE_BUTTON_LEFT and path_pointer == -2:
				path_pointer = -1
				_paint_path(event.position)
			elif event.button_index in [MOUSE_BUTTON_WHEEL_UP,MOUSE_BUTTON_WHEEL_DOWN]:
				_zoom_farm(0.87 if event.button_index == MOUSE_BUTTON_WHEEL_UP else 1.15,event.position)
			get_viewport().set_input_as_handled()
		return
	if plot_group_mode and not is_instance_valid(overlay):
		if event is InputEventScreenTouch and event.pressed:
			if group_paint_touch < 0 and _begin_group_paint(_plot_at_screen(event.position),event.position):
				group_paint_touch = event.index
				get_viewport().set_input_as_handled()
				return
		elif event is InputEventScreenDrag and event.index == group_paint_touch:
			_paint_group_to(event.position)
			get_viewport().set_input_as_handled()
			return
		elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
			if event.device == InputEvent.DEVICE_ID_EMULATION:
				get_viewport().set_input_as_handled()
				return
			if group_paint_touch < 0 and _begin_group_paint(_plot_at_screen(event.position),event.position):
				group_paint_mouse = true
				get_viewport().set_input_as_handled()
				return
		elif event is InputEventMouseMotion and group_paint_mouse:
			_paint_group_to(event.position)
			get_viewport().set_input_as_handled()
			return
	if driving or farm_working or not pending_hint.is_empty() or is_instance_valid(overlay):
		return
	if event is InputEventScreenTouch and event.pressed and _begin_field_command(event.position,event.index):
		get_viewport().set_input_as_handled()
		return
	if event is InputEventMouseButton and event.device != InputEvent.DEVICE_ID_EMULATION and event.button_index == MOUSE_BUTTON_LEFT and event.pressed and _begin_field_command(event.position,-2):
		get_viewport().set_input_as_handled()
		return
	if event is InputEventScreenTouch and event.pressed and _begin_task_swipe(event.position,event.index):
		get_viewport().set_input_as_handled()
		return
	if event is InputEventMouseButton and event.device != InputEvent.DEVICE_ID_EMULATION and event.button_index == MOUSE_BUTTON_LEFT and event.pressed and _begin_task_swipe(event.position,-2):
		get_viewport().set_input_as_handled()
		return
	if camera_returning:
		camera_returning = false
		_apply_farm_camera()
	if event is InputEventScreenTouch:
		var touch := event as InputEventScreenTouch
		if touch.pressed:
			touch_points[touch.index] = touch.position
			pointer_down = false
			if touch_points.size() == 1:
				touch_primary = touch.index
				touch_start = touch.position
				touch_moved = false
				_start_plot_hold(touch.position,touch.index)
			if touch_points.size() == 1 and build_kind.is_empty():
				touch_build_slot = _building_at_screen(touch.position)
				building_touch = touch.index if touch_build_slot >= 0 else -1
				touch_build_start = touch.position
				touch_build_pressed_at = Time.get_ticks_msec()
				# Arrange mode lets every building be dragged directly.
				touch_move_armed = touch_build_slot >= 0 and (layout_editing or touch_build_slot == selected_building_slot)
				if _begin_yard_drag(touch.position):
					yard_drag_touch = touch.index
					building_touch = -1
			if touch_points.size() == 1 and not build_kind.is_empty():
				if _begin_preview_drag(touch.position):
					preview_touch = touch.index
			if touch_points.size() >= 2:
				if yard_drag_touch >= 0:
					_finish_yard_drag()
				pinch_active = true
				touch_moved = true
				building_touch = -1
				touch_build_slot = -1
				touch_move_armed = false
				pointer_down = false
				preview_touch = -1
				dragging_preview = false
				if dragging_building:
					dragging_building = false
					_end_placement("Move canceled.")
		return
	if event is InputEventScreenDrag:
		var drag := event as InputEventScreenDrag
		if touch_points.has(drag.index):
			if drag.index == touch_primary and drag.position.distance_to(touch_start) > 8.0:
				touch_moved = true
			if pinch_active and touch_points.size() == 2:
				var points := touch_points.values()
				var old_distance: float = points[0].distance_to(points[1])
				touch_points[drag.index] = drag.position
				points = touch_points.values()
				var new_distance: float = points[0].distance_to(points[1])
				if old_distance > 8.0 and new_distance > 8.0:
					_zoom_farm(old_distance/new_distance,(points[0]+points[1])*0.5)
			else:
				var previous: Vector2 = touch_points[drag.index]
				touch_points[drag.index] = drag.position
				if drag.index == building_touch and build_kind.is_empty() and drag.position.distance_to(touch_build_start) > 12.0:
					var index := career.slot_building(touch_build_slot)
					if touch_move_armed and index >= 0:
						_start_placement(str(career.buildings[index].kind),true,touch_build_slot)
						if _begin_preview_drag(touch_build_start):
							preview_touch = drag.index
							dragging_building = true
					building_touch = -1
					touch_move_armed = false
				elif drag.index == building_touch and not touch_move_armed and drag.position.distance_to(touch_build_start) > 8.0:
					building_touch = -1
					touch_build_slot = -1
				if drag.index == yard_drag_touch:
					if touch_moved:
						_drag_yard_to(drag.position)
				elif drag.index == preview_touch and not build_kind.is_empty():
					_preview_building_at(drag.position,true)
				elif drag.index == touch_primary and touch_moved and not build_kind.is_empty():
					# Start a placement drag anywhere on the farm, including beside
					# a small preview that is hard to grab on a phone.
					preview_touch = drag.index
					preview_drag_offset = Vector3.ZERO
					preview_drag_recorded = false
					_preview_building_at(drag.position,true)
				elif touch_moved and building_touch < 0 and build_kind.is_empty():
					_pan_farm(previous,drag.position)
		return
	if event is InputEventMagnifyGesture:
		var magnify := event as InputEventMagnifyGesture
		_zoom_farm(1.0/maxf(0.01,magnify.factor),magnify.position)
		return
	if event is InputEventMouseButton:
		var mouse := event as InputEventMouseButton
		if not touch_points.is_empty():
			return
		if mouse.pressed and mouse.button_index in [MOUSE_BUTTON_WHEEL_UP,MOUSE_BUTTON_WHEEL_DOWN]:
			_zoom_farm(0.87 if mouse.button_index == MOUSE_BUTTON_WHEEL_UP else 1.15,mouse.position)
			return
		if mouse.button_index != MOUSE_BUTTON_LEFT or pinch_active:
			return
		if mouse.pressed:
			pointer_down = true
			pointer_moved = false
			pointer_start = mouse.position
			_start_plot_hold(mouse.position,-2)
			pointer_last = mouse.position
			pointer_build_slot = _building_at_screen(mouse.position) if build_kind.is_empty() else -1
			yard_drag_mouse = _begin_yard_drag(mouse.position)
			if yard_drag_mouse:
				pointer_build_slot = -1
			dragging_preview = _begin_preview_drag(mouse.position) if not build_kind.is_empty() else false
		elif pointer_down:
			pointer_down = false
			if not pointer_moved and not dragging_preview:
				_select_world_point(mouse.position)
		return
	if event is InputEventMouseMotion and pointer_down and not pinch_active and touch_points.is_empty():
		var motion := event as InputEventMouseMotion
		if motion.position.distance_to(pointer_start) > 8.0:
			pointer_moved = true
		if pointer_moved:
			if yard_drag_mouse:
				_drag_yard_to(motion.position)
				pointer_last = motion.position
				return
			if dragging_preview and not build_kind.is_empty():
				_preview_building_at(motion.position,true)
				pointer_last = motion.position
				return
			if not build_kind.is_empty():
				dragging_preview = true
				preview_drag_offset = Vector3.ZERO
				preview_drag_recorded = false
				_preview_building_at(motion.position,true)
				pointer_last = motion.position
				return
			if pointer_build_slot >= 0 and not dragging_building and build_kind.is_empty():
				var index := career.slot_building(pointer_build_slot)
				if index >= 0:
					_start_placement(str(career.buildings[index].kind),true,pointer_build_slot)
					_begin_preview_drag(pointer_start)
					dragging_building = true
			if dragging_building:
				_preview_building_at(motion.position,true)
			else:
				_pan_farm(pointer_last,motion.position)
		pointer_last = motion.position

func _select_world_point(point_in_view: Vector2) -> void:
	if rover_target_id > 0:
		var target := _plot_at_screen(point_in_view)
		if _rover_target_valid(target):
			rover_target_plot = target
			_refresh()
		else:
			_update_hud("Choose a green plot for this rover.")
		return
	if layout_editing and build_kind.is_empty():
		var slot := _building_at_screen(point_in_view)
		var index := career.slot_building(slot) if slot >= 0 else -1
		if index >= 0:
			_start_placement(str(career.buildings[index].kind),true,slot)
		return
	var origin := camera.project_ray_origin(point_in_view)
	var direction := camera.project_ray_normal(point_in_view)
	var hit: Variant = Plane(Vector3.UP,0).intersects_ray(origin,direction)
	if hit == null:
		return
	var point: Vector3 = hit
	if not build_kind.is_empty():
		_set_build_position(point)
		return
	if plot_group_mode:
		return
	var guide := _harvest_guide_at_screen(point_in_view)
	if guide >= 0:
		if career.plots[guide] == "empty":
			_select_plot(guide)
			_act(true)
		else:
			_tap_plot(guide)
		return
	var display := _display_product_at_screen(point_in_view)
	if not display.is_empty():
		_select_building(int(display.slot))
		_open_display_product(display.product)
		return
	if career.level() >= 2 and _first_free_build_slot() < 0 and career.yard_expansions < Career.YARD_EXPANSION_COSTS.size():
		var expand_at := _yard_expand_sign_position()
		if not camera.is_position_behind(expand_at) and camera.unproject_position(expand_at).distance_to(point_in_view) <= 32.0:
			_open_yard_expansion()
			return
	var project_slot := _project_tag_at_screen(point_in_view)
	if project_slot >= 0:
		_open_project_detail(project_slot)
		return
	var product_slot := _product_badge_at_screen(point_in_view)
	if product_slot >= 0:
		_collect_world_products(product_slot)
		return
	var field_task_slot := _building_task_at_screen(point_in_view)
	if field_task_slot >= 0:
		_run_building_field_task(field_task_slot)
		return
	var badge_plot := _task_badge_at_screen(point_in_view)
	if badge_plot >= 0:
		_tap_plot(badge_plot)
		return
	var rover_id := _parked_rover_at_screen(point_in_view)
	if rover_id > 0:
		_reset_yard_selection()
		_open_rover_dispatch(rover_id)
		return
	var building_slot := _building_at_screen(point_in_view)
	if building_slot >= 0:
		_select_building(building_slot)
		return
	if career.level() >= 2 and point.x >= -5.6 and point.x <= 5.6 and point.z >= -10.85 and point.z <= -4.7:
		if point.z < -7.8 and career.open_build_slots() <= 4:
			_open_yard_expansion()
			return
		var free_slot := -1
		var nearest := INF
		for slot in range(career.open_build_slots()):
			if career.slot_building(slot) >= 0:
				continue
			var distance: float = career.yard_center(slot).distance_squared_to(Vector2(point.x,point.z))
			if distance < nearest:
				free_slot = slot
				nearest = distance
		if free_slot >= 0:
			# On touch, tapping empty yard opens the building choices at that
			# location. The player chooses a design before spending anything.
			_select_yard_slot(free_slot,true,Vector2(point.x,point.z))
			if portrait and career.yard_position_valid(_selected_yard_point(),0):
				_open_build_hub()
		elif career.open_build_slots() < Career.BUILD_SLOTS:
			_open_yard_expansion()
		else:
			_update_hud("The building yard is full.")
		return
	for i in range(_visible_plot_count()):
		var delta: Vector3 = point - PLOT_POS[i]
		if absf(delta.x) <= 1.4 and absf(delta.z) <= 1.35:
			_tap_plot(i)
			return

func _yard_expand_sign_position() -> Vector3:
	return Vector3(0,0.38,-11.10 if career.open_build_slots() > 4 else -8.05)

## Show the first available plot for each job; other beds remain directly tappable.
func _task_badge_indices() -> Array[int]:
	var markers: Array[int] = []
	# The first harvest guide supplies its own interactive badge.
	if _first_harvest_plot() >= 0:
		return markers
	var ripe := false
	var dry := false
	for index in range(_visible_plot_count()):
		var state: String = career.plots[index]
		if state == "ripe" and not ripe:
			markers.append(index)
			ripe = true
		elif state == "planted" and not dry and career.building_level("irrigation") < 2 and career.next_weather() != Career.RAIN:
			markers.append(index)
			dry = true
	return markers

## Match the visible billboard rather than its ground projection, especially on touch.
func _task_badge_at_screen(screen: Vector2) -> int:
	if not is_instance_valid(camera):
		return -1
	var best := -1
	var distance := INF
	for index in _task_badge_indices():
		var world: Vector3 = PLOT_POS[index]+TASK_BADGE_OFFSET
		if camera.is_position_behind(world):
			continue
		var center := camera.unproject_position(world)
		var edge := camera.unproject_position(world+camera.global_basis.x*0.30)
		# Give small phone billboards a finger-sized hit area. Pick the nearest
		# marker when neighboring hit areas overlap.
		var radius := clampf(center.distance_to(edge),30.0 if portrait else 18.0,42.0 if portrait else 36.0)
		var d := center.distance_to(screen)
		if d <= radius and d < distance:
			best = index
			distance = d
	return best

## Match the projected seed handle, including nearby empty beds during a drag.
func _seed_handle_at_screen(screen: Vector2, selected_only: bool = true) -> int:
	if not is_instance_valid(camera) or career.level() < 2:
		return -1
	var best := -1
	var distance := INF
	for index in range(_visible_plot_count()):
		if career.plots[index] != "empty" or (selected_only and index != selected):
			continue
		var world: Vector3 = PLOT_POS[index]+TASK_BADGE_OFFSET
		if camera.is_position_behind(world):
			continue
		var center := camera.unproject_position(world)
		var edge := camera.unproject_position(world+camera.global_basis.x*0.30)
		var radius := clampf(center.distance_to(edge),30.0 if portrait else 18.0,42.0 if portrait else 36.0)
		var d := center.distance_to(screen)
		if d <= radius and d < distance:
			best = index
			distance = d
	return best

## Drag from a water or harvest marker to mark more tasks of the same kind.
## Work is committed on release; starting on open ground still pans the farm.
func _begin_task_swipe(screen: Vector2, pointer: int) -> bool:
	if task_swipe_pointer != -3 or camera_returning or overview_active or layout_editing or plot_group_mode or not build_kind.is_empty() or _must_sell_crops() or career.can_level_up() or career.delivery_ready():
		return false
	if _project_tag_at_screen(screen) >= 0 or _product_badge_at_screen(screen) >= 0 or _building_task_at_screen(screen) >= 0:
		return false
	var index := _task_badge_at_screen(screen)
	if index < 0 and manual_plot_selection and selected_yard_slot < 0 and selected_building_slot < 0:
		index = _seed_handle_at_screen(screen)
		if index >= 0 and career.coins < career.seed_cost(index):
			return false
	if index < 0:
		return false
	var state: String = career.plots[index]
	if state == "empty" and career.level() < 2:
		return false
	var kind := 0 if state == "planted" else 1
	# A fitted rover should handle its own work through its tested program.
	if state != "empty" and _can_rover_work(kind):
		return false
	task_swipe_pointer = pointer
	task_swipe_start = screen
	task_swipe_last = screen
	task_swipe_state = state
	task_swipe_indices = [index]
	task_swipe_moved = false
	return true

func _mark_task_swipe(index: int) -> void:
	if not is_instance_valid(task_swipe_root):
		return
	var at: Vector3 = PLOT_POS[index]
	var tint := Models.material(Color("#b6e46d") if task_swipe_state == "empty" else (Color("#75c8ed") if task_swipe_state == "planted" else Color("#edc45e")),0.8)
	for side in [-1,1]:
		Models.box(task_swipe_root,Vector3(2.72,0.025,0.06),at+Vector3(0,0.065,side*1.32),tint)
		Models.box(task_swipe_root,Vector3(0.06,0.025,2.64),at+Vector3(side*1.38,0.065,0),tint)

func _move_task_swipe(screen: Vector2) -> void:
	if not task_swipe_moved and screen.distance_to(task_swipe_start) < 12.0:
		return
	if not task_swipe_moved:
		task_swipe_moved = true
		task_swipe_root = Node3D.new()
		plot_selection_root.get_parent().add_child(task_swipe_root)
		_mark_task_swipe(task_swipe_indices[0])
		# Keep the cost and release action visible while painting across the map.
		task_swipe_hint = PanelContainer.new()
		task_swipe_hint.mouse_filter = Control.MOUSE_FILTER_IGNORE
		task_swipe_hint.add_theme_stylebox_override("panel",_style(Color("#243c30"),10))
		task_swipe_hint_label = Label.new()
		task_swipe_hint_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
		task_swipe_hint_label.add_theme_color_override("font_color",Color("#fff1c6"))
		task_swipe_hint.add_child(task_swipe_hint_label)
		hud.add_child(task_swipe_hint)
	var budget_limit := false
	var steps := clampi(ceili(task_swipe_last.distance_to(screen)/12.0),1,32)
	for step in range(1,steps+1):
		var point := task_swipe_last.lerp(screen,float(step)/float(steps))
		var index := _seed_handle_at_screen(point,false) if task_swipe_state == "empty" else _task_badge_at_screen(point)
		if index < 0 and task_swipe_state != "empty":
			index = _plot_at_screen(point)
		if index >= 0 and career.plots[index] == task_swipe_state and not index in task_swipe_indices:
			if task_swipe_state == "empty":
				var cost := career.seed_cost(index)
				for marked in task_swipe_indices:
					cost += career.seed_cost(marked)
				if cost > career.coins:
					budget_limit = true
					continue
			task_swipe_indices.append(index)
			_mark_task_swipe(index)
	task_swipe_last = screen
	if is_instance_valid(task_swipe_hint):
		var count := task_swipe_indices.size()
		if task_swipe_state == "empty":
			var cost := 0
			for index in task_swipe_indices:
				cost += career.seed_cost(index)
			task_swipe_hint_label.text = "%d plots · %d coins\n%s" % [count,cost,"Budget limit" if budget_limit else "Release to review"]
		else:
			task_swipe_hint_label.text = "%s %d plots\nRelease to finish" % ["Water" if task_swipe_state == "planted" else "Harvest",count]
		task_swipe_hint.reset_size()
		var bounds := get_viewport().get_visible_rect().size
		var hint_size := task_swipe_hint.get_combined_minimum_size()
		task_swipe_hint.position = Vector2(clampf(screen.x+14,4,maxf(4,bounds.x-hint_size.x-4)),clampf(screen.y-hint_size.y-18,4,maxf(4,bounds.y-hint_size.y-4)))

func _end_task_swipe(commit: bool) -> void:
	var indices := task_swipe_indices.duplicate()
	var state := task_swipe_state
	var moved := task_swipe_moved
	task_swipe_pointer = -3
	task_swipe_indices.clear()
	task_swipe_state = ""
	task_swipe_moved = false
	if is_instance_valid(task_swipe_root):
		task_swipe_root.hide()
		task_swipe_root.queue_free()
	task_swipe_root = null
	if is_instance_valid(task_swipe_hint):
		task_swipe_hint.hide()
		task_swipe_hint.queue_free()
	task_swipe_hint = null
	task_swipe_hint_label = null
	if not commit or indices.is_empty() or driving or farm_working or is_instance_valid(overlay) or not build_kind.is_empty():
		return
	if moved and state == "empty":
		# Seed spending requires the same explicit cost review as plot selection.
		if career.level() >= 2:
			_begin_plot_group()
			plot_group.assign(indices)
			_draw_plot_selection()
			_update_hud()
		return
	if not moved or indices.size() == 1:
		if career.plots[indices[0]] == state:
			_tap_plot(indices[0])
		return
	var previous: Array = career.plots.duplicate()
	var old_coins: int = career.coins
	var old_crates: int = career.crates
	var count := 0
	for index in indices:
		if career.plots[index] != state:
			continue
		if state == "planted":
			career.water(index)
		else:
			career.harvest(index)
		count += 1
	if count > 0:
		_clear_yard_selection()
		selected = indices.back()
		manual_plot_selection = true
		plot_quick_requested = false
		plot_caption_dirty = true
		career.save_game()
		_refresh(("Watered" if state == "planted" else "Harvested") + " %d plots." % count)
		_show_changes(previous,old_coins,old_crates)

## Construction captions are world controls too. Match their billboard position
## so a player can inspect a project without selecting its foundation first.
func _project_tag_at_screen(screen: Vector2) -> int:
	if not is_instance_valid(camera):
		return -1
	var best := -1
	var distance := INF
	for slot in project_tags:
		var tag: Label3D = project_tags[slot]
		if not is_instance_valid(tag) or tag.is_queued_for_deletion() or camera.is_position_behind(tag.global_position):
			continue
		var center := camera.unproject_position(tag.global_position)
		var d := center.distance_to(screen)
		# The caption is wider than a square icon, especially with a timer.
		if absf(center.x-screen.x) <= 64.0 and absf(center.y-screen.y) <= 20.0 and d < distance:
			best = int(slot)
			distance = d
	return best

## The workshop queue is shared; its first completed workshop shows the badge.
## The front rack belongs to the first completed workshop, as in the yard model.
func _display_product_at_screen(screen: Vector2) -> Dictionary:
	if not is_instance_valid(camera):
		return {}
	var nearest: Dictionary = {}
	var distance := 27.0 if portrait else 20.0
	for item in career.buildings:
		if str(item.kind) != "workshop" or int(item.get("days_left",0)) > 0 or int(item.get("level",0)) < 1:
			continue
		var slot := int(item.slot)
		var model: Node3D = building_models.get(slot)
		if not is_instance_valid(model):
			continue
		var display: Array = career.workshop_display(slot)
		for index in range(display.size()):
			var world := model.to_global(Vector3(-0.24+float(index)*0.24,0.29,0.91))
			if camera.is_position_behind(world):
				continue
			var d := camera.unproject_position(world).distance_to(screen)
			if d <= distance:
				nearest = {"slot":slot,"product":display[index]}
				distance = d
	return nearest

## Inspect a product directly from its jar on the workshop rack.
func _open_display_product(design: Dictionary) -> void:
	var product := design.duplicate(true)
	var quote: Dictionary = career.blend_quote(product.mix,str(product.pack),str(product.process),_selected_production_slot())
	if quote.is_empty() or not _open_panel(str(product.name)):
		return
	var row := HBoxContainer.new()
	overlay_body.add_child(row)
	row.add_child(_blend_jar(product.mix,str(product.pack),str(product.label),str(product.name),str(product.process),1.3))
	var info := VBoxContainer.new()
	info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(info)
	var ingredients: Array[String] = []
	for crop in range(Career.CROP_NAMES.size()):
		if int(product.mix[crop]) > 0:
			ingredients.append("%d %s" % [int(product.mix[crop]),Career.CROP_NAMES[crop]])
	info.add_child(_catalog_label(", ".join(ingredients)))
	info.add_child(_catalog_label("%s · %s jar" % [str(product.process).capitalize(),str(product.pack).capitalize()]))
	info.add_child(_catalog_label("Sale ~%d coins" % int(quote.sale.net)))
	var make := _button("Make again · %d coins" % int(quote.fee))
	make.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	make.disabled = career.blend_batch_limit(product.mix,str(product.pack),str(product.process),_selected_production_slot()) < 1
	make.pressed.connect(func() -> void:
		_close_workshop()
		_queue_product_design(product)
	)
	overlay_body.add_child(make)
	if make.disabled:
		overlay_body.add_child(_catalog_label("Check crop stock, coins and production queue space."))
	var edit := _button("Edit recipe")
	edit.pressed.connect(func() -> void:
		_close_workshop()
		_open_blend_workshop()
		if blend_panel_open:
			blend_draft_name = str(product.name)
			blend_name_custom = true
			blend_draft_mix = product.mix.duplicate()
			blend_draft_pack = str(product.pack)
			blend_draft_label = str(product.label)
			blend_draft_process = str(product.process)
			_fill_blend_workshop()
	)
	overlay_body.add_child(edit)

func _product_badge_at_screen(screen: Vector2) -> int:
	if not is_instance_valid(camera):
		return -1
	var nearest := -1
	var best_distance := INF
	for item in career.buildings:
		if str(item.kind) != "workshop" or int(item.get("days_left",0)) > 0 or int(item.get("level",0)) < 1:
			continue
		var slot := int(item.slot)
		if int(career.workshop_job_summary(slot).ready) <= 0:
			continue
		var world := _yard_world(career.building_position(slot))+Vector3.UP*PRODUCT_BADGE_HEIGHT
		if camera.is_position_behind(world):
			continue
		var center := camera.unproject_position(world)
		var edge := camera.unproject_position(world+camera.global_basis.x*0.30)
		var radius := clampf(center.distance_to(edge),18.0,36.0)
		var caption := camera.unproject_position(world+Vector3.UP*0.50)
		var distance := minf(center.distance_to(screen),caption.distance_to(screen))
		if distance <= radius and distance < best_distance:
			nearest = slot
			best_distance = distance
	return nearest

## Point to an idle workshop that can actually make a product with current stock.
## Show one invitation at a time so the farm stays readable.
func _workshop_make_slot() -> int:
	if career.crates < 2:
		return -1
	for item in career.buildings:
		if str(item.kind) != "workshop" or int(item.get("level",0)) < 1 or int(item.get("days_left",0)) > 0:
			continue
		var slot := int(item.slot)
		var jobs: Dictionary = career.workshop_job_summary(slot)
		if int(jobs.ready) > 0 or int(jobs.running) > 0:
			continue
		for first in range(Career.CROP_NAMES.size()):
			for second in range(first,Career.CROP_NAMES.size()):
				var mix: Array = [0,0,0]
				mix[first] += 1
				mix[second] += 1
				var process := "dried" if first == second else "fresh"
				if career.blend_batch_limit(mix,"standard",process,slot) > 0:
					return slot
	return -1

## Shared field jobs use the first completed station of each type.
func _building_task_slot(kind: String) -> int:
	if kind == "workshop":
		return _workshop_make_slot()
	if kind == "irrigation" and not career.plots.has("planted"):
		return -1
	if kind == "harvest" and not career.plots.has("ripe"):
		return -1
	for item in career.buildings:
		if str(item.kind) == kind and int(item.get("days_left",0)) == 0 and int(item.get("level",0)) > 0:
			return int(item.slot)
	return -1

func _building_task_at_screen(screen: Vector2) -> int:
	if not is_instance_valid(camera):
		return -1
	for kind in ["irrigation","harvest","workshop"]:
		var slot := _building_task_slot(kind)
		if slot < 0:
			continue
		var world := _yard_world(career.building_position(slot))+Vector3.UP*PRODUCT_BADGE_HEIGHT
		if camera.is_position_behind(world):
			continue
		var center := camera.unproject_position(world)
		var edge := camera.unproject_position(world+camera.global_basis.x*0.30)
		var radius := clampf(center.distance_to(edge),30.0 if portrait else 18.0,42.0 if portrait else 36.0)
		if center.distance_to(screen) <= radius or camera.unproject_position(world+Vector3.UP*0.50).distance_to(screen) <= radius*0.7:
			return slot
	return -1

## Show the service moving between its building and the plots it actually changed.
## One short lived batch keeps the effect inexpensive on phones.
func _field_service_trails(origin: Vector3, previous: Array, kind: String) -> void:
	if not is_instance_valid(feedback_root) or not feedback_root.is_inside_tree():
		return
	var paths: Array[Vector3] = []
	var wanted := "planted" if kind == "irrigation" else "ripe"
	for i in range(mini(previous.size(),career.plots.size())):
		if previous[i] != wanted or career.plots[i] == wanted:
			continue
		var plot: Vector3 = PLOT_POS[i] + Vector3.UP*0.22
		var station := origin + Vector3.UP*0.75
		paths.append(station if kind == "irrigation" else plot)
		paths.append(plot if kind == "irrigation" else station)
		if paths.size() >= 16:
			break
	if paths.is_empty():
		return
	if feedback_root.get_child_count() >= 12:
		feedback_root.get_child(0).free()
	var effect := MultiMeshInstance3D.new()
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.mesh = feedback_particle
	batch.instance_count = int(paths.size()/2)*5
	effect.multimesh = batch
	effect.material_override = Models.material(Color("#75c8ed") if kind == "irrigation" else Color("#edc45e"),0.55)
	effect.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	feedback_root.add_child(effect)
	_animate_service_trails(0.0,batch,paths,kind)
	var tween := effect.create_tween()
	tween.tween_method(_animate_service_trails.bind(batch,paths,kind),0.0,1.0,0.85)
	tween.finished.connect(effect.queue_free)

func _animate_service_trails(progress: float, batch: MultiMesh, paths: Array[Vector3], kind: String) -> void:
	for i in range(batch.instance_count):
		var path := int(i/5)
		var t := clampf(progress*1.35-float(i%5)*0.075,0.0,1.0)
		var point := paths[path*2].lerp(paths[path*2+1],t)
		point.y += sin(t*PI)*minf(1.6,0.65+paths[path*2].distance_to(paths[path*2+1])*0.055)
		var size := maxf(0.001,1.8*sin(t*PI))
		var shape := Vector3(0.8,1.6,0.8) if kind == "irrigation" else Vector3.ONE
		batch.set_instance_transform(i,Transform3D(Basis.IDENTITY.scaled(shape*size),point))

func _run_building_field_task(slot: int) -> void:
	if driving or farm_working or not pending_hint.is_empty() or is_instance_valid(overlay) or not build_kind.is_empty():
		return
	var index := career.slot_building(slot)
	if index < 0:
		return
	var building: Dictionary = career.buildings[index]
	var kind := str(building.kind)
	if kind == "workshop" and slot == _workshop_make_slot():
		_select_building(slot)
		_open_blend_workshop()
		return
	if kind not in ["irrigation","harvest"] or int(building.level) < 1 or int(building.get("days_left",0)) > 0:
		return
	var state := "planted" if kind == "irrigation" else "ripe"
	if not career.plots.has(state):
		return
	var previous: Array = career.plots.duplicate()
	var coins_before := career.coins
	var crates_before := career.crates
	var origin := _yard_world(career.building_position(slot))
	var note: String = career.work_plots(state)
	career.save_game()
	_refresh(note)
	_feedback_burst(origin, "water" if kind == "irrigation" else "harvest", "Watering" if kind == "irrigation" else "Harvesting")
	_field_service_trails(origin,previous,kind)
	_show_changes(previous,coins_before,crates_before,origin)

## Collect completed batches into storage. Selling remains a separate choice
## on the selected workshop, including buyer deliveries.
func _collect_world_products(slot: int) -> void:
	# A badge advertising a buyer delivery sells exactly the quoted job.
	# Recheck the offer in case the day or the balance changed since drawing.
	if world_delivery_actions.has(slot):
		var offer: Dictionary = world_delivery_actions[slot]
		var current := _ready_world_delivery(slot)
		if current.is_empty() or current != offer:
			_refresh("Buyer offer changed. Tap the workshop to review it.")
			return
		var delivered: String = career.deliver_ready_blend(int(offer.index))
		career.save_game()
		_feedback_burst(_yard_world(career.building_position(slot)),"sale","+%d coins" % int(offer.net))
		_refresh(delivered)
		return
	_select_building(slot)
	var note: String = career.collect_ready_blends(slot)
	if note == "No ready batches fit in storage.":
		_open_workshop_batches()
		return
	career.save_game()
	_feedback_burst(_yard_world(career.building_position(slot)),"ready","Collected")
	_refresh(note)

## Quote the first ready job matching today's buyer for this workshop.
func _ready_world_delivery(slot: int) -> Dictionary:
	var buyer := _workshop_buyer_batch(slot)
	if buyer.is_empty() or not bool(buyer.ready):
		return {}
	var index := int(buyer.index)
	var job: Dictionary = career.blend_jobs[index]
	var quote := career.blend_delivery_quote(job.lot,int(job.count))
	return {"index":index,"lot":job.lot.duplicate(true),"count":int(job.count),"net":int(quote.net)}

func _update_plot_quick_button() -> void:
	if not is_instance_valid(plot_quick_button):
		return
	# The first harvest has one clear world action, even before a plot is tapped.
	var guide := _first_harvest_plot()
	var guide_available := guide >= 0 and is_instance_valid(camera) and not driving and not farm_working and pending_hint.is_empty() and not is_instance_valid(overlay) and not is_instance_valid(build_tray) and build_kind.is_empty() and selected_yard_slot < 0 and selected_building_slot < 0 and not plot_group_mode and not layout_editing
	if is_instance_valid(harvest_guide_label):
		harvest_guide_label.visible = not overview_active
	# When the guide is already selected, its world sign is enough. The
	# action card supplies the large button without a duplicate floating one.
	if guide_available and guide == selected:
		plot_quick_button.hide()
		return
	if guide_available:
		var point: Vector3 = PLOT_POS[guide] + Vector3.UP*0.68
		var screen := camera.unproject_position(point)
		var viewport_size := get_viewport().get_visible_rect().size
		var safe := _farm_world_safe_rect(viewport_size)
		if not camera.is_position_behind(point) and safe.has_point(screen):
			var caption := "Plant · %d coins" % career.seed_cost(guide) if career.plots[guide] == "empty" else ("Water crop" if career.plots[guide] == "planted" else "Harvest crop")
			if plot_quick_button.text != caption:
				plot_quick_button.text = caption
				plot_quick_button.reset_size()
			if _position_world_action(plot_quick_button,screen,viewport_size,safe):
				if is_instance_valid(harvest_guide_label):
					harvest_guide_label.hide()
				return
	# Touch uses the action card; keep the selected plot unobstructed.
	# Suggested tasks already have a primary action in the card. Show a
	# floating shortcut only after the player deliberately selects a plot.
	if not manual_plot_selection or is_instance_valid(build_tray) or path_active or decor_active or portrait or plot_group_mode or career.level() == 1:
		plot_quick_button.hide()
		return
	var available := not layout_editing and plot_quick_requested and is_instance_valid(camera) and not driving and not farm_working and pending_hint.is_empty() and not is_instance_valid(overlay) and build_kind.is_empty() and selected_yard_slot < 0 and selected_building_slot < 0 and selected >= 0 and selected < career.plots.size()
	if not available or _must_sell_crops() or career.can_level_up() or career.delivery_ready():
		plot_quick_button.hide()
		return
	var caption := _plot_quick_caption(selected)
	if caption.is_empty():
		plot_quick_button.hide()
		return
	var point: Vector3 = PLOT_POS[selected] + Vector3.UP * 0.3
	var screen := camera.unproject_position(point)
	var viewport_size := get_viewport().get_visible_rect().size
	var safe := _farm_world_safe_rect(viewport_size)
	if camera.is_position_behind(point) or not safe.has_point(screen):
		plot_quick_button.hide()
		return
	if plot_quick_button.text != caption:
		plot_quick_button.text = caption
		plot_quick_button.reset_size()
	_position_world_action(plot_quick_button,screen,viewport_size,safe)

func _plot_quick_caption(index: int) -> String:
	if index != selected:
		return _compute_plot_quick_caption(index)
	if plot_caption_dirty:
		plot_caption_value = _compute_plot_quick_caption(index)
		plot_caption_dirty = false
	return plot_caption_value

func _compute_plot_quick_caption(index: int) -> String:
	# The action bar offers a mixed shift when several kinds of work are ready.
	if plot_quick_batch and tend_shortcut:
		return ""
	match career.plots[index]:
		"empty":
			if plot_quick_batch and index == selected:
				var batch := _batch_action()
				if not batch.is_empty() and batch.state == "empty":
					return _batch_label(batch)
			var cost: int = career.seed_cost(index)
			if career.coins >= cost:
				return "Plant %s · %d" % [Career.CROP_NAMES[career.crop_for_plot(index)],cost]
		"watered":
			return "Advance day · %d upkeep" % career.upkeep_today()
		"locked":
			if index == _next_locked() and career.sales > 0 and career.level() >= Career.PLOT_LEVELS[index] and career.coins >= Career.PLOT_COSTS[index]:
				return "Expand · %d coins" % Career.PLOT_COSTS[index]
	return ""

func _use_plot_quick_action() -> void:
	if driving or farm_working or not pending_hint.is_empty() or is_instance_valid(overlay) or not build_kind.is_empty() or selected_yard_slot >= 0 or selected_building_slot >= 0:
		return
	var guide := _first_harvest_plot()
	if guide >= 0:
		if career.plots[guide] == "empty":
			_select_plot(guide)
			_act(true)
		else:
			_tap_plot(guide)
		return
	if selected < 0 or selected >= career.plots.size() or _must_sell_crops() or career.can_level_up() or career.delivery_ready() or _plot_quick_caption(selected).is_empty():
		return
	_act(not plot_quick_batch or career.plots[selected] != "empty")

func _group_plot_available(index: int) -> bool:
	return index >= 0 and index < career.plots.size() and career.plots[index] in ["empty","planted","ripe"]

## Hold a plot to paint a selection without opening the plot tools first.
## Moving immediately still pans the camera.
func _start_plot_hold(screen: Vector2, pointer: int) -> void:
	plot_hold_index = -1
	if career.level() < 2 or overview_active or layout_editing or plot_group_mode or not build_kind.is_empty():
		return
	if not _farm_world_safe_rect(get_viewport().get_visible_rect().size).has_point(screen):
		return
	var index := _plot_at_screen(screen)
	if _group_plot_available(index):
		plot_hold_index = index
		plot_hold_pointer = pointer
		plot_hold_started = Time.get_ticks_msec()

func _update_plot_hold() -> void:
	if plot_hold_index < 0:
		return
	var touch := plot_hold_pointer >= 0
	var held := touch_points.has(plot_hold_pointer) and not touch_moved and not pinch_active if touch else pointer_down and not pointer_moved
	if not held or driving or farm_working or is_instance_valid(overlay) or not build_kind.is_empty() or plot_group_mode:
		plot_hold_index = -1
		return
	if Time.get_ticks_msec()-plot_hold_started < 450:
		return
	var index := plot_hold_index
	var pointer := plot_hold_pointer
	var screen: Vector2 = touch_start if touch else pointer_start
	plot_hold_index = -1
	selected = index
	_begin_plot_group()
	group_paint_add = true
	group_paint_last = screen
	if touch:
		group_paint_touch = pointer
		touch_points.clear()
		touch_primary = -1
		building_touch = -1
		touch_move_armed = false
	else:
		group_paint_mouse = true
		pointer_down = false

func _begin_plot_group() -> void:
	if driving or farm_working or career.level() < 2:
		return
	_clear_yard_selection()
	plot_group_mode = true
	plot_group.clear()
	if _group_plot_available(selected):
		plot_group.append(selected)
	_refresh("Drag across plots to mark them. Review the cost, then work selected.")

func _end_plot_group() -> void:
	plot_group_mode = false
	plot_group.clear()
	group_paint_touch = -1
	group_paint_mouse = false
	_refresh()

func _toggle_group_plot(index: int) -> void:
	if not _group_plot_available(index):
		return
	selected = index
	if index in plot_group:
		plot_group.erase(index)
	else:
		plot_group.append(index)
	_draw_plot_selection()
	_update_hud()

func _toggle_all_group_plots() -> void:
	var all: Array[int] = []
	for index in range(career.plots.size()):
		if _group_plot_available(index):
			all.append(index)
	if plot_group.size() == all.size():
		plot_group.clear()
	else:
		plot_group.assign(all)
	_draw_plot_selection()
	_update_hud()

## Prefer existing crops; otherwise select only plots with affordable seeds.
func _select_ready_plots() -> void:
	if not plot_group_mode:
		return
	plot_group.clear()
	for index in range(career.plots.size()):
		if career.plots[index] in ["ripe","planted"]:
			plot_group.append(index)
	if plot_group.is_empty():
		var budget: int = career.coins
		for index in range(career.plots.size()):
			if career.plots[index] == "empty" and career.seed_cost(index) <= budget:
				plot_group.append(index)
				budget -= career.seed_cost(index)
	_draw_plot_selection()
	_update_hud()

func _apply_plot_group() -> void:
	var plan: Dictionary = career.selected_plot_plan(plot_group)
	if career.coins < int(plan.cost) or plan.harvest.size()+plan.water.size()+plan.plant.size() == 0:
		return
	var previous: Array = career.plots.duplicate()
	var coins_before: int = career.coins
	var crates_before: int = career.crates
	var note: String = career.work_selected_plots(plot_group)
	plot_group_mode = false
	plot_group.clear()
	career.save_game()
	_refresh(note)
	_show_changes(previous,coins_before,crates_before)

func _plot_at_screen(screen: Vector2) -> int:
	if not is_instance_valid(camera):
		return -1
	var hit: Variant = Plane(Vector3.UP,0).intersects_ray(camera.project_ray_origin(screen),camera.project_ray_normal(screen))
	if not hit is Vector3:
		return -1
	for index in range(_visible_plot_count()):
		var delta: Vector3 = Vector3(hit)-PLOT_POS[index]
		if absf(delta.x) <= 1.4 and absf(delta.z) <= 1.35:
			return index
	return -1

func _begin_group_paint(index: int, screen: Vector2) -> bool:
	if not _group_plot_available(index):
		return false
	group_paint_add = not index in plot_group
	group_paint_last = screen
	_toggle_group_plot(index)
	return true

## Dragging from the selected plot starts the same priced selection used by
## the group tool. Drag open ground to pan instead.
func _start_direct_plot_paint(event: InputEvent) -> bool:
	if plot_hold_index < 0 or plot_hold_index != selected or plot_group_mode or driving or farm_working or is_instance_valid(overlay) or not build_kind.is_empty() or layout_editing or selected_yard_slot >= 0 or selected_building_slot >= 0:
		return false
	var screen := Vector2.ZERO
	var start := Vector2.ZERO
	var pointer := plot_hold_pointer
	if event is InputEventScreenDrag and event.index == pointer and touch_points.size() == 1 and not pinch_active:
		screen = event.position
		start = touch_start
	elif event is InputEventMouseMotion and event.device != InputEvent.DEVICE_ID_EMULATION and pointer == -2 and pointer_down:
		screen = event.position
		start = pointer_start
	else:
		return false
	if screen.distance_to(start) < 14.0:
		return false
	plot_hold_index = -1
	_begin_plot_group()
	group_paint_add = true
	group_paint_last = start
	if pointer >= 0:
		group_paint_touch = pointer
		touch_points.clear()
		touch_primary = -1
		building_touch = -1
		touch_move_armed = false
	else:
		group_paint_mouse = true
		pointer_down = false
	_paint_group_to(screen)
	return true

func _paint_group_to(screen: Vector2) -> void:
	var steps := clampi(ceili(group_paint_last.distance_to(screen)/16.0),1,48)
	var changed := false
	for step in range(1,steps+1):
		var index := _plot_at_screen(group_paint_last.lerp(screen,float(step)/steps))
		if not _group_plot_available(index):
			continue
		selected = index
		if group_paint_add and not index in plot_group:
			plot_group.append(index)
			changed = true
		elif not group_paint_add and index in plot_group:
			plot_group.erase(index)
			changed = true
	group_paint_last = screen
	if changed:
		_draw_plot_selection()
		_update_hud()

func _tap_plot(index: int) -> void:
	if driving or farm_working or is_instance_valid(overlay) or not build_kind.is_empty():
		return
	var from_overview := overview_active
	if from_overview:
		_focus_from_overview(PLOT_POS[index])
	# Work ripe or planted land directly from the overview. Empty land
	# still requires confirmation before spending seed coins.
	var already_selected := not from_overview and selected == index and selected_yard_slot < 0
	manual_plot_selection = true
	plot_quick_batch = false
	plot_caption_dirty = true
	_clear_yard_selection()
	selected = index
	var state: String = career.plots[index]
	plot_quick_requested = (state == "empty" and not already_selected) or state in ["watered","locked"]
	if state == "empty" and already_selected and not _must_sell_crops() and career.coins >= career.seed_cost(index):
		_act(true)
		return
	if state == "planted" and career.next_weather() == Career.RAIN:
		_refresh("Rain will water this plot when you advance the day.")
		return
	if state == "planted" and career.building_level("irrigation") < 2:
		if _can_rover_work(0):
			_start_farm_work(0,index,true)
			return
		_quick_field_work(index,true)
		return
	if state == "ripe":
		if _can_rover_work(1):
			_start_farm_work(1,index,true)
			return
		_quick_field_work(index,false)
		return
	_reveal_farm_area(PLOT_POS[index],Vector2(1.5,1.45),0.65)
	_refresh()

func _quick_field_work(index: int, watering: bool) -> void:
	var previous: Array = career.plots.duplicate()
	var old_coins: int = career.coins
	var old_crates: int = career.crates
	var note: String = career.water(index) if watering else career.harvest(index)
	# A tap works this plot in place. Keep the camera and selection where the
	# player put them so they can continue across neighboring plots.
	selected = index
	plot_quick_requested = false
	career.save_game()
	_refresh(note)
	_show_changes(previous,old_coins,old_crates)

func _open_panel(title_text: String, allow_placement: bool = false) -> bool:
	if driving or farm_working or (not build_kind.is_empty() and not allow_placement) or not pending_hint.is_empty() or is_instance_valid(overlay):
		return false
	if upgrade_preview_slot >= 0:
		_clear_upgrade_preview()
		_update_hud()
	focus_return = get_viewport().gui_get_focus_owner()
	top_panel.focus_behavior_recursive = Control.FOCUS_BEHAVIOR_DISABLED
	bottom_panel.focus_behavior_recursive = Control.FOCUS_BEHAVIOR_DISABLED
	shade = ColorRect.new()
	shade.color = Color(0.06,0.12,0.08,0.58)
	shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	hud.add_child(shade)
	overlay = PanelContainer.new()
	overlay.add_theme_stylebox_override("panel",_style(Color("#f5f0dc"),18))
	overlay.anchor_left = 0.025 if portrait else 0.18
	overlay.anchor_right = 0.975 if portrait else 0.82
	overlay.anchor_top = 0.12
	overlay.anchor_bottom = 0.90
	hud.add_child(overlay)
	var layout := VBoxContainer.new()
	overlay.add_child(layout)
	var header := HBoxContainer.new()
	layout.add_child(header)
	var title := Label.new()
	title.text = title_text
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.add_theme_font_size_override("font_size",22)
	title.add_theme_color_override("font_color",Color("#203829"))
	header.add_child(title)
	var close := _button("Close")
	panel_close_button = close
	close.pressed.connect(_close_workshop)
	header.add_child(close)
	close.grab_focus()
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	layout.add_child(scroll)
	overlay_body = VBoxContainer.new()
	overlay_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	overlay_body.add_theme_constant_override("separation",8)
	scroll.add_child(overlay_body)
	return true

## Reuse one mesh for the corner stakes across the yard and placement preview.
func _yard_marker(parent: Node3D, at: Vector3, state: String, ground: bool = true, rotation: int = 0) -> void:
	if yard_marks.is_empty():
		var tool := SurfaceTool.new()
		tool.begin(Mesh.PRIMITIVE_TRIANGLES)
		yard_brackets.size = Vector3.ONE
		for x in [-1,1]:
			for z in [-1,1]:
				var pieces := [
					[Vector3(0.36,0.035,0.045),Vector3(x*0.72,0.045,z*0.77)],
					[Vector3(0.045,0.035,0.32),Vector3(x*0.88,0.045,z*0.63)],
					[Vector3(0.065,0.17,0.065),Vector3(x*0.88,0.09,z*0.77)]]
				for piece in pieces:
					var basis := Basis.from_scale(piece[0])
					tool.append_from(yard_brackets,0,Transform3D(basis,piece[1]))
		yard_marks.append(tool.commit())
		yard_surface.size = Vector2(1.74,1.50)
		var colors := {"available":"#b3a079","locked":"#81795e","selected":"#a9d478","invalid":"#c35c44"}
		for key in colors:
			yard_mark_materials[key] = Models.material(Color(str(colors[key])),0.9)
	var marker := MeshInstance3D.new()
	marker.mesh = yard_marks[0]
	marker.material_override = yard_mark_materials[state]
	marker.position = at
	marker.rotation.y = float(rotation)*PI/2.0
	parent.add_child(marker)
	if ground and state != "locked":
		var surface := MeshInstance3D.new()
		surface.mesh = yard_surface
		surface.material_override = track_material
		surface.position = at + Vector3.UP*0.008
		parent.add_child(surface)

func _first_ready_blend() -> int:
	for index in range(career.blend_jobs.size()):
		if float(career.blend_jobs[index].ready_at) <= Time.get_unix_time_from_system():
			return index
	return -1

## Prefer a buyer's bonus before offering a regular market sale.
func _workshop_buyer_batch(workshop_slot: int = -1) -> Dictionary:
	var now := Time.get_unix_time_from_system()
	for index in range(career.blend_jobs.size()):
		var job: Dictionary = career.blend_jobs[index]
		if workshop_slot >= 0 and int(job.get("workshop_slot",career.production_workshop())) != workshop_slot:
			continue
		if float(job.ready_at) <= now and career.matches_blend_request(job.lot):
			return {"index":index,"ready":true,"lot":job.lot}
	for index in range(career.blend_lots.size()):
		var lot: Dictionary = career.blend_lots[index]
		if workshop_slot >= 0 and int(lot.get("workshop_slot",career.production_workshop())) != workshop_slot:
			continue
		if career.matches_blend_request(lot):
			return {"index":index,"ready":false,"lot":lot}
	return {}

func _next_workshop_seconds(workshop_slot: int = -1) -> int:
	var now := Time.get_unix_time_from_system()
	var seconds := 2147483647
	for job in career.blend_jobs:
		if workshop_slot >= 0 and int(job.get("workshop_slot",career.production_workshop())) != workshop_slot:
			continue
		seconds = mini(seconds,maxi(0,ceili(float(job.ready_at)-now)))
	return -1 if seconds == 2147483647 else seconds

func _open_workshop_batches() -> void:
	_open_blend_workshop()
	if blend_panel_open:
		blend_batches_open = true
		_fill_blend_workshop()

## Opt in to recurring production from the farm. Each batch uses real stock
## and coins; finished goods still need to be collected or sold by the player.
func _open_workshop_repeat() -> void:
	if not career.has_building("workshop") or not _open_panel("Repeat production"):
		return
	var slot := _selected_production_slot()
	var order := career.blend_repeat_for(slot)
	if not order.is_empty():
		overlay_body.add_child(_catalog_label("%s · %s" % [str(order.name),career.blend_repeat_status(slot)]))
		var stop := _button("Stop repeat")
		stop.pressed.connect(func() -> void:
			var note: String = career.stop_blend_repeat(slot)
			career.save_game()
			_close_workshop()
			_refresh(note)
		)
		overlay_body.add_child(stop)
		return
	overlay_body.add_child(_catalog_label("Choose a recent product. Each batch uses the listed crops and coins. Production pauses when supplies or storage run out."))
	for index in range(career.product_showcase.size()):
		var product: Dictionary = career.product_showcase[index]
		var quote: Dictionary = career.blend_quote(product.mix,str(product.pack),str(product.process))
		if quote.is_empty():
			continue
		var card := PanelContainer.new()
		card.add_theme_stylebox_override("panel",_style(Color("#dce7c7"),12))
		overlay_body.add_child(card)
		var row := HBoxContainer.new()
		card.add_child(row)
		row.add_child(_blend_jar(product.mix,str(product.pack),str(product.label),str(product.name),str(product.process)))
		var info := VBoxContainer.new()
		info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(info)
		info.add_child(_catalog_label(str(product.name)))
		var ingredients: Array[String] = []
		for crop in range(Career.CROP_NAMES.size()):
			if int(product.mix[crop]) > 0:
				ingredients.append("%d %s" % [int(product.mix[crop]),Career.CROP_NAMES[crop]])
		info.add_child(_catalog_label(", ".join(ingredients) + " · " + str(product.process).capitalize()))
		var start := _button("Start repeat · %d coins/batch" % int(quote.fee))
		start.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		start.pressed.connect(func() -> void:
			var note: String = career.enable_showcase_repeat(index,slot)
			career.save_game()
			_close_workshop()
			_refresh(note)
		)
		info.add_child(start)

func _sell_from_workshop(workshop_slot: int = -1) -> void:
	var buyer := _workshop_buyer_batch(workshop_slot)
	var note: String
	if not buyer.is_empty():
		note = career.deliver_ready_blend(int(buyer.index)) if bool(buyer.ready) else career.deliver_blend(int(buyer.index))
	else:
		note = career.sell_finished_blends(workshop_slot)
	career.save_game()
	_refresh(note)

func _ready_blend_orders() -> int:
	var count := 0
	for job in career.blend_jobs:
		if float(job.ready_at) <= Time.get_unix_time_from_system():
			count += 1
	return count

func _draw_buildings() -> void:
	yard_apron_root.visible = career.level() >= 2
	yard_apron_extension.visible = career.open_build_slots() > 4
	yard_apron_rear.visible = not yard_apron_extension.visible
	var ready := _ready_blend_orders()
	var make_slot := _workshop_make_slot()
	construction_stage_key = _construction_stages()
	var key := JSON.stringify(career.buildings) + str(career.level()) + str(career.yard_expansions) + JSON.stringify(career.yard_paths) + str(career.yard_decor) + JSON.stringify(career.workshop_displays) + JSON.stringify(career.blend_jobs) + str(ready) + construction_stage_key
	key += str(career.blend_request()) + str(career.debt) + career.region
	key += str(career.plots.has("planted")) + str(career.plots.has("ripe"))
	key += str(make_slot)
	if key == building_key:
		return
	building_key = key
	_clear(building_root)
	_draw_building_ground_wear()
	building_models.clear()
	world_delivery_actions.clear()
	construction_cranes.clear()
	construction_arms.clear()
	production_rotors.clear()
	fitting_rotors.clear()
	running_fitting_slots.clear()
	yard_markers_root = Node3D.new()
	yard_markers_root.visible = build_kind.is_empty() and not path_active and not decor_active
	building_root.add_child(yard_markers_root)
	project_tags.clear()
	project_bars.clear()
	if career.level() >= 2:
		for slot in range(career.open_build_slots()):
			if career.slot_building(slot) >= 0:
				continue
			var at: Vector3 = BUILD_POS[slot]
			if not career.yard_position_valid(Vector2(at.x,at.z),0):
				continue
			# Mark the next clear spot. The rest of the yard stays readable
			# as open ground and remains selectable.
			_yard_marker(yard_markers_root,at,"available",false)
			var label := Label3D.new()
			label.text = "+"
			label.font_size = 30
			label.pixel_size = 0.008
			label.outline_size = 6
			label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
			label.modulate = Color("#fff1c6")
			label.outline_modulate = Color("#34432d")
			label.position = at + Vector3.UP*0.18
			yard_markers_root.add_child(label)
			break
		if _first_free_build_slot() < 0 and career.yard_expansions < Career.YARD_EXPANSION_COSTS.size():
			var expand_sign := Label3D.new()
			expand_sign.text = "Expand yard"
			expand_sign.font_size = 26
			expand_sign.pixel_size = 0.0075
			expand_sign.outline_size = 7
			expand_sign.billboard = BaseMaterial3D.BILLBOARD_ENABLED
			expand_sign.modulate = Color("#fff1c6")
			expand_sign.outline_modulate = Color("#34432d")
			expand_sign.position = _yard_expand_sign_position()
			yard_markers_root.add_child(expand_sign)
	for item in career.buildings:
		var days_left := int(item.get("days_left",0))
		var current := int(item.get("level",0))
		var model: Node3D
		if days_left > 0 and current == 0 and bool(item.get("queued",false)):
			model = Buildings.queued_supplies()
		elif days_left > 0 and current == 0:
			var stage := career.project_stage(item)
			model = Buildings.construction(str(item.kind),stage,str(item.get("paint","original")))
			if stage >= 1:
				var crane := Buildings.construction_crane()
				crane.position = Vector3(1.02,0,-0.58)
				model.add_child(crane)
				construction_cranes[int(item.slot)] = crane.get_node("Boom")
			if stage >= 2:
				_add_build_fittings(model,item)
		else:
			model = Buildings.create(str(item.kind),str(item.get("paint","original")),maxi(1,current))
			if days_left > 0:
				_add_build_fittings(model,item)
				if not bool(item.get("queued",false)):
					model.add_child(Buildings.scaffold(career.project_stage(item),true))
		if days_left > 0 and not bool(item.get("queued",false)):
			var worker := Buildings.construction_worker()
			worker.position = Vector3(1.03,-0.10,1.03)
			worker.rotation.y = 2.35
			model.add_child(worker)
			construction_arms[int(item.slot)] = worker.get_node("Arm")
		if str(item.kind) == "workshop" and days_left == 0:
			Buildings.add_product_display(model,career.workshop_display(int(item.slot)),Career.BLEND_LABELS)
		model.position = _yard_world(career.building_position(int(item.slot)))
		model.rotation.y = float(item.rotation) * PI/2.0
		_contact_shadow(model,Vector3(0,-0.045,0),Vector2(1.4,1.25))
		building_root.add_child(model)
		building_models[int(item.slot)] = model
		if int(item.slot) == custom_slot or int(item.slot) == upgrade_preview_slot:
			model.hide()
		if days_left > 0:
			var tag := Label3D.new()
			tag.text = _project_tag_text(int(item.slot))
			project_tags[int(item.slot)] = tag
			tag.font_size = 24
			tag.pixel_size = 0.0075
			tag.outline_size = 7
			tag.billboard = BaseMaterial3D.BILLBOARD_ENABLED
			tag.modulate = Color("#fff1c6")
			tag.position = model.position+Vector3.UP*(1.95 if current > 0 else 1.55)
			building_root.add_child(tag)
			_add_project_bar(int(item.slot),tag.position)
			continue
		_add_build_fittings(model,item)
		# Compact type markers let players identify and select buildings on the map.
		var kind := str(item.kind)
		for rotor in model.find_children("FittingMotion","Node3D",true,false):
			fitting_rotors.append({"node":rotor,"slot":int(item.slot)})
		if BUILD_BADGES.has(kind):
			var type_badge := Sprite3D.new()
			type_badge.name = "TypeBadge"
			type_badge.texture = BUILD_BADGES[kind]
			type_badge.billboard = BaseMaterial3D.BILLBOARD_ENABLED
			type_badge.pixel_size = 0.0075
			type_badge.shaded = false
			type_badge.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			type_badge.position = BUILD_BADGE_OFFSET
			model.add_child(type_badge)
		if kind in ["irrigation","harvest"] and _building_task_slot(kind) == int(item.slot):
			var task_badge := Sprite3D.new()
			task_badge.texture = TASK_WATER if kind == "irrigation" else TASK_HARVEST
			task_badge.billboard = BaseMaterial3D.BILLBOARD_ENABLED
			task_badge.pixel_size = 0.0095
			task_badge.shaded = false
			task_badge.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			task_badge.position = model.position+Vector3.UP*PRODUCT_BADGE_HEIGHT
			building_root.add_child(task_badge)
			var task_label := Label3D.new()
			task_label.text = "Water all" if kind == "irrigation" else "Harvest all"
			task_label.font_size = 28
			task_label.pixel_size = 0.008
			task_label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
			task_label.modulate = Color("#fff1c6")
			task_label.outline_modulate = Color("#284639")
			task_label.outline_size = 6
			task_label.position = task_badge.position+Vector3.UP*0.50
			building_root.add_child(task_label)
		if str(item.kind) == "workshop":
			var jobs: Dictionary = career.workshop_job_summary(int(item.slot))
			if int(jobs.running) > 0:
				running_fitting_slots[int(item.slot)] = true
				production_rotors.append(Buildings.add_production_vent(model))
			if int(jobs.ready) > 0 or int(item.slot) == make_slot:
				var badge := Sprite3D.new()
				badge.texture = TASK_PRODUCT
				badge.billboard = BaseMaterial3D.BILLBOARD_ENABLED
				badge.pixel_size = 0.0095
				badge.shaded = false
				badge.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
				badge.position = model.position+Vector3.UP*PRODUCT_BADGE_HEIGHT
				building_root.add_child(badge)
				var caption := Label3D.new()
				var offer := _ready_world_delivery(int(item.slot)) if int(jobs.ready) > 0 else {}
				if not offer.is_empty():
					world_delivery_actions[int(item.slot)] = offer
				caption.text = "Make" if int(jobs.ready) == 0 else ("Deliver +%d" % int(offer.net) if not offer.is_empty() else "Collect")
				caption.font_size = 30
				caption.pixel_size = 0.009
				caption.billboard = BaseMaterial3D.BILLBOARD_ENABLED
				caption.modulate = Color("#fff0bd")
				caption.outline_modulate = Color("#284639")
				caption.outline_size = 5
				caption.position = badge.position+Vector3.UP*0.50
				building_root.add_child(caption)
			elif int(jobs.running) > 0:
				var status := Label3D.new()
				status.text = "Producing"
				status.font_size = 30
				status.pixel_size = 0.009
				status.billboard = BaseMaterial3D.BILLBOARD_ENABLED
				status.modulate = Color("#c1d69a")
				status.outline_modulate = Color("#34432d")
				status.position = model.position+Vector3.UP*1.95
				building_root.add_child(status)
		var level_value := int(item.get("level",1))
		var pole_mat := Models.material(Color("#74694d"),0.75,0.35)
		var flag_mat := Models.material(Color("#edc45e") if level_value >= 3 else Color("#6b9b66"),0.8)
		Models.cylinder(model,0.025,1.25,Vector3(-0.82,0.67,0.67),pole_mat)
		for stripe in range(level_value):
			Models.box(model,Vector3(0.12,0.17,0.025),Vector3(-0.75+stripe*0.12,1.17,0.67),flag_mat)
	_draw_yard_connections()

## Show the working links as pipes and roller conveyors. Batch the repeated
## pieces so the yard stays inexpensive on phones.
func _draw_yard_connections() -> void:
	var frames: Array[Transform3D] = []
	var pipes: Array[Transform3D] = []
	var rollers: Array[Transform3D] = []
	var service_pairs := {}
	for item in career.buildings:
		if str(item.kind) == "irrigation" and int(item.level) > 0:
			career._match_field_service(item,{},service_pairs)
	for shed in service_pairs:
		var station: Dictionary = service_pairs[shed]
		_append_yard_connection(career.building_position(int(station.slot)),career.building_position(int(shed)),true,frames,pipes,rollers)
	for item in career.buildings:
		var kind := str(item.kind)
		if int(item.level) <= 0 or kind != "workshop":
			continue
		var slot := int(item.slot)
		var a: Vector2 = career.building_position(slot)
		var partner: int = career.logistics_neighbor(kind,a,slot)
		if partner >= 0:
			_append_yard_connection(a,career.building_position(partner),false,frames,pipes,rollers)
	if not frames.is_empty():
		var box := BoxMesh.new()
		box.size = Vector3.ONE
		box.material = Models.material(Color("#596b58"),0.72,0.35)
		_instances(box,frames,building_root)
	var cylinder := CylinderMesh.new()
	cylinder.top_radius = 0.5
	cylinder.bottom_radius = 0.5
	cylinder.height = 1.0
	cylinder.radial_segments = 8
	cylinder.rings = 1
	if not pipes.is_empty():
		cylinder.material = Models.material(Color("#518d8a"),0.48,0.4)
		_instances(cylinder,pipes,building_root)
	if not rollers.is_empty():
		var metal := cylinder.duplicate() as CylinderMesh
		metal.material = Models.material(Color("#b8a47b"),0.52,0.55)
		_instances(metal,rollers,building_root)

func _append_yard_connection(a: Vector2, b: Vector2, service: bool, frames: Array[Transform3D], pipes: Array[Transform3D], rollers: Array[Transform3D]) -> void:
	var delta := b-a
	var length := delta.length()-1.5
	if length <= 0.05:
		return
	var direction := delta.normalized()
	var basis := Basis(Vector3.UP,atan2(-direction.y,direction.x))
	var mid := (a+b)*0.5
	var center := Vector3(mid.x,0,mid.y)
	if service:
		var along := basis * Basis(Vector3.BACK,-PI/2.0)
		pipes.append(Transform3D(along.scaled_local(Vector3(0.15,length,0.15)),center+Vector3.UP*0.21))
		for side in [-1.0,1.0]:
			var foot := center+basis*Vector3(side*length*0.36,0.10,0)
			frames.append(Transform3D(basis.scaled_local(Vector3(0.14,0.20,0.20)),foot))
	else:
		frames.append(Transform3D(basis.scaled_local(Vector3(length,0.08,0.48)),center+Vector3.UP*0.16))
		for side in [-1.0,1.0]:
			frames.append(Transform3D(basis.scaled_local(Vector3(length,0.12,0.05)),center+basis*Vector3(0,0.22,side*0.24)))
		var across := basis * Basis(Vector3.RIGHT,PI/2.0)
		var count := maxi(2,roundi(length/0.20))
		for i in range(count):
			var offset := lerpf(-length*0.43,length*0.43,float(i)/float(count-1))
			rollers.append(Transform3D(across.scaled_local(Vector3(0.09,0.42,0.09)),center+basis*Vector3(offset,0.23,0)))

## Compacted gravel follows each foundation. Batch all pads into one mesh.
func _draw_building_ground_wear() -> void:
	if career.level() < 2 or career.buildings.is_empty():
		return
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for item in career.buildings:
		var slot := int(item.slot)
		var center: Vector2 = career.building_position(slot)
		var angle := float(item.rotation)*PI/2.0
		var rings: Array = [[],[]]
		for i in range(24):
			var t := TAU*float(i)/24.0
			var cx := cos(t)
			var sz := sin(t)
			# A rounded rectangle follows the pad, with a slightly uneven edge.
			var x := signf(cx)*pow(absf(cx),0.38)
			var z := signf(sz)*pow(absf(sz),0.38)
			var ripple := 0.025*sin(float(i*7+slot*3))
			for ring in range(2):
				var extent := Vector2(0.90,0.80) if ring == 0 else Vector2(1.23+ripple,1.10+ripple)
				var local := Vector3(x*extent.x,0,z*extent.y).rotated(Vector3.UP,angle)
				var px := clampf(center.x+local.x,-5.55,5.55)
				var pz := clampf(center.y+local.z,-10.82 if career.open_build_slots()>4 else -7.77,-4.73)
				(rings[ring] as Array).append(Vector3(px,-0.048+slot*0.0002,pz))
		for i in range(24):
			var j := (i+1)%24
			for vertex in [[0,i],[1,i],[0,j],[0,j],[1,i],[1,j]]:
				var ring: int = vertex[0]
				var point: Vector3 = rings[ring][vertex[1]]
				tool.set_normal(Vector3.UP)
				tool.set_uv(Vector2(point.x,point.z)*0.65)
				tool.set_color(Color("#a89a82") if ring == 0 else Color("#c5c2b5"))
				tool.add_vertex(point)
	var mat := Models.surface(Models.material(Color.WHITE,0.97),"yard-gravel.png","yard-normal.png",0.55)
	mat.vertex_color_use_as_albedo = true
	mat.vertex_color_is_srgb = true
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	var pads := MeshInstance3D.new()
	pads.mesh = tool.commit()
	pads.material_override = mat
	pads.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	building_root.add_child(pads)

## Go straight to a clear patch of the yard so building starts on the farm.
## The full catalog remains available when Build is pressed again.
## Choose what to create while keeping the farm visible.
func _open_create_tray() -> void:
	if driving or farm_working or not pending_hint.is_empty() or not build_kind.is_empty() or is_instance_valid(overlay) or is_instance_valid(build_tray):
		return
	build_tray = Control.new()
	tray_previous_bottom_visible = bottom_panel.visible
	bottom_panel.hide()
	build_tray.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	build_tray.mouse_filter = Control.MOUSE_FILTER_STOP
	hud.add_child(build_tray)
	var panel := PanelContainer.new()
	build_tray_panel = panel
	tray_can_place = false
	panel.grow_vertical = Control.GROW_DIRECTION_BEGIN
	panel.add_theme_stylebox_override("panel",_style(Color("#f5f0dc"),16))
	panel.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	panel.offset_left = 14
	panel.offset_right = -14
	panel.offset_bottom = -12
	panel.offset_top = -255 if portrait else -185
	build_tray.add_child(panel)
	var column := VBoxContainer.new()
	panel.add_child(column)
	var header := HBoxContainer.new()
	column.add_child(header)
	var title := Label.new()
	title.text = "Studio"
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.add_theme_font_size_override("font_size",24)
	title.add_theme_color_override("font_color",Color("#203829"))
	header.add_child(title)
	var close := _button("Close")
	_compact_button(close)
	close.pressed.connect(_close_build_tray)
	header.add_child(close)
	var choices: Container = VBoxContainer.new() if portrait else HBoxContainer.new()
	choices.add_theme_constant_override("separation",10)
	choices.size_flags_vertical = Control.SIZE_EXPAND_FILL
	column.add_child(choices)
	# One large target per activity keeps the farm visible and works with touch,
	# mouse and controller focus. The workshop action also handles construction.
	var crop_action := "Make a crop product" if career.has_building("workshop") else "Build a produce workshop"
	for building in career.buildings:
		if str(building.kind) == "workshop" and int(building.get("days_left",0)) > 0:
			crop_action = "View workshop construction"
			break
	var crop := _button(crop_action + "\nMix harvest into products to sell")
	crop.name = "CreateCropProduct"
	crop.icon = preload("res://assets/build-workshop.png")
	crop.alignment = HORIZONTAL_ALIGNMENT_LEFT
	crop.add_theme_constant_override("icon_max_width",56 if portrait else 82)
	crop.add_theme_constant_override("h_separation",12)
	crop.add_theme_font_size_override("font_size",16)
	crop.custom_minimum_size.y = 74 if portrait else 100
	crop.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	crop.size_flags_vertical = Control.SIZE_EXPAND_FILL
	crop.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	crop.pressed.connect(_open_crop_creation)
	choices.add_child(crop)
	var rover := _button("Design a farm rover\nChoose parts and test your machine")
	rover.name = "CreateFarmRover"
	rover.icon = preload("res://assets/rover-water.png")
	rover.alignment = HORIZONTAL_ALIGNMENT_LEFT
	rover.add_theme_constant_override("icon_max_width",56 if portrait else 82)
	rover.add_theme_constant_override("h_separation",12)
	rover.add_theme_font_size_override("font_size",16)
	rover.custom_minimum_size.y = 74 if portrait else 100
	rover.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	rover.size_flags_vertical = Control.SIZE_EXPAND_FILL
	rover.pressed.connect(func() -> void:
		_close_build_tray()
		_open_workshop(false)
	)
	choices.add_child(rover)
	crop.grab_focus()

func _open_crop_creation() -> void:
	_close_build_tray()
	if career.has_building("workshop"):
		_open_blend_workshop()
		return
	for building in career.buildings:
		if str(building.kind) == "workshop" and int(building.get("days_left",0)) > 0:
			_select_building(int(building.slot),true)
			return
	if career.level() < int(Career.BUILDINGS.workshop.level):
		_open_goals()
		return
	var slot := _first_free_build_slot()
	if slot < 0:
		_open_yard_expansion()
		return
	var point: Vector2 = career.available_yard_position(career.yard_center(slot),0)
	if career.yard_position_valid(point,0):
		_start_placement("workshop",false,-1,slot,_starter_build_plan("workshop"),point,false,false)
	else:
		_open_build_hub()

## The build tray keeps the farm visible and opens placement in one tap.
func _open_build_hub(designs: bool = false) -> void:
	if driving or farm_working or not pending_hint.is_empty() or not build_kind.is_empty() or is_instance_valid(overlay) or is_instance_valid(build_tray):
		return
	tray_build_choice = ""
	tray_drafts.clear()
	tray_compact = false
	tray_fittings.clear()
	tray_paint = "original"
	tray_build_name = ""
	tray_rotation = 0
	tray_preview_position = null
	tray_position_note = ""
	tray_look_open = false
	tray_design_open = false
	tray_last_project_slot = -1
	if not designs and not tray_recovery_plan.is_empty():
		tray_build_choice = str(tray_recovery_plan.kind)
		for fitting in tray_recovery_plan.modules:
			tray_fittings.append(str(fitting))
		tray_paint = str(tray_recovery_plan.paint)
		tray_build_name = str(tray_recovery_plan.name)
		tray_rotation = int(tray_recovery_plan.rotation)
		tray_recovery_plan.clear()
	if selected_yard_slot >= 0 and selected_yard_slot < career.open_build_slots():
		# Keep the marked spot above the tray on narrow screens.
		var world := _yard_world(_selected_yard_point())
		var screen := camera.unproject_position(world)
		var size := get_viewport().get_visible_rect().size
		if screen.y > size.y*0.46 or screen.x < size.x*0.15 or screen.x > size.x*0.85:
			var under: Variant = _ground_at(Vector2(size.x*0.5,size.y*0.34))
			if under is Vector3:
				_move_farm_focus(world-Vector3(under))
	build_tray = Control.new()
	tray_previous_bottom_visible = bottom_panel.visible
	bottom_panel.hide()
	build_tray.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	build_tray.mouse_filter = Control.MOUSE_FILTER_STOP
	hud.add_child(build_tray)
	var panel := PanelContainer.new()
	build_tray_panel = panel
	tray_can_place = not designs
	if not designs and tray_build_choice.is_empty():
		tray_build_choice = _recommended_building()
	panel.grow_vertical = Control.GROW_DIRECTION_BEGIN
	panel.add_theme_stylebox_override("panel",_style(Color("#f5f0dc"),16))
	panel.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	panel.offset_left = 14
	panel.offset_right = -14
	panel.offset_bottom = -12
	if designs:
		panel.offset_top = (-235 if career.build_plans.is_empty() else (-490 if career.build_plans.size() <= 2 else -630)) if portrait else (-310 if career.build_plans.is_empty() else -465)
	else:
		panel.offset_top = -285 if portrait else -310
		if not portrait:
			panel.anchor_left = 0.5
			panel.anchor_right = 0.5
			panel.offset_left = -380
			panel.offset_right = 380
	build_tray.add_child(panel)
	var column := VBoxContainer.new()
	panel.add_child(column)
	var header := HBoxContainer.new()
	column.add_child(header)
	var title := Label.new()
	title.text = "My designs" if designs else ("Build here" if selected_yard_slot >= 0 and selected_yard_slot < career.open_build_slots() else "Build")
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.add_theme_font_size_override("font_size",24)
	title.add_theme_color_override("font_color",Color("#203829"))
	header.add_child(title)
	if not designs and career.level() >= 2 and portrait:
		tray_fold_button = _button("Map")
		_compact_button(tray_fold_button)
		tray_fold_button.tooltip_text = "Show compact controls for positioning on the map"
		tray_fold_button.pressed.connect(func() -> void:
			tray_compact = not tray_compact
			if tray_compact:
				tray_design_open = false
				tray_look_open = false
			if is_instance_valid(tray_mobile_content):
				_fill_mobile_build_choices(tray_mobile_content)
		)
		header.add_child(tray_fold_button)
	elif not designs and career.level() >= 2:
		var locate := _button("Locate")
		_compact_button(locate)
		locate.tooltip_text = "Center the map on the building preview"
		locate.pressed.connect(_focus_tray_preview)
		header.add_child(locate)
	var tools := _button("Buildings" if designs else "Designs")
	if not designs:
		tray_library_button = tools
	_compact_button(tools)
	tools.pressed.connect(func() -> void:
		if tray_compact and not designs:
			_focus_tray_preview()
			return
		_close_build_tray()
		_open_build_hub(not designs)
	)
	header.add_child(tools)
	var close := _button("Close")
	if portrait and not designs:
		close.text = "×"
		close.accessibility_name = "Close build menu"
	_compact_button(close)
	close.pressed.connect(_close_build_tray)
	header.add_child(close)
	var pending := _pending_build_slots()
	if not designs and career.level() >= 2 and (not pending.is_empty() or career.builders_available() == 0):
		var projects := _button("Construction · %d" % pending.size() if not pending.is_empty() else _builder_status())
		tray_projects_button = projects
		_compact_button(projects)
		projects.pressed.connect(func() -> void:
			_close_build_tray()
			_open_build_projects()
		)
		column.add_child(projects)
	if career.level() < 2:
		column.add_child(_catalog_label("Sell %d more crates to unlock buildings." % maxi(0,int(Career.LEVEL_SALES[1])-career.sales)))
		var market := _button("Open market" if career.crates > 0 else "Return to farm")
		market.pressed.connect(func() -> void:
			_close_build_tray()
			if career.crates > 0:
				_open_market()
			else:
				_focus_next_task()
				_refresh()
		)
		column.add_child(market)
		market.grab_focus()
		return
	if designs:
		_fill_tray_designs(column)
		return
	var saved_choices := _available_tray_designs()
	if not saved_choices.is_empty():
		tray_design_index = career.pinned_plan_index() if career.pinned_plan_index() in saved_choices else int(saved_choices[0])
		var saved_row := HBoxContainer.new()
		column.add_child(saved_row)
		_fill_tray_saved_picker(saved_row)
	_fill_mobile_build_tray(column)
	if not saved_choices.is_empty():
		_load_tray_design(career.build_plans[tray_design_index])

## Saved plans can be previewed on the map without opening the library.
func _available_tray_designs() -> Array[int]:
	var result: Array[int] = []
	for index in range(career.build_plans.size()):
		var kind := str(career.build_plans[index].kind)
		if Career.BUILDINGS.has(kind) and career.level() >= int(Career.BUILDINGS[kind].level):
			result.append(index)
	return result

func _fill_tray_saved_picker(row: HBoxContainer) -> void:
	_clear(row)
	var choices := _available_tray_designs()
	if choices.is_empty() or not tray_design_index in choices:
		return
	if choices.size() > 1:
		var previous := _button("‹")
		_compact_button(previous)
		previous.tooltip_text = "Preview previous saved design"
		previous.pressed.connect(_cycle_tray_design.bind(-1,row))
		row.add_child(previous)
	var plan: Dictionary = career.build_plans[tray_design_index]
	var cost := career.building_quote(str(plan.kind),plan.modules)
	var select_plan := _button("Saved · %s · %d" % [str(plan.name),cost])
	_compact_button(select_plan)
	select_plan.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	select_plan.clip_text = true
	select_plan.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	select_plan.tooltip_text = "Preview %s on the farm" % str(plan.name)
	select_plan.pressed.connect(func() -> void: _load_tray_design(plan,tray_preview_position))
	row.add_child(select_plan)
	if choices.size() > 1:
		var next := _button("›")
		_compact_button(next)
		next.tooltip_text = "Preview next saved design"
		next.pressed.connect(_cycle_tray_design.bind(1,row))
		row.add_child(next)

func _cycle_tray_design(direction: int, row: HBoxContainer) -> void:
	var choices := _available_tray_designs()
	if choices.is_empty() or not is_instance_valid(row):
		return
	var current := choices.find(tray_design_index)
	tray_design_index = choices[posmod(current+direction,choices.size())]
	_load_tray_design(career.build_plans[tray_design_index],tray_preview_position)
	_fill_tray_saved_picker.call_deferred(row)

## Choose a building visually, then place or customize the selected design.
func _fill_mobile_build_tray(column: Container) -> void:
	var content := VBoxContainer.new()
	tray_mobile_content = content
	content.add_theme_constant_override("separation",6)
	column.add_child(content)
	if tray_build_choice.is_empty():
		tray_build_choice = _recommended_building()
	_fill_mobile_build_choices(content)
	_update_tray_build_preview(true)

## Load a saved design into the map preview without leaving the build tray.
func _load_tray_design(plan: Dictionary, position: Variant = null) -> void:
	if not is_instance_valid(tray_mobile_content) or not Career.BUILDINGS.has(str(plan.get("kind",""))):
		return
	var kind := str(plan.kind)
	if career.level() < int(Career.BUILDINGS[kind].level):
		return
	if kind != tray_build_choice:
		_remember_tray_draft()
	tray_build_choice = kind
	tray_fittings.clear()
	for fitting in plan.modules:
		tray_fittings.append(str(fitting))
	tray_paint = career.clean_build_paint(plan.get("paint","original"))
	tray_rotation = posmod(int(plan.get("rotation",0)),4)
	tray_build_name = career.clean_building_name(plan.get("name",""))
	tray_preview_position = position if position is Vector2 else null
	tray_position_note = "Design loaded · Tap or drag to reposition."
	_update_tray_build_preview(true)
	_fill_mobile_build_choices(tray_mobile_content)

## Use the same spot for the map preview and the explicit Place here action.
func _tray_build_site(kind: String) -> Dictionary:
	var slot := _first_free_build_slot()
	if slot < 0 or not Career.BUILDINGS.has(kind) or career.level() < int(Career.BUILDINGS[kind].level):
		return {}
	if tray_preview_position is Vector2:
		if not career.yard_position_valid(tray_preview_position,tray_rotation):
			return {}
		return {"slot":slot,"point":tray_preview_position}
	var point := career.available_yard_position(career.yard_center(slot),tray_rotation)
	if selected_yard_slot >= 0 and selected_yard_slot < career.open_build_slots() and career.slot_building(selected_yard_slot) < 0 and career.yard_position_valid(_selected_yard_point(),tray_rotation):
		slot = selected_yard_slot
		point = _selected_yard_point()
	elif selected_yard_slot < 0:
		var partner := career.yard_link_partner(kind)
		if not partner.is_empty() and career.building_level(partner) > 0 and career.yard_link_neighbor(kind,point) < 0:
			var linked: Variant = career.linked_yard_position(kind,tray_rotation,-1,point)
			if linked is Vector2:
				point = linked
	if not career.yard_position_valid(point,tray_rotation):
		return {}
	return {"slot":slot,"point":point}

## Mobile tray choices are explicit: the basic structure has no paid fittings.
func _tray_selected_plan(kind: String) -> Dictionary:
	var parts: Array = []
	for fitting in tray_fittings:
		if Career.BUILD_MODULES[kind].has(fitting) and parts.size() < career.build_module_limit(kind):
			parts.append(fitting)
	return {"kind":kind,"modules":parts,"paint":tray_paint,"rotation":tray_rotation,"name":tray_build_name}

## Each tap adds or removes a physical fitting. Basic clears all mounts.
func _same_build_fittings(left: Array, right: Array) -> bool:
	if left.size() != right.size():
		return false
	for fitting in left:
		if not fitting in right:
			return false
	return true

func _building_setups(kind: String) -> Array:
	var recommended := {"workshop":["mixer","packer"],"irrigation":["tank","solar"],
		"harvest":["conveyor","sorter"],"silo":["dryer","solar"],"nursery":["seed_press","solar"]}
	var names := {"workshop":"Production","irrigation":"Water + solar","harvest":"Yield + sort","silo":"Dry + solar","nursery":"Press + solar"}
	var full: Array = Career.BUILD_MODULES[kind].keys()
	var setups: Array = [{"name":"Basic","parts":[]},{"name":names[kind],"parts":recommended[kind]}]
	if full.size() > recommended[kind].size():
		setups.append({"name":"Full","parts":full})
	return setups

## Apply a configuration to the preview only; placement charges the final quote.
func _apply_tray_setup(kind: String, parts: Array, content: Container) -> void:
	if kind != tray_build_choice or not is_instance_valid(content) or not career.valid_build_modules(kind,parts):
		return
	tray_fittings = parts.duplicate()
	_update_tray_build_preview()
	_fill_mobile_build_choices.call_deferred(content)

func _toggle_tray_fitting(kind: String, fitting: String, content: Container) -> void:
	if kind != tray_build_choice or not is_instance_valid(content):
		return
	if fitting.is_empty():
		tray_fittings.clear()
	elif tray_fittings.has(fitting):
		tray_fittings.erase(fitting)
	elif Career.BUILD_MODULES[kind].has(fitting) and tray_fittings.size() < career.build_module_limit(kind):
		tray_fittings.append(fitting)
	_update_tray_build_preview()
	_fill_mobile_build_choices.call_deferred(content,fitting)

## Keep the design visible at a proposed spot, including blocked spots.
func _update_tray_build_preview(reveal: bool = false) -> void:
	_clear_tray_build_preview()
	if not tray_can_place or not Career.BUILDINGS.has(tray_build_choice):
		return
	var kind := tray_build_choice
	var site := _tray_build_site(kind)
	if site.is_empty() and (not tray_preview_position is Vector2 or _first_free_build_slot() < 0 or career.level() < int(Career.BUILDINGS[kind].level)):
		return
	var point: Vector2 = tray_preview_position if site.is_empty() else site.point
	var clear := career.yard_position_valid(point,tray_rotation)
	var plan := _tray_selected_plan(kind)
	tray_preview_model = Buildings.create(kind,str(plan.paint))
	_add_build_fittings(tray_preview_model,plan)
	tray_fitting_rotors = tray_preview_model.find_children("FittingMotion","Node3D",true,false)
	tray_preview_model.position = _yard_world(point)+Vector3.UP*0.025
	tray_preview_model.rotation.y = float(plan.rotation)*PI/2.0
	placement_root.add_child(tray_preview_model)
	_update_tray_route(point,clear)
	tray_preview_marker = Node3D.new()
	tray_preview_model.add_child(tray_preview_marker)
	_yard_marker(tray_preview_marker,Vector3.ZERO,"selected" if clear else "invalid",false)
	var tag := Label3D.new()
	tag.text = "Blocked" if not clear else (tray_build_name.left(12) if not tray_build_name.is_empty() else "Preview")
	tag.font_size = 26
	tag.pixel_size = 0.007
	tag.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	tag.modulate = Color("#fff1c6")
	tag.outline_size = 7
	tag.position.y = 2.0
	tray_preview_model.add_child(tag)
	if reveal and is_instance_valid(camera):
		var screen := camera.unproject_position(_yard_world(point))
		var size := get_viewport().get_visible_rect().size
		var preview_limit := 0.35 if tray_design_open else 0.52
		if screen.x < size.x*0.12 or screen.x > size.x*0.88 or screen.y < 110 or screen.y > size.y*preview_limit:
			var under: Variant = _ground_at(Vector2(size.x*0.5,size.y*(0.24 if tray_design_open else 0.32)))
			if under is Vector3:
				_move_farm_focus(_yard_world(point)-Vector3(under))

## Bring the placement back into view after panning or zooming the farm.
func _focus_tray_preview() -> void:
	if not is_instance_valid(tray_preview_model) or not is_instance_valid(camera):
		return
	var point := tray_preview_model.global_position
	farm_zoom = minf(farm_zoom,0.68 if portrait else 0.72)
	_apply_farm_camera()
	var size := get_viewport().get_visible_rect().size
	var under: Variant = _ground_at(Vector2(size.x*0.5,size.y*(0.32 if portrait else 0.36)))
	if under is Vector3:
		_move_farm_focus(point-Vector3(under))

## Place the visible preview and leave the tray open for the next building.
func _place_tray_preview(kind: String, content: Container) -> void:
	if not is_instance_valid(build_tray) or not is_instance_valid(tray_preview_model) or kind != tray_build_choice:
		return
	var site := _tray_build_site(kind)
	if site.is_empty():
		return
	var plan := _tray_selected_plan(kind)
	var point: Vector2 = site.point
	var note: String = career.place_building(kind,int(site.slot),int(plan.rotation),false,-1,plan.modules,str(plan.paint),point,str(plan.name),true)
	if not note.ends_with("started. It will finish automatically.") and not note.ends_with("added to construction queue."):
		_update_hud(note)
		return
	_feedback_burst(_yard_world(point),"build","Queued" if note.ends_with("added to construction queue.") else "Started")
	tray_last_project_slot = int(site.slot)
	career.save_game()
	tray_preview_position = null
	tray_position_note = "Placed. Drag the next preview or tap the yard."
	# Return to the map with the customized design ready for the next build.
	if portrait:
		tray_compact = true
		tray_design_open = false
		tray_look_open = false
	_clear_yard_selection()
	_refresh(note)
	if is_instance_valid(content):
		_fill_mobile_build_choices(content)
		_update_tray_build_preview(true)

func _clear_tray_build_preview() -> void:
	tray_fitting_rotors.clear()
	if is_instance_valid(tray_preview_route):
		tray_preview_route.hide()
		tray_preview_route.queue_free()
	tray_preview_route = null
	if is_instance_valid(tray_preview_model):
		tray_preview_model.hide()
		tray_preview_model.queue_free()
	tray_preview_model = null
	tray_preview_marker = null
	tray_preview_dragging = false

## Draw the short connection to a nearby service partner while positioning.
func _update_tray_route(point: Vector2, valid: bool) -> void:
	var neighbor := career.yard_link_neighbor(tray_build_choice,point) if valid else -1
	if neighbor < 0:
		if is_instance_valid(tray_preview_route):
			tray_preview_route.hide()
		return
	if not is_instance_valid(tray_preview_route):
		tray_preview_route = Models.box(placement_root,Vector3.ONE,Vector3.ZERO,Models.material(Color("#eacb76"),0.9))
		tray_preview_route.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var other := career.building_position(neighbor)
	var delta := other-point
	var middle := (other+point)*0.5
	tray_preview_route.position = Vector3(middle.x,0.012,middle.y)
	tray_preview_route.rotation.y = atan2(-delta.y,delta.x)
	tray_preview_route.scale = Vector3(delta.length(),0.018,0.13)
	tray_preview_route.show()

func _route_effect_text(kind: String, point: Vector2, ignore_slot: int = -1) -> String:
	if kind in ["irrigation","harvest"]:
		var change := career.service_route_change(kind,point,ignore_slot)
		if change > 0:
			return "Shared crews · +%d route · saves up to %d coins/day" % [change,change]
		if change < 0:
			return "Loses %d shared route" % absi(change)
		if career.yard_link_neighbor(kind,point,ignore_slot) >= 0:
			return "Nearby partner · no additional shared route"
	elif kind in ["workshop","silo"] and career.logistics_neighbor(kind,point,ignore_slot) >= 0:
		return "Workshop transfer route · saves 1 coin/crate"
	return ""

func _find_tray_link_spot(kind: String, content: Container) -> void:
	if kind != tray_build_choice:
		return
	var site := _tray_build_site(kind)
	if site.is_empty():
		return
	var point: Variant = career.linked_yard_position(kind,tray_rotation,-1,site.point)
	if point is Vector2:
		tray_preview_position = point
		tray_position_note = "Linked spot selected."
		_update_tray_build_preview(true)
	else:
		tray_position_note = "No clear spot near a partner."
	if is_instance_valid(content):
		_fill_mobile_build_choices.call_deferred(content)

## Cancel only the new building started from this open tray.
func _undo_last_tray_build(content: Container) -> void:
	var index := career.slot_building(tray_last_project_slot)
	if index < 0 or int(career.buildings[index].level) != 0 or int(career.buildings[index].get("days_left",0)) <= 0:
		tray_last_project_slot = -1
	else:
		var note: String = career.cancel_project(tray_last_project_slot)
		tray_last_project_slot = -1
		career.save_game()
		_refresh(note)
	_update_tray_build_preview(true)
	if is_instance_valid(content):
		_fill_mobile_build_choices(content)

func _fill_mobile_build_choices(content: Container, focus_fitting: String = "!") -> void:
	_clear(content)
	var last_index := career.slot_building(tray_last_project_slot) if tray_last_project_slot >= 0 else -1
	var can_undo := last_index >= 0 and int(career.buildings[last_index].level) == 0 and int(career.buildings[last_index].get("days_left",0)) > 0
	if not can_undo:
		tray_last_project_slot = -1
	if can_undo:
		var started := HBoxContainer.new()
		content.add_child(started)
		var kind := str(career.buildings[last_index].kind)
		var status := _catalog_label("Started · " + str(Career.BUILDINGS[kind].name))
		status.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		started.add_child(status)
		var refund := int(career.buildings[last_index].get("project_paid",0))
		var undo := _button("Undo · +%d" % refund)
		_compact_button(undo)
		undo.tooltip_text = "Cancel this unfinished building and refund its cost"
		undo.pressed.connect(_undo_last_tray_build.bind(content))
		started.add_child(undo)
	var available: Array[String] = []
	for kind in Career.BUILD_KINDS:
		var spec: Dictionary = Career.BUILDINGS[kind]
		if career.level() >= int(spec.level):
			available.append(str(kind))
	if available.is_empty():
		return
	if is_instance_valid(tray_fold_button):
		tray_fold_button.text = "Buildings" if tray_compact else "View farm"
	if is_instance_valid(tray_library_button):
		tray_library_button.text = "My designs"
		tray_library_button.visible = not tray_compact
	if is_instance_valid(build_tray_panel):
		var base_height := ((430 if tray_look_open else 365) if portrait else (680 if tray_look_open else 590)) if tray_design_open else (160 if tray_compact else (285 if portrait else (320 if available.size() == 1 else 340)))
		build_tray_panel.offset_top = -base_height - (60 if can_undo else 0)
	if not tray_build_choice in available:
		tray_build_choice = available[0]
	if portrait and tray_design_open:
		_fill_touch_build_design(content,focus_fitting)
		return
	if tray_compact and not tray_design_open:
		var compact_plan := _tray_selected_plan(tray_build_choice)
		var compact_cost := career.building_quote(tray_build_choice,compact_plan.modules)
		var title := tray_build_name if not tray_build_name.is_empty() else str(Career.BUILDINGS[tray_build_choice].name)
		var hint := _catalog_label("%s · Drag or tap the yard" % title)
		hint.add_theme_font_size_override("font_size",16)
		content.add_child(hint)
		_add_tray_actions(content,tray_build_choice,compact_cost)
		return
	var short_names := {"workshop":"Workshop","irrigation":"Irrigation","harvest":"Harvester","silo":"Silo","nursery":"Nursery"}
	var tabs: HBoxContainer
	var mobile_catalog: ScrollContainer
	var selected_tile: Control
	if available.size() > 1:
		tabs = HBoxContainer.new()
		tabs.add_theme_constant_override("separation",6)
		if portrait and not tray_design_open:
			# Keep each building large enough to recognize and tap. The strip
			# scrolls when more buildings unlock, leaving the farm visible.
			mobile_catalog = ScrollContainer.new()
			mobile_catalog.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_AUTO
			mobile_catalog.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
			mobile_catalog.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			content.add_child(mobile_catalog)
			mobile_catalog.add_child(tabs)
		else:
			content.add_child(tabs)
	for kind in (available if available.size() > 1 else []):
		var tile := VBoxContainer.new()
		if mobile_catalog != null:
			tile.custom_minimum_size.x = 100
		else:
			tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		tile.add_theme_constant_override("separation",2)
		tabs.add_child(tile)
		if kind == tray_build_choice:
			selected_tile = tile
		var picture: Control
		if mobile_catalog != null:
			# The picture and its caption both select the building. A button
			# lets the surrounding strip handle horizontal touch scrolling.
			var image_button := TextureButton.new()
			image_button.texture_normal = load("res://assets/build-%s.png" % kind) as Texture2D
			image_button.ignore_texture_size = true
			image_button.stretch_mode = TextureButton.STRETCH_KEEP_ASPECT_CENTERED
			image_button.custom_minimum_size.y = 60
			image_button.accessibility_name = "Select %s" % str(Career.BUILDINGS[kind].name)
			image_button.pressed.connect(_select_mobile_build_choice.bind(str(kind),content))
			picture = image_button
		else:
			var image_rect := TextureRect.new()
			image_rect.texture = load("res://assets/build-%s.png" % kind) as Texture2D
			image_rect.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			image_rect.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			image_rect.custom_minimum_size.y = 60 if portrait else 48
			picture = image_rect
			picture.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
			picture.tooltip_text = "Tap to select or drag into the yard"
			image_rect.gui_input.connect(_yard_picture_input.bind(str(kind),image_rect,content))
		tile.add_child(picture)
		var pick := _button("%s\n%d" % [str(short_names[kind]),int(Career.BUILDINGS[kind].cost)])
		_compact_button(pick)
		pick.add_theme_font_size_override("font_size",15)
		pick.tooltip_text = "%s · %d base coins" % [str(Career.BUILDINGS[kind].name),int(Career.BUILDINGS[kind].cost)]
		pick.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if kind == tray_build_choice:
			pick.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		pick.pressed.connect(_select_mobile_build_choice.bind(str(kind),content))
		tile.add_child(pick)
	if mobile_catalog != null and selected_tile != null:
		# Selection rebuilds the strip. Keep the chosen building in view.
		mobile_catalog.ensure_control_visible.call_deferred(selected_tile)
	var kind := tray_build_choice
	var spec: Dictionary = Career.BUILDINGS[kind]
	var plan := _tray_selected_plan(kind)
	var cost := career.building_quote(kind,plan.modules)
	var preview := HBoxContainer.new()
	preview.add_theme_constant_override("separation",10)
	content.add_child(preview)
	# The selection strip already shows the building. Avoid repeating its
	# picture in the compact view; the farm preview shows the actual design.
	if available.size() == 1 or tray_design_open:
		var picture := TextureRect.new()
		picture.texture = load("res://assets/build-%s.png" % kind) as Texture2D
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		picture.custom_minimum_size = Vector2(76,58) if not tray_design_open else Vector2(112,84)
		picture.mouse_filter = Control.MOUSE_FILTER_STOP
		picture.gui_input.connect(_yard_picture_input.bind(kind,picture,content))
		preview.add_child(picture)
	var info := VBoxContainer.new()
	info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	preview.add_child(info)
	var title_row := HBoxContainer.new()
	info.add_child(title_row)
	var building_title := _catalog_label(tray_build_name if not tray_build_name.is_empty() else str(spec.name))
	building_title.add_theme_font_size_override("font_size",21)
	building_title.add_theme_color_override("font_color",Color("#203829"))
	building_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title_row.add_child(building_title)
	# A single optional fitting makes a useful custom build possible directly
	# from the map. The full editor remains available for other combinations.
	if portrait and not tray_design_open:
		var preferred: Array = _building_setups(kind)[1].parts
		if not preferred.is_empty():
			var fitting := str(preferred[0])
			var part: Dictionary = Career.BUILD_MODULES[kind][fitting]
			var fitted := fitting in tray_fittings
			var fitting_names := {"tank":"Tank","conveyor":"Belt","dryer":"Dryer","mixer":"Mixer"}
			var fitting_name := str(fitting_names.get(fitting,part.name))
			var toggle := _button("− %s" % fitting_name if fitted else "+ %s · %d" % [fitting_name,int(part.cost)])
			_compact_button(toggle)
			toggle.accessibility_name = "%s %s" % ["Remove" if fitted else "Add",str(part.name)]
			toggle.tooltip_text = str(part.effect)
			toggle.disabled = not fitted and tray_fittings.size() >= career.build_module_limit(kind)
			toggle.pressed.connect(_toggle_tray_fitting.bind(kind,fitting,content))
			title_row.add_child(toggle)
	var effect := career.building_design_impact(kind,plan.modules) if tray_design_open else str(spec.effect)
	if portrait and not tray_design_open and not tray_fittings.is_empty():
		var first_fitting := str(tray_fittings[0])
		effect = str(Career.BUILD_MODULES[kind][first_fitting].effect)
		if tray_fittings.size() > 1:
			effect += " · %d fittings" % tray_fittings.size()
	if not tray_design_open and not portrait and not plan.modules.is_empty():
		for fitting in plan.modules:
			effect += " · " + str(Career.BUILD_MODULES[kind][fitting].effect)
	var description := _catalog_label(effect)
	description.add_theme_font_size_override("font_size",16)
	info.add_child(description)
	var position_row := HBoxContainer.new()
	content.add_child(position_row)
	position_row.visible = not portrait or tray_design_open or tray_preview_position is Vector2
	var position_text := tray_position_note if not tray_position_note.is_empty() else "Drag or tap yard" if portrait else "Drag the preview or tap the yard."
	var preview_site := _tray_build_site(kind)
	if not preview_site.is_empty():
		var point: Vector2 = preview_site.point
		var route_effect := _route_effect_text(kind,point)
		if not route_effect.is_empty():
			position_text = route_effect
			position_row.visible = true
	var position_hint := _catalog_label(position_text)
	position_hint.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	position_hint.add_theme_font_size_override("font_size",14)
	if tray_preview_position is Vector2 and preview_site.is_empty():
		position_hint.add_theme_color_override("font_color",Color("#a54832"))
	position_row.add_child(position_hint)
	var partner: String = career.yard_link_partner(kind)
	if not preview_site.is_empty() and not partner.is_empty() and career.building_level(partner) > 0 and career.yard_link_neighbor(kind,preview_site.point) < 0:
		var link := _button("Link spot")
		_compact_button(link)
		link.tooltip_text = "Find a clear spot near a service partner"
		link.pressed.connect(_find_tray_link_spot.bind(kind,content))
		position_row.add_child(link)
		position_row.visible = true
	if tray_preview_position is Vector2:
		var suggest := _button("Auto spot")
		_compact_button(suggest)
		suggest.pressed.connect(func() -> void:
			tray_preview_position = null
			tray_position_note = "Suggested spot restored."
			_update_tray_build_preview(true)
			_fill_mobile_build_choices.call_deferred(content)
		)
		position_row.add_child(suggest)
	# Offer one reversible upgrade here; keep the full parts editor in Customize.
	if not tray_design_open and not portrait:
		var suggested: Array = _building_setups(kind)[1].parts
		if not suggested.is_empty():
			var fitting := str(suggested[0])
			var part: Dictionary = Career.BUILD_MODULES[kind][fitting]
			if tray_fittings.is_empty() or _same_build_fittings(tray_fittings,[fitting]):
				var fitted := not tray_fittings.is_empty()
				var option := _button("Remove %s" % str(part.name) if fitted else "Add %s · +%d" % [str(part.name),int(part.cost)])
				if portrait:
					var short_part := {"solar":"Solar","tank":"Tank","conveyor":"Belt","sorter":"Sorter","dryer":"Dryer","mixer":"Mixer","packer":"Packer"}
					option.text = "− %s" % str(short_part.get(fitting,part.name)) if fitted else "+ %s · %d" % [str(short_part.get(fitting,part.name)),int(part.cost)]
				_compact_button(option)
				option.accessibility_name = "%s · %s" % [str(part.name),str(part.effect)]
				option.tooltip_text = str(part.effect)
				option.pressed.connect(_apply_tray_setup.bind(kind,[] if fitted else [fitting],content))
				if portrait:
					position_row.add_child(option)
				else:
					content.add_child(option)
					var benefit := _catalog_label(str(part.effect))
					benefit.add_theme_font_size_override("font_size",14)
					content.add_child(benefit)
	if tray_design_open:
		# Start with a useful configuration, then let players change individual parts.
		var presets := HBoxContainer.new()
		presets.add_theme_constant_override("separation",4)
		content.add_child(presets)
		for setup in _building_setups(kind):
			var parts: Array = setup.parts
			var preset := _button("%s · %d" % [str(setup.name),career.building_quote(kind,parts)])
			_compact_button(preset)
			preset.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			preset.add_theme_font_size_override("font_size",14)
			if _same_build_fittings(tray_fittings,parts):
				preset.add_theme_stylebox_override("normal",_style(Color("#edc45e"),10))
			preset.tooltip_text = career.building_design_impact(kind,parts)
			preset.pressed.connect(_apply_tray_setup.bind(kind,parts,content))
			presets.add_child(preset)
		var fittings := HBoxContainer.new()
		fittings.add_theme_constant_override("separation",4)
		content.add_child(fittings)
		var options: Array = [""]
		options.append_array(Career.BUILD_MODULES[kind].keys())
		for fitting in options:
			var label := "Basic" if str(fitting).is_empty() else str(Career.BUILD_MODULES[kind][fitting].name)
			var tile := VBoxContainer.new()
			tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			tile.add_theme_constant_override("separation",1)
			fittings.add_child(tile)
			var choice := _button(label if str(fitting).is_empty() else "")
			_compact_button(choice)
			choice.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			var fitted := str(fitting) in tray_fittings
			if fitted or (str(fitting).is_empty() and tray_fittings.is_empty()):
				choice.add_theme_stylebox_override("normal",_style(Color("#edc45e"),10))
			if not str(fitting).is_empty():
				var part: Dictionary = Career.BUILD_MODULES[kind][fitting]
				_fitting_icon(choice,str(fitting))
				choice.add_theme_constant_override("icon_max_width",26)
				choice.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
				choice.tooltip_text = "%s · +%d coins" % [str(part.effect),int(part.cost)]
				choice.disabled = not fitted and tray_fittings.size() >= career.build_module_limit(kind)
				choice.accessibility_name = label
			else:
				choice.tooltip_text = "Remove all extra fittings"
			choice.pressed.connect(_toggle_tray_fitting.bind(kind,str(fitting),content))
			tile.add_child(choice)
			if not str(fitting).is_empty():
				var caption := _catalog_label(label)
				caption.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
				caption.add_theme_font_size_override("font_size",12)
				tile.add_child(caption)
			if str(fitting) == focus_fitting:
				choice.grab_focus()
		var gesture := _catalog_label("Fittings %d/%d · Tap to add or remove." % [tray_fittings.size(),career.build_module_limit(kind)])
		gesture.add_theme_font_size_override("font_size",14)
		content.add_child(gesture)
		if focus_fitting != "!":
			var detail_text := "Extra fittings removed."
			if not focus_fitting.is_empty():
				var focused_spec: Dictionary = Career.BUILD_MODULES[kind][focus_fitting]
				detail_text = "+%d coins · %s" % [int(focused_spec.cost),str(focused_spec.effect)]
			var detail := _catalog_label(detail_text)
			detail.add_theme_font_size_override("font_size",15)
			detail.add_theme_color_override("font_color",Color("#365c38"))
			content.add_child(detail)
	_add_tray_actions(content,kind,cost)
	if tray_design_open:
		var name_edit := LineEdit.new()
		name_edit.max_length = 32
		name_edit.placeholder_text = "Name your building (optional)"
		name_edit.text = tray_build_name
		name_edit.add_theme_stylebox_override("normal",_style(Color("#e5e9d6"),10))
		name_edit.add_theme_stylebox_override("focus",_style(Color("#dce7c7"),10))
		name_edit.add_theme_color_override("font_color",Color("#203829"))
		name_edit.add_theme_color_override("font_placeholder_color",Color("#52664e"))
		name_edit.add_theme_color_override("caret_color",Color("#203829"))
		name_edit.text_changed.connect(func(value: String) -> void:
			tray_build_name = career.clean_building_name(value)
		)
		name_edit.focus_exited.connect(func() -> void:
			name_edit.text = tray_build_name
			_update_tray_build_preview()
		)
		content.add_child(name_edit)
		var design_actions := HBoxContainer.new()
		content.add_child(design_actions)
		var edit := _button("Edit")
		_compact_button(edit)
		edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		edit.tooltip_text = "Adjust position, paint and individual fittings"
		edit.disabled = _tray_build_site(kind).is_empty()
		edit.pressed.connect(func() -> void:
			_choose_tray_building(kind,true,_tray_selected_plan(kind))
		)
		design_actions.add_child(edit)
		var look := _button("Hide look" if tray_look_open else "Look")
		_compact_button(look)
		look.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		look.tooltip_text = "Choose paint and rotate the building"
		look.pressed.connect(func() -> void:
			tray_look_open = not tray_look_open
			_update_tray_build_preview(true)
			_fill_mobile_build_choices.call_deferred(content)
		)
		design_actions.add_child(look)
		var save := _button("Save")
		_compact_button(save)
		save.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		save.tooltip_text = "Save and pin this design without building it"
		save.disabled = career.build_plans.size() >= Career.MAX_BUILD_PLANS
		save.pressed.connect(func() -> void:
			_save_tray_design(_tray_selected_plan(kind))
		)
		design_actions.add_child(save)
	if tray_look_open:
		var appearance := HBoxContainer.new()
		appearance.add_theme_constant_override("separation",4)
		content.add_child(appearance)
		for finish in Career.BUILD_PAINTS:
			var swatch := _button(str(finish).capitalize())
			_compact_button(swatch)
			swatch.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			swatch.add_theme_font_size_override("font_size",13)
			var tint := Color(str(BUILD_PAINT_SWATCHES[finish]))
			var style := _style(tint,10)
			if finish == tray_paint:
				style.border_color = Color("#edc45e")
				style.set_border_width_all(3)
			swatch.add_theme_stylebox_override("normal",style)
			swatch.add_theme_color_override("font_color",Color("#203829") if tint.get_luminance() > 0.46 else Color.WHITE)
			swatch.pressed.connect(func() -> void:
				tray_paint = str(finish)
				_update_tray_build_preview()
				_fill_mobile_build_choices.call_deferred(content)
			)
			appearance.add_child(swatch)
		var rotate := _button("↻")
		_compact_button(rotate)
		rotate.tooltip_text = "Rotate 90 degrees"
		rotate.pressed.connect(func() -> void:
			tray_rotation = (tray_rotation+1)%4
			_update_tray_build_preview(true)
			_fill_mobile_build_choices.call_deferred(content)
		)
		appearance.add_child(rotate)
	if career.coins < cost:
		content.add_child(_catalog_label("Need %d more coins." % (cost-career.coins)))
	elif career.builders_available() == 0:
		content.add_child(_catalog_label("This site will queue until a builder is free."))

## Customize the preview on the farm. Keep placement above the optional tools.
func _fill_touch_build_design(content: Container, focus_fitting: String) -> void:
	var kind := tray_build_choice
	var plan := _tray_selected_plan(kind)
	var cost := career.building_quote(kind,plan.modules)
	var heading := _catalog_label(tray_build_name if not tray_build_name.is_empty() else str(Career.BUILDINGS[kind].name))
	heading.add_theme_font_size_override("font_size",22)
	content.add_child(heading)
	_add_tray_actions(content,kind,cost)
	var presets := HBoxContainer.new()
	presets.add_theme_constant_override("separation",4)
	content.add_child(presets)
	for setup in _building_setups(kind):
		var parts: Array = setup.parts
		var choice := _button(str(setup.name))
		_compact_button(choice)
		choice.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		choice.tooltip_text = "%d coins · %s" % [career.building_quote(kind,parts),career.building_design_impact(kind,parts)]
		if _same_build_fittings(tray_fittings,parts):
			choice.add_theme_stylebox_override("normal",_style(Color("#edc45e"),10))
		choice.pressed.connect(_apply_tray_setup.bind(kind,parts,content))
		presets.add_child(choice)
	var fittings := HBoxContainer.new()
	fittings.add_theme_constant_override("separation",4)
	content.add_child(fittings)
	var detail_text := "Tap parts to add or remove · %d/%d fitted" % [tray_fittings.size(),career.build_module_limit(kind)]
	for fitting in Career.BUILD_MODULES[kind]:
		var part: Dictionary = Career.BUILD_MODULES[kind][fitting]
		var fitted: bool = fitting in tray_fittings
		var tile := VBoxContainer.new()
		tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		fittings.add_child(tile)
		var toggle := _button("")
		_compact_button(toggle)
		_fitting_icon(toggle,str(fitting))
		toggle.add_theme_constant_override("icon_max_width",28)
		toggle.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
		toggle.accessibility_name = str(part.name)
		toggle.tooltip_text = str(part.effect)
		toggle.disabled = not fitted and tray_fittings.size() >= career.build_module_limit(kind)
		if fitted:
			toggle.add_theme_stylebox_override("normal",_style(Color("#edc45e"),10))
		toggle.pressed.connect(_toggle_tray_fitting.bind(kind,str(fitting),content))
		tile.add_child(toggle)
		var label := _catalog_label("%s\n+%d" % [str(part.name),int(part.cost)])
		label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		label.add_theme_font_size_override("font_size",12)
		tile.add_child(label)
		if str(fitting) == focus_fitting:
			detail_text = "%s · %s" % ["Fitted" if fitted else "Removed",str(part.effect)]
	var detail := _catalog_label(detail_text)
	detail.add_theme_font_size_override("font_size",15)
	content.add_child(detail)
	var tools := HBoxContainer.new()
	content.add_child(tools)
	var map_view := _button("Map view")
	var look := _button("Hide look" if tray_look_open else "Name & look")
	var save := _button("Save design")
	for button in [map_view,look,save]:
		_compact_button(button)
		button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		tools.add_child(button)
	map_view.tooltip_text = "Keep this design and position it on the farm"
	map_view.pressed.connect(func() -> void:
		tray_design_open = false
		tray_look_open = false
		tray_compact = true
		_update_tray_build_preview(true)
		_fill_mobile_build_choices.call_deferred(content)
	)
	look.pressed.connect(func() -> void:
		tray_look_open = not tray_look_open
		_fill_mobile_build_choices.call_deferred(content)
	)
	save.disabled = career.build_plans.size() >= Career.MAX_BUILD_PLANS
	save.pressed.connect(func() -> void: _save_tray_design(_tray_selected_plan(kind)))
	if tray_look_open:
		var name_edit := LineEdit.new()
		name_edit.placeholder_text = "Building name (optional)"
		name_edit.max_length = 32
		name_edit.text = tray_build_name
		name_edit.add_theme_stylebox_override("normal",_style(Color("#e5e9d6"),10))
		name_edit.add_theme_stylebox_override("focus",_style(Color("#dce7c7"),10))
		name_edit.add_theme_color_override("font_color",Color("#203829"))
		name_edit.add_theme_color_override("font_placeholder_color",Color("#52664e"))
		name_edit.add_theme_color_override("caret_color",Color("#203829"))
		name_edit.text_changed.connect(func(value: String) -> void: tray_build_name = career.clean_building_name(value))
		name_edit.focus_exited.connect(func() -> void: _update_tray_build_preview())
		content.add_child(name_edit)
		var colors := HBoxContainer.new()
		content.add_child(colors)
		for finish in Career.BUILD_PAINTS:
			var swatch := _button(str(finish).capitalize())
			_compact_button(swatch)
			swatch.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			if finish == tray_paint:
				swatch.add_theme_stylebox_override("normal",_style(Color("#edc45e"),10))
			swatch.pressed.connect(func() -> void:
				tray_paint = str(finish)
				_update_tray_build_preview()
				_fill_mobile_build_choices.call_deferred(content)
			)
			colors.add_child(swatch)

func _add_tray_actions(content: Container, kind: String, cost: int) -> void:
	var actions := HBoxContainer.new()
	content.add_child(actions)
	# Give the player a useful next action when placement is blocked.
	var site := _tray_build_site(kind)
	var blocker := ""
	var place_text := "Build · %d coins" % cost
	if site.is_empty():
		if tray_preview_position is Vector2:
			blocker = "auto"
			place_text = "Use suggested spot"
		elif career.yard_expansions < Career.YARD_EXPANSION_COSTS.size():
			blocker = "expand"
			place_text = "Expand building yard"
		else:
			blocker = "space"
			place_text = "Return to yard"
	elif career.coins < cost:
		blocker = "coins"
		place_text = "Earn coins · need %d more" % (cost-career.coins)
	elif career.builders_available() == 0:
		place_text = "Queue build · %d coins" % cost
	var place := _button(place_text)
	place.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	place.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	if blocker.is_empty():
		place.pressed.connect(_place_tray_preview.bind(kind,content))
	else:
		place.pressed.connect(_recover_tray_placement.bind(blocker,content))
	actions.add_child(place)
	if not portrait or tray_design_open:
		var turn := _button("↻" if portrait else "Rotate ↻")
		_compact_button(turn)
		turn.tooltip_text = "Rotate the building 90 degrees"
		turn.pressed.connect(func() -> void:
			tray_rotation = (tray_rotation+1)%4
			_update_tray_build_preview(true)
			_fill_mobile_build_choices.call_deferred(content)
		)
		actions.add_child(turn)
	var customize := _button("Back" if tray_design_open else "Customize")
	_compact_button(customize)
	customize.pressed.connect(func() -> void:
		tray_compact = false
		tray_design_open = not tray_design_open
		if not tray_design_open:
			tray_look_open = false
			tray_compact = false
		_update_tray_build_preview(true)
		_fill_mobile_build_choices.call_deferred(content)
	)
	actions.add_child(customize)

func _select_mobile_build_choice(kind: String, content: Container) -> void:
	if not is_instance_valid(content):
		return
	if kind == tray_build_choice:
		return
	_set_tray_build_kind(kind)
	# Keep the building strip open for comparison. View farm collapses it.
	_update_tray_build_preview()
	_fill_mobile_build_choices.call_deferred(content)

## Keep each building's temporary fittings while comparing types in this tray.
func _remember_tray_draft() -> void:
	if Career.BUILDINGS.has(tray_build_choice):
		tray_drafts[tray_build_choice] = _tray_selected_plan(tray_build_choice).duplicate(true)

func _set_tray_build_kind(kind: String) -> void:
	if not Career.BUILDINGS.has(kind) or kind == tray_build_choice:
		return
	_remember_tray_draft()
	tray_build_choice = kind
	tray_fittings.clear()
	tray_build_name = ""
	tray_paint = "original"
	tray_rotation = 0
	if tray_drafts.has(kind):
		var draft: Dictionary = tray_drafts[kind]
		for fitting in draft.modules:
			tray_fittings.append(str(fitting))
		tray_build_name = str(draft.name)
		tray_paint = str(draft.paint)
		tray_rotation = int(draft.rotation)

## Save the selected fittings without spending coins or occupying a yard spot.
func _save_tray_design(plan: Dictionary) -> void:
	var kind := str(plan.kind)
	var default_name := str(plan.get("name",""))
	if default_name.is_empty():
		default_name = str(Career.BUILDINGS[kind].name) + " design"
	_open_plan_name(default_name,func(title: String) -> String:
		var note: String = career.save_build_design(kind,plan.modules,str(plan.paint),int(plan.rotation),title)
		if note == "Building plan saved.":
			career.pin_build_plan(career.build_plans.size()-1)
		return note
	,false,false,func() -> void:
		_close_build_tray()
		_open_build_hub(true)
	)

func _pending_build_slots() -> Array[int]:
	var slots: Array[int] = []
	for building in career.buildings:
		if int(building.get("days_left",0)) > 0:
			slots.append(int(building.slot))
	return slots

## Show active construction together so players can return to a site quickly.
func _open_build_projects() -> void:
	if not _open_panel("Construction"):
		return
	catalog_project_tags.clear()
	overlay_body.add_child(_catalog_label(_builder_status()))
	var capacity := career.builder_capacity()
	if capacity < 3:
		var required := 2 if capacity == 1 else 4
		var cost := career.next_builder_cost()
		var hire := _button("Hire builder · %d coins" % cost)
		hire.disabled = not career.can_hire_builder()
		hire.pressed.connect(func() -> void:
			var note := career.hire_builder()
			career.save_game()
			_close_workshop()
			_refresh(note)
			_open_build_projects()
		)
		overlay_body.add_child(hire)
		overlay_body.add_child(_catalog_label("Run another project at the same time. %s" % ("Reach farm level %d to hire." % required if career.level() < required else ("Need %d more coins." % maxi(0,cost-career.coins) if career.coins < cost else "Farm levels also unlock builders for free."))))
	var slots := _pending_build_slots()
	if slots.is_empty():
		overlay_body.add_child(_catalog_label("No buildings under construction."))
		return
	for slot in slots:
		var index := career.slot_building(slot)
		if index < 0:
			continue
		var kind := str(career.buildings[index].kind)
		var card := PanelContainer.new()
		card.add_theme_stylebox_override("panel",_style(Color("#dce7c7"),12))
		overlay_body.add_child(card)
		var row := HBoxContainer.new()
		card.add_child(row)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/build-%s.png" % kind) as Texture2D
		picture.custom_minimum_size = Vector2(72,64)
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		row.add_child(picture)
		var info := VBoxContainer.new()
		info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(info)
		var title := _catalog_label("%s · Spot %d" % [Career.BUILDINGS[kind].name,slot+1])
		title.add_theme_font_size_override("font_size",20)
		info.add_child(title)
		var clock := _catalog_label(_project_clock(slot))
		clock.set_meta("prefix","Time left · ")
		clock.text = "Time left · " + _project_clock(slot)
		catalog_project_tags[slot] = clock
		info.add_child(clock)
		var progress := ProgressBar.new()
		progress.show_percentage = false
		progress.custom_minimum_size.y = 12
		progress.add_theme_stylebox_override("background",_style(Color("#c2d0aa"),6))
		progress.add_theme_stylebox_override("fill",_style(Color("#4b985b"),6))
		progress.value = career.project_progress(career.buildings[index])*100.0
		info.add_child(progress)
		clock.set_meta("bar",progress)
		var actions := HBoxContainer.new()
		info.add_child(actions)
		var detail := _button("Details")
		_compact_button(detail)
		detail.pressed.connect(func() -> void:
			_close_workshop()
			_open_project_detail(slot)
		)
		actions.add_child(detail)
		var find := _button("Find")
		_compact_button(find)
		find.pressed.connect(func() -> void:
			_close_workshop()
			_select_building(slot,true)
		)
		actions.add_child(find)

func _close_build_tray() -> void:
	_clear_tray_build_preview()
	tray_preview_position = null
	tray_position_note = ""
	tray_projects_button = null
	if is_instance_valid(build_tray):
		build_tray.hide()
		build_tray.queue_free()
		if is_instance_valid(bottom_panel):
			bottom_panel.visible = tray_previous_bottom_visible
	build_tray = null
	build_tray_panel = null
	tray_mobile_content = null
	tray_can_place = false
	tray_camera_touches.clear()
	tray_camera_mouse = false

## Keep the draft when opening another screen to resolve a blocked placement.
func _recover_tray_placement(blocker: String, content: Container) -> void:
	if blocker != "auto" and Career.BUILDINGS.has(tray_build_choice):
		tray_recovery_plan = _tray_selected_plan(tray_build_choice)
	match blocker:
		"auto":
			tray_preview_position = null
			tray_position_note = "Suggested spot restored."
			_update_tray_build_preview(true)
			_fill_mobile_build_choices.call_deferred(content)
		"expand":
			_close_build_tray()
			_open_yard_expansion()
		"builders":
			_close_build_tray()
			_open_build_projects()
		"coins":
			_close_build_tray()
			if career.crates > 0 or not career.blend_lots.is_empty():
				_open_market()
			else:
				_focus_next_task()
				_refresh("Harvest and sell crops to earn building coins.")
		"space":
			_close_build_tray()
			_refresh("The yard is full. Move an existing building to clear space.")

## Navigate the map above the tray. Drag a preview to move it; drag open
## ground to pan the camera. A two finger gesture always controls the camera.
func _tray_world_point(point: Vector2) -> bool:
	return is_instance_valid(build_tray_panel) and point.y > 90 and not build_tray_panel.get_global_rect().has_point(point) and Rect2(Vector2.ZERO,get_viewport().get_visible_rect().size).has_point(point)

func _begin_tray_preview_drag(screen: Vector2) -> bool:
	if not tray_can_place or not is_instance_valid(tray_preview_model) or not _tray_world_point(screen):
		return false
	var center := tray_preview_model.position
	if camera.is_position_behind(center):
		return false
	var half: Vector2 = career.yard_half_size(tray_rotation)
	var bounds := Rect2(camera.unproject_position(center),Vector2.ZERO)
	for x in [-half.x,half.x]:
		for z in [-half.y,half.y]:
			for y in [0.0,2.1]:
				bounds = bounds.expand(camera.unproject_position(center+Vector3(x,y,z)))
	if not bounds.grow(5).has_point(screen):
		return false
	var hit: Variant = _ground_at(screen)
	if not hit is Vector3:
		return false
	var ground: Vector3 = hit
	tray_drag_offset = Vector2(center.x-ground.x,center.z-ground.z)
	tray_drag_point = Vector2(center.x,center.z)
	tray_drag_valid = career.yard_position_valid(tray_drag_point,tray_rotation)
	tray_preview_dragging = true
	return true

func _move_tray_preview_drag(screen: Vector2) -> void:
	if not tray_preview_dragging or not is_instance_valid(tray_preview_model):
		return
	tray_drag_valid = false
	if _tray_world_point(screen):
		var hit: Variant = _ground_at(screen)
		if hit is Vector3:
			var ground: Vector3 = hit
			tray_drag_point = career.snap_yard(Vector2(ground.x,ground.z)+tray_drag_offset)
			tray_drag_valid = career.yard_position_valid(tray_drag_point,tray_rotation)
			tray_preview_model.position = _yard_world(tray_drag_point)+Vector3.UP*0.025
	if tray_drag_valid:
		_update_tray_route(tray_drag_point,true)
	elif is_instance_valid(tray_preview_route):
		tray_preview_route.hide()
	if is_instance_valid(tray_preview_marker) and tray_preview_marker.get_child_count() > 0:
		var bracket := tray_preview_marker.get_child(0) as MeshInstance3D
		if bracket != null:
			bracket.material_override = yard_mark_materials["selected" if tray_drag_valid else "invalid"]

func _finish_tray_preview_drag(commit: bool) -> void:
	if not tray_preview_dragging:
		return
	tray_preview_dragging = false
	if commit:
		tray_preview_position = tray_drag_point
		tray_position_note = "Spot selected · Place when ready." if tray_drag_valid else "Blocked spot · Drag to clear ground."
	_update_tray_build_preview()
	if is_instance_valid(tray_mobile_content):
		_fill_mobile_build_choices(tray_mobile_content)

func _tray_place_at(point: Vector2) -> void:
	if not tray_can_place or not Career.BUILDINGS.has(tray_build_choice):
		return
	var hit: Variant = _ground_at(point)
	if not hit is Vector3:
		return
	var ground: Vector3 = hit
	if portrait and not tray_design_open:
		tray_compact = true
	var yard := career.snap_yard(Vector2(ground.x,ground.z))
	tray_preview_position = yard
	tray_position_note = "Spot selected · Place when ready." if career.yard_position_valid(yard,tray_rotation) else "Blocked spot · Drag to clear ground."
	if is_instance_valid(tray_mobile_content):
		_fill_mobile_build_choices(tray_mobile_content)
	_update_tray_build_preview()

func _handle_tray_navigation(event: InputEvent) -> bool:
	if event is InputEventMouse and event.device == InputEvent.DEVICE_ID_EMULATION:
		return Time.get_ticks_msec() < tray_camera_touch_until
	if event is InputEventScreenTouch:
		var touch := event as InputEventScreenTouch
		if touch.pressed:
			if tray_camera_touches.is_empty() and not _tray_world_point(touch.position):
				return false
			tray_camera_touches[touch.index] = touch.position
			if tray_camera_touches.size() == 1:
				tray_camera_start = touch.position
				tray_camera_moved = false
				_begin_tray_preview_drag(touch.position)
			else:
				# A second finger switches to camera navigation.
				_finish_tray_preview_drag(false)
				tray_camera_moved = true
			return true
		if tray_camera_touches.has(touch.index):
			tray_camera_touches.erase(touch.index)
			tray_camera_touch_until = Time.get_ticks_msec()+150
			palette_touch_suppress_until = tray_camera_touch_until
			if tray_preview_dragging:
				_move_tray_preview_drag(touch.position)
				_finish_tray_preview_drag(tray_camera_moved)
			elif tray_camera_touches.is_empty() and not tray_camera_moved:
				_tray_place_at(touch.position)
			return true
	if event is InputEventScreenDrag and tray_camera_touches.has(event.index):
		var previous: Vector2 = tray_camera_touches[event.index]
		var old_points := tray_camera_touches.values()
		tray_camera_touches[event.index] = event.position
		if tray_camera_touches.size() == 2:
			var points := tray_camera_touches.values()
			var old_distance: float = old_points[0].distance_to(old_points[1])
			var distance: float = points[0].distance_to(points[1])
			if old_distance > 8 and distance > 8:
				_zoom_farm(old_distance/distance,(Vector2(points[0])+Vector2(points[1]))*0.5)
		elif tray_camera_touches.size() == 1:
			tray_camera_moved = tray_camera_moved or event.position.distance_to(tray_camera_start) > 8
			if tray_camera_moved:
				if tray_preview_dragging:
					_move_tray_preview_drag(event.position)
				else:
					_pan_farm(previous,event.position)
		return true
	if event is InputEventMagnifyGesture and _tray_world_point(event.position):
		_zoom_farm(1.0/maxf(0.01,event.factor),event.position)
		return true
	if event is InputEventMouseButton:
		var mouse := event as InputEventMouseButton
		if mouse.pressed and _tray_world_point(mouse.position):
			if mouse.button_index in [MOUSE_BUTTON_WHEEL_UP,MOUSE_BUTTON_WHEEL_DOWN]:
				_zoom_farm(0.87 if mouse.button_index == MOUSE_BUTTON_WHEEL_UP else 1.15,mouse.position)
				return true
			if mouse.button_index == MOUSE_BUTTON_LEFT:
				tray_camera_mouse = true
				tray_camera_start = mouse.position
				tray_camera_moved = false
				_begin_tray_preview_drag(mouse.position)
				return true
		if tray_camera_mouse and mouse.button_index == MOUSE_BUTTON_LEFT and not mouse.pressed:
			tray_camera_mouse = false
			if tray_preview_dragging:
				_move_tray_preview_drag(mouse.position)
				_finish_tray_preview_drag(tray_camera_moved)
			elif not tray_camera_moved:
				_tray_place_at(mouse.position)
			return true
	if event is InputEventMouseMotion and tray_camera_mouse:
		tray_camera_moved = tray_camera_moved or event.position.distance_to(tray_camera_start) > 8
		if tray_camera_moved:
			if tray_preview_dragging:
				_move_tray_preview_drag(event.position)
			else:
				_pan_farm(event.position-event.relative,event.position)
		return true
	return false

## Keep saved designs on the farm instead of sending players through the
## catalog. Choosing a card opens the same free placement preview.
func _fill_tray_designs(column: Container) -> void:
	var actions := HBoxContainer.new()
	column.add_child(actions)
	var create := _button("Design new")
	create.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	create.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	create.disabled = career.build_plans.size() >= Career.MAX_BUILD_PLANS
	create.pressed.connect(func() -> void:
		var kind := _recommended_building()
		_open_tray_design_on_map({"kind":kind,"modules":[],"paint":"original","rotation":0,"name":""},true)
	)
	actions.add_child(create)
	if not career.build_plans.is_empty():
		var manage := _button("Manage")
		manage.pressed.connect(func() -> void:
			var slot := selected_yard_slot
			_close_build_tray()
			_open_build_plans(slot)
		)
		actions.add_child(manage)
	if career.build_plans.is_empty():
		column.add_child(_catalog_label("Choose a building, fit parts and paint it. Save the design to reuse it here."))
		create.grab_focus()
		return
	# One small, on-demand viewport previews the actual saved fittings and paint.
	# The cards below remain cheap static images even with a large collection.
	var preview_row := HBoxContainer.new()
	column.add_child(preview_row)
	var preview := TextureRect.new()
	preview.custom_minimum_size = Vector2(150,105) if portrait else Vector2(210,120)
	preview.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	preview.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	preview.mouse_filter = Control.MOUSE_FILTER_IGNORE
	preview_row.add_child(preview)
	var preview_info := VBoxContainer.new()
	preview_info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	preview_row.add_child(preview_info)
	var caption := _catalog_label("")
	preview_info.add_child(caption)
	var place_preview := _button("Use on farm")
	place_preview.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	place_preview.pressed.connect(_place_tray_design)
	preview_info.add_child(place_preview)
	var view := SubViewport.new()
	view.size = Vector2i(256,144)
	view.own_world_3d = true
	view.render_target_update_mode = SubViewport.UPDATE_DISABLED
	preview.add_child(view)
	preview.texture = view.get_texture()
	var world := WorldEnvironment.new()
	var environment := Environment.new()
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color("#dce5c5")
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color("#e5ebdc")
	environment.ambient_light_energy = 0.75
	world.environment = environment
	view.add_child(world)
	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-48,-35,0)
	light.light_energy = 0.9
	view.add_child(light)
	var cam := Camera3D.new()
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = 3.1
	cam.position = Vector3(3,2.8,4)
	view.add_child(cam)
	cam.look_at(Vector3(0,0.65,0))
	cam.current = true
	var models := Node3D.new()
	view.add_child(models)
	_show_tray_design(clampi(tray_design_index,0,career.build_plans.size()-1),models,view,caption,place_preview)
	var scroll := ScrollContainer.new()
	scroll.custom_minimum_size.y = (190 if career.build_plans.size() <= 2 else 290) if portrait else 175
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	column.add_child(scroll)
	var grid := GridContainer.new()
	grid.columns = 2 if portrait else 4
	grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	grid.add_theme_constant_override("h_separation",8)
	grid.add_theme_constant_override("v_separation",6)
	scroll.add_child(grid)
	var first: Button
	for index in range(career.build_plans.size()):
		var plan: Dictionary = career.build_plans[index]
		var kind := str(plan.kind)
		var cost := career.building_quote(kind,plan.modules)
		var card := VBoxContainer.new()
		card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		grid.add_child(card)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/build-%s.png" % kind) as Texture2D
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		picture.custom_minimum_size.y = 62
		picture.mouse_filter = Control.MOUSE_FILTER_STOP
		picture.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
		picture.tooltip_text = "Preview this design"
		picture.gui_input.connect(_tray_design_input.bind(index,models,view,caption,place_preview))
		card.add_child(picture)
		var title := Label.new()
		title.text = str(plan.name)
		title.clip_text = true
		title.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		title.add_theme_color_override("font_color",Color("#203829"))
		title.add_theme_font_size_override("font_size",17)
		card.add_child(title)
		var swatches := HBoxContainer.new()
		card.add_child(swatches)
		var paint := ColorRect.new()
		paint.color = Color(str(BUILD_PAINT_SWATCHES.get(str(plan.paint),BUILD_PAINT_SWATCHES.original)))
		paint.custom_minimum_size = Vector2(22,22)
		paint.tooltip_text = str(plan.paint).capitalize()
		swatches.add_child(paint)
		var parts: Array[String] = []
		for module in plan.modules:
			parts.append(str(Career.BUILD_MODULES[kind][module].name))
			var icon := TextureRect.new()
			icon.texture = FITTING_ICONS[module]
			icon.custom_minimum_size = Vector2(24,22)
			icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			swatches.add_child(icon)
		var detail := _catalog_label(", ".join(parts) if not parts.is_empty() else str(Career.BUILDINGS[kind].name))
		detail.add_theme_font_size_override("font_size",14)
		card.add_child(detail)
		var use := _button("Preview · %d" % cost)
		_compact_button(use)
		use.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		use.tooltip_text = "Preview %s · %s" % [str(plan.name),", ".join(parts)]
		use.pressed.connect(_show_tray_design.bind(index,models,view,caption,place_preview))
		card.add_child(use)
		if first == null:
			first = use
	if first != null:
		first.grab_focus()

func _tray_design_input(event: InputEvent, index: int, models: Node3D, view: SubViewport, caption: Label, place: Button) -> void:
	var touch: bool = event is InputEventScreenTouch and not event.pressed
	var click: bool = event is InputEventMouseButton and event.device != InputEvent.DEVICE_ID_EMULATION and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed
	if touch or click:
		_show_tray_design(index,models,view,caption,place)

func _show_tray_design(index: int, models: Node3D, view: SubViewport, caption: Label, place: Button) -> void:
	if index < 0 or index >= career.build_plans.size() or not is_instance_valid(models):
		return
	tray_design_index = index
	var plan: Dictionary = career.build_plans[index]
	_clear(models)
	var model := Buildings.create(str(plan.kind),str(plan.paint),1)
	_add_build_fittings(model,plan)
	model.rotation.y = int(plan.rotation)*PI/2.0
	models.add_child(model)
	var cost := career.building_quote(str(plan.kind),plan.modules)
	caption.text = "%s\n%s" % [str(plan.name),str(Career.BUILDINGS[plan.kind].name)]
	place.text = "Use on farm · %d coins" % cost
	place.disabled = career.level() < int(Career.BUILDINGS[plan.kind].level)
	place.tooltip_text = "Load this design into the farm build tray"
	view.render_target_update_mode = SubViewport.UPDATE_ONCE

func _place_tray_design() -> void:
	if tray_design_index < 0 or tray_design_index >= career.build_plans.size():
		return
	var plan: Dictionary = career.build_plans[tray_design_index]
	_open_tray_design_on_map(plan)

func _open_tray_design_on_map(plan: Dictionary, customize: bool = false, position: Variant = null) -> void:
	_close_build_tray()
	_open_build_hub()
	if not is_instance_valid(tray_mobile_content):
		return
	_load_tray_design(plan,position)
	if customize:
		tray_design_open = true
		_update_tray_build_preview(true)
		_fill_mobile_build_choices(tray_mobile_content)

func _choose_tray_building(kind: String, customize: bool = false, saved: Dictionary = {}) -> void:
	if not is_instance_valid(build_tray) or career.level() < int(Career.BUILDINGS[kind].level):
		return
	var slot := _first_free_build_slot()
	if slot < 0:
		_close_build_tray()
		_open_build_catalog_hub()
		return
	var rotation := int(saved.get("rotation",tray_rotation if tray_can_place and kind == tray_build_choice else 0))
	var point: Vector2 = career.available_yard_position(career.yard_center(slot),rotation)
	if tray_can_place and kind == tray_build_choice and tray_preview_position is Vector2 and career.yard_position_valid(tray_preview_position,rotation):
		point = tray_preview_position
	elif selected_yard_slot >= 0 and selected_yard_slot < career.open_build_slots() and career.yard_position_valid(_selected_yard_point(),rotation):
		slot = selected_yard_slot
		point = _selected_yard_point()
	if not career.yard_position_valid(point,rotation):
		_close_build_tray()
		_open_build_catalog_hub()
		return
	# Suggest a useful connection when choosing from the general build tray.
	# An explicitly selected yard position remains the player's choice.
	var partner := career.yard_link_partner(kind)
	if selected_yard_slot < 0 and not tray_preview_position is Vector2 and not partner.is_empty() and career.building_level(partner) > 0 and career.yard_link_neighbor(kind,point) < 0:
		var linked: Variant = career.linked_yard_position(kind,rotation,-1,point)
		if linked is Vector2:
			point = linked
	var plan := saved if not saved.is_empty() else (_tray_selected_plan(kind) if tray_can_place and kind == tray_build_choice else _starter_build_plan(kind))
	_close_build_tray()
	if overview_active:
		_toggle_farm_overview()
	_start_placement(kind,false,-1,slot,plan,point,customize,false)

## Change the shell at the current spot. Each type starts with its own fittings.
func _change_placement_kind(kind: String) -> void:
	if build_kind.is_empty() or build_moving or kind == build_kind or not Career.BUILDINGS.has(kind):
		return
	if career.level() < int(Career.BUILDINGS[kind].level):
		return
	var slot := build_slot
	var point := build_position
	_end_placement()
	_start_placement(kind,false,-1,slot,_starter_build_plan(kind),point,true,false)

func _open_build_catalog_hub() -> void:
	if driving or farm_working or not pending_hint.is_empty() or not build_kind.is_empty() or is_instance_valid(overlay):
		return
	if selected_yard_slot >= 0:
		if selected_yard_slot < career.open_build_slots() and career.yard_position_valid(_selected_yard_point(),0):
			_open_build_catalog(-1,-1,true,_selected_yard_point(),true)
		else:
			_open_build_catalog(-1,selected_yard_slot,true,_selected_yard_point(),true)
		return
	var slot := _first_free_build_slot()
	if career.level() < 2 or slot < 0:
		_open_build_catalog(-1,-1,false,null,true)
		return
	var point: Vector2 = career.available_yard_position(career.yard_center(slot),0)
	if not career.yard_position_valid(point,0):
		_open_build_catalog(-1,-1,false,null,true)
		return
	if overview_active:
		_toggle_farm_overview()
	_select_yard_slot(slot,true,point)
	_open_build_catalog(-1,-1,true,point,true)

func _open_build_catalog(focus_slot: int = -1, target_slot: int = -1, from_world: bool = false, position: Variant = null, hub: bool = false) -> void:
	if not _open_panel("Farm buildings" if focus_slot >= 0 else "Build on your farm"):
		return
	overlay.anchor_top = 0.12
	overlay.anchor_bottom = 0.90
	catalog_open = true
	catalog_hub = hub
	if hub:
		build_choice_kind = ""
		build_choice_index = 0
		build_choice_selected = ""
		build_fittings_open = false
	catalog_hub_catalog = false
	catalog_focus = focus_slot
	catalog_tools_open = false
	catalog_target = target_slot
	catalog_manage = focus_slot >= 0
	catalog_show_locked = false
	catalog_from_world = from_world
	catalog_position = position
	_fill_build_catalog()

func _open_yard_expansion() -> void:
	if not _open_panel("Expand building yard"):
		return
	overlay.anchor_top = 0.40 if portrait else 0.30
	overlay.anchor_bottom = 0.82 if portrait else 0.70
	if career.yard_expansions >= Career.YARD_EXPANSION_COSTS.size():
		return
	var index: int = career.yard_expansions
	var cost: int = Career.YARD_EXPANSION_COSTS[index]
	var level: int = Career.YARD_EXPANSION_LEVELS[index]
	var info := Label.new()
	info.text = "Open two more building spots. Requires farm level %d." % level
	info.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	info.add_theme_color_override("font_color",Color("#203829"))
	overlay_body.add_child(info)
	var buy := _button("Expand yard · %d coins" % cost)
	buy.disabled = career.level() < level or career.coins < cost
	buy.pressed.connect(func() -> void:
		var note: String = career.expand_yard()
		career.save_game()
		_close_workshop()
		_refresh(note)
	)
	overlay_body.add_child(buy)

func _add_build_fittings(model: Node3D, building: Dictionary) -> void:
	var fitted: Array = career.building_modules(building)
	for i in range(fitted.size()):
		Buildings.add_module(model,str(fitted[i]),i,str(building.get("kind","")))
	Buildings.add_nameplate(model,str(building.get("kind","")),str(building.get("name","")))

func _open_build_modules(slot: int) -> void:
	var index: int = career.slot_building(slot)
	if index < 0 or not _open_panel("Building parts"):
		return
	overlay.anchor_top = 0.22 if portrait else 0.22
	overlay.anchor_bottom = 0.90 if portrait else 0.80
	_fill_build_modules(slot)

func _fill_build_modules(slot: int) -> void:
	_clear(overlay_body)
	var index: int = career.slot_building(slot)
	if index < 0:
		return
	var building: Dictionary = career.buildings[index]
	var kind: String = building.kind
	var fitted: Array = career.building_modules(building)
	overlay_body.add_child(_catalog_label("%s · Spot %d · %d/%d parts" % [Career.BUILDINGS[kind].name,slot+1,fitted.size(),career.build_module_limit(kind)]))
	for module in Career.BUILD_MODULES[kind]:
		var spec: Dictionary = Career.BUILD_MODULES[kind][module]
		var row := VBoxContainer.new()
		overlay_body.add_child(row)
		row.add_child(_catalog_label(str(spec.effect)))
		if module in fitted:
			var remove := _button("Remove %s · refund %d" % [spec.name,floori(float(spec.cost)/2.0)])
			remove.pressed.connect(func() -> void:
				var note: String = career.remove_module(slot,str(module))
				career.save_game()
				_refresh(note)
				_fill_build_modules(slot)
			)
			row.add_child(remove)
		else:
			var part := _button("Fit %s · %d coins" % [spec.name,spec.cost])
			part.disabled = career.coins < int(spec.cost) or fitted.size() >= Career.MAX_BUILD_MODULES
			part.pressed.connect(func() -> void:
				var note: String = career.fit_module(slot,str(module))
				career.save_game()
				_refresh(note)
				_fill_build_modules(slot)
			)
			row.add_child(part)
	var first := _find_page_button(overlay_body,"")
	if first != null:
		first.grab_focus()


func _first_free_build_slot() -> int:
	for slot in range(career.open_build_slots()):
		if career.slot_building(slot) < 0:
			return slot
	return -1

func _catalog_label(text: String) -> Label:
	var label := Label.new()
	label.text = text
	label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	label.add_theme_color_override("font_color",Color("#536444"))
	return label

## Building models form a compact palette with an automatic clear spot.
## Suggest the next useful building while keeping the full catalog available.
## Offer one affordable, missing building directly on a selected empty spot.
## Share the recommendation between the map preview and its action card.
func _suggested_yard_build(slot: int) -> Dictionary:
	var suggestion := _yard_build_suggestion(slot)
	if not suggestion.is_empty():
		return suggestion
	var candidate := _recommended_building()
	if not _building_in_progress(candidate) and career.coins >= int(Career.BUILDINGS[candidate].cost):
		return {"kind":candidate}
	return {}

func _yard_build_suggestion(slot: int) -> Dictionary:
	if slot < 0 or slot >= career.open_build_slots() or career.slot_building(slot) >= 0:
		return {}
	if not career.yard_position_valid(_selected_yard_point(),0):
		return {}
	var best := ""
	var best_score := -1
	for kind in Career.BUILDINGS:
		var spec: Dictionary = Career.BUILDINGS[kind]
		if career.has_building(kind) or _building_in_progress(str(kind)) or career.level() < int(spec.level) or career.coins < int(spec.cost):
			continue
		var score := _building_priority(str(kind))
		if score > best_score:
			best = str(kind)
			best_score = score
	return {"kind":best} if not best.is_empty() else {}

func _building_in_progress(kind: String) -> bool:
	for building in career.buildings:
		if str(building.kind) == kind and int(building.get("days_left",0)) > 0:
			return true
	return false

## Rank affordable buildings by the work currently waiting on the farm.
func _building_priority(kind: String) -> int:
	var spec: Dictionary = Career.BUILDINGS[kind]
	var missing := not career.has_building(kind)
	var score := (100 if career.coins >= int(spec.cost) else 0) + (25 if missing else 0)
	if _building_in_progress(kind):
		score -= 80
	if kind == "workshop" and missing:
		score += 45
	elif kind == "irrigation" and missing and career.plots.count("planted") > 0:
		score += 16
	elif kind == "harvest" and missing and career.plots.count("ripe") > 0:
		score += 16
	elif kind == "silo" and missing and career.crates >= 3:
		score += 12
	return score

func _building_suggestion_reason(kind: String) -> String:
	if _building_in_progress(kind):
		return "Construction in progress"
	if not career.has_building(kind):
		if kind == "workshop":
			return "Create products"
		if kind == "irrigation" and career.plots.count("planted") > 0:
			return "Water waiting plots"
		if kind == "harvest" and career.plots.count("ripe") > 0:
			return "Collect ripe crops"
		if kind == "silo" and career.crates >= 3:
			return "Boost stored crop sales"
	return str(Career.BUILDINGS[kind].effect)

func _recommended_building() -> String:
	var best := "workshop"
	var best_score := -1000
	for kind in Career.BUILDINGS:
		var spec: Dictionary = Career.BUILDINGS[kind]
		if career.level() < int(spec.level):
			continue
		var score := _building_priority(str(kind))
		if score > best_score:
			best = kind
			best_score = score
	return best

func _fill_build_picker(from_landing: bool = false) -> void:
	var intro := "Choose a building to preview its spot on the farm."
	if not from_landing:
		intro += " · Spot %d" % (catalog_target+1)
	if career.level() < 2:
		intro = "Reach farm level 2 to start building."
	overlay_body.add_child(_catalog_label(intro))
	if from_landing and career.level() < 2:
		overlay_body.add_child(_catalog_label("Sell %d more crates to unlock buildings." % maxi(0,int(Career.LEVEL_SALES[1])-career.sales)))
		var field := _button("Open market" if career.crates > 0 else "Return to field")
		field.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		field.pressed.connect(func() -> void:
			_close_workshop()
			if career.crates > 0:
				_open_market()
			else:
				_focus_next_task()
				_refresh()
		)
		overlay_body.add_child(field)
	else:
		overlay_body.add_child(_catalog_label(_builder_status() + " · 1 min per new building"))
	var grid := GridContainer.new()
	grid.columns = 2 if from_landing else (1 if portrait else 2)
	grid.add_theme_constant_override("h_separation",10)
	grid.add_theme_constant_override("v_separation",10)
	overlay_body.add_child(grid)
	var first: Button
	var recommended := _recommended_building()
	var kinds: Array = []
	var locked_count := 0
	for kind in Career.BUILDINGS:
		if career.level() < int(Career.BUILDINGS[kind].level):
			locked_count += 1
		if from_landing or catalog_show_locked or career.level() >= int(Career.BUILDINGS[kind].level):
			kinds.append(kind)
	if recommended in kinds:
		kinds.erase(recommended)
		kinds.push_front(recommended)
	for kind in kinds:
		var spec: Dictionary = Career.BUILDINGS[kind]
		var slot := catalog_target if catalog_target >= 0 else _first_free_build_slot()
		var point := _catalog_build_position(slot)
		var room := slot >= 0 and career.slot_building(slot) < 0 and career.yard_position_valid(point,0)
		var available: bool = career.level() >= int(spec.level) and career.coins >= int(spec.cost) and room
		# Players can inspect and customize a placement before they can afford it.
		var previewable: bool = career.level() >= int(spec.level) and room
		var tile := PanelContainer.new()
		var tile_style := _style(Color("#e5e9d6"),14)
		if kind == recommended and previewable:
			tile_style.border_color = Color("#967534")
			tile_style.set_border_width_all(2)
		tile_style.content_margin_left = 10
		tile_style.content_margin_right = 10
		tile_style.content_margin_top = 8
		tile_style.content_margin_bottom = 10
		tile.add_theme_stylebox_override("panel",tile_style)
		tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		grid.add_child(tile)
		if previewable:
			tile.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
			tile.gui_input.connect(func(event: InputEvent) -> void:
				if (event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed) or (event is InputEventScreenTouch and not event.pressed):
					if from_landing:
						_select_build_choice(str(kind))
						return
					_quick_build_catalog(str(kind),slot,point)
			)
		var column: Container = HBoxContainer.new() if portrait and not from_landing else VBoxContainer.new()
		column.add_theme_constant_override("separation",4)
		tile.add_child(column)
		var thumb := TextureRect.new()
		thumb.texture = load("res://assets/build-%s.png" % kind) as Texture2D
		thumb.custom_minimum_size = Vector2(76,76) if portrait and not from_landing else Vector2(0,68 if portrait else 88)
		thumb.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		thumb.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		thumb.mouse_filter = Control.MOUSE_FILTER_IGNORE
		column.add_child(thumb)
		var info := VBoxContainer.new()
		info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		info.add_theme_constant_override("separation",4)
		column.add_child(info)
		var title := Label.new()
		title.text = str(spec.name) + (" · Suggested" if kind == recommended and previewable and not _building_in_progress(str(kind)) else "")
		title.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		title.add_theme_font_size_override("font_size",20)
		title.add_theme_color_override("font_color",Color("#203829"))
		info.add_child(title)
		var effect := _catalog_label(str(spec.effect))
		if kind == recommended and previewable and not _building_in_progress(str(kind)):
			var reason := _building_suggestion_reason(str(kind))
			if reason != str(spec.effect):
				effect.text = reason + " · " + str(spec.effect)
		effect.size_flags_vertical = Control.SIZE_EXPAND_FILL
		info.add_child(effect)
		if from_landing:
			var owned: int = career.building_count(str(kind))
			if owned > 0:
				info.add_child(_catalog_label("Owned · %d" % owned))
		if not available:
			info.add_child(_catalog_label("%d coins · Level %d" % [int(spec.cost),int(spec.level)]))
		var build := _button(("View · %d" if from_landing else "Choose spot · %d") % int(spec.cost))
		build.disabled = not previewable
		build.tooltip_text = "Preview placement for %d coins" % int(spec.cost)
		if career.level() < int(spec.level):
			build.text = "Level %d" % int(spec.level)
		elif not room:
			build.text = "Yard full"
		elif career.coins < int(spec.cost):
			build.text = "Preview · need %d more" % (int(spec.cost)-career.coins)
		elif career.builders_available() == 0:
			build.text = "Preview · queue"
		else:
			build.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
			if first == null:
				first = build
		build.pressed.connect(func() -> void:
			if from_landing:
				_select_build_choice(str(kind))
				return
			_quick_build_catalog(str(kind),slot,point)
		)
		info.add_child(build)
		if previewable and not from_landing:
			var position := _button("Customize parts")
			position.flat = true
			position.add_theme_font_size_override("font_size",15)
			position.pressed.connect(func() -> void:
				_preview_catalog_building(str(kind))
			)
			info.add_child(position)
	if locked_count > 0 and not from_landing:
		var show_locked := _button("Hide locked buildings" if catalog_show_locked else "Show %d locked buildings" % locked_count)
		show_locked.pressed.connect(func() -> void:
			catalog_show_locked = not catalog_show_locked
			_fill_build_catalog()
		)
		overlay_body.add_child(show_locked)
	if not from_landing:
		_add_saved_plans_link(catalog_target)
	if not from_landing:
		var back := _button("Back to farm" if catalog_from_world else "Building overview")
		back.pressed.connect(func() -> void:
			if catalog_from_world:
				_close_workshop()
				_reset_yard_selection()
			else:
				catalog_target = -1
				catalog_manage = true
				_fill_build_catalog()
		)
		overlay_body.add_child(back)
	if first != null:
		first.grab_focus()

func _catalog_build_position(slot: int) -> Vector2:
	if catalog_position is Vector2:
		return career.snap_yard(catalog_position)
	var preferred: Vector2 = career.yard_center(slot) if slot >= 0 else Vector2.ZERO
	return career.available_yard_position(career.snap_yard(preferred),0)

func _select_build_choice(kind: String) -> void:
	build_choice_selected = kind
	build_choice_kind = ""
	catalog_hub_catalog = false
	_fill_build_catalog()

## Preview the suggested spot before committing coins.
func _quick_build_catalog(kind: String, slot: int, point: Vector2) -> void:
	if not is_instance_valid(overlay) or not build_kind.is_empty():
		return
	if slot < 0 or not career.yard_position_valid(point,0):
		return
	_close_workshop()
	_start_placement(kind,false,-1,slot,{},point,false)

## Open the placement editor for manual positioning and customization.
func _preview_catalog_building(kind: String) -> void:
	if not is_instance_valid(overlay) or not build_kind.is_empty() or not Career.BUILDINGS.has(kind):
		return
	var spec: Dictionary = Career.BUILDINGS[kind]
	if career.level() < int(spec.level):
		return
	var slot := catalog_target
	var position: Variant = catalog_position
	_close_workshop()
	_start_placement(kind,false,-1,slot,{},position,true)

func _fill_build_landing() -> void:
	if catalog_hub and not catalog_hub_catalog:
		overlay.anchor_bottom = 0.76 if portrait else 0.72
		_fill_build_choices()
		return
	if catalog_hub:
		overlay.anchor_bottom = 0.90
	var free_slot := _first_free_build_slot()
	if free_slot >= 0:
		_fill_build_picker(true)
	else:
		overlay_body.add_child(_catalog_label("All open spots are occupied. Manage a building or expand the yard."))
	_add_yard_tools()
	var tools := HFlowContainer.new()
	overlay_body.add_child(tools)
	var design := _button("Design a building")
	design.pressed.connect(func() -> void:
		_close_workshop()
		_open_build_plan_editor(-1)
	)
	tools.add_child(design)
	_add_saved_plans_link(-1)
	if not career.buildings.is_empty():
		var arrange := _button("Arrange farm")
		arrange.pressed.connect(func() -> void:
			_close_workshop()
			_begin_layout_mode()
		)
		tools.add_child(arrange)
		var manage := _button("Manage buildings · %d" % career.buildings.size())
		manage.pressed.connect(func() -> void:
			catalog_manage = true
			_fill_build_catalog()
		)
		tools.add_child(manage)
	if career.level() >= 3 and career.yard_expansions < Career.YARD_EXPANSION_COSTS.size():
		var expand := _button("Expand yard · +2 spots")
		expand.pressed.connect(func() -> void:
			_close_workshop()
			_open_yard_expansion()
		)
		tools.add_child(expand)
	if catalog_hub:
		var back := _button("‹ Build choices")
		back.pressed.connect(func() -> void:
			catalog_hub_catalog = false
			_fill_build_catalog()
		)
		tools.add_child(back)

## Start with a useful fitting when it fits the player's current budget.
## The placement editor lets the player change or remove it before paying.
func _starter_build_plan(kind: String) -> Dictionary:
	var preferred := {"workshop":["mixer","packer","solar"],"irrigation":["tank","solar"],
		"harvest":["conveyor","sorter"],"silo":["dryer","solar"],"nursery":["seed_press","solar"]}
	var modules: Array = []
	for part in preferred.get(kind,[]):
		if career.building_quote(kind,[part]) <= career.coins:
			modules.append(str(part))
			break
	return {"kind":kind,"modules":modules,"paint":"original","rotation":0}

## Offer concrete, priced starting designs. Individual fittings remain editable.
func _placement_build_presets(kind: String) -> Array[Dictionary]:
	var presets: Array[Dictionary] = [{"name":"Basic","modules":[]}]
	var roles := {"seed_press":"Seed savings","solar":"Efficient","tank":"Yield","conveyor":"Yield","sorter":"Sorting",
		"dryer":"Drying","mixer":"Fast batches","packer":"Packaging"}
	var all_parts: Array = []
	for module in Career.BUILD_MODULES[kind]:
		all_parts.append(str(module))
		presets.append({"name":str(roles.get(module,Career.BUILD_MODULES[kind][module].name)),"modules":[str(module)]})
	if kind == "workshop":
		presets.append({"name":"Production pair","modules":["mixer","packer"]})
	if all_parts.size() > 1 and all_parts.size() <= career.build_module_limit(kind):
		presets.append({"name":"Full setup","modules":all_parts})
	return presets

## Start with one useful building. The full catalog and yard tools are one tap away.
func _fill_build_choices() -> void:
	if career.level() < 2:
		var card := HBoxContainer.new()
		overlay_body.add_child(card)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/build-workshop.png") as Texture2D
		picture.custom_minimum_size = Vector2(90,90)
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		card.add_child(picture)
		var info := VBoxContainer.new()
		info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		card.add_child(info)
		info.add_child(_catalog_label("First building · Produce workshop"))
		info.add_child(_catalog_label("Make and sell your own crop products."))
		var progress := ProgressBar.new()
		progress.max_value = Career.LEVEL_SALES[1]
		progress.value = mini(career.sales,int(Career.LEVEL_SALES[1]))
		progress.show_percentage = false
		progress.custom_minimum_size.y = 12
		info.add_child(progress)
		info.add_child(_catalog_label("Level 2 · %d/%d crates sold" % [career.sales,Career.LEVEL_SALES[1]]))
		var next := _button("Level up" if career.can_level_up() else ("Sell crops" if career.crates > 0 else "Return to farm"))
		next.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		next.pressed.connect(func() -> void:
			_close_workshop()
			if career.can_level_up():
				_level_up()
			elif career.crates > 0:
				_open_market()
			else:
				_focus_next_task()
				_refresh()
		)
		overlay_body.add_child(next)
		return
	var primary: Button
	var slot := _first_free_build_slot()
	if slot < 0:
		overlay_body.add_child(_catalog_label("Your yard is full. Open the catalog to manage buildings or expand."))
	else:
		var kind := _recommended_building()
		if Career.BUILDINGS.has(build_choice_selected) and career.level() >= int(Career.BUILDINGS[build_choice_selected].level):
			kind = build_choice_selected
		var new_choice := build_choice_kind != kind
		if new_choice:
			build_choice_kind = kind
			build_choice_index = 0
			build_fittings_open = false
		var spec: Dictionary = Career.BUILDINGS[kind]
		var point := _catalog_build_position(slot)
		var recipes := _building_recipes(kind)
		if new_choice:
			var starter := _starter_build_plan(kind)
			if not starter.modules.is_empty():
				for i in range(recipes.size()):
					if recipes[i].modules == starter.modules:
						build_choice_index = i
						break
		build_choice_index = clampi(build_choice_index,0,recipes.size()-1)
		var recipe: Dictionary = recipes[build_choice_index]
		var plan := {"kind":kind,"modules":recipe.modules.duplicate(),"paint":"original","rotation":0}
		var total: int = career.building_quote(kind,plan.modules)
		var next_kind := ""
		var next_level := 999
		for candidate in Career.BUILDINGS:
			var required := int(Career.BUILDINGS[candidate].level)
			if required > career.level() and required < next_level:
				next_kind = str(candidate)
				next_level = required
		if not next_kind.is_empty():
			overlay_body.add_child(_catalog_label("Next unlock · %s at level %d" % [Career.BUILDINGS[next_kind].name,next_level]))
		var card := PanelContainer.new()
		var style := _style(Color("#dce7c7"),14)
		style.border_color = Color("#967534")
		style.set_border_width_all(2)
		card.add_theme_stylebox_override("panel",style)
		overlay_body.add_child(card)
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation",12)
		card.add_child(row)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/build-%s.png" % kind) as Texture2D
		picture.custom_minimum_size = Vector2(90,90) if portrait else Vector2(120,120)
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		row.add_child(picture)
		var info := VBoxContainer.new()
		info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(info)
		info.add_child(_catalog_label("Your building" if not build_choice_selected.is_empty() else "Suggested for your farm"))
		var title := Label.new()
		title.text = str(spec.name)
		title.add_theme_font_size_override("font_size",22)
		title.add_theme_color_override("font_color",Color("#203829"))
		info.add_child(title)
		info.add_child(_catalog_label(str(spec.effect)))
		var fittings := _button("Hide fittings" if build_fittings_open else "Choose fittings")
		fittings.pressed.connect(func() -> void:
			build_fittings_open = not build_fittings_open
			_fill_build_catalog()
		)
		overlay_body.add_child(fittings)
		if build_fittings_open:
			var designs := HFlowContainer.new()
			designs.add_theme_constant_override("h_separation",6)
			designs.add_theme_constant_override("v_separation",6)
			overlay_body.add_child(designs)
			for i in range(recipes.size()):
				var option: Dictionary = recipes[i]
				var pick := _button(str(option.name))
				pick.name = "BuildChoice%d" % i
				_compact_button(pick)
				pick.toggle_mode = true
				pick.button_pressed = i == build_choice_index
				pick.tooltip_text = "%d coins" % career.building_quote(kind,option.modules)
				pick.pressed.connect(func() -> void:
					build_choice_index = i
					_fill_build_catalog()
					var selected_choice := overlay_body.find_child("BuildChoice%d" % i,true,false) as Button
					if selected_choice != null:
						selected_choice.grab_focus()
				)
				designs.add_child(pick)
		var effects: Array[String] = []
		for module in plan.modules:
			effects.append(str(Career.BUILD_MODULES[kind][module].effect))
		overlay_body.add_child(_catalog_label(" ".join(effects) if not effects.is_empty() else "Basic building · no extra fittings."))
		var place := _button("Place · %d coins" % total)
		place.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		place.disabled = not career.yard_position_valid(point,0)
		if career.coins < total:
			place.text = "Preview · need %d more" % (total-career.coins)
		elif career.builders_available() == 0:
			place.text = "Preview queue · %d" % total
		place.pressed.connect(func() -> void:
			_close_workshop()
			_start_placement(kind,false,-1,slot,plan,point,false,false)
		)
		overlay_body.add_child(place)
		if not place.disabled:
			primary = place
		var customize := _button("Customize this design")
		customize.pressed.connect(func() -> void:
			_close_workshop()
			_start_placement(kind,false,-1,slot,plan,point,true,false)
		)
		overlay_body.add_child(customize)
	var browse := _button("Choose another building")
	browse.pressed.connect(func() -> void:
		catalog_hub_catalog = true
		_fill_build_catalog()
	)
	overlay_body.add_child(browse)
	if primary != null:
		primary.grab_focus()
	else:
		browse.grab_focus()

func _add_yard_tools() -> void:
	var layouts := _button("Yard layouts · %d" % career.yard_layouts.size())
	layouts.pressed.connect(func() -> void:
		_close_workshop()
		_open_yard_layouts()
	)
	overlay_body.add_child(layouts)
	var paths := _button("Paint yard paths")
	paths.tooltip_text = "Lay brick or stone paths for 4 coins per tile."
	paths.pressed.connect(_open_yard_paths)
	overlay_body.add_child(paths)
	var decorate := _button("Decorate yard")
	decorate.tooltip_text = "Place flower planters, lamps and fences."
	decorate.pressed.connect(_open_yard_decor)
	overlay_body.add_child(decorate)

func _builder_status() -> String:
	return "Builders · %d/%d free" % [career.builders_available(),career.builder_capacity()]

func _sync_tray_projects_button() -> void:
	if not is_instance_valid(tray_projects_button) or tray_projects_button.is_queued_for_deletion():
		return
	var pending := _pending_build_slots()
	tray_projects_button.text = "Construction · %d" % pending.size() if not pending.is_empty() else _builder_status()

func _fill_build_overview() -> void:
	overlay_body.add_child(_catalog_label(_builder_status()))
	overlay_body.add_child(_catalog_label("%d of %d spots occupied" % [career.buildings.size(),career.open_build_slots()]))
	var free_slot := _first_free_build_slot()
	if free_slot >= 0:
		var build := _button("Build in spot %d" % (free_slot+1))
		build.pressed.connect(func() -> void:
			catalog_target = free_slot
			_fill_build_catalog()
		)
		overlay_body.add_child(build)
	if career.yard_expansions < Career.YARD_EXPANSION_COSTS.size():
		var expand := _button("Expand yard · +2 spots")
		expand.pressed.connect(func() -> void:
			_close_workshop()
			_open_yard_expansion()
		)
		overlay_body.add_child(expand)
	for building in career.buildings:
		var slot := int(building.slot)
		var spec: Dictionary = Career.BUILDINGS[building.kind]
		var days := int(building.get("days_left",0))
		var row := HBoxContainer.new()
		overlay_body.add_child(row)
		var label := _catalog_label("")
		var prefix := "%s · Spot %d · " % [spec.name,slot+1]
		label.text = prefix + (_project_clock(slot) if days > 0 else "Lv %d" % int(building.level))
		label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if days > 0:
			label.set_meta("prefix",prefix)
			catalog_project_tags[slot] = label
		row.add_child(label)
		var manage := _button("Manage")
		manage.pressed.connect(func() -> void:
			catalog_focus = slot
			catalog_tools_open = false
			_fill_build_catalog()
		)
		row.add_child(manage)

func _fill_build_catalog() -> void:
	catalog_project_tags.clear()
	catalog_rush_buttons.clear()
	_clear(overlay_body)
	if catalog_target >= 0:
		_fill_build_picker()
		return
	if catalog_focus < 0:
		if catalog_manage:
			var back := _button("Build menu")
			back.pressed.connect(func() -> void:
				catalog_manage = false
				_fill_build_catalog()
			)
			overlay_body.add_child(back)
			_fill_build_overview()
		else:
			_fill_build_landing()
		return
	var all := _button("All buildings")
	all.pressed.connect(func() -> void:
		catalog_focus = -1
		_fill_build_catalog()
	)
	overlay_body.add_child(all)
	overlay_body.add_child(_catalog_label("Manage this building."))
	var projects := false
	for building in career.buildings:
		if int(building.slot) == catalog_focus and int(building.get("days_left",0)) > 0:
			projects = true
	if projects:
		var progress := Label.new()
		progress.text = "Buildings finish automatically. Finish a project with coins if you need it sooner."
		progress.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		progress.add_theme_color_override("font_color",Color("#536444"))
		overlay_body.add_child(progress)
	for kind in Career.BUILDINGS:
		var spec: Dictionary = Career.BUILDINGS[kind]
		var slots: Array[int] = []
		for building in career.buildings:
			if building.kind == kind and (catalog_focus < 0 or int(building.slot) == catalog_focus):
				slots.append(int(building.slot))
		if catalog_focus >= 0 and slots.is_empty():
			continue
		for slot in slots:
			var index := career.slot_building(slot)
			var current := int(career.buildings[index].level)
			var card := VBoxContainer.new()
			overlay_body.add_child(card)
			var title := Label.new()
			var days := int(career.buildings[index].get("days_left",0))
			title.text = "%s · Spot %d · Lv %d" % [spec.name,slot+1,current]
			if days > 0:
				var prefix := "%s · Spot %d · " % [spec.name,slot+1]
				title.text = prefix + _project_clock(slot)
				title.set_meta("prefix",prefix)
				catalog_project_tags[slot] = title
			title.add_theme_color_override("font_color",Color("#203829"))
			card.add_child(title)
			var effect := Label.new()
			effect.text = "Building level %d." % int(career.buildings[index].pending_level) if days > 0 else career.building_effect(kind,current)
			for fitted in career.building_modules(career.buildings[index]):
				effect.text += " · " + str(Career.BUILD_MODULES[kind][fitted].name)
			effect.text += " · %s finish" % str(career.buildings[index].get("paint","original")).capitalize()
			effect.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			effect.add_theme_color_override("font_color",Color("#536444"))
			card.add_child(effect)
			if days == 0:
				if kind == "workshop":
					var make := _button("Make products")
					make.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
					make.pressed.connect(func() -> void:
						_close_workshop()
						_open_blend_workshop()
					)
					card.add_child(make)
				var design := _button("Design building")
				if kind != "workshop":
					design.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
				design.pressed.connect(func() -> void:
					_close_workshop()
					_open_build_customization(slot)
				)
				card.add_child(design)
				var tools := _button("Hide options" if catalog_tools_open else "Move, upgrade or copy")
				tools.pressed.connect(func() -> void:
					catalog_tools_open = not catalog_tools_open
					_fill_build_catalog()
				)
				card.add_child(tools)
				if not catalog_tools_open:
					continue
			var row := HFlowContainer.new()
			card.add_child(row)
			var rename := _button("Building name")
			rename.pressed.connect(func() -> void:
				var title_name := str(career.buildings[career.slot_building(slot)].get("name",""))
				_close_workshop()
				_open_plan_name(title_name,func(title: String) -> String: return career.rename_building(slot,title),false,true)
			)
			row.add_child(rename)
			var move := _button("Move")
			move.pressed.connect(func() -> void:
				_close_workshop()
				_start_placement(kind,true,slot)
			)
			row.add_child(move)
			var modules: Array = career.building_modules(career.buildings[index])
			var copy_cost: int = career.building_quote(kind,modules)
			var free_slot := _first_free_build_slot()
			var copy := _button("%s copy · %d coins" % ["Queue" if career.builders_available() == 0 else "Build",copy_cost])
			copy.disabled = free_slot < 0 or career.coins < copy_cost
			copy.tooltip_text = "Copy the parts, paint and rotation. New buildings start at level 1."
			copy.pressed.connect(func() -> void:
				var original_name := str(career.buildings[career.slot_building(slot)].get("name",""))
				var plan := {"kind":kind,"modules":modules.duplicate(),
					"paint":str(career.buildings[career.slot_building(slot)].get("paint","original")),
					"rotation":int(career.buildings[career.slot_building(slot)].rotation),
					"name":(original_name.left(25) + " copy") if not original_name.is_empty() else ""}
				_close_workshop()
				_start_placement(kind,false,-1,free_slot,plan,null,false,false)
			)
			row.add_child(copy)
			if copy.disabled:
				card.add_child(_catalog_label("Expand the yard for another spot." if free_slot < 0 else "Need %d more coins to build a copy." % (copy_cost-career.coins)))
			if days > 0:
				var rush := _button("Finish now")
				rush.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
				_update_rush_button(rush,slot)
				catalog_rush_buttons[slot] = rush
				rush.pressed.connect(func() -> void:
					var note: String = career.rush_project(slot,int(rush.get_meta("cost")))
					var updated: int = career.slot_building(slot)
					if updated >= 0 and int(career.buildings[updated].get("days_left",0)) == 0:
						var completed: Array[int] = [slot]
						_queue_project_notice(completed,true)
					career.save_game()
					_refresh(note)
					_fill_build_catalog()
				)
				row.add_child(rush)
				var cancel := _button("Cancel · refund")
				cancel.pressed.connect(func() -> void:
					var note: String = career.cancel_project(slot)
					career.save_game()
					catalog_focus = -1
					_refresh(note)
					_fill_build_catalog()
				)
				row.add_child(cancel)
				continue
			if current < 3:
				var cost := career.upgrade_cost(kind,slot)
				var upgrade := _button("Preview upgrade · %d coins" % cost)
				upgrade.tooltip_text = "See the next level and requirements before spending coins."
				upgrade.pressed.connect(func() -> void:
					_close_workshop()
					_select_building(slot,true)
					_upgrade_selected_building()
				)
				row.add_child(upgrade)
			var sell := _button("Sell")
			sell.pressed.connect(func() -> void:
				var confirm := ConfirmationDialog.new()
				confirm.title = "Sell building?"
				confirm.dialog_text = "Sell %s at spot %d for %d coins?" % [spec.name,slot+1,career.building_refund(kind,slot)]
				confirm.confirmed.connect(func() -> void:
					var note: String = career.sell_building(kind,slot)
					career.save_game()
					catalog_focus = -1
					_refresh(note)
					_fill_build_catalog()
				)
				confirm.canceled.connect(confirm.queue_free)
				confirm.confirmed.connect(confirm.queue_free)
				hud.add_child(confirm)
				confirm.popup_centered()
			)
			row.add_child(sell)

func _update_rush_button(button: Button, slot: int) -> void:
	var index := career.slot_building(slot)
	if index >= 0 and bool(career.buildings[index].get("queued",false)):
		button.text = "Waiting for builder"
		button.disabled = true
		return
	var cost := career.project_rush_cost(slot)
	button.set_meta("cost",cost)
	button.text = "Finish now · %d coins" % cost
	button.disabled = career.coins < cost

func _fitting_sides_label(kind: String, modules: Array) -> String:
	var front := "Empty"
	var back := "Empty"
	if modules.size() > 0:
		front = str(Career.BUILD_MODULES[kind][modules[0]].name)
	if modules.size() > 1:
		back = str(Career.BUILD_MODULES[kind][modules[1]].name)
	var side := str(Career.BUILD_MODULES[kind][modules[2]].name) if modules.size() > 2 else "Empty"
	var text := "Front: %s · Back: %s" % [front,back]
	return text + (" · Side: %s" % side if career.build_module_limit(kind) > 2 else "")

## Cycle fittings through their physical mounts without changing their cost.
func _rotate_fittings(modules: Array) -> void:
	if modules.size() > 1:
		var first: Variant = modules.pop_front()
		modules.append(first)

func _open_build_customization(slot: int) -> void:
	var index := career.slot_building(slot)
	if index < 0 or int(career.buildings[index].get("level",0)) < 1 or int(career.buildings[index].get("days_left",0)) > 0 or not _open_panel("Customize building"):
		return
	var building: Dictionary = career.buildings[index]
	custom_slot = slot
	custom_modules = career.building_modules(building)
	custom_paint = str(building.get("paint","original"))
	custom_parts_open = false
	custom_paint_open = false
	custom_old_focus = farm_focus
	custom_old_zoom = farm_zoom
	var at := career.building_position(slot)
	farm_zoom = 0.55
	# Leave room below the model for the editor controls.
	var toward_camera := Vector3(10,0,18).normalized()
	farm_focus = Vector3(at.x,0.45,at.y) + toward_camera * farm_camera_size * farm_zoom * 0.17
	_apply_farm_camera()
	if is_instance_valid(building_models.get(slot)):
		building_models[slot].hide()
	shade.hide()
	bottom_panel.hide()
	overlay.anchor_left = 0.025 if portrait else 0.06
	overlay.anchor_right = 0.975 if portrait else 0.94
	overlay.anchor_top = 0.46 if portrait else 0.48
	overlay.anchor_bottom = 0.97
	custom_footer = HBoxContainer.new()
	(overlay.get_child(0) as VBoxContainer).add_child(custom_footer)
	_fill_build_editor()

func _fill_build_editor(focus_text: String = "") -> void:
	var index := career.slot_building(custom_slot)
	if index < 0:
		return
	var building: Dictionary = career.buildings[index]
	var kind := str(building.kind)
	if portrait:
		overlay.anchor_top = 0.46 if custom_parts_open or custom_paint_open else 0.55
	if is_instance_valid(custom_preview):
		placement_root.remove_child(custom_preview)
		custom_preview.queue_free()
	custom_preview = Buildings.create(kind,custom_paint,int(building.get("level",1)))
	_add_build_fittings(custom_preview,{"kind":kind,"modules":custom_modules,"name":building.get("name","")})
	custom_preview.position = _yard_world(career.building_position(custom_slot))
	custom_preview.rotation.y = float(building.rotation)*PI/2.0
	placement_root.add_child(custom_preview)
	_clear(overlay_body)
	overlay_body.add_child(_catalog_label("%s · Spot %d · Preview changes on the farm" % [Career.BUILDINGS[kind].name,custom_slot+1]))
	var setups := HBoxContainer.new()
	setups.add_theme_constant_override("separation",4)
	overlay_body.add_child(setups)
	for setup in _building_setups(kind):
		var parts_for_setup: Array = setup.parts
		var price: Dictionary = career.customization_quote(custom_slot,parts_for_setup,custom_paint)
		var net := int(price.get("cost",0))-int(price.get("refund",0))
		var pick := _button("%s\n%s" % [str(setup.name),("%d coins" % net if net >= 0 else "%d refund" % -net)])
		_compact_button(pick)
		pick.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		pick.add_theme_font_size_override("font_size",14)
		if _same_build_fittings(custom_modules,parts_for_setup):
			pick.add_theme_stylebox_override("normal",_style(Color("#edc45e"),10))
		pick.pressed.connect(func() -> void:
			custom_modules = parts_for_setup.duplicate()
			_fill_build_editor()
		)
		setups.add_child(pick)
	var fitted_names: Array[String] = []
	for module in custom_modules:
		fitted_names.append(str(Career.BUILD_MODULES[kind][module].name))
	overlay_body.add_child(_catalog_label("Fittings: " + (", ".join(fitted_names) if not fitted_names.is_empty() else "Basic")))
	for module in custom_modules:
		var effect := _catalog_label(str(Career.BUILD_MODULES[kind][module].effect))
		effect.add_theme_font_size_override("font_size",14)
		overlay_body.add_child(effect)
	var options := HBoxContainer.new()
	overlay_body.add_child(options)
	for section in ["parts","paint"]:
		var toggle := _button(("Hide parts" if custom_parts_open else "Individual parts") if section == "parts" else ("Hide paint" if custom_paint_open else "Paint"))
		_compact_button(toggle)
		toggle.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		toggle.pressed.connect(func() -> void:
			if section == "parts":
				custom_parts_open = not custom_parts_open
			else:
				custom_paint_open = not custom_paint_open
			_fill_build_editor()
		)
		options.add_child(toggle)
	if custom_parts_open:
		overlay_body.add_child(_catalog_label(_fitting_sides_label(kind,custom_modules)))
		var parts: Container = VBoxContainer.new() if portrait else HBoxContainer.new()
		overlay_body.add_child(parts)
		for module in Career.BUILD_MODULES[kind]:
			var spec: Dictionary = Career.BUILD_MODULES[kind][module]
			var fitted: bool = module in custom_modules
			var tile := PanelContainer.new()
			tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			tile.add_theme_stylebox_override("panel",_style(Color("#d4e3b5") if fitted else Color("#e5e9d6"),12))
			parts.add_child(tile)
			var card: Container = HBoxContainer.new() if portrait else VBoxContainer.new()
			tile.add_child(card)
			if FITTING_ICONS.has(module):
				var icon := TextureRect.new()
				icon.texture = FITTING_ICONS[module]
				icon.custom_minimum_size = Vector2(36,36) if portrait else Vector2(0,42)
				icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
				icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
				icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
				card.add_child(icon)
			var info := VBoxContainer.new()
			info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			card.add_child(info)
			var choice := _button("✓ %s" % spec.name if fitted else "%s · %d" % [spec.name,int(spec.cost)])
			choice.name = "Fit_" + str(module)
			choice.tooltip_text = "Remove fitting" if fitted else "Add fitting to preview"
			choice.disabled = not fitted and custom_modules.size() >= Career.MAX_BUILD_MODULES
			choice.add_theme_font_size_override("font_size",16)
			_compact_button(choice)
			choice.pressed.connect(func() -> void:
				if module in custom_modules:
					custom_modules.erase(module)
				elif custom_modules.size() < Career.MAX_BUILD_MODULES:
					custom_modules.append(module)
				_fill_build_editor("Fit_" + str(module))
			)
			info.add_child(choice)
			info.add_child(_catalog_label(str(spec.effect)))
		if custom_modules.size() > 1:
			var swap := _button("Rotate fittings")
			swap.tooltip_text = "Move fittings to the next mount"
			swap.pressed.connect(func() -> void:
				_rotate_fittings(custom_modules)
				_fill_build_editor("SwapFittings")
			)
			swap.name = "SwapFittings"
			overlay_body.add_child(swap)
	if custom_paint_open:
		_add_paint_choices(overlay_body,custom_paint,func(finish: String) -> void:
			custom_paint = finish
			_fill_build_editor()
		)
	var quote := career.customization_quote(custom_slot,custom_modules,custom_paint)
	if quote.is_empty():
		return
	_clear(custom_footer)
	var apply := _button("Apply · %d coins" % (int(quote.cost)-int(quote.refund)) if int(quote.cost) >= int(quote.refund) else "Apply · refund %d" % (int(quote.refund)-int(quote.cost)))
	apply.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	apply.disabled = not bool(quote.affordable) or (custom_modules == career.building_modules(building) and custom_paint == str(building.get("paint","original")))
	apply.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	apply.pressed.connect(func() -> void:
		var note: String = career.customize_building(custom_slot,custom_modules,custom_paint)
		if note == "Building customized.":
			career.save_game()
			_close_workshop()
			_refresh(note)
	)
	custom_footer.add_child(apply)
	_compact_button(apply)
	var copy_cost: int = career.building_quote(kind,custom_modules)
	var copy_slot := _first_free_build_slot()
	var copy_point: Vector2 = career.available_yard_position(career.building_position(custom_slot),int(building.rotation)) if copy_slot >= 0 else Vector2.ZERO
	var copy := _button("Copy · %d" % copy_cost)
	_compact_button(copy)
	copy.tooltip_text = "Preview a new building with the fittings and paint shown here. The original stays in place."
	copy.disabled = copy_slot < 0 or not career.yard_position_valid(copy_point,int(building.rotation)) or career.coins < copy_cost
	if copy_slot < 0 or not career.yard_position_valid(copy_point,int(building.rotation)):
		copy.tooltip_text = "Expand the yard to make room for another building."
	elif career.coins < copy_cost:
		copy.tooltip_text = "Need %d more coins to build this copy." % (copy_cost-career.coins)
	elif career.builders_available() == 0:
		copy.tooltip_text = "Preview a copy to queue for the next builder."
	copy.pressed.connect(func() -> void:
		var title := str(building.get("name",""))
		var draft := {"kind":kind,"modules":custom_modules.duplicate(),"paint":custom_paint,
			"rotation":int(building.rotation),"name":title.left(25) + " copy" if not title.is_empty() else ""}
		_close_workshop()
		_start_placement(kind,false,-1,copy_slot,draft,copy_point,false,false)
	)
	custom_footer.add_child(copy)
	var plan := _button("Save plan")
	_compact_button(plan)
	plan.tooltip_text = "Save these fittings and paint for reuse."
	plan.pressed.connect(func() -> void:
		var modules := custom_modules.duplicate()
		var paint := custom_paint
		var rotation := int(building.rotation)
		_close_workshop()
		_open_plan_name(str(Career.BUILDINGS[kind].name),func(title: String) -> String:
			return career.save_build_design(kind,modules,paint,rotation,title)
		)
	)
	custom_footer.add_child(plan)
	var focus := overlay_body.find_child(focus_text,true,false) as Button if not focus_text.is_empty() else null
	if focus == null and not focus_text.is_empty():
		focus = _find_page_button(overlay_body,focus_text)
	if focus != null:
		focus.grab_focus()

func _fitting_icon(button: Button, module: String) -> void:
	if FITTING_ICONS.has(module):
		button.icon = FITTING_ICONS[module]
		button.add_theme_constant_override("icon_max_width",36)

func _close_build_editor() -> void:
	if custom_slot < 0:
		return
	if is_instance_valid(building_models.get(custom_slot)):
		building_models[custom_slot].show()
	if is_instance_valid(custom_preview):
		placement_root.remove_child(custom_preview)
		custom_preview.queue_free()
	custom_preview = null
	custom_footer = null
	custom_slot = -1
	custom_modules = []
	farm_focus = custom_old_focus
	farm_zoom = custom_old_zoom
	_apply_farm_camera()
	bottom_panel.show()

func _add_saved_plans_link(target: int) -> void:
	if career.build_plans.is_empty():
		return
	var plans := _button("Saved plans · %d" % career.build_plans.size())
	plans.pressed.connect(func() -> void:
		_close_workshop()
		_open_build_plans(target)
	)
	overlay_body.add_child(plans)

func _open_save_build_plan(slot: int) -> void:
	var index := career.slot_building(slot)
	if index < 0:
		return
	var building: Dictionary = career.buildings[index]
	_open_plan_name(str(Career.BUILDINGS[building.kind].name),func(title: String) -> String: return career.save_build_plan(slot,title))

## Save a finished building from the map and pin it for the next placement.
func _save_selected_build_design() -> void:
	var slot := selected_building_slot
	var index := career.slot_building(slot)
	if index < 0:
		return
	var building: Dictionary = career.buildings[index]
	if int(building.get("level",0)) < 1 or int(building.get("days_left",0)) > 0:
		return
	var matching: int = career.matching_build_plan(slot)
	if matching >= 0:
		career.pin_build_plan(matching)
		career.save_game()
		_refresh("Design pinned · " + str(career.build_plans[matching].name))
		return
	var title := str(building.get("name",""))
	if title.is_empty():
		title = str(Career.BUILDINGS[building.kind].name) + " design"
	_open_plan_name(title,func(value: String) -> String:
		var note: String = career.save_build_plan(slot,value)
		if note == "Building plan saved.":
			career.pin_build_plan(career.build_plans.size()-1)
		return note
	)

func _open_plan_name(default_name: String, save_action: Callable, placement: bool = false, naming: bool = false, after_save: Callable = Callable()) -> void:
	if not _open_panel("Building name" if naming else "Save building plan",placement):
		return
	if placement and is_instance_valid(build_ui):
		build_ui.focus_behavior_recursive = Control.FOCUS_BEHAVIOR_DISABLED
		if is_instance_valid(placement_drawer):
			placement_drawer.focus_behavior_recursive = Control.FOCUS_BEHAVIOR_DISABLED
	overlay.anchor_top = 0.35 if portrait else 0.25
	overlay.anchor_bottom = 0.78 if portrait else 0.72
	overlay_body.add_child(_catalog_label("Enter a name for this building, or leave it blank for the default." if naming else "Save the parts, finish and rotation for another build. Copies cost the normal build price."))
	var name_edit := LineEdit.new()
	name_edit.max_length = 32
	name_edit.text = default_name
	name_edit.placeholder_text = "Building name" if naming else "Plan name"
	overlay_body.add_child(name_edit)
	var status := _catalog_label("")
	overlay_body.add_child(status)
	var commit := func() -> void:
		var note: String = save_action.call(name_edit.text)
		if note == "Building plan saved." or note == "Building name saved.":
			career.save_game()
			_close_workshop()
			if placement and is_instance_valid(build_hint):
				build_hint.text = note
			else:
				_refresh(note)
			if after_save.is_valid():
				after_save.call()
		else:
			status.text = note
	var save := _button("Save name" if naming else "Save plan")
	save.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	save.pressed.connect(commit)
	name_edit.text_submitted.connect(func(_value: String) -> void: commit.call())
	overlay_body.add_child(save)
	name_edit.grab_focus()

## Save a group of completed buildings, or place a saved group as one preview.
func _open_yard_layouts(first_slot: int = -1) -> void:
	if not _open_panel("Yard layouts"):
		return
	yard_layout_selection = [first_slot] if first_slot >= 0 else []
	yard_layout_title = ""
	yard_layout_notice = ""
	yard_layout_delete = -1
	yard_layout_list_open = false
	yard_share_open = false
	_fill_yard_layouts()

func _fill_yard_layouts() -> void:
	_clear(overlay_body)
	if yard_share_open:
		_fill_yard_share()
		return
	if not yard_layout_notice.is_empty():
		overlay_body.add_child(_catalog_label(yard_layout_notice))
	overlay_body.add_child(_catalog_label("Tap 2–3 completed buildings on the map. Copies keep their fittings and spacing."))
	var map := YardLayoutMap.new()
	map.custom_minimum_size.y = 190 if portrait else 240
	map.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var map_items: Array = []
	for building in career.buildings:
		var slot := int(building.slot)
		map_items.append({"slot":slot,"kind":str(building.kind),"position":career.building_position(slot),
			"rotation":int(building.rotation),"ready":int(building.get("level",0)) > 0 and int(building.get("days_left",0)) == 0})
	map.configure(map_items,yard_layout_selection,career.open_build_slots() > 4)
	map.slot_selected.connect(_toggle_yard_layout_slot)
	overlay_body.add_child(map)
	var list := _button("Hide building list" if yard_layout_list_open else "Select from list")
	list.pressed.connect(func() -> void:
		yard_layout_list_open = not yard_layout_list_open
		_fill_yard_layouts()
	)
	overlay_body.add_child(list)
	var title := LineEdit.new()
	title.placeholder_text = "Layout name"
	title.max_length = 32
	title.text = yard_layout_title
	title.add_theme_stylebox_override("normal",_style(Color("#e5e9d6"),10))
	title.add_theme_color_override("font_color",Color("#203829"))
	title.add_theme_color_override("font_placeholder_color",Color("#52664e"))
	title.text_changed.connect(func(value: String) -> void: yard_layout_title = value)
	overlay_body.add_child(title)
	var selected_names: Array[String] = []
	var total := 0
	for slot in yard_layout_selection:
		var index := career.slot_building(int(slot))
		if index < 0:
			continue
		var building: Dictionary = career.buildings[index]
		var kind := str(building.kind)
		selected_names.append(str(Career.BUILDINGS[kind].name))
		total += career.building_quote(kind,career.building_modules(building))
	if not selected_names.is_empty():
		var summary := _catalog_label("%s · %d coins to rebuild" % [" → ".join(selected_names),total])
		summary.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		overlay_body.add_child(summary)
	for building in (career.buildings if yard_layout_list_open else []):
		if int(building.get("level",0)) < 1 or int(building.get("days_left",0)) > 0:
			continue
		var slot := int(building.slot)
		var selected_index := yard_layout_selection.find(slot)
		var choice := _button("%s%s · Spot %d" % ["✓ " if selected_index >= 0 else "",Career.BUILDINGS[building.kind].name,slot+1])
		choice.disabled = selected_index < 0 and yard_layout_selection.size() >= Career.MAX_LAYOUT_BUILDINGS
		choice.pressed.connect(_toggle_yard_layout_slot.bind(slot))
		overlay_body.add_child(choice)
	var save := _button("Save selected layout · %d" % yard_layout_selection.size())
	save.disabled = yard_layout_selection.size() < 2 or career.yard_layouts.size() >= Career.MAX_YARD_LAYOUTS
	save.pressed.connect(func() -> void:
		yard_layout_notice = career.save_yard_layout(yard_layout_selection,yard_layout_title)
		if yard_layout_notice == "Yard layout saved.":
			career.save_game()
			yard_layout_selection.clear()
			yard_layout_title = ""
		_fill_yard_layouts()
	)
	overlay_body.add_child(save)
	var import_code := _button("Import layout code")
	import_code.pressed.connect(_open_yard_share.bind(-1))
	overlay_body.add_child(import_code)
	overlay_body.add_child(_catalog_label("Saved layouts · %d/%d" % [career.yard_layouts.size(),Career.MAX_YARD_LAYOUTS]))
	for i in range(career.yard_layouts.size()):
		var layout: Dictionary = career.yard_layouts[i]
		var row := HFlowContainer.new()
		overlay_body.add_child(row)
		var preview := _button("%s · %d buildings" % [layout.name,layout.items.size()])
		preview.tooltip_text = "Preview the complete layout in the yard"
		preview.pressed.connect(_begin_yard_layout.bind(i))
		row.add_child(preview)
		var share := _button("Share")
		share.pressed.connect(_open_yard_share.bind(i))
		row.add_child(share)
		var delete := _button("Confirm delete" if yard_layout_delete == i else "Delete")
		delete.pressed.connect(func() -> void:
			if yard_layout_delete != i:
				yard_layout_delete = i
			else:
				career.yard_layouts.remove_at(i)
				career.save_game()
				yard_layout_delete = -1
				yard_layout_notice = "Layout deleted."
			_fill_yard_layouts()
		)
		row.add_child(delete)

func _toggle_yard_layout_slot(slot: int) -> void:
	var index := career.slot_building(slot)
	if index < 0 or int(career.buildings[index].get("level",0)) < 1 or int(career.buildings[index].get("days_left",0)) > 0:
		return
	if slot in yard_layout_selection:
		yard_layout_selection.erase(slot)
	elif yard_layout_selection.size() < Career.MAX_LAYOUT_BUILDINGS:
		yard_layout_selection.append(slot)
	else:
		yard_layout_notice = "Choose up to three buildings."
		_fill_yard_layouts()
		return
	yard_layout_notice = ""
	_fill_yard_layouts()

func _open_yard_share(index: int) -> void:
	yard_share_open = true
	yard_layout_notice = ""
	yard_share_text = ""
	yard_share_name = ""
	yard_share_candidate.clear()
	if index >= 0 and index < career.yard_layouts.size():
		yard_share_text = career.yard_blueprint(career.yard_layouts[index])
		if not yard_share_text.is_empty():
			yard_share_candidate = career.read_yard_blueprint(yard_share_text)
			yard_share_name = str(yard_share_candidate.get("name",""))
	_fill_yard_layouts()

func _fill_yard_share() -> void:
	var reviewed_code := yard_share_text
	var back := _button("‹ Yard layouts")
	back.pressed.connect(func() -> void:
		yard_share_open = false
		yard_layout_notice = ""
		_fill_yard_layouts()
	)
	overlay_body.add_child(back)
	overlay_body.add_child(_catalog_label("Share or import a yard layout"))
	overlay_body.add_child(_catalog_label("Codes include building fittings, colors and spacing. Placing a saved plan costs coins; busy builders finish queued sites in order."))
	if not yard_layout_notice.is_empty():
		overlay_body.add_child(_catalog_label(yard_layout_notice))
	var input := LineEdit.new()
	input.placeholder_text = "Paste an AFY1 layout code"
	input.max_length = Career.YARD_CODE_LIMIT
	input.text = yard_share_text
	input.text_changed.connect(func(value: String) -> void: yard_share_text = value)
	overlay_body.add_child(input)
	var actions := HFlowContainer.new()
	overlay_body.add_child(actions)
	var copy := _button("Copy code")
	copy.disabled = yard_share_text.is_empty()
	copy.pressed.connect(func() -> void:
		DisplayServer.clipboard_set(input.text)
		input.grab_focus()
		input.select_all()
		copy.text = "Code selected"
	)
	actions.add_child(copy)
	var review := _button("Review layout")
	review.pressed.connect(func() -> void:
		yard_share_text = input.text
		yard_share_candidate = career.read_yard_blueprint(yard_share_text)
		yard_share_name = str(yard_share_candidate.get("name",""))
		yard_layout_notice = ""
		_fill_yard_layouts()
	)
	actions.add_child(review)
	if yard_share_candidate.has("error"):
		overlay_body.add_child(_catalog_label(str(yard_share_candidate.error)))
	elif not yard_share_candidate.is_empty():
		var cost := 0
		var number := 0
		_add_yard_share_map(yard_share_candidate.items)
		for item in yard_share_candidate.items:
			number += 1
			var kind := str(item.kind)
			cost += career.building_quote(kind,item.modules)
			var row := HBoxContainer.new()
			overlay_body.add_child(row)
			var picture := TextureRect.new()
			picture.texture = load("res://assets/build-%s.png" % kind) as Texture2D
			picture.custom_minimum_size = Vector2(64,52)
			picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			row.add_child(picture)
			var details := VBoxContainer.new()
			row.add_child(details)
			var item_name := str(item.name) if not str(item.name).is_empty() else str(Career.BUILDINGS[kind].name)
			details.add_child(_catalog_label("%d · %s" % [number,item_name]))
			var fittings: Array[String] = []
			for module in item.modules:
				fittings.append(str(Career.BUILD_MODULES[kind][module].name))
			details.add_child(_catalog_label(", ".join(fittings) if not fittings.is_empty() else "Basic structure"))
		overlay_body.add_child(_catalog_label("Build cost · %d coins · %d sites" % [cost,yard_share_candidate.items.size()]))
		var title := LineEdit.new()
		title.placeholder_text = "Layout name"
		title.max_length = 32
		title.text = yard_share_name
		title.text_changed.connect(func(value: String) -> void: yard_share_name = value)
		overlay_body.add_child(title)
		var save := _button("Save to yard layouts")
		save.disabled = career.yard_layouts.size() >= Career.MAX_YARD_LAYOUTS
		save.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		save.pressed.connect(func() -> void:
			if input.text.strip_edges() != reviewed_code.strip_edges():
				yard_share_text = input.text
				yard_share_candidate = career.read_yard_blueprint(yard_share_text)
				yard_share_name = str(yard_share_candidate.get("name",""))
				yard_layout_notice = "Review the updated layout before saving."
				_fill_yard_layouts()
				return
			yard_layout_notice = career.import_yard_blueprint(yard_share_text,yard_share_name)
			if yard_layout_notice == "Layout imported.":
				career.save_game()
				yard_share_open = false
			_fill_yard_layouts()
		)
		overlay_body.add_child(save)
		if save.disabled:
			overlay_body.add_child(_catalog_label("Delete a saved layout to make room."))

## A flat plan view keeps imported spacing legible without another 3D viewport.
func _add_yard_share_map(items: Array) -> void:
	if items.is_empty():
		return
	var bounds := Rect2()
	for i in range(items.size()):
		var item: Dictionary = items[i]
		var point := Vector2(float(item.offset[0]),float(item.offset[1]))
		var half := career.yard_half_size(int(item.rotation))
		var rect := Rect2(point-half,half*2)
		bounds = rect if i == 0 else bounds.merge(rect)
	var map := Control.new()
	map.custom_minimum_size.y = 120
	map.mouse_filter = Control.MOUSE_FILTER_IGNORE
	overlay_body.add_child(map)
	var scale_factor := minf(190.0/maxf(1,bounds.size.x),104.0/maxf(1,bounds.size.y))
	for i in range(items.size()):
		var item: Dictionary = items[i]
		var point := Vector2(float(item.offset[0]),float(item.offset[1]))
		var half := career.yard_half_size(int(item.rotation))
		var tile := PanelContainer.new()
		tile.add_theme_stylebox_override("panel",_style(Color("#dce7c7"),6))
		tile.position = Vector2(12,8)+(point-half-bounds.position)*scale_factor
		tile.size = half*2*scale_factor
		tile.mouse_filter = Control.MOUSE_FILTER_IGNORE
		map.add_child(tile)
		var number := Label.new()
		number.text = str(i+1)
		number.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		number.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		number.add_theme_color_override("font_color",Color("#203829"))
		tile.add_child(number)

func _begin_yard_layout(index: int) -> void:
	if index < 0 or index >= career.yard_layouts.size():
		return
	var layout: Dictionary = career.yard_layouts[index].duplicate(true)
	var spot: Dictionary = career.find_yard_layout_spot(layout)
	if spot.is_empty():
		yard_layout_notice = "No clear space for this layout. Move buildings or expand the yard."
		_fill_yard_layouts()
		return
	var first: Dictionary = layout.items[0]
	_close_workshop()
	var plan := {"kind":first.kind,"modules":first.modules,"paint":first.paint,"name":first.name,"rotation":spot.rotation}
	_start_placement(str(first.kind),false,-1,-1,plan,spot.position,false,false)
	yard_layout_draft = layout
	if is_instance_valid(placement_toggle):
		placement_toggle.hide()
	build_tools_toggle.hide()
	for i in range(1,layout.items.size()):
		var item: Dictionary = layout.items[i]
		var model := Buildings.create(str(item.kind),str(item.paint),1)
		_add_build_fittings(model,item)
		placement_root.add_child(model)
		yard_layout_ghosts.append(model)
	_draw_placement()
	_focus_yard_layout()

## Frame every building in a layout, leaving room for the placement controls.
func _focus_yard_layout() -> void:
	if yard_layout_draft.is_empty() or not is_instance_valid(camera):
		return
	var quote: Dictionary = career.yard_layout_quote(yard_layout_draft,build_position,build_rotation)
	if quote.items.is_empty():
		return
	var center := Vector2.ZERO
	for item in quote.items:
		center += Vector2(item.position.x,item.position.y)
	center /= float(quote.items.size())
	farm_focus = Vector3(center.x,0,center.y)
	_apply_farm_camera()
	var bounds := Rect2()
	var has_point := false
	for item in quote.items:
		var half: Vector2 = career.yard_half_size(int(item.rotation))
		var point: Vector2 = item.position
		for x in [-half.x,half.x]:
			for z in [-half.y,half.y]:
				for y in [0.0,2.2]:
					var screen := camera.unproject_position(Vector3(point.x+x,y,point.y+z))
					if not has_point:
						bounds = Rect2(screen,Vector2.ZERO)
						has_point = true
					else:
						bounds = bounds.expand(screen)
	var viewport_size := get_viewport().get_visible_rect().size
	var safe := Rect2(24,90,maxf(1,viewport_size.x-48),maxf(1,viewport_size.y-300))
	var factor := maxf(bounds.size.x/safe.size.x,bounds.size.y/safe.size.y)
	if factor > 1.0:
		farm_zoom = minf(farm_zoom*factor*1.08,maxf(1.55,_overview_zoom()))
		_apply_farm_camera()
	var target_ground: Variant = _ground_at(safe.get_center())
	if target_ground is Vector3:
		farm_focus += Vector3(center.x,0,center.y)-Vector3(target_ground)
		_apply_farm_camera()

func _open_build_plans(target: int = -1) -> void:
	if not _open_panel("Saved building plans"):
		return
	overlay.anchor_top = 0.20 if portrait else 0.18
	overlay.anchor_bottom = 0.85 if portrait else 0.82
	overlay_body.add_child(_catalog_label("Choose a plan to preview and place a new copy."))
	var new_plan := _button("Design a new plan")
	new_plan.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	new_plan.pressed.connect(func() -> void:
		_close_workshop()
		_open_build_plan_editor(-1,target)
	)
	overlay_body.add_child(new_plan)
	for i in range(career.build_plans.size()):
		var plan: Dictionary = career.build_plans[i]
		var kind := str(plan.kind)
		var cost: int = career.building_quote(kind,plan.modules)
		var tile := PanelContainer.new()
		tile.add_theme_stylebox_override("panel",_style(Color("#dce7c7"),12))
		overlay_body.add_child(tile)
		var content := HBoxContainer.new()
		tile.add_child(content)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/build-%s.png" % kind) as Texture2D
		picture.custom_minimum_size = Vector2(72,72)
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		content.add_child(picture)
		var info := VBoxContainer.new()
		info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		content.add_child(info)
		var name_label := Label.new()
		name_label.text = str(plan.name)
		name_label.add_theme_font_size_override("font_size",20)
		name_label.add_theme_color_override("font_color",Color("#203829"))
		info.add_child(name_label)
		var details := "%s · %s" % [Career.BUILDINGS[kind].name,str(plan.paint).capitalize()]
		for module in plan.modules:
			details += " · " + str(Career.BUILD_MODULES[kind][module].name)
		info.add_child(_catalog_label(details))
		var row := HFlowContainer.new()
		info.add_child(row)
		var use := _button("Place · %d coins" % cost)
		_compact_button(use)
		use.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		use.disabled = career.level() < int(Career.BUILDINGS[kind].level) or career.coins < cost or _first_free_build_slot() < 0
		use.pressed.connect(func() -> void:
			var position: Variant = catalog_position if catalog_from_world and target == catalog_target else null
			_close_workshop()
			_start_placement(kind,false,-1,target,plan,position)
		)
		row.add_child(use)
		var edit := _button("Edit")
		_compact_button(edit)
		edit.pressed.connect(func() -> void:
			_close_workshop()
			_open_build_plan_editor(i,target)
		)
		row.add_child(edit)
		var pin := _button("Pinned" if career.pinned_plan_index() == i else "Pin to farm")
		_compact_button(pin)
		pin.disabled = career.pinned_plan_index() == i
		pin.tooltip_text = "Show this plan when selecting an empty yard spot"
		pin.pressed.connect(func() -> void:
			career.pin_build_plan(i)
			career.save_game()
			_close_workshop()
			_open_build_plans(target)
		)
		row.add_child(pin)
		var remove := _button("Delete")
		_compact_button(remove)
		remove.pressed.connect(func() -> void:
			var confirm := ConfirmationDialog.new()
			confirm.title = "Delete plan?"
			confirm.dialog_text = "Delete %s? Existing buildings will stay." % plan.name
			confirm.confirmed.connect(func() -> void:
				career.delete_build_plan(i)
				career.save_game()
				_close_workshop()
				_open_build_plans(target)
			)
			confirm.canceled.connect(confirm.queue_free)
			confirm.confirmed.connect(confirm.queue_free)
			hud.add_child(confirm)
			confirm.popup_centered()
		)
		row.add_child(remove)

## A plan can be designed and revised without placing or buying a building.
func _open_build_plan_editor(index: int, target: int = -1, initial_kind: String = "irrigation", position: Variant = null, return_to_tray: bool = false) -> void:
	if index >= career.build_plans.size() or not _open_panel("Design building plan"):
		return
	plan_edit_index = index
	plan_return_to_tray = return_to_tray
	plan_edit_target = target
	plan_edit_position = position
	plan_advanced = false
	plan_presets_open = false
	plan_type_open = false
	var kind := initial_kind if Career.BUILDINGS.has(initial_kind) else "irrigation"
	plan_draft = career.build_plans[index].duplicate(true) if index >= 0 else {"name":"","kind":kind,"modules":[],"paint":"original","rotation":0}
	overlay.anchor_left = 0.025 if portrait else 0.10
	overlay.anchor_right = 0.975 if portrait else 0.90
	if position is Vector2:
		# Design in context at the chosen yard spot, using the farm's existing
		# renderer and lighting instead of allocating a second 3D viewport.
		plan_old_focus = farm_focus
		plan_old_zoom = farm_zoom
		plan_old_hud = [top_panel.visible,level_progress.visible,bottom_panel.visible]
		top_panel.hide()
		level_progress.hide()
		bottom_panel.hide()
		plan_world_preview = Node3D.new()
		plan_world_preview.position = _yard_world(position)
		placement_root.add_child(plan_world_preview)
		plan_preview_root = plan_world_preview
		plan_preview_view = null
		shade.color = Color(0.06,0.12,0.08,0.10)
		_layout_plan_world_preview()
	else:
		var picture := TextureRect.new()
		picture.custom_minimum_size = Vector2(0,140 if portrait else 170)
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		picture.mouse_filter = Control.MOUSE_FILTER_IGNORE
		# Keep the model visible while the controls scroll.
		var layout := overlay.get_child(0) as VBoxContainer
		if portrait:
			layout.add_child(picture)
			layout.move_child(picture,1)
		else:
			var scroll := overlay_body.get_parent() as ScrollContainer
			var editor_row := HBoxContainer.new()
			editor_row.size_flags_vertical = Control.SIZE_EXPAND_FILL
			editor_row.add_theme_constant_override("separation",16)
			layout.add_child(editor_row)
			layout.move_child(editor_row,1)
			scroll.reparent(editor_row)
			scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			picture.custom_minimum_size = Vector2(270,190)
			editor_row.add_child(picture)
			editor_row.move_child(picture,0)
		plan_preview_view = SubViewport.new()
		plan_preview_view.size = Vector2i(320,180)
		plan_preview_view.own_world_3d = true
		plan_preview_view.render_target_update_mode = SubViewport.UPDATE_DISABLED
		picture.add_child(plan_preview_view)
		picture.texture = plan_preview_view.get_texture()
		var world := WorldEnvironment.new()
		var environment := Environment.new()
		environment.background_mode = Environment.BG_COLOR
		environment.background_color = Color("#dce5c5")
		environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
		environment.ambient_light_color = Color("#e5ebdc")
		environment.ambient_light_energy = 0.75
		world.environment = environment
		plan_preview_view.add_child(world)
		var light := DirectionalLight3D.new()
		light.rotation_degrees = Vector3(-48,-35,0)
		light.light_energy = 0.9
		plan_preview_view.add_child(light)
		var view_camera := Camera3D.new()
		view_camera.projection = Camera3D.PROJECTION_ORTHOGONAL
		view_camera.size = 3.1
		view_camera.position = Vector3(3,2.8,4)
		plan_preview_view.add_child(view_camera)
		view_camera.look_at(Vector3(0,0.65,0))
		view_camera.current = true
		plan_preview_root = Node3D.new()
		plan_preview_view.add_child(plan_preview_root)
	var name_field := LineEdit.new()
	name_field.placeholder_text = "Plan name (optional for new plans)"
	name_field.max_length = 32
	name_field.text = str(plan_draft.name)
	name_field.add_theme_stylebox_override("normal",_style(Color("#e5e9d6"),10))
	name_field.add_theme_color_override("font_color",Color("#203829"))
	name_field.add_theme_color_override("font_placeholder_color",Color("#65745b"))
	name_field.text_changed.connect(func(value: String) -> void: plan_draft.name = value)
	overlay_body.add_child(name_field)
	plan_edit_controls = VBoxContainer.new()
	overlay_body.add_child(plan_edit_controls)
	plan_edit_status = _catalog_label("")
	(overlay.get_child(0) as VBoxContainer).add_child(plan_edit_status)
	var footer := HBoxContainer.new()
	(overlay.get_child(0) as VBoxContainer).add_child(footer)
	var save := _button("Save plan")
	save.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	save.tooltip_text = "Keep this design for later without spending coins"
	save.pressed.connect(_save_build_plan_draft)
	footer.add_child(save)
	plan_place_button = _button("Place design")
	plan_place_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	plan_place_button.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	plan_place_button.pressed.connect(_place_build_plan_draft)
	footer.add_child(plan_place_button)
	var back := _button("My designs" if plan_return_to_tray else ("Back to farm" if plan_edit_target >= 0 else "Plans"))
	back.pressed.connect(func() -> void:
		var destination := plan_edit_target
		var tray := plan_return_to_tray
		_close_workshop()
		if tray:
			_open_build_hub(true)
		elif destination >= 0:
			_refresh()
		else:
			_open_build_plans(destination)
	)
	footer.add_child(back)
	_refresh_build_plan_editor()

## Frame the real yard beside the editor. The same preview stays in place as
## fittings and paint change, including after an orientation change.
func _layout_plan_world_preview() -> void:
	if not is_instance_valid(plan_world_preview) or not is_instance_valid(overlay) or not plan_edit_position is Vector2:
		return
	overlay.anchor_left = 0.025 if portrait else 0.48
	overlay.anchor_right = 0.975 if portrait else 0.985
	overlay.anchor_top = 0.46 if portrait else 0.10
	overlay.anchor_bottom = 0.97
	farm_zoom = 0.65
	var point := _yard_world(plan_edit_position)
	var toward := Vector3(10,0,18).normalized()
	var right := Vector3(18,0,-10).normalized()
	farm_focus = point + (toward*0.20 if portrait else right*0.26)*farm_camera_size*farm_zoom
	_apply_farm_camera()

## Ready-to-use fitting combinations; players can still edit every fitting.
func _building_recipes(kind: String) -> Array[Dictionary]:
	var recipes: Array[Dictionary] = [{"name":"Basic","modules":[]}]
	for module in Career.BUILD_MODULES[kind]:
		var spec: Dictionary = Career.BUILD_MODULES[kind][module]
		recipes.append({"name":str(spec.name),"modules":[str(module)]})
	if kind == "workshop":
		recipes.append({"name":"Production pair","modules":["mixer","packer"]})
		recipes.append({"name":"Full workshop","modules":["mixer","packer","solar"]})
	elif Career.BUILD_MODULES[kind].size() == 2:
		recipes.append({"name":"Both fittings","modules":Career.BUILD_MODULES[kind].keys()})
	return recipes

func _refresh_build_plan_editor(focus_id: String = "") -> void:
	if not is_instance_valid(plan_edit_controls) or not is_instance_valid(plan_preview_root):
		return
	var kind := str(plan_draft.kind)
	var modules: Array = plan_draft.modules
	_clear(plan_preview_root)
	if is_instance_valid(plan_world_preview):
		var clear := career.yard_position_valid(plan_edit_position,int(plan_draft.rotation))
		_yard_marker(plan_world_preview,Vector3.ZERO,"selected" if clear else "invalid",true,int(plan_draft.rotation))
	var model := Buildings.create(kind,str(plan_draft.paint),1)
	_add_build_fittings(model,plan_draft)
	model.rotation.y = int(plan_draft.rotation)*PI/2.0
	plan_preview_root.add_child(model)
	if is_instance_valid(plan_world_preview) and plan_edit_position is Vector2:
		var neighbor := career.yard_link_neighbor(kind,plan_edit_position)
		if neighbor >= 0:
			var destination: Vector3 = _yard_world(career.building_position(neighbor)) - _yard_world(plan_edit_position)
			var length := destination.length()
			if length > 0.01:
				var route := Node3D.new()
				plan_world_preview.add_child(route)
				route.position = destination * 0.5 + Vector3.UP * 0.08
				route.rotation.y = atan2(destination.x,destination.z)
				Models.box(route,Vector3(0.09,0.025,length),Vector3.ZERO,Models.material(Color("#a5d76f"),0.8))
	if is_instance_valid(plan_preview_view):
		plan_preview_view.render_target_update_mode = SubViewport.UPDATE_ONCE
	_clear(plan_edit_controls)
	var type_row := HBoxContainer.new()
	plan_edit_controls.add_child(type_row)
	var type_picture := TextureRect.new()
	type_picture.texture = load("res://assets/build-%s.png" % kind) as Texture2D
	type_picture.custom_minimum_size = Vector2(48,48)
	type_picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	type_picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	type_row.add_child(type_picture)
	var type_label := _catalog_label(str(Career.BUILDINGS[kind].name))
	type_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	type_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	type_row.add_child(type_label)
	var change_type := _button("Change type" if not plan_type_open else "Hide types")
	change_type.pressed.connect(func() -> void:
		plan_type_open = not plan_type_open
		_refresh_build_plan_editor()
	)
	type_row.add_child(change_type)
	var turn := _button("↻")
	turn.custom_minimum_size = Vector2(44,44)
	turn.tooltip_text = "Rotate building preview"
	turn.pressed.connect(func() -> void:
		plan_draft.rotation = (int(plan_draft.rotation)+1)%4
		_refresh_build_plan_editor()
	)
	type_row.add_child(turn)
	if plan_type_open:
		_fill_plan_types(kind)
	_add_plan_route_controls(kind)
	var impact := _catalog_label(career.building_design_impact(kind,modules))
	impact.add_theme_color_override("font_color",Color("#315639"))
	plan_edit_controls.add_child(impact)
	_fill_plan_fittings(kind,modules)
	var presets := _button("Hide quick setups" if plan_presets_open else "Quick setups")
	presets.pressed.connect(func() -> void:
		plan_presets_open = not plan_presets_open
		_refresh_build_plan_editor()
	)
	plan_edit_controls.add_child(presets)
	if plan_presets_open:
		_fill_plan_presets(kind,modules)
	var advanced := _button("Hide finish options" if plan_advanced else "Color & finish")
	advanced.pressed.connect(func() -> void:
		plan_advanced = not plan_advanced
		_refresh_build_plan_editor()
	)
	plan_edit_controls.add_child(advanced)
	if plan_advanced:
		_fill_plan_appearance()
	var cost := career.building_quote(kind,modules)
	var unlocked: bool = career.level() >= int(Career.BUILDINGS[kind].level)
	var room := _first_free_build_slot() >= 0
	var clear := not plan_edit_position is Vector2 or career.yard_position_valid(plan_edit_position,int(plan_draft.rotation))
	var ready: bool = unlocked and room and clear and career.coins >= cost
	plan_place_button.disabled = not ready
	plan_place_button.text = "%s design · %d" % ["Queue" if career.builders_available() == 0 else "Place",cost]
	var reason := "Reach farm level %d to place." % int(Career.BUILDINGS[kind].level) if not unlocked else ("Yard full." if not room else ("Rotate or choose a clear spot." if not clear else ("Need %d more coins." % (cost-career.coins) if career.coins < cost else ("Queues for the next builder." if career.builders_available() == 0 else "Ready for placement."))))
	plan_edit_status.text = "Build: %d coins · %s Saving is free." % [cost,reason]
	if not focus_id.is_empty():
		var focused := plan_edit_controls.find_child(focus_id,true,false) as Button
		if focused != null and not focused.disabled:
			focused.grab_focus()

## Show the same route rule used by production and field service. Moving the
## free preview never places a building or spends coins.
func _add_plan_route_controls(kind: String) -> void:
	if not is_instance_valid(plan_world_preview) or not plan_edit_position is Vector2:
		return
	var partner := career.yard_link_partner(kind)
	if partner.is_empty():
		return
	var neighbor := career.yard_link_neighbor(kind,plan_edit_position)
	var benefit := "1 coin per crate" if kind in ["workshop","silo"] else "up to 1 coin per day"
	var title := str(Career.BUILDINGS[partner].name)
	if neighbor >= 0:
		var linked := _catalog_label("Linked to %s · route saves %s" % [title,benefit])
		linked.add_theme_color_override("font_color",Color("#315639"))
		plan_edit_controls.add_child(linked)
		return
	var row := HBoxContainer.new()
	plan_edit_controls.add_child(row)
	var explanation := _catalog_label("Near %s: save %s" % [title,benefit])
	explanation.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(explanation)
	var find := _button("Find link spot")
	_compact_button(find)
	find.pressed.connect(func() -> void:
		var spot: Variant = career.linked_yard_position(kind,int(plan_draft.rotation),-1,plan_edit_position)
		if not spot is Vector2:
			plan_edit_status.text = "No free linked spot. Finish a partner building or free space in the yard."
			return
		plan_edit_position = spot
		plan_world_preview.position = _yard_world(spot)
		_layout_plan_world_preview()
		_refresh_build_plan_editor()
	)
	row.add_child(find)

func _fill_plan_types(kind: String) -> void:
	plan_edit_controls.add_child(_catalog_label("Building type"))
	var types := GridContainer.new()
	types.columns = 2 if portrait or is_instance_valid(plan_world_preview) else 4
	types.add_theme_constant_override("h_separation",6)
	plan_edit_controls.add_child(types)
	for type in Career.BUILDINGS:
		var tile := PanelContainer.new()
		tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var tile_style := _style(Color("#edc45e") if type == kind else Color("#e5e9d6"),10)
		if is_instance_valid(plan_world_preview):
			tile_style.content_margin_left = 5
			tile_style.content_margin_right = 5
			tile_style.content_margin_top = 4
			tile_style.content_margin_bottom = 4
		tile.add_theme_stylebox_override("panel",tile_style)
		types.add_child(tile)
		var card: Container = HBoxContainer.new() if is_instance_valid(plan_world_preview) else VBoxContainer.new()
		tile.add_child(card)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/build-%s.png" % type) as Texture2D
		picture.custom_minimum_size = Vector2(44,44) if is_instance_valid(plan_world_preview) else Vector2(0,42 if portrait else 56)
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		card.add_child(picture)
		var choice := _button(str(Career.BUILDINGS[type].name))
		_compact_button(choice)
		choice.name = "Type_" + str(type)
		choice.pressed.connect(func() -> void:
			if type != kind:
				plan_draft.kind = str(type)
				plan_draft.modules = []
			plan_type_open = false
			_refresh_build_plan_editor()
		)
		_picture_selects(picture,choice)
		var info: Container = VBoxContainer.new() if is_instance_valid(plan_world_preview) else card
		if info != card:
			info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			card.add_child(info)
		info.add_child(choice)
		var price := _catalog_label("%d coins" % int(Career.BUILDINGS[type].cost) if career.level() >= int(Career.BUILDINGS[type].level) else "Level %d" % int(Career.BUILDINGS[type].level))
		price.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		info.add_child(price)

func _fill_plan_presets(kind: String, modules: Array) -> void:
	plan_edit_controls.add_child(_catalog_label("Pick a starting setup"))
	var recipes := GridContainer.new()
	recipes.columns = 2 if portrait or is_instance_valid(plan_world_preview) else 3
	recipes.add_theme_constant_override("h_separation",6)
	recipes.add_theme_constant_override("v_separation",6)
	plan_edit_controls.add_child(recipes)
	for recipe in _building_recipes(kind):
		var recipe_modules: Array = recipe.modules
		var recipe_button := _button("%s\n%d coins" % [recipe.name,career.building_quote(kind,recipe_modules)])
		recipe_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_compact_button(recipe_button)
		if not recipe_modules.is_empty():
			_fitting_icon(recipe_button,str(recipe_modules[0]))
		if modules == recipe_modules:
			recipe_button.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		var effects: PackedStringArray = []
		for module in recipe_modules:
			effects.append(str(Career.BUILD_MODULES[kind][module].effect))
		recipe_button.tooltip_text = " ".join(effects) if not effects.is_empty() else str(Career.BUILDINGS[kind].effect)
		recipe_button.pressed.connect(func() -> void:
			plan_draft.modules = recipe_modules.duplicate()
			_refresh_build_plan_editor()
		)
		recipes.add_child(recipe_button)

func _fill_plan_fittings(kind: String, modules: Array) -> void:
	plan_edit_controls.add_child(_catalog_label("Fittings · %d/%d" % [modules.size(),career.build_module_limit(kind)]))
	plan_edit_controls.add_child(_catalog_label(_fitting_sides_label(kind,modules)))
	var fittings := GridContainer.new()
	fittings.columns = 2 if portrait or is_instance_valid(plan_world_preview) else 3
	fittings.add_theme_constant_override("h_separation",6)
	fittings.add_theme_constant_override("v_separation",6)
	plan_edit_controls.add_child(fittings)
	for module in Career.BUILD_MODULES[kind]:
		var spec: Dictionary = Career.BUILD_MODULES[kind][module]
		var selected_module: bool = module in modules
		var card := PanelContainer.new()
		card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		card.add_theme_stylebox_override("panel",_style(Color("#dce7c7") if selected_module else Color("#e5e9d6"),10))
		fittings.add_child(card)
		var content := VBoxContainer.new()
		content.add_theme_constant_override("separation",3)
		card.add_child(content)
		var choice := _button(("✓ " if selected_module else "") + "%s · %d" % [spec.name,int(spec.cost)])
		_compact_button(choice)
		choice.name = "Module_" + str(module)
		_fitting_icon(choice,str(module))
		if selected_module:
			choice.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		choice.tooltip_text = str(spec.effect)
		choice.disabled = not selected_module and modules.size() >= Career.MAX_BUILD_MODULES
		choice.pressed.connect(func() -> void:
			if module in plan_draft.modules:
				plan_draft.modules.erase(module)
			elif plan_draft.modules.size() < Career.MAX_BUILD_MODULES:
				plan_draft.modules.append(str(module))
			_refresh_build_plan_editor("Module_" + str(module))
		)
		content.add_child(choice)
		var effect := _catalog_label(str(spec.effect))
		effect.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		effect.add_theme_color_override("font_color",Color("#36503c"))
		content.add_child(effect)
	if modules.size() > 1:
		var swap := _button("Rotate fittings")
		swap.name = "SwapPlanFittings"
		swap.tooltip_text = "Move fittings to the next mount"
		swap.pressed.connect(func() -> void:
			_rotate_fittings(plan_draft.modules)
			_refresh_build_plan_editor("SwapPlanFittings")
		)
		plan_edit_controls.add_child(swap)

func _fill_plan_appearance() -> void:
	plan_edit_controls.add_child(_catalog_label("Finish and rotation"))
	_add_paint_choices(plan_edit_controls,str(plan_draft.paint),func(finish: String) -> void:
		plan_draft.paint = finish
		_refresh_build_plan_editor()
	)
	var rotate := _button("Rotate preview")
	_compact_button(rotate)
	rotate.name = "RotatePlan"
	rotate.pressed.connect(func() -> void:
		plan_draft.rotation = (int(plan_draft.rotation)+1)%4
		_refresh_build_plan_editor("RotatePlan")
	)
	plan_edit_controls.add_child(rotate)

## Placement works even when the optional plan library is full.
func _place_build_plan_draft() -> void:
	var kind := str(plan_draft.kind)
	var cost := career.building_quote(kind,plan_draft.modules)
	var clear := not plan_edit_position is Vector2 or career.yard_position_valid(plan_edit_position,int(plan_draft.rotation))
	if not clear or career.level() < int(Career.BUILDINGS[kind].level) or career.coins < cost or _first_free_build_slot() < 0:
		_refresh_build_plan_editor()
		return
	var draft := plan_draft.duplicate(true)
	if str(draft.name).strip_edges().is_empty():
		draft.name = str(Career.BUILDINGS[kind].name)
	var target := plan_edit_target
	var position: Variant = plan_edit_position
	_close_workshop()
	_start_placement(kind,false,-1,target,draft,position)

func _save_build_plan_draft() -> void:
	var kind := str(plan_draft.kind)
	var title := str(plan_draft.name).strip_edges()
	if title.is_empty() and plan_edit_index < 0:
		var base := str(Career.BUILDINGS[kind].name)
		title = base
		var suffix := 2
		while _build_plan_name_exists(title):
			title = "%s %d" % [base,suffix]
			suffix += 1
	var note: String
	if plan_edit_index >= 0:
		note = career.update_build_plan(plan_edit_index,kind,plan_draft.modules,str(plan_draft.paint),int(plan_draft.rotation),title)
	else:
		note = career.save_build_design(kind,plan_draft.modules,str(plan_draft.paint),int(plan_draft.rotation),title)
	if note not in ["Building plan saved.","Building plan updated."]:
		plan_edit_status.text = note
		return
	career.save_game()
	var target := plan_edit_target
	var position: Variant = plan_edit_position
	var tray := plan_return_to_tray
	var saved_index := plan_edit_index if plan_edit_index >= 0 else career.build_plans.size()-1
	_close_workshop()
	if tray:
		_open_build_hub(true)
		_update_hud("Design saved · %s" % title)
	elif target >= 0:
		_open_build_plan_editor(saved_index,target,kind,position)
		plan_edit_status.text = "Plan saved · %s" % title
	else:
		_open_build_plans(target)

func _build_plan_name_exists(title: String) -> bool:
	for plan in career.build_plans:
		if str(plan.name).to_lower() == title.to_lower():
			return true
	return false

## Presets and an RGB entry share the same finish used by the 3D preview.
func _add_paint_choices(parent: Container, current: String, picked: Callable) -> void:
	parent.add_child(_catalog_label("Building color"))
	var swatches := HFlowContainer.new()
	parent.add_child(swatches)
	var buttons: Array[Button] = []
	var finishes: Array[String] = []
	var highlight := func(selected_finish: String) -> void:
		for i in range(buttons.size()):
			buttons[i].set_pressed_no_signal(finishes[i] == selected_finish)
	for finish in Career.BUILD_PAINTS:
		var tint := Color(str(BUILD_PAINT_SWATCHES[finish]))
		var choice := _button(str(finish).capitalize())
		_compact_button(choice)
		choice.toggle_mode = true
		choice.add_theme_stylebox_override("normal",_style(tint,10))
		choice.add_theme_stylebox_override("hover",_style(tint.lightened(0.1),10))
		var selected_style := _style(tint,10)
		selected_style.border_color = Color("#edc45e")
		selected_style.set_border_width_all(3)
		choice.add_theme_stylebox_override("pressed",selected_style)
		var ink := Color("#203829") if tint.get_luminance() > 0.46 else Color.WHITE
		for state in ["font_color","font_hover_color","font_pressed_color","font_hover_pressed_color"]:
			choice.add_theme_color_override(state,ink)
		buttons.append(choice)
		finishes.append(str(finish))
		choice.pressed.connect(func() -> void:
			highlight.call(str(finish))
			picked.call(str(finish))
		)
		swatches.add_child(choice)
	highlight.call(current)
	var custom := _button("Custom color")
	_compact_button(custom)
	swatches.add_child(custom)
	var custom_row := HBoxContainer.new()
	custom_row.visible = current.begins_with("#")
	parent.add_child(custom_row)
	var hex := LineEdit.new()
	hex.placeholder_text = "#RRGGBB"
	hex.max_length = 7
	hex.text = current if current.begins_with("#") else ""
	hex.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	custom_row.add_child(hex)
	var apply := _button("Use color")
	_compact_button(apply)
	custom_row.add_child(apply)
	var error := _catalog_label("")
	error.hide()
	parent.add_child(error)
	var apply_hex := func() -> void:
		var value := hex.text.strip_edges().to_lower()
		if not value.begins_with("#") or not career.valid_build_paint(value):
			error.text = "Enter a color like #467a52."
			error.show()
			return
		error.hide()
		highlight.call(value)
		picked.call(value)
	apply.pressed.connect(apply_hex)
	hex.text_submitted.connect(func(_value: String) -> void: apply_hex.call())
	custom.pressed.connect(func() -> void:
		custom_row.visible = not custom_row.visible
		if custom_row.visible:
			hex.grab_focus()
	)

func _open_build_paint(slot: int) -> void:
	var index := career.slot_building(slot)
	if index < 0 or not _open_panel("Building finish"):
		return
	var current := str(career.buildings[index].get("paint","original"))
	overlay.anchor_top = 0.35 if portrait else 0.25
	overlay.anchor_bottom = 0.85 if portrait else 0.75
	overlay_body.add_child(_catalog_label("Choose a finish for spot %d. Paint is free." % (slot+1)))
	_add_paint_choices(overlay_body,current,func(finish: String) -> void:
		var note: String = career.paint_building(slot,finish)
		career.save_game()
		_close_workshop()
		_refresh(note)
	)

func _start_placement(kind: String, moving: bool, source_slot: int = -1, target_slot: int = -1, plan: Dictionary = {}, position: Variant = null, customize: bool = false, show_plan_options: bool = true) -> void:
	build_repeat_button = null
	build_cancel_button = null
	build_title_row = null
	build_confirm_row = null
	if selected_yard_slot >= 0 or selected_building_slot >= 0:
		_clear_yard_selection()
		_draw_plots()
	build_kind = kind
	build_position_history.clear()
	placement_fitting_history.clear()
	placement_fitting_undo = null
	placement_aligned = false
	preview_drag_recorded = false
	yard_markers_root.hide()
	build_parts = []
	build_part_buttons.clear()
	placement_recipes.clear()
	placement_recipe_buttons.clear()
	build_part_tip = ""
	build_moving = moving
	build_source_slot = source_slot
	build_rotation = 0
	build_paint = "original"
	build_name = ""
	if not moving and not plan.is_empty() and str(plan.get("kind","")) == kind:
		build_name = career.clean_building_name(plan.get("name",""))
		build_parts = plan.modules.duplicate()
		build_paint = career.clean_build_paint(plan.get("paint","original"))
		build_rotation = posmod(int(plan.get("rotation",0)),4)
		if not build_parts.is_empty():
			build_part_tip = str(Career.BUILD_MODULES[kind][build_parts.back()].effect)
	build_slot = 0
	if moving:
		var index := career._building_at(kind,source_slot)
		if index >= 0:
			build_slot = int(career.buildings[index].slot)
			build_source_slot = build_slot
			build_rotation = int(career.buildings[index].rotation)
			build_paint = str(career.buildings[index].get("paint","original"))
	else:
		for i in range(career.open_build_slots()):
			if career.slot_building(i) < 0:
				build_slot = i
				break
		if target_slot >= 0 and target_slot < career.open_build_slots() and career.slot_building(target_slot) < 0:
			build_slot = target_slot
	if moving:
		build_position = career.building_position(build_source_slot)
		if is_instance_valid(building_models.get(build_source_slot)):
			building_models[build_source_slot].hide()
		if is_instance_valid(project_tags.get(build_source_slot)):
			project_tags[build_source_slot].hide()
		if is_instance_valid(project_bars.get(build_source_slot)):
			project_bars[build_source_slot].get_parent().hide()
	else:
		_focus_build_slot()
		if position is Vector2:
			build_position = career.snap_yard(position)
			_focus_build_position()
	top_panel.hide()
	level_progress.hide()
	bottom_panel.hide()
	build_ui = PanelContainer.new()
	build_ui.grow_vertical = Control.GROW_DIRECTION_BEGIN
	build_ui.add_theme_stylebox_override("panel",_style(Color("#f5f0dc"),16))
	build_ui.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	build_ui.offset_left = 14
	build_ui.offset_right = -14
	build_ui.offset_bottom = -12
	build_ui.offset_top = -145 if portrait else -105
	hud.add_child(build_ui)
	var column := VBoxContainer.new()
	build_ui.add_child(column)
	var title_row := HBoxContainer.new()
	build_title_row = title_row
	column.add_child(title_row)
	build_notice = Label.new()
	build_notice.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	build_notice.clip_text = true
	build_notice.add_theme_color_override("font_color",Color("#203829"))
	build_notice.add_theme_font_size_override("font_size",20)
	title_row.add_child(build_notice)
	var rotate_preview := _button("Rotate")
	build_rotate_button = rotate_preview
	_compact_button(rotate_preview)
	rotate_preview.tooltip_text = "Rotate the preview · R / controller X"
	rotate_preview.pressed.connect(_rotate_placement)
	title_row.add_child(rotate_preview)
	if not moving:
		placement_toggle = _button("Design")
		_compact_button(placement_toggle)
		placement_toggle.tooltip_text = "Choose building fittings and finishes"
		placement_toggle.pressed.connect(func() -> void:
			_set_placement_custom(not placement_custom)
		)
		title_row.add_child(placement_toggle)
	build_tools_toggle = _button("Tools")
	_compact_button(build_tools_toggle)
	build_tools_toggle.toggle_mode = true
	build_tools_toggle.pressed.connect(func() -> void:
		build_tools_row.visible = build_tools_toggle.button_pressed
		build_tools_toggle.text = "Less" if build_tools_toggle.button_pressed else "Tools"
		_fit_placement_drawer()
	)
	title_row.add_child(build_tools_toggle)
	build_quick_row = null
	build_quick_choices.clear()
	build_quick_buttons.clear()
	if not moving and yard_layout_draft.is_empty():
		_build_quick_setups(column,kind)
	build_tools_row = HFlowContainer.new()
	build_tools_row.visible = false
	column.add_child(build_tools_row)
	build_undo = _button("Undo")
	_compact_button(build_undo)
	build_undo.tooltip_text = "Undo placement move or rotation · Ctrl+Z / left shoulder"
	build_undo.pressed.connect(_undo_build_position)
	build_tools_row.add_child(build_undo)
	if not moving:
		var change_building := _button("Change")
		_compact_button(change_building)
		change_building.tooltip_text = "Choose a different building"
		change_building.pressed.connect(func() -> void:
			var slot := build_slot
			var point := build_position
			_end_placement()
			_open_build_catalog(-1,slot,false,point)
		)
		build_tools_row.add_child(change_building)
	build_hint = Label.new()
	build_hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	build_hint.add_theme_color_override("font_color",Color("#536444"))
	var hint_row := HBoxContainer.new()
	column.add_child(hint_row)
	build_hint.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hint_row.add_child(build_hint)
	var confirm_row := HBoxContainer.new()
	build_confirm_row = confirm_row
	column.add_child(confirm_row)
	build_confirm = _button("Move" if moving else "Place")
	build_confirm.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	build_confirm.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	build_confirm.pressed.connect(_confirm_placement.bind(false))
	confirm_row.add_child(build_confirm)
	if not moving:
		build_repeat_button = _button("Place & next")
		_compact_button(build_repeat_button)
		build_repeat_button.tooltip_text = "Start construction and keep placing this design"
		build_repeat_button.pressed.connect(_confirm_placement.bind(true))
		confirm_row.add_child(build_repeat_button)

	var next := _button("Next spot")
	next.tooltip_text = "Cycle through clear positions in the yard · Q / controller Y"
	next.pressed.connect(_cycle_placement)
	build_tools_row.add_child(next)
	var partner: String = career.yard_link_partner(build_kind)
	if not partner.is_empty() and career.building_level(partner) > 0:
		build_link_button = _button("Link spot")
		_compact_button(build_link_button)
		build_link_button.tooltip_text = "Find a clear position near a service partner"
		build_link_button.pressed.connect(_find_linked_placement)
		hint_row.add_child(build_link_button)
	var cancel := _button("Cancel")
	_compact_button(cancel)
	cancel.pressed.connect(_end_placement)
	confirm_row.add_child(cancel)
	build_cancel_button = cancel
	_sync_placement_controls()
	placement_summary = null
	placement_drawer = PanelContainer.new()
	placement_drawer.add_theme_stylebox_override("panel",_style(Color("#f5f0dc"),16))
	hud.add_child(placement_drawer)
	build_ui.resized.connect(_fit_placement_drawer)
	_fit_placement_drawer()
	var drawer_layout := VBoxContainer.new()
	placement_drawer.add_child(drawer_layout)
	placement_drawer_title = _catalog_label("Fittings · 0/%d" % career.build_module_limit(kind))
	drawer_layout.add_child(placement_drawer_title)
	var drawer_scroll := ScrollContainer.new()
	drawer_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	drawer_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	drawer_layout.add_child(drawer_scroll)
	placement_details = VBoxContainer.new()
	placement_details.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	drawer_scroll.add_child(placement_details)
	placement_sections.clear()
	placement_tabs.clear()
	var tabs := HBoxContainer.new()
	placement_details.add_child(tabs)
	for section_name in ["Parts","Look","Type"]:
		var tab := _button(section_name)
		_compact_button(tab)
		tab.toggle_mode = true
		tab.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		tab.add_theme_stylebox_override("pressed",_style(Color("#edc45e"),10))
		tab.add_theme_color_override("font_pressed_color",Color("#203829"))
		var section := VBoxContainer.new()
		section.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		placement_sections.append(section)
		placement_tabs.append(tab)
		tabs.add_child(tab)
		placement_details.add_child(section)
		tab.pressed.connect(_select_placement_section.bind(placement_sections.size()-1))
	_select_placement_section(0)
	var parts_section := placement_sections[0]
	var look_section := placement_sections[1]
	var type_section := placement_sections[2]
	placement_mount = 0
	placement_mount_editing = false
	placement_parts_open = false
	placement_mount_row = null
	placement_preset_row = null
	placement_preset_toggle = null
	placement_arrange_toggle = null
	placement_mount_caption = null
	placement_mount_help = null
	placement_mount_left = null
	placement_mount_right = null
	if not moving and yard_layout_draft.is_empty():
		var mount_row := HBoxContainer.new()
		placement_mount_row = mount_row
		mount_row.hide()
		parts_section.add_child(mount_row)
		placement_mount_caption = _catalog_label("")
		placement_mount_caption.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		mount_row.add_child(placement_mount_caption)
		placement_mount_left = _button("←")
		placement_mount_right = _button("→")
		for arrow in [placement_mount_left,placement_mount_right]:
			_compact_button(arrow)
			mount_row.add_child(arrow)
		placement_mount_left.tooltip_text = "Move fitting to the previous mount"
		placement_mount_right.tooltip_text = "Move fitting to the next mount"
		placement_mount_left.pressed.connect(_move_selected_mount.bind(-1))
		placement_mount_right.pressed.connect(_move_selected_mount.bind(1))
		_create_placement_mount_markers()
	if not moving:
		if yard_layout_draft.is_empty():
			type_section.add_child(_catalog_label("Change building type"))
			var types := HFlowContainer.new()
			types.add_theme_constant_override("h_separation",6)
			type_section.add_child(types)
			var type_group := ButtonGroup.new()
			for other in Career.BUILD_KINDS:
				if career.level() < int(Career.BUILDINGS[other].level):
					continue
				var short_names := {"workshop":"Workshop","irrigation":"Water","harvest":"Harvest","silo":"Silo","nursery":"Nursery"}
				var type_button := _button(str(short_names[other]))
				_compact_button(type_button)
				type_button.toggle_mode = true
				type_button.button_group = type_group
				type_button.button_pressed = other == kind
				type_button.add_theme_stylebox_override("pressed",_style(Color("#edc45e"),10))
				type_button.add_theme_color_override("font_pressed_color",Color("#203829"))
				type_button.tooltip_text = "Switch building type and reset fittings"
				type_button.pressed.connect(_change_placement_kind.bind(str(other)))
				types.add_child(type_button)
		var part_tools := HBoxContainer.new()
		parts_section.add_child(part_tools)
		placement_preset_toggle = _button("Edit parts")
		placement_preset_toggle.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		placement_preset_toggle.pressed.connect(func() -> void:
			placement_parts_open = not placement_parts_open
			placement_mount_editing = false
			_sync_placement_parts()
			_fit_placement_drawer()
		)
		part_tools.add_child(placement_preset_toggle)
		placement_arrange_toggle = _button("Arrange")
		placement_arrange_toggle.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		placement_arrange_toggle.pressed.connect(func() -> void:
			placement_mount_editing = not placement_mount_editing
			_sync_placement_parts()
			_fit_placement_drawer()
		)
		part_tools.add_child(placement_arrange_toggle)
		placement_fitting_undo = _button("Undo parts")
		placement_fitting_undo.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		placement_fitting_undo.tooltip_text = "Restore the previous fitting arrangement"
		placement_fitting_undo.pressed.connect(_undo_placement_fittings)
		part_tools.add_child(placement_fitting_undo)
		var quick_row := HFlowContainer.new()
		placement_preset_row = quick_row
		quick_row.add_theme_constant_override("separation",6)
		parts_section.add_child(quick_row)
		for recipe in _placement_build_presets(kind):
			var parts: Array = recipe.modules
			var cost := career.building_quote(kind,parts)
			var choice := _button("%s · %d" % [recipe.name,cost])
			choice.icon = FITTING_ICONS[parts[0]] if not parts.is_empty() else load("res://assets/build-%s.png" % kind) as Texture2D
			choice.add_theme_constant_override("icon_max_width",28)
			var tip := "Total cost: %d coins%s" % [cost," · Save %d more to place" % (cost-career.coins) if cost > career.coins else ""]
			for part in parts:
				tip += "\n" + str(Career.BUILD_MODULES[kind][part].effect)
			choice.tooltip_text = tip
			choice.toggle_mode = true
			choice.add_theme_stylebox_override("pressed",_style(Color("#edc45e"),12))
			choice.add_theme_color_override("font_pressed_color",Color("#203829"))
			_compact_button(choice)
			quick_row.add_child(choice)
			placement_recipes.append({"parts":parts.duplicate()})
			placement_recipe_buttons.append(choice)
			choice.pressed.connect(func() -> void:
				if build_parts == parts:
					return
				placement_mount_editing = false
				placement_mount = 0
				_remember_placement_fittings()
				build_parts = parts.duplicate()
				_sync_placement_parts()
			)
		placement_summary = _catalog_label("")
		placement_summary.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		parts_section.add_child(placement_summary)
		placement_swap_button = _button("Rotate fittings")
		placement_swap_button.tooltip_text = "Move fittings to the next mount in the preview."
		placement_swap_button.pressed.connect(func() -> void:
			_remember_placement_fittings()
			_rotate_fittings(build_parts)
			_sync_placement_parts()
		)
		parts_section.add_child(placement_swap_button)
		placement_mount_help = _catalog_label("Tap a fitting to add or remove it")
		parts_section.add_child(placement_mount_help)
		var parts_row := GridContainer.new()
		placement_parts_grid = parts_row
		parts_row.columns = mini(3,Career.BUILD_MODULES[kind].size())
		parts_row.add_theme_constant_override("h_separation",6)
		parts_row.add_theme_constant_override("v_separation",6)
		parts_section.add_child(parts_row)
		for module in Career.BUILD_MODULES[kind]:
			var spec: Dictionary = Career.BUILD_MODULES[kind][module]
			var tile := PanelContainer.new()
			tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			tile.add_theme_stylebox_override("panel",_style(Color("#e1e8cc"),10))
			parts_row.add_child(tile)
			var card := VBoxContainer.new()
			card.add_theme_constant_override("separation",2)
			tile.add_child(card)
			var picture := TextureRect.new()
			picture.texture = FITTING_ICONS[module]
			picture.custom_minimum_size = Vector2(0,42) if portrait else Vector2(0,54)
			picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			picture.mouse_filter = Control.MOUSE_FILTER_STOP
			picture.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
			card.add_child(picture)
			var part := _button("%s\n%d coins" % [spec.name,spec.cost] if portrait else "%s · %d" % [spec.name,spec.cost])
			part.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			part.add_theme_font_size_override("font_size",15)
			_compact_button(part)
			part.tooltip_text = str(spec.effect)
			part.add_theme_stylebox_override("pressed",_style(Color("#edc45e"),12))
			part.add_theme_stylebox_override("hover_pressed",_style(Color("#f0d17d"),12))
			part.add_theme_color_override("font_pressed_color",Color("#203829"))
			part.add_theme_color_override("font_hover_pressed_color",Color("#203829"))
			part.tooltip_text = str(spec.effect)
			part.toggle_mode = true
			part.button_pressed = module in build_parts
			part.toggled.connect(func(enabled: bool) -> void:
				_remember_placement_fittings()
				if enabled:
					if placement_mount_editing and placement_mount < build_parts.size():
						build_parts[placement_mount] = str(module)
					else:
						build_parts.append(str(module))
						placement_mount = build_parts.size()-1
					build_part_tip = str(spec.effect)
				else:
					build_parts.erase(str(module))
					placement_mount = mini(placement_mount,maxi(0,build_parts.size()-1))
					build_part_tip = str(Career.BUILD_MODULES[kind][build_parts.back()].effect) if not build_parts.is_empty() else ""
				placement_mount_editing = false
				_sync_placement_parts()
			)
			card.add_child(part)
			var benefit := _catalog_label(str(BUILD_PART_BENEFITS.get(module,"")))
			benefit.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			benefit.add_theme_font_size_override("font_size",13 if portrait else 16)
			card.add_child(benefit)
			picture.gui_input.connect(func(event: InputEvent) -> void:
				if not part.disabled and event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
					part.button_pressed = not part.button_pressed
			)
			build_part_buttons.append(part)
		# Start with visual designs; individual fittings are an optional step.
		parts_section.move_child(part_tools,quick_row.get_index()+2)
		parts_section.move_child(placement_summary,quick_row.get_index())
		_sync_placement_parts()
	var details_row := VBoxContainer.new()
	look_section.add_child(details_row)
	_add_paint_choices(details_row,build_paint,func(finish: String) -> void:
		build_paint = finish
		_draw_placement()
	)
	if not moving:
		var name_button := _button("Building name")
		name_button.pressed.connect(func() -> void:
			_open_plan_name(build_name,func(title: String) -> String:
				build_name = career.clean_building_name(title)
				return "Building name saved."
			,true,true)
		)
		details_row.add_child(name_button)
		var save_plan := _button("Save & pin design")
		save_plan.tooltip_text = "Save these parts and paint for quick placement on the farm."
		save_plan.pressed.connect(func() -> void:
			var suggested_name := build_name if not build_name.is_empty() else str(Career.BUILDINGS[build_kind].name) + " design"
			_open_plan_name(suggested_name,func(title: String) -> String:
				var note: String = career.save_build_design(build_kind,build_parts,build_paint,build_rotation,title)
				if note == "Building plan saved.":
					career.pin_build_plan(career.build_plans.size()-1)
				return note
			,true)
		)
		look_section.add_child(save_plan)
		var yard_tools := _button("Plans & yard")
		yard_tools.pressed.connect(func() -> void:
			_end_placement()
			_open_build_catalog(-1,-1,false,null,true)
		)
		type_section.add_child(yard_tools)
	_set_placement_custom(not moving and (customize or (show_plan_options and not plan.is_empty())))
	_draw_placement()
	_update_hud()
	top_panel.focus_behavior_recursive = Control.FOCUS_BEHAVIOR_DISABLED
	if not build_confirm.disabled:
		build_confirm.grab_focus()
	elif moving:
		build_tools_toggle.grab_focus()
	else:
		placement_toggle.grab_focus()

## Show one group of design controls at a time.
func _select_placement_section(index: int) -> void:
	placement_section = index
	for i in range(placement_sections.size()):
		placement_sections[i].visible = i == index
		placement_tabs[i].set_pressed_no_signal(i == index)
	_fit_placement_drawer()

## Offer priced configurations while the model remains on the map.
## The full design drawer still handles individual fittings and paint.
func _build_quick_setups(parent: Container, kind: String) -> void:
	# Keep the common designs visible together. The Design drawer contains
	# every fitting and arrangement for players making a custom structure.
	build_quick_row = HBoxContainer.new()
	build_quick_row.add_theme_constant_override("separation",6)
	parent.add_child(build_quick_row)
	build_quick_hint = _catalog_label("")
	build_quick_hint.add_theme_font_size_override("font_size",14)
	build_quick_hint.clip_text = true
	build_quick_hint.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	parent.add_child(build_quick_hint)
	var preferred: Array = _starter_build_plan(kind).modules
	if preferred.is_empty():
		preferred = [str(Career.BUILD_MODULES[kind].keys()[0])]
	var options: Array[Dictionary] = [{"name":"Basic","modules":[]},{"name":"Fitted","modules":preferred}]
	var full: Array = Career.BUILD_MODULES[kind].keys()
	if full.size() > preferred.size() and full.size() <= career.build_module_limit(kind):
		options.append({"name":"Full","modules":full})
	for option in options:
		var parts: Array = option.modules
		var cost: int = career.building_quote(kind,parts)
		var choice := _button("%s · %d" % [option.name,cost])
		choice.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		choice.icon = FITTING_ICONS[parts[0]] if not parts.is_empty() else load("res://assets/build-%s.png" % kind) as Texture2D
		choice.add_theme_constant_override("icon_max_width",28)
		_compact_button(choice)
		choice.toggle_mode = true
		choice.add_theme_stylebox_override("pressed",_style(Color("#edc45e"),12))
		choice.add_theme_color_override("font_pressed_color",Color("#203829"))
		var effects: Array[String] = []
		for part in parts:
			effects.append(str(Career.BUILD_MODULES[kind][part].effect))
		choice.tooltip_text = str(Career.BUILDINGS[kind].effect) if parts.is_empty() else " ".join(effects)
		choice.pressed.connect(func() -> void:
			if build_parts != parts:
				_remember_placement_fittings()
				build_parts = parts.duplicate()
				placement_mount_editing = false
				_sync_placement_parts()
			_sync_quick_setups()
		)
		build_quick_row.add_child(choice)
		build_quick_choices.append({"parts":parts,"hint":choice.tooltip_text})
		build_quick_buttons.append(choice)
	var custom := _button("Parts")
	_compact_button(custom)
	custom.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	custom.tooltip_text = "Choose individual fittings, arrange mounts, or change the finish"
	custom.pressed.connect(func() -> void:
		_set_placement_custom(true)
		_select_placement_section(0)
		placement_parts_open = true
		placement_mount_editing = false
		_sync_placement_parts()
		_fit_placement_drawer()
	)
	build_quick_row.add_child(custom)
	_sync_quick_setups()

func _sync_quick_setups() -> void:
	if not Career.BUILDINGS.has(build_kind):
		return
	for i in range(build_quick_buttons.size()):
		if is_instance_valid(build_quick_buttons[i]):
			var selected: bool = build_quick_choices[i].parts == build_parts
			build_quick_buttons[i].set_pressed_no_signal(selected)
	if is_instance_valid(build_quick_hint):
		var benefits: Array[String] = []
		for part in build_parts:
			benefits.append(str(BUILD_PART_BENEFITS.get(part,part)))
		var benefit := " · ".join(benefits) if not benefits.is_empty() else "Basic building"
		var custom := not build_parts.is_empty()
		for option in build_quick_choices:
			if option.parts == build_parts:
				custom = false
		build_quick_hint.text = "%s%s · %d coins" % ["Custom · " if custom else "",benefit,career.building_quote(build_kind,build_parts)]
		build_quick_hint.tooltip_text = career.building_design_impact(build_kind,build_parts)

## Keep a rotated preview near its current spot when the footprint changes.
func _rotate_placement() -> void:
	if build_kind.is_empty():
		return
	_remember_build_position()
	placement_aligned = false
	build_rotation = (build_rotation+1)%4
	var ignore := build_source_slot if build_moving else -1
	if not career.yard_position_valid(build_position,build_rotation,ignore):
		var nearby: Vector2 = career.available_yard_position(build_position,build_rotation,ignore)
		if nearby.distance_to(build_position) <= 0.9 and career.yard_position_valid(nearby,build_rotation,ignore):
			build_position = nearby
	_draw_placement()
	if not yard_layout_draft.is_empty():
		_focus_yard_layout()

func _remember_placement_fittings() -> void:
	if placement_fitting_history.is_empty() or placement_fitting_history.back() != build_parts:
		placement_fitting_history.append(build_parts.duplicate())
	if placement_fitting_history.size() > 16:
		placement_fitting_history.pop_front()

func _undo_placement_fittings() -> void:
	if placement_fitting_history.is_empty():
		return
	build_parts = placement_fitting_history.pop_back()
	placement_mount_editing = false
	placement_mount = 0
	_sync_placement_parts()

func _sync_placement_parts() -> void:
	_sync_quick_setups()
	if is_instance_valid(placement_fitting_undo):
		placement_fitting_undo.disabled = placement_fitting_history.is_empty()
	var last_mount := mini(build_parts.size(),maxi(0,career.build_module_limit(build_kind)-1))
	placement_mount = clampi(placement_mount,0,last_mount)
	if is_instance_valid(placement_mount_row):
		placement_mount_row.visible = placement_mount_editing
	if is_instance_valid(placement_preset_row):
		placement_preset_row.show()
	if is_instance_valid(placement_parts_grid):
		placement_parts_grid.visible = placement_parts_open
	if is_instance_valid(placement_preset_toggle):
		placement_preset_toggle.text = "Hide parts" if placement_parts_open else "Edit parts"
	if is_instance_valid(placement_arrange_toggle):
		placement_arrange_toggle.visible = placement_parts_open
		placement_arrange_toggle.text = "Done arranging" if placement_mount_editing else "Arrange"
		placement_arrange_toggle.disabled = build_parts.is_empty()
	if is_instance_valid(placement_fitting_undo):
		placement_fitting_undo.visible = placement_parts_open
	if is_instance_valid(placement_mount_help):
		placement_mount_help.visible = placement_parts_open
	if is_instance_valid(placement_mount_caption):
		var fitting := str(Career.BUILD_MODULES[build_kind][build_parts[placement_mount]].name) if placement_mount < build_parts.size() else "Empty · choose a part"
		placement_mount_caption.text = "Mount %d · %s" % [placement_mount+1,fitting]
		placement_mount_left.disabled = placement_mount <= 0 or placement_mount >= build_parts.size()
		placement_mount_right.disabled = placement_mount >= build_parts.size()-1
		if is_instance_valid(placement_mount_help):
			placement_mount_help.text = ("Choose a replacement below." if placement_mount < build_parts.size() else "Choose a fitting for this mount.") if placement_mount_editing else "Tap a fitting to add or remove it"
		for i in range(placement_mount_buttons.size()):
			var marker := placement_mount_buttons[i]
			marker.text = str(i+1) if i < build_parts.size() else "+"
			marker.set_pressed_no_signal(i == placement_mount)
	if is_instance_valid(placement_drawer_title):
		placement_drawer_title.text = "Fittings · %d/%d" % [build_parts.size(),career.build_module_limit(build_kind)]
	if is_instance_valid(placement_summary):
		var effects: Array[String] = []
		for module in build_parts:
			effects.append(str(Career.BUILD_MODULES[build_kind][module].effect))
		var matches_preset := false
		for preset in placement_recipes:
			if preset.parts == build_parts:
				matches_preset = true
				break
		placement_summary.text = (("Custom design · " if not matches_preset else "") + " ".join(effects)) if not effects.is_empty() else "Basic design · No extra fittings"
		placement_summary.visible = true
	if is_instance_valid(placement_swap_button):
		placement_swap_button.visible = placement_mount_editing and build_parts.size() > 1
		placement_swap_button.text = "Rotate fittings"
	for i in range(mini(placement_recipes.size(),placement_recipe_buttons.size())):
		if is_instance_valid(placement_recipe_buttons[i]):
			placement_recipe_buttons[i].set_pressed_no_signal(placement_recipes[i].parts == build_parts)
	var modules: Array = Career.BUILD_MODULES[build_kind].keys()
	for i in range(mini(modules.size(),build_part_buttons.size())):
		var button := build_part_buttons[i]
		var module: String = str(modules[i])
		button.set_pressed_no_signal(module in build_parts)
		button.disabled = not module in build_parts and build_parts.size() >= Career.MAX_BUILD_MODULES and not (placement_mount_editing and placement_mount < build_parts.size())
	build_part_tip = str(Career.BUILD_MODULES[build_kind][build_parts.back()].effect) if not build_parts.is_empty() else ""
	_draw_placement()
	_fit_placement_drawer()

## Small screen controls follow the three physical fitting mounts.
func _create_placement_mount_markers() -> void:
	if is_instance_valid(placement_mount_root):
		placement_mount_root.queue_free()
	placement_mount_buttons.clear()
	placement_mount_root = Control.new()
	placement_mount_root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	placement_mount_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.add_child(placement_mount_root)
	for i in range(career.build_module_limit(build_kind)):
		var marker := _button(str(i+1))
		marker.toggle_mode = true
		marker.custom_minimum_size = Vector2(38,38)
		marker.add_theme_stylebox_override("normal",_style(Color("#f5f0dc"),18))
		marker.add_theme_stylebox_override("pressed",_style(Color("#edc45e"),18))
		marker.add_theme_color_override("font_color",Color("#203829"))
		marker.add_theme_color_override("font_pressed_color",Color("#203829"))
		marker.tooltip_text = "Select or add a fitting on this building"
		marker.pressed.connect(_select_placement_mount.bind(i))
		placement_mount_root.add_child(marker)
		placement_mount_buttons.append(marker)

func _select_placement_mount(index: int) -> void:
	# Fittings occupy consecutive mounts; the next empty mount accepts a new part.
	if not placement_custom:
		_set_placement_custom(true)
	placement_mount = index
	placement_mount_editing = true
	_select_placement_section(0)
	_sync_placement_parts()

func _move_selected_mount(direction: int) -> void:
	var target := placement_mount+direction
	if placement_mount >= build_parts.size() or target < 0 or target >= build_parts.size():
		return
	_remember_placement_fittings()
	var part: Variant = build_parts[placement_mount]
	build_parts[placement_mount] = build_parts[target]
	build_parts[target] = part
	placement_mount = target
	placement_mount_editing = false
	_sync_placement_parts()

func _update_placement_mount_markers() -> void:
	if not is_instance_valid(placement_mount_root):
		return
	var active := (not placement_custom or placement_section == 0) and is_instance_valid(placement_model)
	placement_mount_root.visible = active
	if not active:
		return
	var mounts := [Vector3(0,0.52,0.65),Vector3(0,0.52,-0.65),Vector3(0.81,0.52,0)]
	var viewport_size := get_viewport().get_visible_rect().size
	var occupied: Array[Rect2] = []
	for i in range(placement_mount_buttons.size()):
		var marker := placement_mount_buttons[i]
		var point: Vector3 = placement_model.to_global(mounts[i])
		var screen := camera.unproject_position(point)
		var available := i <= build_parts.size()
		var in_view := not camera.is_position_behind(point) and screen.x > 20 and screen.x < viewport_size.x-20
		var bottom_limit := viewport_size.y*(placement_drawer.anchor_top-0.01 if portrait else 0.75) if placement_custom else viewport_size.y-build_ui.get_combined_minimum_size().y-30
		in_view = in_view and screen.y > 45 and screen.y < bottom_limit
		var hit_rect := Rect2(screen-Vector2(19,19),Vector2(38,38))
		for other in occupied:
			if hit_rect.intersects(other):
				in_view = false
		marker.text = "+" if not placement_custom and i == build_parts.size() else str(i+1)
		marker.visible = available and in_view
		if marker.visible:
			occupied.append(hit_rect)
		marker.position = screen-Vector2(19,19)

func _placement_drawer_bottom() -> float:
	var footer_height := maxf(195.0 if portrait else 130.0,build_ui.get_combined_minimum_size().y)
	return build_ui.offset_bottom - footer_height - 8.0

## Phones keep one confirmation action in the footer. Repeat placement remains
## available in Tools, and the close button never competes with confirmation.
func _sync_placement_controls() -> void:
	if not is_instance_valid(build_cancel_button) or not is_instance_valid(build_title_row) or not is_instance_valid(build_confirm_row):
		return
	var cancel_parent: Node = build_title_row if portrait else build_confirm_row
	if build_cancel_button.get_parent() != cancel_parent:
		build_cancel_button.reparent(cancel_parent)
	build_cancel_button.text = "×" if portrait else "Cancel"
	build_cancel_button.tooltip_text = "Cancel placement"
	build_rotate_button.text = "↻" if portrait else "Rotate"
	build_cancel_button.custom_minimum_size = Vector2(60,60) if portrait else Vector2.ZERO
	build_rotate_button.custom_minimum_size = Vector2(60,60) if portrait else Vector2.ZERO
	build_cancel_button.add_theme_font_size_override("font_size",24 if portrait else 16)
	build_rotate_button.add_theme_font_size_override("font_size",24 if portrait else 16)
	if is_instance_valid(build_repeat_button):
		# Repeated placement is a core building action on touch as well.
		var repeat_parent: Node = build_confirm_row
		if build_repeat_button.get_parent() != repeat_parent:
			build_repeat_button.reparent(repeat_parent)
		build_repeat_button.text = "Place + next" if portrait else "Place & next"
	if not portrait:
		build_confirm_row.move_child(build_cancel_button,build_confirm_row.get_child_count()-1)

func _fit_placement_drawer() -> void:
	if not is_instance_valid(placement_drawer) or not is_instance_valid(build_ui):
		return
	placement_drawer.anchor_left = 0.025 if portrait else 0.69
	placement_drawer.anchor_right = 0.975 if portrait else 0.985
	var compact_parts := placement_section == 0 and not placement_parts_open
	placement_drawer.anchor_top = (0.43 if compact_parts else 0.35) if portrait else 0.13
	placement_drawer.anchor_bottom = 1.0
	# The footer can grow beyond its requested height when controls wrap.
	# Anchor the drawer above its actual top edge so its buttons stay reachable.
	placement_drawer.offset_bottom = _placement_drawer_bottom()
	placement_drawer.offset_left = 0
	placement_drawer.offset_right = 0

func _set_placement_custom(enabled: bool) -> void:
	placement_custom = enabled
	if is_instance_valid(build_quick_row):
		build_quick_row.visible = not enabled
	if is_instance_valid(build_quick_hint):
		build_quick_hint.visible = not enabled
	if not enabled:
		placement_pad_edit = false
	placement_drawer.visible = enabled
	if is_instance_valid(placement_toggle) and not build_moving:
		placement_toggle.text = ("Done" if portrait else "Hide design") if enabled else "Design"
	if enabled:
		_focus_build_position()
	if not enabled and not build_moving:
		placement_toggle.grab_focus()

## Give the drawer normal UI focus while a controller is editing fittings.
func _focus_placement_drawer() -> void:
	if build_moving:
		return
	if placement_pad_edit:
		_set_placement_custom(false)
		if not build_confirm.disabled:
			build_confirm.grab_focus()
		return
	_set_placement_custom(true)
	placement_pad_edit = true
	var first := _find_page_button(placement_details,"")
	if first != null:
		first.grab_focus()

## Cycle physical positions independently of the building's save slot.
func _cycle_placement() -> void:
	if build_kind.is_empty():
		return
	var ignore := build_source_slot if build_moving else -1
	var spots: Array[Vector2] = []
	for z in [-6.25,-8.75,-10.25]:
		for x in [-4.5,-2.0,0.5,3.0,4.5]:
			var point := Vector2(x,z)
			if career.yard_position_valid(point,build_rotation,ignore):
				spots.append(point)
	if spots.size() < 2:
		# A crowded yard may only have a narrow opening between suggested spots.
		var alternative := build_position
		var best_distance := INF
		for x in range(19):
			for z in range(-1,9):
				var point := Vector2(-4.5+float(x)*0.5,-6.25-float(z)*0.5)
				var distance := point.distance_squared_to(build_position)
				if distance >= 0.24 and distance < best_distance and career.yard_position_valid(point,build_rotation,ignore):
					alternative = point
					best_distance = distance
		if best_distance < INF:
			_remember_build_position()
			build_position = alternative
			_focus_build_position()
			_draw_placement()
		else:
			build_hint.text = "No other clear spot at this rotation. Rotate or expand the yard."
		return
	var closest := 0
	for i in range(1,spots.size()):
		if spots[i].distance_squared_to(build_position) < spots[closest].distance_squared_to(build_position):
			closest = i
	var next := spots[closest] if spots[closest].distance_squared_to(build_position) > 1.0 else spots[(closest+1)%spots.size()]
	if next.distance_to(build_position) < 0.1:
		build_hint.text = "This is the only suggested spot. Tap the grid to adjust it."
		return
	_remember_build_position()
	build_position = next
	_focus_build_position()
	_draw_placement()

func _focus_build_slot() -> void:
	build_position = career.available_yard_position(career.snap_yard(career.yard_center(build_slot)),build_rotation,build_source_slot if build_moving else -1)
	_focus_build_position()

func _focus_build_position() -> void:
	var world := _yard_world(build_position)
	var screen_position: Vector2 = camera.unproject_position(world)
	var viewport_size := get_viewport().get_visible_rect().size
	# Frame the whole structure, including its roof, above the placement controls.
	var margin := maxf(80.0,viewport_size.x*0.20) if portrait else 100.0
	var bottom := viewport_size.y*(0.65 if portrait else 0.68)
	if screen_position.x < margin or screen_position.x > viewport_size.x-margin or screen_position.y < 150 or screen_position.y > bottom:
		var desired := Vector2(viewport_size.x*0.5,viewport_size.y*(0.38 if portrait else 0.44))
		var under: Variant = _ground_at(desired)
		if under is Vector3:
			_move_farm_focus(world-Vector3(under))
	if placement_custom and is_instance_valid(placement_drawer) and placement_drawer.visible:
		var point := _yard_world(build_position)
		var screen := camera.unproject_position(point)
		var axis := Vector3.ZERO
		var shift := 0.0
		# Keep the building above the fitting drawer, including its base.
		if portrait and screen.y > viewport_size.y*0.23:
			axis = Vector3(camera.global_basis.z.x,0,camera.global_basis.z.z).normalized()
			var pixels := camera.unproject_position(point+axis).y-screen.y
			if pixels > 0:
				shift = (screen.y-viewport_size.y*0.23)/pixels
		elif not portrait and screen.x > viewport_size.x*0.63:
			axis = Vector3(camera.global_basis.x.x,0,camera.global_basis.x.z).normalized()
			var pixels := camera.unproject_position(point+axis).x-screen.x
			if pixels > 0:
				shift = (screen.x-viewport_size.x*0.55)/pixels
		if shift > 0:
			_move_farm_focus(axis*shift)

## A single cached mesh shows the half-unit placement grid.
func _draw_yard_grid(parent: Node3D) -> void:
	var expanded: bool = career.open_build_slots() > 4
	if not yard_grid_meshes.has(expanded):
		var mesh := ImmediateMesh.new()
		var mat := StandardMaterial3D.new()
		mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		mat.albedo_color = Color("#82936a")
		mesh.surface_begin(Mesh.PRIMITIVE_LINES,mat)
		var back := -10.75 if expanded else -7.75
		for x in range(23):
			var at := -5.5+float(x)*0.5
			mesh.surface_add_vertex(Vector3(at,0.035,back))
			mesh.surface_add_vertex(Vector3(at,0.035,-4.75))
		var rows := 12 if expanded else 6
		for z in range(rows+1):
			var at := -4.75-float(z)*0.5
			mesh.surface_add_vertex(Vector3(-5.5,0.035,at))
			mesh.surface_add_vertex(Vector3(5.5,0.035,at))
		mesh.surface_end()
		yard_grid_meshes[expanded] = mesh
	var grid := MeshInstance3D.new()
	grid.mesh = yard_grid_meshes[expanded]
	parent.add_child(grid)

## Keep the same design in hand for another placement when space and funds allow.
func _confirm_placement(repeat: bool) -> void:
	if build_kind.is_empty() or build_confirm.disabled:
		return
	if not yard_layout_draft.is_empty():
		var result: String = career.place_yard_layout(yard_layout_draft,build_position,build_rotation)
		if result != "Yard layout construction started.":
			build_hint.text = result
			return
		_feedback_burst(_yard_world(build_position),"build","Started")
		career.save_game()
		_end_placement(result)
		return
	var kind := build_kind
	var plan := {"kind":kind,"modules":build_parts.duplicate(),"paint":build_paint,
		"rotation":build_rotation,"name":build_name}
	var preferred := career.snap_yard(build_position+Vector2(2.5,0))
	var old_position := Vector2.ZERO
	var old_rotation := 0
	if layout_editing and build_moving:
		var index := career.slot_building(build_source_slot)
		if index >= 0:
			old_position = career.building_position(build_source_slot)
			old_rotation = int(career.buildings[index].rotation)
	var note: String = career.place_building(kind,build_slot,build_rotation,build_moving,build_source_slot,build_parts,build_paint,build_position,build_name,true)
	if not note.ends_with("started. It will finish automatically.") and not note.ends_with("added to construction queue.") and note != "Building moved.":
		build_notice.text = note
		return
	if layout_editing and build_moving and note == "Building moved." and (old_position != build_position or old_rotation != build_rotation):
		layout_history.append({"slot":build_source_slot,"kind":kind,"position":old_position,"rotation":old_rotation})
		if layout_history.size() > LAYOUT_HISTORY_LIMIT:
			layout_history.pop_front()
	if not build_moving:
		_feedback_burst(_yard_world(build_position),"build","Queued" if note.ends_with("added to construction queue.") else "Started")
	career.save_game()
	if not repeat or build_moving:
		var placed_slot := build_slot if not build_moving else -1
		_end_placement(note)
		if placed_slot >= 0:
			_select_building(placed_slot,true)
		return
	var slot := _first_free_build_slot()
	var point: Vector2 = career.available_yard_position(preferred,int(plan.rotation))
	if slot < 0 or not career.yard_position_valid(point,int(plan.rotation)):
		_end_placement(note + " Expand the yard or clear space for another copy.")
		return
	if career.coins < career.building_quote(kind,plan.modules):
		_end_placement(note + " Not enough coins for another copy.")
		return
	# Keep the placement editor and its preview alive for the next copy.
	# Only the completed site and the position need to change.
	build_slot = slot
	build_position = point
	build_position_history.clear()
	placement_aligned = false
	_draw_buildings()
	_draw_infrastructure()
	_focus_build_position()
	_draw_placement()
	build_hint.text = "Site reserved. Place another copy or cancel to return to the farm."

func _find_linked_placement() -> void:
	if build_kind.is_empty():
		return
	var point: Variant = career.linked_yard_position(build_kind,build_rotation,build_source_slot if build_moving else -1,build_position)
	if point is Vector2:
		if point != build_position:
			_remember_build_position()
		build_position = point
		_focus_build_position()
		_draw_placement()
	else:
		build_hint.text = "No clear linked spot. Rotate or expand the yard."

func _draw_placement() -> void:
	# Keep the preview meshes alive while dragging. Only the transform and
	# validity marker change as the player moves across the yard.
	if not is_instance_valid(placement_grid):
		placement_grid = Node3D.new()
		placement_root.add_child(placement_grid)
		_draw_yard_grid(placement_grid)
		placement_marker = Node3D.new()
		placement_root.add_child(placement_marker)
		_yard_marker(placement_marker,Vector3.ZERO,"selected",false)
		var footprint := MeshInstance3D.new()
		var plane := PlaneMesh.new()
		plane.size = Vector2(1.96,1.70)
		footprint.mesh = plane
		footprint.position.y = 0.025
		footprint.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		placement_marker.add_child(footprint)
		placement_route = Models.box(placement_root,Vector3.ONE,Vector3.ZERO,Models.material(Color("#eacb76"),0.9))
		placement_route.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		for state in ["selected","invalid"]:
			if not placement_tints.has(state):
				var tint := StandardMaterial3D.new()
				tint.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
				tint.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
				tint.albedo_color = Color(0.53,0.82,0.32,0.30) if state == "selected" else Color(0.9,0.22,0.12,0.38)
				placement_tints[state] = tint
	var valid := career.yard_position_valid(build_position,build_rotation,build_source_slot if build_moving else -1)
	var route_slot := career.yard_link_neighbor(build_kind,build_position,build_source_slot if build_moving else -1) if valid else -1
	if is_instance_valid(build_link_button):
		build_link_button.visible = route_slot < 0 and yard_layout_draft.is_empty()
	placement_route.visible = route_slot >= 0
	if route_slot >= 0:
		var destination: Vector2 = career.building_position(route_slot)
		var delta := destination-build_position
		var midpoint := (destination+build_position)*0.5
		placement_route.position = Vector3(midpoint.x,0.012,midpoint.y)
		placement_route.rotation.y = atan2(-delta.y,delta.x)
		placement_route.scale = Vector3(delta.length(),0.018,0.13)
	if is_instance_valid(build_undo):
		build_undo.visible = not build_position_history.is_empty()
	var layout_quote: Dictionary = {}
	if not yard_layout_draft.is_empty():
		layout_quote = career.yard_layout_quote(yard_layout_draft,build_position,build_rotation)
		valid = bool(layout_quote.fits)
		for i in range(mini(yard_layout_ghosts.size(),layout_quote.items.size()-1)):
			var item: Dictionary = layout_quote.items[i+1]
			yard_layout_ghosts[i].position = _yard_world(item.position)+Vector3.UP*0.04
			yard_layout_ghosts[i].rotation.y = float(item.rotation)*PI/2.0
	var total := int(layout_quote.cost) if not layout_quote.is_empty() else (0 if build_moving else career.building_quote(build_kind,build_parts))
	var affordable: bool = total >= 0 and career.coins >= total
	var show_details := placement_custom or (is_instance_valid(build_tools_toggle) and build_tools_toggle.button_pressed)
	build_confirm.disabled = (not str(layout_quote.error).is_empty()) if not layout_quote.is_empty() else (not valid or not affordable)
	if is_instance_valid(build_repeat_button):
		var free_slots := 0
		for slot in range(career.open_build_slots()):
			if career.slot_building(slot) < 0:
				free_slots += 1
		build_repeat_button.visible = yard_layout_draft.is_empty() and free_slots >= 2
		build_repeat_button.disabled = build_confirm.disabled or free_slots < 2 or career.coins < total*2
		build_repeat_button.tooltip_text = "Need another free building slot." if free_slots < 2 else ("Need %d more coins for two buildings." % (total*2-career.coins) if career.coins < total*2 else "Start construction and position another copy.")
	build_confirm.text = "Move building" if build_moving else ("Queue build · %d coins" % total if career.builders_available() == 0 and yard_layout_draft.is_empty() else "Place · %d coins" % total)
	build_notice.text = "%s%s" % [str(yard_layout_draft.name) if not yard_layout_draft.is_empty() else Career.BUILDINGS[build_kind].name," · Blocked" if not valid else ""]
	if portrait and yard_layout_draft.is_empty():
		var short_names := {"workshop":"Workshop","irrigation":"Water","harvest":"Harvest","silo":"Silo","nursery":"Nursery"}
		build_notice.text = str(short_names.get(build_kind,Career.BUILDINGS[build_kind].name)) + (" · Blocked" if not valid else "")
	if not layout_quote.is_empty():
		build_confirm.text = "Place %d buildings · %d coins" % [layout_quote.items.size(),total]
		if not str(layout_quote.error).is_empty():
			build_hint.text = str(layout_quote.error)
		elif int(layout_quote.queued) > 0:
			build_hint.text = "%d start now · %d queued. Drag or rotate the layout." % [int(layout_quote.immediate),int(layout_quote.queued)]
		else:
			build_hint.text = "All sites start now. Drag or rotate the layout."
	elif not valid:
		build_hint.text = "Move the preview into an open part of the yard."
	elif not affordable:
		build_hint.text = "Need %d more coins. Choose a cheaper part or return to the farm." % maxi(0,total-career.coins)
	elif not build_moving and career.builders_available() == 0:
		build_hint.text = "Builders are busy. Queue this site to start when one is free."
	elif placement_aligned:
		build_hint.text = "Aligned to a nearby building · Use arrows or D-pad for exact steps."
	elif show_details and not build_moving:
		build_hint.text = "Drag to position · tap Place when ready."
	elif not build_moving and not build_parts.is_empty():
		var effects: Array[String] = []
		for module in build_parts:
			effects.append(str(Career.BUILD_MODULES[build_kind][module].effect))
		build_hint.text = " ".join(effects)
	else:
		build_hint.text = "Tap ground or drag to position."
	if layout_quote.is_empty() and valid:
		var route_effect := _route_effect_text(build_kind,build_position,build_source_slot if build_moving else -1)
		if not route_effect.is_empty():
			build_hint.text += " · " + route_effect
	if layout_quote.is_empty() and valid and affordable and route_slot < 0 and is_instance_valid(build_link_button) and build_link_button.visible:
		build_hint.text = "Try Link spot to find a nearby service partner."
	placement_marker.position = _yard_world(build_position)
	placement_marker.rotation.y = float(build_rotation)*PI/2.0
	var marker := placement_marker.get_child(0) as MeshInstance3D
	marker.material_override = yard_mark_materials["selected" if valid else "invalid"]
	(placement_marker.get_child(1) as MeshInstance3D).material_override = placement_tints["selected" if valid else "invalid"]
	# Keep the building visible while blocked so it can be dragged back.
	var index := career._building_at(build_kind,build_source_slot) if build_moving else -1
	var scaffold := index >= 0 and int(career.buildings[index].get("days_left",0)) > 0
	var current := int(career.buildings[index].get("level",1)) if index >= 0 else 1
	var stage := career.project_stage(career.buildings[index]) if scaffold else 2
	var modules: Array = career.building_modules(career.buildings[index]) if build_moving and index >= 0 else build_parts
	var key := str([build_kind,build_paint,build_name,scaffold,current,stage,modules])
	if not is_instance_valid(placement_model) or key != placement_model_key:
		if is_instance_valid(placement_model):
			placement_root.remove_child(placement_model)
			placement_model.queue_free()
		if scaffold and current == 0:
			placement_model = Buildings.construction(build_kind,stage,build_paint)
			if stage >= 2:
				_add_build_fittings(placement_model,{"kind":build_kind,"modules":modules,"name":build_name})
		else:
			placement_model = Buildings.create(build_kind,build_paint,maxi(1,current))
			_add_build_fittings(placement_model,{"kind":build_kind,"modules":modules,"name":build_name})
			if scaffold:
				placement_model.add_child(Buildings.scaffold(stage,true))
		placement_root.add_child(placement_model)
		placement_fitting_rotors = placement_model.find_children("FittingMotion","Node3D",true,false)
		placement_model_key = key
	placement_model.position = _yard_world(build_position)+Vector3.UP*0.04
	placement_model.rotation.y = float(build_rotation)*PI/2.0

func _end_placement(note: String = "Placement cancelled.") -> void:
	placement_fitting_rotors.clear()
	if is_instance_valid(placement_mount_root):
		placement_mount_root.hide()
		placement_mount_root.queue_free()
	placement_mount_root = null
	placement_mount_buttons.clear()
	placement_mount_caption = null
	placement_mount_help = null
	placement_mount_left = null
	placement_mount_right = null
	yard_layout_draft.clear()
	yard_layout_ghosts.clear()
	yard_markers_root.show()
	if build_moving:
		if is_instance_valid(building_models.get(build_source_slot)):
			building_models[build_source_slot].show()
		if is_instance_valid(project_tags.get(build_source_slot)):
			project_tags[build_source_slot].show()
		if is_instance_valid(project_bars.get(build_source_slot)):
			project_bars[build_source_slot].get_parent().show()
	dragging_preview = false
	placement_pad_edit = false
	build_position_history.clear()
	placement_fitting_history.clear()
	placement_fitting_undo = null
	build_undo = null
	build_link_button = null
	build_repeat_button = null
	build_tools_row = null
	build_tools_toggle = null
	preview_touch = -1
	building_touch = -1
	touch_build_slot = -1
	dragging_building = false
	pointer_build_slot = -1
	pointer_down = false
	build_kind = ""
	build_parts = []
	build_part_buttons.clear()
	build_part_tip = ""
	top_panel.focus_behavior_recursive = Control.FOCUS_BEHAVIOR_INHERITED
	_clear(placement_root)
	placement_grid = null
	placement_marker = null
	placement_route = null
	placement_model = null
	placement_model_key = ""
	if is_instance_valid(build_ui):
		build_ui.queue_free()
		build_ui = null
	if is_instance_valid(placement_drawer):
		placement_drawer.queue_free()
		placement_drawer = null
	placement_summary = null
	top_panel.show()
	level_progress.show()
	bottom_panel.show()
	_refresh(note)
	build_button.grab_focus()

func _open_workshop(show_landing: bool = true, start_hand_build: bool = false) -> void:
	rover_undo.clear()
	rover_redo.clear()
	if not _open_panel("Studio" if show_landing else "Robot studio"):
		return
	studio_landing = show_landing
	studio_more = false
	rover_from_studio = false
	career.lesson_event("studio")
	career.save_game()
	_update_hud()
	guided = true
	quick_builder = true
	quick_customizing = false
	quick_swap_mode = false
	quick_duplicate_mode = false
	swap_preview_index = -1
	swap_preview_choice = -1
	quick_extra_tools = false
	quick_remove_mode = false
	quick_rover_picker = false
	blueprint_panel = false
	blueprint_text = ""
	blueprint_candidate.clear()
	blueprint_notice = ""
	quick_hub = true
	quick_kit_options = false
	quick_kit_category = "frame"
	quick_kit_picker = ""
	quick_kit_tools = false
	quick_tool_edit = false
	quick_kit_extra_tools.clear()
	if career.assembly.is_empty() and not start_hand_build:
		_choose_suggested_rover_job()
	quick_contracts = false
	quick_sale = false
	sale_quantity = 1
	quick_options = false
	machine_panel = ""
	quick_edit_options = false
	guided_stats_open = false
	quick_notice = ""
	program_editing = false
	program_advanced = false
	behavior_details_open = false
	program_from_quick = false
	part_category = career.suggested_category()
	part_choice = 0
	guided_index = 0
	guided_category = ""
	guided_position_options = false
	removing = false
	var layout := overlay.get_child(0) as VBoxContainer
	panel_is_workshop = true
	overlay.anchor_left = 0.025 if portrait else 0.06
	overlay.anchor_right = 0.975 if portrait else 0.94
	workshop_columns = GridContainer.new()
	workshop_columns.columns = 1 if portrait else 2
	workshop_columns.add_theme_constant_override("h_separation",18)
	overlay_body.add_child(workshop_columns)
	var left := VBoxContainer.new()
	workshop_preview_column = left
	left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	workshop_columns.add_child(left)
	design_library = VBoxContainer.new()
	left.add_child(design_library)
	_build_design_library()
	studio_intro = VBoxContainer.new()
	studio_intro.add_theme_constant_override("separation",6)
	left.add_child(studio_intro)
	_build_model_preview(left)
	guide_status = VBoxContainer.new()
	left.add_child(guide_status)
	workshop_controls = VBoxContainer.new()
	workshop_controls.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	workshop_controls.add_theme_constant_override("separation",8)
	workshop_columns.add_child(workshop_controls)
	rover_history_row = HBoxContainer.new()
	layout.add_child(rover_history_row)
	rover_undo_button = _button("Undo edit")
	rover_undo_button.pressed.connect(_undo_rover_edit)
	rover_history_row.add_child(rover_undo_button)
	rover_redo_button = _button("Redo edit")
	rover_redo_button.pressed.connect(_redo_rover_edit)
	rover_history_row.add_child(rover_redo_button)
	var footer := HBoxContainer.new()
	layout.add_child(footer)
	hand_build_button = _button("Build by hand")
	hand_build_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hand_build_button.tooltip_text = "Start with an empty design and place each part yourself."
	hand_build_button.pressed.connect(_begin_rover_assembly)
	footer.add_child(hand_build_button)
	kit_build_button = _button("Assemble rover")
	kit_build_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	kit_build_button.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	kit_build_button.pressed.connect(_kit_primary_action)
	footer.add_child(kit_build_button)
	guided_attach_button = _button("Attach part")
	guided_attach_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	guided_attach_button.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	guided_attach_button.pressed.connect(func() -> void: _attach_guided_part(guided_index))
	footer.add_child(guided_attach_button)
	buyer_action_button = _button("Buyer action")
	buyer_action_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	buyer_action_button.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	buyer_action_button.pressed.connect(_buyer_primary_action)
	footer.add_child(buyer_action_button)
	program_button = _button("Program")
	program_button.pressed.connect(func() -> void:
		if program_editing:
			_leave_program_editor()
			return
		quick_builder = false
		program_editing = true
		program_advanced = false
		_fill_workshop()
	)
	footer.add_child(program_button)
	drive_button = _button("Drive test")
	drive_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	drive_button.pressed.connect(func() -> void:
		_close_workshop()
		_start_drive()
	)
	footer.add_child(drive_button)
	practice_button = _button("Manual practice")
	practice_button.pressed.connect(func() -> void:
		_close_workshop()
		_start_manual_drive()
	)
	footer.add_child(practice_button)
	if start_hand_build and career.assembly.is_empty():
		studio_landing = false
		quick_hub = false
	_fill_workshop()
	if start_hand_build and guided_attach_button.visible and not guided_attach_button.disabled:
		guided_attach_button.grab_focus()
		return
	var first := _find_page_button(workshop_controls,"Make crop products") if studio_landing else null
	if first == null:
		first = _find_page_button(workshop_controls,"Design a rover")
	if first == null:
		first = _find_page_button(studio_intro,["Water","Harvest","Seed"][quick_tool_choice])
	if first == null:
		first = _find_page_button(workshop_controls,"")
	if first != null:
		first.grab_focus()

## Set the next crop on the selected empty beds without planting or spending.
func _open_group_seed_picker() -> void:
	if not _open_panel("Crop layout"):
		return
	if portrait:
		overlay.anchor_top = 0.20
		overlay.anchor_bottom = 0.72
	var empty := 0
	for index in plot_group:
		if career.plots[index] == "empty":
			empty += 1
	overlay_body.add_child(_catalog_label("%d empty plots selected. Choose a crop for these beds." % empty))
	var images := ["tomato","beans","rice"]
	for crop in range(Career.CROP_NAMES.size()):
		var rule: Dictionary = career.crop_rule(crop)
		var quote := career.group_seed_quote(plot_group,crop)
		var row := HBoxContainer.new()
		overlay_body.add_child(row)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/crop-%s.png" % images[crop]) as Texture2D
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		picture.custom_minimum_size = Vector2(56,56)
		row.add_child(picture)
		var info := VBoxContainer.new()
		info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(info)
		info.add_child(_catalog_label(str(Career.CROP_NAMES[crop])))
		var detail := _catalog_label("%d coins · %d days" % [int(quote.get("cost",0)),int(rule.days)] if not quote.is_empty() else "Unlock at level %d" % int(rule.level))
		info.add_child(detail)
		var choose := _button("Set")
		_compact_button(choose)
		choose.disabled = quote.is_empty() or empty == 0
		choose.pressed.connect(func() -> void:
			var changed: int = career.set_group_seeds(plot_group,crop)
			career.save_game()
			_close_workshop()
			_refresh("%d plots set to %s. Plant when ready." % [changed,Career.CROP_NAMES[crop]])
		)
		row.add_child(choose)
		_picture_selects(picture,choose)

func _add_replant_control(parent: Container) -> void:
	var replant := CheckButton.new()
	replant.text = "Replant after harvest"
	replant.button_pressed = career.auto_replant
	replant.add_theme_color_override("font_color",Color("#203829"))
	replant.toggled.connect(func(enabled: bool) -> void:
		career.auto_replant = enabled
		career.save_game()
	)
	parent.add_child(replant)
	parent.add_child(_catalog_label("Uses each plot's selected seed and charges its normal cost. Plots stay empty if coins run out."))

func _open_seed_picker(prefer_plot: bool = true) -> void:
	if plot_group_mode:
		_open_group_seed_picker()
		return
	if not _open_panel("Choose seeds"):
		return
	if portrait:
		overlay.anchor_top = 0.20
		overlay.anchor_bottom = 0.80
	var can_scope: bool = career.level() >= 2 and selected >= 0 and selected < career.plots.size() and career.plots[selected] == "empty"
	var for_plot := prefer_plot and can_scope
	var current: int = career.crop_for_plot(selected) if for_plot else career.selected_crop
	if can_scope:
		var scopes := HBoxContainer.new()
		overlay_body.add_child(scopes)
		for scope in [true,false]:
			var choice := _button("Plot %d" % (selected+1) if scope else "Whole farm")
			choice.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			if scope == for_plot:
				choice.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
			choice.pressed.connect(func() -> void:
				_close_workshop()
				_open_seed_picker(bool(scope))
			)
			scopes.add_child(choice)
	var intro := Label.new()
	intro.text = "Choose what this plot grows next." if for_plot else "Choose the default crop for all plots. This clears individual plot choices."
	intro.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	intro.add_theme_color_override("font_color",Color("#536444"))
	overlay_body.add_child(intro)
	_add_replant_control(overlay_body)
	if for_plot and career.plot_seed_choices.has(str(selected)):
		var reset := _button("Use farm default · %s" % Career.CROP_NAMES[career.selected_crop])
		reset.pressed.connect(func() -> void:
			career.clear_plot_seed(selected)
			career.save_game()
			_close_workshop()
			_refresh("Plot %d now uses the farm default." % (selected+1))
		)
		overlay_body.add_child(reset)
	var images := ["tomato","beans","rice"]
	var first_choice: Button
	for crop in range(Career.CROP_NAMES.size()):
		var rule: Dictionary = career.crop_rule(crop)
		var tile := PanelContainer.new()
		tile.add_theme_stylebox_override("panel",_style(Color("#dce7c7") if crop == current else Color("#e5e9d6"),12))
		overlay_body.add_child(tile)
		var row := HBoxContainer.new()
		tile.add_child(row)
		var image := TextureRect.new()
		image.texture = load("res://assets/crop-%s.png" % images[crop]) as Texture2D
		image.custom_minimum_size = Vector2(64,64)
		image.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		image.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		image.mouse_filter = Control.MOUSE_FILTER_IGNORE
		row.add_child(image)
		var card := VBoxContainer.new()
		card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(card)
		var detail := Label.new()
		var price: float = career.market_unit_price(crop)
		detail.text = "%s · %d coins for plot %d\n%d day(s) · %.1f coins per crate" % [Career.CROP_NAMES[crop],int(rule.seed)*career.plot_yield(selected),selected+1,int(rule.days),price]
		detail.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		detail.add_theme_color_override("font_color",Color("#203829"))
		card.add_child(detail)
		var already: bool = crop == current and (for_plot or career.plot_seed_choices.is_empty())
		var choose := _button("Selected" if already else "Choose %s" % Career.CROP_NAMES[crop])
		choose.disabled = already or career.level() < int(rule.level)
		if career.level() < int(rule.level):
			choose.text = "Unlock at level %d" % rule.level
		choose.pressed.connect(func() -> void:
			var changed: bool = career.set_plot_seed(selected,crop) if for_plot else career.set_farm_seeds(crop)
			if changed:
				career.save_game()
				_close_workshop()
				_refresh("Plot %d set to %s." % [selected+1,Career.CROP_NAMES[crop]] if for_plot else "Farm seeds set to %s." % Career.CROP_NAMES[crop])
		)
		card.add_child(choose)
		if first_choice == null and not choose.disabled:
			first_choice = choose
	if first_choice != null:
		first_choice.grab_focus()

## Show the actual level thresholds and the next available action.
func _go_to_career_step(step: Dictionary) -> void:
	match str(step.id):
		"level":
			if career.can_level_up():
				_level_up()
			else:
				_go_to_farm_goal("market" if career.crates > 0 else "field")
		"workshop":
			var index: int = career._building_at("workshop")
			if index >= 0:
				_open_project_detail(int(career.buildings[index].slot))
			else:
				_go_to_farm_goal("workshop")
		"product":
			if career.has_building("workshop"):
				_open_blend_workshop()
			else:
				_go_to_farm_goal("workshop")
		_:
			_go_to_farm_goal(str(step.action))

## Show both requirements for the next level before the optional career rewards.
func _add_next_level_card(rank: int) -> void:
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel",_style(Color("#dce7c7"),12))
	overlay_body.add_child(card)
	var stack := VBoxContainer.new()
	stack.add_theme_constant_override("separation",6)
	card.add_child(stack)
	var heading_label := _catalog_label("Next · Level %d" % (rank+1))
	heading_label.add_theme_font_size_override("font_size",22)
	stack.add_child(heading_label)
	var start: int = Career.LEVEL_SALES[rank-1]
	var target: int = Career.LEVEL_SALES[rank]
	stack.add_child(_catalog_label("Crops and products sold · %d / %d" % [mini(career.sales,target),target]))
	var progress := ProgressBar.new()
	progress.min_value = start
	progress.max_value = target
	progress.value = clampi(career.sales,start,target)
	progress.show_percentage = false
	progress.custom_minimum_size.y = 14
	progress.add_theme_stylebox_override("background",_style(Color("#c2d0aa"),6))
	progress.add_theme_stylebox_override("fill",_style(Color("#4b985b"),6))
	stack.add_child(progress)
	var building_rewards := 0
	for kind in Career.BUILD_KINDS:
		if int(Career.BUILDINGS[kind].level) != rank+1:
			continue
		building_rewards += 1
		var spec: Dictionary = Career.BUILDINGS[kind]
		var reward_row := HBoxContainer.new()
		stack.add_child(reward_row)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/build-%s.png" % kind) as Texture2D
		picture.custom_minimum_size = Vector2(64,56)
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		picture.mouse_filter = Control.MOUSE_FILTER_IGNORE
		reward_row.add_child(picture)
		var description := VBoxContainer.new()
		description.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		reward_row.add_child(description)
		var name_label := _catalog_label("%s · %d coins" % [str(spec.name),int(spec.cost)])
		name_label.add_theme_font_size_override("font_size",17)
		description.add_child(name_label)
		var effect := _catalog_label(str(spec.effect))
		effect.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		description.add_child(effect)
	if Career.LEVEL_PROJECTS.has(rank+1):
		var project: Dictionary = Career.LEVEL_PROJECTS[rank+1]
		var done := career.level_project_done(str(project.id))
		stack.add_child(_catalog_label(("Complete · " if done else "Required · ") + str(project.title)))
		if not done:
			var destination := _level_project_goal(str(project.id))
			var go := _button(str(destination.button))
			go.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
			go.tooltip_text = str(destination.detail)
			go.pressed.connect(func() -> void:
				_close_workshop()
				_go_to_farm_goal(str(destination.action))
			)
			stack.add_child(go)
	if career.sales < target:
		var sell := _button("Sell stored crops" if career.crates > 0 else "Find farm work")
		if Career.LEVEL_PROJECTS.has(rank+1) and career.level_project_done(str(Career.LEVEL_PROJECTS[rank+1].id)):
			sell.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		sell.pressed.connect(func() -> void:
			_close_workshop()
			_go_to_farm_goal("market" if career.crates > 0 else "field")
		)
		stack.add_child(sell)
	var unlocks := _level_unlocks(rank+1)
	if building_rewards == 0 and not unlocks.is_empty():
		var preview := ", ".join(unlocks.slice(0,mini(2,unlocks.size())))
		if unlocks.size() > 2:
			preview += " +%d more" % (unlocks.size()-2)
		stack.add_child(_catalog_label("Unlocks · " + preview))
	elif building_rewards > 0:
		var extras := {2:"Beans and crop delivery orders",3:"Rice and yard expansion",4:"Second builder and yard expansion"}
		if extras.has(rank+1):
			stack.add_child(_catalog_label("Also unlocks · " + str(extras[rank+1])))
		var new_plots := 0
		for level_required in Career.PLOT_LEVELS:
			if int(level_required) == rank+1:
				new_plots += 1
		if new_plots > 0:
			stack.add_child(_catalog_label("New land available · %d %s" % [new_plots,"plot" if new_plots == 1 else "plots"]))

func _open_goals() -> void:
	if not _open_panel("Farm goals"):
		return
	overlay.anchor_top = 0.23 if portrait else 0.25
	overlay.anchor_bottom = 0.76 if portrait else 0.75
	var rank: int = career.level()
	var last: int = Career.LEVEL_SALES.size()
	var title := Label.new()
	title.text = "Farm level %d / %d" % [rank,last]
	title.add_theme_font_size_override("font_size",24)
	title.add_theme_color_override("font_color",Color("#203829"))
	overlay_body.add_child(title)
	if rank < last:
		_add_next_level_card(rank)
	if career.can_level_up():
		var next_rank := rank+1
		var advance := _button("Advance to level %d" % next_rank)
		advance.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		advance.pressed.connect(func() -> void:
			_close_workshop()
			_level_up()
		)
		overlay_body.add_child(advance)
	var step: Dictionary = career.career_milestone()
	if not step.is_empty():
		var ready: bool = career.career_milestone_ready()
		overlay_body.add_child(_catalog_label("Career step %d / %d · %s" % [career.career_claimed+1,Career.CAREER_STEPS.size(),step.title]))
		overlay_body.add_child(_catalog_label(str(step.detail)))
		var actions := {"level":"Level up","workshop":"Build workshop","custom":"Design building","product":"Make product","rover":"Open rover studio"}
		var action_text := str(actions.get(str(step.id),"Continue"))
		if str(step.id) == "level" and not career.can_level_up():
			action_text = "Sell crops" if career.crates > 0 else "Find farm work"
		if str(step.id) == "workshop" and career._building_at("workshop") >= 0:
			action_text = "View construction"
		var next := _button("Claim +%d coins" % int(step.reward) if ready else action_text)
		next.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		next.pressed.connect(func() -> void:
			_close_workshop()
			if ready:
				var note: String = career.claim_career_milestone()
				career.save_game()
				_refresh(note)
				_open_goals()
			else:
				_go_to_career_step(step)
		)
		overlay_body.add_child(next)
	else:
		var goal := _next_farm_goal()
		overlay_body.add_child(_catalog_label(str(goal.detail)))
		var next := _button(str(goal.button))
		next.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		next.pressed.connect(func() -> void:
			_close_workshop()
			_go_to_farm_goal(str(goal.action))
		)
		overlay_body.add_child(next)
	var daily := _button("Daily jobs · %d ready" % career.claimable_daily_count() if career.claimable_daily_count() > 0 else "Daily jobs")
	daily.pressed.connect(func() -> void:
		overlay.anchor_top = 0.12
		overlay.anchor_bottom = 0.90
		_clear(overlay_body)
		_fill_daily_goals()
	)
	overlay_body.add_child(daily)
	var more := _button("More progress")
	more.pressed.connect(func() -> void:
		overlay.anchor_top = 0.12
		overlay.anchor_bottom = 0.90
		_clear(overlay_body)
		_fill_progress_options()
	)
	overlay_body.add_child(more)

func _fill_progress_options() -> void:
	var path := _button("Level rewards")
	path.pressed.connect(func() -> void:
		_clear(overlay_body)
		_fill_level_path()
	)
	overlay_body.add_child(path)
	if career.lesson_step < LESSON_TITLES.size():
		var guide := _button("Resume farm guide")
		guide.pressed.connect(func() -> void:
			career.lesson_hidden = false
			career.save_game()
			_close_workshop()
			_open_lesson()
		)
		overlay_body.add_child(guide)
	var back := _button("Back to goals")
	back.pressed.connect(func() -> void: _fill_goals_return())
	overlay_body.add_child(back)

## One suggested action at a time, based on the player's actual farm.
## The next unlocked building gives the farm a visible expansion path.
func _next_expansion_kind() -> String:
	for kind in Career.BUILD_KINDS:
		if career.level() >= int(Career.BUILDINGS[kind].level) and not career.has_building(kind) and not _building_in_progress(kind):
			return str(kind)
	return ""

## Resolve missing buildings before offering a project that uses them.
func _required_building_goal(kind: String) -> Dictionary:
	if career.has_building(kind):
		return {}
	var spec: Dictionary = Career.BUILDINGS[kind]
	var index: int = career._building_at(kind)
	if index >= 0:
		return {"action":"project:%d" % int(career.buildings[index].slot),"button":"View " + str(spec.name),"detail":"Your %s is under construction." % str(spec.name)}
	if career.level() < int(spec.level):
		return {"action":"build","button":"View buildings","detail":"%s unlocks at level %d." % [str(spec.name),int(spec.level)]}
	if _first_free_build_slot() < 0:
		return {"action":"build","button":"Manage yard","detail":"Make room for a %s." % str(spec.name)}
	if career.coins < int(spec.cost):
		return {"action":"market" if career.crates > 0 else "field","button":"Sell crops" if career.crates > 0 else "Find farm work","detail":"Earn %d more coins for a %s." % [int(spec.cost)-career.coins,str(spec.name)]}
	return {"action":"place:%s" % kind,"button":"Place " + str(spec.name),"detail":"Build a %s to continue this project." % str(spec.name)}

## Resolve a level project to one reachable action using the current farm state.
func _level_project_goal(id: String) -> Dictionary:
	if id == "custom":
		if _first_free_build_slot() < 0:
			return {"action":"yard_expand" if career.yard_expansions < Career.YARD_EXPANSION_COSTS.size() else "build","button":"Make room in yard","detail":"Open a building spot for a design with a fitting."}
		var best := ""
		var price := 2147483647
		for kind in Career.BUILD_KINDS:
			if career.level() < int(Career.BUILDINGS[kind].level):
				continue
			for fitting in Career.BUILD_MODULES[kind]:
				var cost: int = career.building_quote(kind,[fitting])
				if cost < price:
					best = str(kind)
					price = cost
		if career.coins < price:
			return {"action":"market" if career.crates > 0 else "field","button":"Earn building coins","detail":"Earn %d more coins for a building and fitting." % (price-career.coins)}
		return {"action":"place:" + best,"button":"Place custom building","detail":"Choose a fitting in the placement preview, then build."}
	if id == "upgrade":
		var best_slot := -1
		var price := 2147483647
		for building in career.buildings:
			var level_value := int(building.get("level",0))
			if level_value < 1 or level_value >= 3 or int(building.get("days_left",0)) > 0 or career.level() < level_value+2:
				continue
			var cost := career.upgrade_cost(str(building.kind),int(building.slot))
			if cost < price:
				best_slot = int(building.slot)
				price = cost
		if best_slot < 0:
			for building in career.buildings:
				if int(building.get("days_left",0)) > 0:
					return {"action":"project:%d" % int(building.slot),"button":"View construction","detail":"Finish construction before upgrading."}
			return _required_building_goal("workshop")
		if career.coins < price:
			return {"action":"market" if career.crates > 0 else "field","button":"Earn upgrade coins","detail":"Earn %d more coins for an upgrade." % (price-career.coins)}
		return {"action":"upgrade:%d" % best_slot,"button":"Upgrade building","detail":"Preview the building upgrade for %d coins." % price}
	if id == "yard_expansion":
		var cost := int(Career.YARD_EXPANSION_COSTS[career.yard_expansions])
		if career.coins < cost:
			return {"action":"market" if career.crates > 0 else "field","button":"Earn yard coins","detail":"Earn %d more coins to expand the yard." % (cost-career.coins)}
		return {"action":"yard_expand","button":"Expand yard","detail":"Open two more building spots in your yard."}
	if id == "transfer":
		for kind in ["workshop","silo"]:
			var prerequisite := _required_building_goal(kind)
			if not prerequisite.is_empty():
				return prerequisite
		return {"action":"route","button":"Link workshop and silo","detail":"Place a workshop and silo within transfer range."}
	if id == "layout":
		if _completed_yard_slots().size() < 2:
			for kind in Career.BUILD_KINDS:
				if career.level() >= int(Career.BUILDINGS[kind].level) and not career.has_building(kind):
					return _required_building_goal(kind)
			return {"action":"construction","button":"View construction","detail":"Finish two buildings before saving a yard layout."}
		return {"action":"layout","button":"Design yard layout","detail":"Select two completed buildings and save their arrangement."}
	if id in ["workshop","product"] and not career.has_building("workshop"):
		if career._building_at("workshop") >= 0:
			return {"action":"project","button":"View workshop","detail":"Your workshop is under construction."}
		if _first_free_build_slot() < 0:
			return {"action":"build","button":"Manage yard","detail":"Make room for a produce workshop."}
		if career.coins < int(Career.BUILDINGS.workshop.cost):
			return {"action":"market" if career.crates > 0 else "field","button":"Sell crops" if career.crates > 0 else "Return to field","detail":"Earn coins for your workshop."}
		return {"action":"workshop","button":"Place workshop","detail":"Build a workshop to make your own products."}
	if id == "product":
		var workshop_goal := _required_building_goal("workshop")
		if not workshop_goal.is_empty():
			return workshop_goal
		if career.ready_blend_batches() > 0 or not career.blend_lots.is_empty() or not career.blend_jobs.is_empty():
			return {"action":"batches","button":"View production","detail":"Collect and sell a finished product."}
		if career.suggest_blend_mix("standard","fresh",false).is_empty() and career.suggest_blend_mix("standard","dried",false).is_empty():
			return {"action":"seeds","button":"Choose seeds","detail":"Harvest at least two crates for processing."}
		return {"action":"blend","button":"Make a product","detail":"Create and sell a batch in the workshop."}
	if id == "rover":
		if career.coins < career.starter_rover_cost(0):
			return {"action":"market" if career.crates > 0 else "field","button":"Sell crops" if career.crates > 0 else "Return to field","detail":"Earn coins for a starter rover."}
		return {"action":"rover","button":"Design a rover","detail":"Assemble, drive and deploy your rover in Studio."}
	return {"action":"workshop","button":"Place workshop","detail":"Build your workshop."}

func _next_farm_goal() -> Dictionary:
	if career.can_level_up():
		return {"action":"level","button":"Level up","detail":"Your sales qualify for the next farm level."}
	if career.level() < Career.LEVEL_SALES.size() and career.sales >= int(Career.LEVEL_SALES[career.level()]):
		var requirement: Dictionary = career.next_level_project()
		if not requirement.is_empty():
			return _level_project_goal(str(requirement.id))
	if career.level() < 2:
		return {"action":"market" if career.crates > 0 else "field","button":"Sell crops" if career.crates > 0 else "Return to field","detail":"Grow and sell crops to unlock building at level 2."}
	if not career.has_building("workshop"):
		var index: int = career._building_at("workshop")
		if index >= 0:
			return {"action":"project","button":"View workshop","detail":"Your workshop is under construction."}
		if _first_free_build_slot() < 0:
			return {"action":"build","button":"Manage yard","detail":"Make room for a produce workshop in the yard."}
		if career.coins < int(Career.BUILDINGS.workshop.cost):
			return {"action":"market" if career.crates > 0 else "field","button":"Sell crops" if career.crates > 0 else "Return to field","detail":"Earn coins for your first workshop."}
		return {"action":"workshop","button":"Place workshop","detail":"Place a workshop to make your own crop products."}
	if career.ready_blend_batches() > 0 or not career.blend_lots.is_empty():
		return {"action":"batches","button":"Collect or sell products","detail":"Collect finished batches and sell products for coins."}
	if not career.first_blend_started:
		if career.suggest_blend_mix("standard","fresh",false).is_empty() and career.suggest_blend_mix("standard","dried",false).is_empty():
			return {"action":"seeds","button":"Choose seeds","detail":"Harvest two crates to blend different crops or mill one crop."}
		return {"action":"blend","button":"Make a product","detail":"Mix your harvest into a product in the workshop."}
	if career.crates > 0:
		return {"action":"market","button":"Open market","detail":"Sell stored crops to progress toward the next level."}
	var expansion := _next_expansion_kind()
	if not expansion.is_empty():
		var spec: Dictionary = Career.BUILDINGS[expansion]
		if career.coins < int(spec.cost):
			return {"action":"field","button":"Find farm work","detail":"Earn %d more coins for a %s." % [int(spec.cost)-career.coins,str(spec.name)]}
		if _first_free_build_slot() < 0:
			return {"action":"build","button":"Manage yard","detail":"Make room for a %s in the yard." % str(spec.name)}
		return {"action":"construct","button":"Build %s" % str(spec.name),"detail":str(spec.effect)}
	var land := _next_locked()
	if land >= 0 and career.sales > 0 and career.level() >= int(Career.PLOT_LEVELS[land]) and career.coins >= int(Career.PLOT_COSTS[land]):
		return {"action":"land","button":"Expand land","detail":"Preview plot %d for %d coins." % [land+1,int(Career.PLOT_COSTS[land])]}
	if career.level() < Career.LEVEL_SALES.size():
		return {"action":"field","button":"Return to field","detail":"Grow more crops toward the next level."}
	return {"action":"build","button":"Open build choices","detail":"Expand your farm and refine your buildings."}

## Open the placement preview directly; players can change fittings with Design
## before confirming the cost and location.
func _preview_new_building(kind: String) -> void:
	if not Career.BUILDINGS.has(kind):
		_open_build_hub()
		return
	var slot := _first_free_build_slot()
	if slot < 0:
		if career.yard_expansions < Career.YARD_EXPANSION_COSTS.size():
			_open_yard_expansion()
		else:
			_open_build_hub()
		return
	var point: Vector2 = career.available_yard_position(career.yard_center(slot),0)
	if not career.yard_position_valid(point,0):
		_open_build_hub()
		return
	_start_placement(kind,false,-1,slot,_starter_build_plan(kind),point,false,false)

func _completed_yard_slots() -> Array[int]:
	var slots: Array[int] = []
	for building in career.buildings:
		if int(building.get("level",0)) > 0 and int(building.get("days_left",0)) == 0:
			slots.append(int(building.slot))
	return slots

## Guide the player to a real placement or move preview for the transfer route.
func _guide_transfer_route() -> void:
	for kind in ["workshop","silo"]:
		if career.has_building(kind):
			continue
		var index: int = career._building_at(kind)
		if index >= 0:
			_open_project_detail(int(career.buildings[index].slot))
		elif _first_free_build_slot() < 0:
			_open_build_hub()
		elif career.coins < int(Career.BUILDINGS[kind].cost):
			if career.crates > 0:
				_open_market()
			else:
				_focus_next_task()
				_refresh("Earn coins to build the %s." % str(Career.BUILDINGS[kind].name))
		else:
			_preview_new_building(kind)
		return
	for kind in ["silo","workshop"]:
		var index: int = career._building_at(kind)
		if index < 0:
			continue
		var slot := int(career.buildings[index].slot)
		for rotation in [int(career.buildings[index].rotation),(int(career.buildings[index].rotation)+1)%4]:
			var point: Variant = career.linked_yard_position(kind,rotation,slot,career.building_position(slot))
			if point is Vector2:
				_start_placement(kind,true,slot)
				build_rotation = rotation
				build_position = point
				_focus_build_position()
				_draw_placement()
				return
	_refresh("No linked spot fits. Move another building or expand the yard.")
	_open_build_hub()

func _go_to_farm_goal(action_id: String) -> void:
	if action_id.begins_with("upgrade:"):
		var slot := action_id.trim_prefix("upgrade:").to_int()
		_select_building(slot,true)
		_upgrade_selected_building()
		return
	if action_id.begins_with("place:"):
		_preview_new_building(action_id.trim_prefix("place:"))
		return
	if action_id.begins_with("project:"):
		_open_project_detail(action_id.trim_prefix("project:").to_int())
		return
	match action_id:
		"yard_expand": _open_yard_expansion()
		"construction": _open_build_projects()
		"route": _guide_transfer_route()
		"layout":
			var slots := _completed_yard_slots()
			if slots.size() < 2:
				_guide_transfer_route()
			else:
				_open_yard_layouts(slots[0])
		"level": _level_up()
		"market": _open_market()
		"build": _open_build_hub()
		"construct":
			var kind := _next_expansion_kind()
			if kind.is_empty():
				_open_build_hub()
			else:
				_preview_new_building(kind)
		"land":
			var slot := _next_locked()
			if slot >= 0:
				_select_plot(slot)
				_refresh()
		"workshop":
			_preview_new_building("workshop")
		"blend": _open_blend_workshop()
		"batches":
			_open_blend_workshop()
			if blend_panel_open:
				blend_batches_open = true
				_fill_blend_workshop()
		"seeds": _open_seed_picker()
		"rover": _open_workshop(false)
		"project":
			var index: int = career._building_at("workshop")
			if index >= 0:
				_open_project_detail(int(career.buildings[index].slot))
		_:
			_focus_next_task()
			_refresh()

func _fill_daily_goals() -> void:
	overlay_body.add_child(_catalog_label("Daily jobs · Day %d" % career.day))
	overlay_body.add_child(_catalog_label("Optional jobs refresh when you advance the day."))
	for goal in career.daily_goals():
		var id: String = str(goal.id)
		var done := int(goal.progress) >= int(goal.target)
		var claimed := bool(career.daily_claimed.get(id,false))
		overlay_body.add_child(_catalog_label("%s · %d/%d · +%d coins" % [goal.title,mini(int(goal.progress),int(goal.target)),goal.target,goal.reward]))
		var action := _button("Claim reward" if done and not claimed else ("Claimed" if claimed else "Go to job"))
		action.disabled = claimed
		action.pressed.connect(func() -> void:
			if done:
				var note: String = career.claim_daily_goal(id)
				career.save_game()
				_close_workshop()
				_refresh(note)
				_open_goals()
				_clear(overlay_body)
				_fill_daily_goals()
			else:
				_go_daily_goal(id)
		)
		overlay_body.add_child(action)
	var back := _button("Back to goals")
	back.pressed.connect(func() -> void: _fill_goals_return())
	overlay_body.add_child(back)

func _go_daily_goal(id: String) -> void:
	_close_workshop()
	match id:
		"sell":
			if career.crates > 0:
				_open_market()
			else:
				_focus_next_task()
		"build":
			_open_build_hub()
		"harvest", "plant":
			var plot: int = career.plots.find("ripe" if id == "harvest" else "empty")
			if plot >= 0:
				_select_plot(plot)
			else:
				_focus_next_task()
	_refresh()

func _unbuilt_unlocked_kind() -> String:
	for kind in Career.BUILD_KINDS:
		if career.level() >= int(Career.BUILDINGS[kind].level) and not career.has_building(kind):
			return kind
	return ""

func _level_unlocks(rank: int) -> Array[String]:
	var result: Array[String] = []
	match rank:
		2: result.append("Produce workshop, beans and crop delivery orders")
		3: result.append("Irrigation station, rice and yard expansion")
		4: result.append("Harvest shed, the second builder and yard expansion")
		5: result.append("Grain silo and seed nursery")
		6: result.append("Third builder")
		7: result.append("Industrial farmland")
	for slot in range(Career.PLOT_COUNT):
		if Career.PLOT_LEVELS[slot] == rank:
			result.append("Plot %d · %d coins" % [slot+1,Career.PLOT_COSTS[slot]])
	return result

func _fill_level_path(full_path: bool = false) -> void:
	if not full_path:
		var rank := career.level()
		if rank < Career.LEVEL_SALES.size():
			var target := int(Career.LEVEL_SALES[rank])
			overlay_body.add_child(_catalog_label("Level %d → %d" % [rank,rank+1]))
			var progress := ProgressBar.new()
			progress.min_value = int(Career.LEVEL_SALES[rank-1])
			progress.max_value = target
			progress.value = clampi(career.sales,int(progress.min_value),target)
			progress.show_percentage = false
			progress.custom_minimum_size.y = 16
			progress.add_theme_stylebox_override("background",_style(Color("#c2d0aa"),6))
			progress.add_theme_stylebox_override("fill",_style(Color("#4b985b"),6))
			overlay_body.add_child(progress)
			overlay_body.add_child(_catalog_label("%d / %d crates sold" % [mini(career.sales,target),target]))
			var project := career.next_level_project()
			if not project.is_empty():
				overlay_body.add_child(_catalog_label("Farm task · " + str(project.title)))
				var destination := _level_project_goal(str(project.id))
				var go := _button(str(destination.button))
				go.pressed.connect(func() -> void:
					_close_workshop()
					_go_to_farm_goal(str(destination.action))
				)
				overlay_body.add_child(go)
			if career.can_level_up() or career.sales < target:
				var next := _button("Level up" if career.can_level_up() else ("Open market" if career.crates > 0 else "Find farm work"))
				next.pressed.connect(func() -> void:
					_close_workshop()
					_go_to_farm_goal("level" if career.can_level_up() else ("market" if career.crates > 0 else "field"))
				)
				overlay_body.add_child(next)
			for unlock in _level_unlocks(rank+1):
				overlay_body.add_child(_catalog_label("Next unlock · " + unlock))
		else:
			overlay_body.add_child(_catalog_label("All farm levels reached."))
		var all := _button("All levels")
		all.pressed.connect(func() -> void:
			_clear(overlay_body)
			_fill_level_path(true)
		)
		overlay_body.add_child(all)
	else:
		overlay_body.add_child(_catalog_label("Level milestones · crates sold"))
	for index in range(Career.LEVEL_SALES.size()):
		if not full_path:
			break
		var mark := " · Current" if index+1 == career.level() else (" · Reached" if index+1 < career.level() else "")
		overlay_body.add_child(_catalog_label("Level %d · %d crates%s" % [index+1,Career.LEVEL_SALES[index],mark]))
		if Career.LEVEL_PROJECTS.has(index+1):
			overlay_body.add_child(_catalog_label("  Project: " + str(Career.LEVEL_PROJECTS[index+1].title)))
		for unlock in _level_unlocks(index+1):
			overlay_body.add_child(_catalog_label("  " + unlock))
	var back := _button("Back to goals")
	back.pressed.connect(func() -> void:
		_clear(overlay_body)
		if full_path:
			_fill_level_path()
		else:
			_fill_goals_return()
	)
	back.text = "Back to next level" if full_path else "Back to goals"
	overlay_body.add_child(back)

func _fill_goals_return() -> void:
	_close_workshop()
	_open_goals()

## Jump straight to the next task when the player has selected another part
## of the farm. Keep the guide explanation one tap away on the selected task.
func _follow_guide() -> void:
	var step: int = career.lesson_step
	if step >= LESSON_TITLES.size():
		return
	_show_lesson_action()

## Take the player to the relevant control without spending coins or working land.
func _show_lesson_action() -> void:
	var step: int = career.lesson_step
	_close_workshop()
	if step == 6:
		var workshop: int = career._building_at("workshop")
		if workshop >= 0 and int(career.buildings[workshop].get("days_left",0)) > 0:
			_open_project_detail(int(career.buildings[workshop].slot))
		elif career.has_building("workshop"):
			career.lesson_event("workshop")
			career.save_game()
			_refresh()
		elif career.level() < 2:
			_open_goals()
		elif career.coins < int(Career.BUILDINGS.workshop.cost):
			if career.crates > 0:
				_open_market()
			else:
				_focus_next_task()
				_refresh("Sell crops to fund your workshop.")
		else:
			_preview_new_building("workshop")
		return
	if step in [7,8]:
		if not career.has_building("workshop"):
			_preview_new_building("workshop")
		elif step == 8 and (not career.blend_jobs.is_empty() or not career.blend_lots.is_empty()):
			_open_workshop_batches()
		elif step == 7 and career.suggest_blend_mix("standard","fresh",false).is_empty() and career.suggest_blend_mix("standard","dried",false).is_empty():
			_focus_next_task()
			_refresh("Harvest two unreserved crates to make your first product.")
		else:
			_open_blend_workshop()
		return
	if step == 4 and career.crates > 0:
		_open_market()
		return
	if step == 5:
		var next := _next_locked()
		if next >= 0:
			_select_plot(next)
			_draw_plots()
			_update_hud()
			return
	if step == 4:
		_focus_next_task()
		_draw_plots()
		_update_hud()
		return
	var target_state: String = ["empty","planted","watered","ripe"][step] if step < 4 else ""
	var target: int = selected if career.plots[selected] == target_state else career.plots.find(target_state)
	if target < 0 and step == 2 and career.next_weather() == Career.RAIN:
		target = career.plots.find("planted")
	if target >= 0:
		_select_plot(target)
	else:
		_focus_next_task()
	_draw_plots()
	_update_hud()

func _guide_progress(step: int) -> Vector2i:
	var skip_expansion := career.level() >= 2 and (career.lesson_mask & (1 << 4)) != 0
	return Vector2i(step+1-int(skip_expansion and step > 5),LESSON_TITLES.size()-int(skip_expansion))

func _open_lesson() -> void:
	if career.lesson_step >= LESSON_TITLES.size() or not _open_panel("Farm guide"):
		return
	var step: int = career.lesson_step
	var title := Label.new()
	var progress := _guide_progress(step)
	title.text = "Step %d of %d · %s" % [progress.x,progress.y,LESSON_TITLES[step]]
	title.add_theme_font_size_override("font_size",22)
	title.add_theme_color_override("font_color",Color("#203829"))
	title.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	overlay_body.add_child(title)
	var help := Label.new()
	help.text = LESSON_HELP[step]
	help.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	help.add_theme_color_override("font_color",Color("#536444"))
	overlay_body.add_child(help)
	var next_labels := {6:"Build workshop",7:"Make product",8:"Sell product"}
	var next := _button(str(next_labels.get(step,"Open Market" if step == 4 and career.crates > 0 else "Show next action")))
	next.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	next.pressed.connect(_show_lesson_action)
	overlay_body.add_child(next)
	var goals := _button("Farm levels and unlocks")
	goals.pressed.connect(func() -> void:
		_close_workshop()
		_open_goals()
	)
	overlay_body.add_child(goals)
	var hide_guide := _button("Hide guide")
	hide_guide.pressed.connect(func() -> void:
		career.lesson_hidden = true
		career.save_game()
		_close_workshop()
		_update_hud()
	)
	overlay_body.add_child(hide_guide)

func _open_office() -> void:
	if not _open_panel("Farm office"):
		return
	_fill_office()

## Choose the economy before the first crop is planted. Rates are game values.
func _open_region_picker() -> void:
	if not _open_panel("Choose your farm region"):
		return
	region_picker_open = true
	region_preview = career.region
	overlay.anchor_top = 0.12
	overlay.anchor_bottom = 0.72 if portrait else 0.88
	panel_close_button.visible = true
	_fill_region_picker()

## Compare regional rates before committing the choice.
func _fill_region_picker() -> void:
	_clear(overlay_body)
	overlay_body.add_child(_catalog_label("Choose a region to compare its prices and farm costs."))
	var choices := VBoxContainer.new()
	choices.add_theme_constant_override("separation",5)
	overlay_body.add_child(choices)
	for i in range(Career.REGIONS.size()):
		var region_name := str(Career.REGIONS[i])
		var choice := _button(("> " if region_preview == region_name else "") + region_name)
		choice.alignment = HORIZONTAL_ALIGNMENT_LEFT
		choice.custom_minimum_size.y = 58 if portrait else 48
		choice.add_theme_font_size_override("font_size",23 if portrait else 20)
		choice.add_theme_stylebox_override("normal",_style(Color("#edc45e") if region_preview == region_name else Color("#e1e8cc"),12))
		choice.pressed.connect(func() -> void:
			region_preview = region_name
			_fill_region_picker()
		)
		choices.add_child(choice)
		if region_preview == region_name:
			choice.grab_focus()
	var rates: Dictionary = career.rules.regions[Career.REGIONS.find(region_preview)]
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel",_style(Color("#dce7c7"),12))
	overlay_body.add_child(card)
	var details := VBoxContainer.new()
	card.add_child(details)
	var rate_title := _catalog_label("%s · %d coins per crate" % [region_preview,int(rates.crate)])
	rate_title.add_theme_font_size_override("font_size",21)
	details.add_child(rate_title)
	var rate_detail := _catalog_label("%d%% sales tax · %d coins daily + %d monthly per 0.25 ha" % [int(rates.tax),int(rates.daily),int(rates.monthly)])
	rate_detail.add_theme_font_size_override("font_size",18)
	details.add_child(rate_detail)
	overlay_body.add_child(_catalog_label("Game rates. Monthly fees apply every 30 days. Region locks after you start farm work."))
	var confirm := _button("Farm in %s" % region_preview)
	confirm.custom_minimum_size.y = 58 if portrait else 48
	confirm.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	confirm.pressed.connect(func() -> void:
		if career.choose_region(region_preview):
			career.save_game()
			_close_workshop()
			_refresh("Farm region set to %s." % career.region)
	)
	overlay_body.add_child(confirm)

func _fill_office() -> void:
	_clear(overlay_body)
	var rates: Dictionary = career.region_rates()
	var details := Label.new()
	details.text = "Area: %.2f ha  •  Crates: %d  •  Unpaid: %d coins
%s: %d base coins per crate, %d%% sales tax
Daily: %d coins per land unit. Monthly: %d per unit." % [career.area_hectares(),career.crates,career.debt,career.region,rates.crate,rates.tax,rates.daily,rates.monthly]
	details.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	details.add_theme_color_override("font_color",Color("#203829"))
	overlay_body.add_child(details)
	_add_expense_summary(overlay_body)
	if not career.production_order.is_empty():
		var order := Label.new()
		order.text = "Workshop: %d × %s · %s" % [int(career.production_order.get("quantity",1)),career.production_order.name,"Ready to collect" if career.production_seconds_left() == 0 else "%ds remaining" % career.production_seconds_left()]
		order.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		order.add_theme_color_override("font_color",Color("#365c38"))
		overlay_body.add_child(order)
	var disclaimer := Label.new()
	if career.field_service_linked():
		overlay_body.add_child(_catalog_label("Shared water and harvest service · saves up to 1 coin per day. Today's expenses: %d coins." % career.upkeep_today()))
	disclaimer.text = "Game rates are illustrative. Region is fixed after starting work."
	disclaimer.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	disclaimer.add_theme_color_override("font_color",Color("#536444"))
	overlay_body.add_child(disclaimer)
	var live := CheckButton.new()
	live.text = "Live farm days"
	live.button_pressed = career.live_days
	live.add_theme_color_override("font_color",Color("#203829"))
	live.toggled.connect(func(enabled: bool) -> void:
		career.set_live_days(enabled)
		career.save_game()
		_refresh()
		_fill_office()
	)
	overlay_body.add_child(live)
	overlay_body.add_child(_catalog_label("Growing crops advance the day after 60 seconds on the farm. Menus pause the clock. You can still advance manually." if career.live_days else "Advance days manually to grow crops and pay expenses."))
	_add_replant_control(overlay_body)
	var region_choice := _button("Choose region")
	region_choice.disabled = not career.can_choose_region()
	region_choice.pressed.connect(func() -> void:
		_close_workshop()
		_open_region_picker()
	)
	overlay_body.add_child(region_choice)
	var build := _button("Open building catalog")
	build.pressed.connect(func() -> void:
		_close_workshop()
		_open_build_catalog()
	)
	overlay_body.add_child(build)
	if career.lesson_step < LESSON_TITLES.size():
		var guide := _button("Resume farm guide" if career.lesson_hidden else "Open farm guide")
		guide.pressed.connect(func() -> void:
			career.lesson_hidden = false
			career.save_game()
			_close_workshop()
			_open_lesson()
		)
		overlay_body.add_child(guide)
	var next_day := _button("Review next day")
	next_day.pressed.connect(func() -> void:
		_close_workshop()
		_open_forecast()
	)
	overlay_body.add_child(next_day)

func _workshop_note(note: String) -> void:
	if is_instance_valid(workshop_feedback):
		workshop_feedback.text = note

func _add_paint_picker(parent: Container) -> void:
	var caption := _catalog_label("")
	parent.add_child(caption)
	var row := HFlowContainer.new()
	parent.add_child(row)
	_fill_paint_choices(row,caption)

func _fill_paint_choices(row: Container, caption: Label) -> void:
	_clear(row)
	var selected_paint: String = career.design_paint(career.active_design_id)
	caption.text = "Frame paint · %s" % selected_paint.capitalize()
	for key in Career.PAINTS:
		var swatch := _button(str(key).capitalize())
		swatch.add_theme_font_size_override("font_size",15)
		var style := StyleBoxFlat.new()
		style.bg_color = Color(RoverParts.PAINT_COLORS[key]).lerp(Color.WHITE,0.55)
		style.set_corner_radius_all(8)
		style.content_margin_left = 10
		style.content_margin_right = 10
		style.content_margin_top = 7
		style.content_margin_bottom = 7
		if key == selected_paint:
			style.border_color = Color("#765b23")
			style.set_border_width_all(3)
		for state in ["normal","hover","pressed"]:
			swatch.add_theme_stylebox_override(state,style)
		swatch.pressed.connect(func() -> void:
			career.set_design_paint(str(key))
			career.save_game()
			if quick_builder:
				_fill_workshop()
			else:
				_fill_paint_choices(row,caption)
				_refresh_model_preview()
				var selected := _find_page_button(row,str(key).capitalize())
				if selected != null:
					selected.grab_focus()
		)
		row.add_child(swatch)

func _build_design_library() -> void:
	_clear(design_library)
	var row := HBoxContainer.new()
	design_library.add_child(row)
	var picker := OptionButton.new()
	picker.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	picker.add_theme_stylebox_override("normal",_style(Color("#e1e8cc"),10))
	picker.add_theme_color_override("font_color",Color("#203829"))
	picker.add_theme_color_override("font_hover_color",Color("#203829"))
	picker.add_theme_color_override("font_pressed_color",Color("#203829"))
	var chosen := 0
	for design in career.designs:
		var suffix := " · On farm" if int(design.id) in career.fleet_ids else ""
		picker.add_item(str(design.name)+suffix,int(design.id))
		if int(design.id) == career.active_design_id:
			chosen = picker.item_count - 1
	picker.select(chosen)
	picker.item_selected.connect(func(index: int) -> void:
		career.select_design(picker.get_item_id(index))
		part_category = career.suggested_category()
		part_choice = 0
		guided_index = 0
		program_editing = false
		career.save_game()
		_draw_rover_preview()
		_build_design_library()
		_fill_workshop()
	)
	row.add_child(picker)
	var create := _button("New")
	create.disabled = career.designs.size() >= Career.MAX_DESIGNS
	create.pressed.connect(func() -> void:
		if career.new_design():
			part_category = "frame"
			part_choice = 0
			guided_index = 0
			program_editing = false
			career.save_game()
			_draw_rover_preview()
			_build_design_library()
			_fill_workshop()
	)
	row.add_child(create)
	var manage := _button("Edit")
	manage.tooltip_text = "Rename or delete this design"
	row.add_child(manage)
	var details := VBoxContainer.new()
	details.hide()
	design_library.add_child(details)
	manage.pressed.connect(func() -> void:
		details.visible = not details.visible
		manage.text = "Done" if details.visible else "Edit"
	)
	var edit_row := HBoxContainer.new()
	details.add_child(edit_row)
	var name_edit := LineEdit.new()
	name_edit.placeholder_text = "Design name"
	name_edit.max_length = 32
	name_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	name_edit.add_theme_stylebox_override("normal",_style(Color("#fff9e8"),10))
	name_edit.add_theme_color_override("font_color",Color("#203829"))
	for design in career.designs:
		if int(design.id) == career.active_design_id:
			name_edit.text = str(design.name)
	var save_name := _button("Save name")
	var commit_name := func() -> void:
		career.rename_design(name_edit.text)
		career.save_game()
		name_edit.release_focus()
		_build_design_library()
	save_name.pressed.connect(commit_name)
	name_edit.text_submitted.connect(func(_value: String) -> void: commit_name.call())
	edit_row.add_child(name_edit)
	edit_row.add_child(save_name)
	_add_paint_picker(details)
	var remove_row := HBoxContainer.new()
	details.add_child(remove_row)
	var remove := _button("Delete design")
	remove.pressed.connect(func() -> void:
		remove.hide()
		var confirm := _button("Refund parts & delete?")
		var cancel := _button("Cancel")
		remove_row.add_child(confirm)
		remove_row.add_child(cancel)
		confirm.pressed.connect(func() -> void:
			career.delete_design()
			career.save_game()
			_draw_rover_preview()
			_build_design_library()
			_fill_workshop()
		)
		cancel.pressed.connect(func() -> void:
			confirm.queue_free()
			cancel.queue_free()
			remove.show()
		)
	)
	remove_row.add_child(remove)

func _build_model_preview(parent: Container) -> void:
	preview_pointer_down = false
	preview_dragged = false
	preview_move_candidate = -1
	preview_part_dragging = false
	var picture := TextureRect.new()
	preview_picture = picture
	picture.custom_minimum_size = Vector2(0,200)
	picture.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	parent.add_child(picture)
	picture.mouse_filter = Control.MOUSE_FILTER_PASS
	picture.gui_input.connect(func(event: InputEvent) -> void: _preview_input(event,picture))
	preview_view = SubViewport.new()
	preview_view.size = Vector2i(400,225)
	preview_view.own_world_3d = true
	preview_view.render_target_update_mode = SubViewport.UPDATE_DISABLED
	picture.add_child(preview_view)
	picture.texture = preview_view.get_texture()
	var world := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("#dce5c5")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#e5ebdc")
	env.ambient_light_energy = 0.65
	world.environment = env
	preview_view.add_child(world)
	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-48,-35,0)
	light.light_energy = 0.8
	preview_view.add_child(light)
	var view_camera := Camera3D.new()
	preview_camera = view_camera
	view_camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	view_camera.size = 0.85
	view_camera.position = Vector3(2,1.6,2.2)
	preview_view.add_child(view_camera)
	view_camera.look_at(Vector3.ZERO)
	view_camera.current = true
	preview_pivot = Node3D.new()
	preview_view.add_child(preview_pivot)
	preview_caption = _catalog_label("Drag sideways to rotate · Tap a marked spot to select")
	parent.add_child(preview_caption)
	var controls := HBoxContainer.new()
	preview_controls = controls
	parent.add_child(controls)
	for step in [-1,1]:
		var rotate := _button("Rotate left" if step < 0 else "Rotate right")
		rotate.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		rotate.pressed.connect(func() -> void:
			preview_angle += float(step) * PI / 4.0
			if is_instance_valid(preview_pivot):
				preview_pivot.rotation.y = preview_angle
				preview_view.render_target_update_mode = SubViewport.UPDATE_ONCE
		)
		controls.add_child(rotate)

func _snap_position(slot: Vector2i) -> Vector3:
	var height := 0.13
	if part_category in ["sensor","tool"]:
		height = 0.32
	return Vector3((slot.x-2)*0.28,height,(slot.y-1)*0.28)

## Finished machines can be edited directly from their 3D preview.
func _can_pick_finished_rover_part() -> bool:
	if not quick_builder or not guided or quick_hub or quick_rover_picker or quick_customizing or quick_sale or quick_extra_tools or quick_duplicate_mode or quick_contracts or program_editing or not career.ready_rover():
		return false
	for part in career.assembly:
		if part.category == "tool":
			return true
	return false

func _preview_input(event: InputEvent, picture: TextureRect) -> void:
	# Godot also emits mouse events for touch by default. Drag to turn the
	# model; a short tap uses the selected socket action.
	if event is InputEventMouseMotion and preview_pointer_down:
		var motion := event as InputEventMouseMotion
		var distance := motion.position - preview_pointer_start
		if not preview_dragged and not preview_scrolling and preview_move_candidate >= 0 and distance.length() > 9.0:
			var slots: Array[Vector2i] = career.move_slots(preview_move_candidate)
			if not slots.is_empty():
				quick_move_index = preview_move_candidate
				quick_move_target = true
				part_category = str(career.assembly[quick_move_index].category)
				part_choice = int(career.assembly[quick_move_index].choice)
				guided_slots = slots
				guided_index = 0
				preview_part_dragging = true
				preview_dragged = true
				_refresh_model_preview()
			preview_move_candidate = -1
		if preview_part_dragging:
			var socket := _rover_socket_at(_preview_local_point(picture,motion.position))
			if socket >= 0 and socket != guided_index:
				guided_index = socket
				_refresh_model_preview()
			picture.accept_event()
			return
		if not preview_dragged and not preview_scrolling and distance.length() > 7.0:
			preview_scrolling = absf(distance.y) > absf(distance.x)
			preview_dragged = not preview_scrolling
		if preview_dragged and is_instance_valid(preview_pivot):
			preview_angle += (motion.position.x - preview_pointer_last.x) * 0.018
			preview_pivot.rotation.y = preview_angle
			preview_view.render_target_update_mode = SubViewport.UPDATE_ONCE
			picture.accept_event()
		preview_pointer_last = motion.position
		return
	var click := event as InputEventMouseButton
	if click == null or click.button_index != MOUSE_BUTTON_LEFT:
		return
	if click.pressed:
		preview_pointer_down = true
		preview_dragged = false
		preview_scrolling = false
		preview_pointer_start = click.position
		preview_pointer_last = click.position
		preview_part_dragging = false
		preview_move_candidate = -1
		if quick_customizing and quick_move_mode and not quick_move_target:
			var point := _preview_local_point(picture,click.position)
			if point != Vector2.INF:
				preview_move_candidate = _preview_part_at(point)
		return
	var was_tap := preview_pointer_down and not preview_dragged and not preview_scrolling
	preview_pointer_down = false
	preview_move_candidate = -1
	if preview_part_dragging:
		preview_part_dragging = false
		_fill_workshop()
		return
	if not was_tap or not guided or program_editing:
		return
	if not is_instance_valid(preview_camera) or not is_instance_valid(preview_view):
		return
	var scale_factor := minf(picture.size.x / float(preview_view.size.x),picture.size.y / float(preview_view.size.y))
	if scale_factor <= 0:
		return
	var drawn_size := Vector2(preview_view.size) * scale_factor
	var point := (click.position - (picture.size-drawn_size)*0.5) / scale_factor
	if not Rect2(Vector2.ZERO,Vector2(preview_view.size)).has_point(point):
		return
	if _can_pick_finished_rover_part():
		var fitted := _preview_part_at(point)
		if fitted >= 0:
			quick_remove_index = fitted
			quick_customizing = true
			quick_swap_mode = true
			quick_options = false
			swap_preview_index = -1
			swap_preview_choice = -1
			_fill_workshop()
		return
	if quick_customizing and quick_move_mode and not quick_move_target:
		var closest := _preview_part_at(point)
		if closest >= 0:
			quick_move_index = closest
			quick_notice = ""
			_fill_workshop()
		return
	if quick_customizing and (quick_remove_mode or quick_swap_mode):
		var closest := -1
		var distance := 25.0
		for i in range(career.assembly.size()):
			var screen := preview_camera.unproject_position(preview_pivot.to_global(_part_marker_position(career.assembly[i])))
			var d := point.distance_to(screen)
			if d < distance:
				distance = d
				closest = i
		if closest >= 0:
			quick_remove_index = closest
			quick_notice = ""
			_fill_workshop()
		return
	var nearest := _rover_socket_at(point)
	if nearest >= 0:
		guided_index = nearest
		# Selecting a socket updates the price and preview. The footer confirms
		# the purchase, so exploring positions never spends coins.
		_fill_workshop()
	elif quick_customizing and not quick_move_mode:
		# A fitted part opens its own replacement options directly from the model.
		var fitted := _preview_part_at(point)
		if fitted >= 0:
			quick_remove_index = fitted
			quick_swap_mode = true
			quick_notice = ""
			_fill_workshop()

func _preview_local_point(picture: TextureRect, local: Vector2) -> Vector2:
	if not is_instance_valid(preview_view):
		return Vector2.INF
	var factor := minf(picture.size.x / float(preview_view.size.x),picture.size.y / float(preview_view.size.y))
	if factor <= 0:
		return Vector2.INF
	var drawn := Vector2(preview_view.size)*factor
	var point := (local-(picture.size-drawn)*0.5)/factor
	return point if Rect2(Vector2.ZERO,Vector2(preview_view.size)).has_point(point) else Vector2.INF

func _rover_socket_at(point: Vector2, radius: float = 25.0) -> int:
	if not is_instance_valid(preview_camera) or not is_instance_valid(preview_pivot):
		return -1
	var nearest := -1
	var distance := radius
	for i in range(guided_slots.size()):
		if not _show_guided_slot(i):
			continue
		var world := preview_pivot.to_global(_snap_position(guided_slots[i]))
		var d := point.distance_to(preview_camera.unproject_position(world))
		if d < distance:
			distance = d
			nearest = i
	return nearest

func _rover_preview_point(screen: Vector2) -> Vector2:
	if not is_instance_valid(preview_picture) or not is_instance_valid(preview_view) or not preview_picture.is_visible_in_tree():
		return Vector2.INF
	var local := preview_picture.get_global_transform_with_canvas().affine_inverse() * screen
	var factor := minf(preview_picture.size.x/float(preview_view.size.x),preview_picture.size.y/float(preview_view.size.y))
	if factor <= 0:
		return Vector2.INF
	var drawn := Vector2(preview_view.size)*factor
	var point := (local-(preview_picture.size-drawn)*0.5)/factor
	return point if Rect2(Vector2.ZERO,Vector2(preview_view.size)).has_point(point) else Vector2.INF
func _preview_part_at(point: Vector2) -> int:
	var closest := -1
	var distance := 25.0
	for i in range(career.assembly.size()):
		var screen := preview_camera.unproject_position(preview_pivot.to_global(_part_marker_position(career.assembly[i])))
		var d := point.distance_to(screen)
		if d < distance:
			distance = d
			closest = i
	return closest

func _part_marker_position(part: Dictionary) -> Vector3:
	var height := 0.12
	if part.category == "drive":
		height = -0.10
	elif part.category in ["sensor","tool"]:
		height = 0.30
	return Vector3((int(part.x)-2)*0.28,height,(int(part.z)-1)*0.28)

func _draw_snap_markers() -> void:
	if not guided or program_editing or quick_hub or quick_sale or (quick_rover_picker and rover_compare_open):
		return
	if quick_customizing and quick_move_mode and not quick_move_target:
		if not career.assembly.is_empty():
			var mark := _part_marker_position(career.assembly[clampi(quick_move_index,0,career.assembly.size()-1)])
			Models.cylinder(preview_pivot,0.075,0.035,mark,Models.material(Color("#f3bd42"),0.7))
		return
	if quick_customizing and (quick_remove_mode or quick_swap_mode):
		if not career.assembly.is_empty():
			var mark := _part_marker_position(career.assembly[clampi(quick_remove_index,0,career.assembly.size()-1)])
			Models.cylinder(preview_pivot,0.075,0.035,mark,Models.material(Color("#f3bd42"),0.7))
		return
	var green := Models.material(Color("#4b985b"),0.8)
	var gold := Models.material(Color("#f3bd42"),0.7)
	if not guided_slots.is_empty():
		if proposed_part_material == null:
			proposed_part_material = StandardMaterial3D.new()
			proposed_part_material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			proposed_part_material.albedo_color = Color(1.0,0.76,0.28,0.62)
			proposed_part_material.roughness = 0.65
		var slot := guided_slots[guided_index]
		var ghosts: Array = [slot]
		if part_category == "drive" and not (quick_move_mode and quick_move_target):
			var pair: Dictionary = career.wheel_pair_quote(part_choice,slot)
			if not pair.is_empty():
				ghosts = pair.slots
		for position in ghosts:
			var at: Vector2i = position
			var origin := Vector3((at.x-2)*0.28,0,(at.y-1)*0.28)
			if part_category == "drive":
				for frame in career.assembly:
					if frame.category == "frame" and int(frame.x) == at.x and absi(int(frame.z)-at.y) == 1:
						var side := signi(int(frame.z)-at.y)
						var axle := RoverParts.instance(preview_pivot,"axle",0,origin+Vector3(0,-0.11,side*0.14))
						axle.material_override = proposed_part_material
						break
			var model := MeshInstance3D.new()
			model.mesh = RoverParts.part_mesh(part_category,part_choice)
			model.material_override = proposed_part_material
			model.position = origin
			if part_category == "drive":
				model.position.y -= 0.15
				model.rotation.x = PI/2
			preview_pivot.add_child(model)
	for i in range(guided_slots.size()):
		if not _show_guided_slot(i):
			continue
		var slot: Vector2i = guided_slots[i]
		var base_height := -0.105
		if part_category in ["sensor","tool"]:
			base_height = 0.07
		elif part_category == "drive":
			base_height = -0.285
		var at := Vector3((slot.x-2)*0.28,base_height,(slot.y-1)*0.28)
		Models.cylinder(preview_pivot,0.085 if i == guided_index else 0.045,0.012,at,gold if i == guided_index else green)

func _show_guided_slot(index: int) -> bool:
	return not quick_builder or quick_customizing or socket_tap_place or rover_drag_active or guided_position_options or index == guided_index

func _refresh_model_preview() -> void:
	if not is_instance_valid(preview_pivot) or not is_instance_valid(preview_view):
		return
	_clear(preview_pivot)
	var preview_parts: Array = career.starter_blueprint(quick_tool_choice,int(quick_part_choices.frame),int(quick_part_choices.drive),int(quick_part_choices.sensor),quick_kit_extra_tools) if quick_hub and career.assembly.is_empty() else career.assembly
	var preview_paint: String = career.design_paint(career.active_design_id)
	if quick_swap_mode and swap_preview_index == quick_remove_index and swap_preview_index >= 0 and swap_preview_index < preview_parts.size():
		var category := str(preview_parts[swap_preview_index].category)
		if swap_preview_choice >= 0 and swap_preview_choice < Career.PARTS[category].size():
			preview_parts = preview_parts.duplicate(true)
			preview_parts[swap_preview_index].choice = swap_preview_choice
	if blueprint_panel and not blueprint_candidate.is_empty():
		preview_parts = blueprint_candidate.parts
		preview_paint = str(blueprint_candidate.paint)
	if quick_sale:
		var record: Dictionary = {}
		if sale_preview_index >= 0 and sale_preview_index < career.product_receipts.size():
			record = career.product_receipts[sale_preview_index]
		elif not career.production_order.is_empty():
			record = career.production_order
		var design: Dictionary = record.get("design",{})
		if not design.is_empty():
			preview_parts = design.get("assembly",[])
			preview_paint = str(design.get("paint","slate"))
	if quick_rover_picker and rover_compare_open and rover_compare_show_candidate:
		for design in career.designs:
			if int(design.id) == rover_compare_id:
				preview_parts = design.assembly
				preview_paint = career.design_paint(rover_compare_id)
				break
	var balance_parts := preview_parts
	if quick_customizing and quick_move_mode and quick_move_target and guided_index >= 0 and guided_index < guided_slots.size() and quick_move_index >= 0 and quick_move_index < preview_parts.size():
		balance_parts = _guided_projected_parts(guided_index)
		preview_parts = preview_parts.duplicate(true)
		preview_parts.remove_at(quick_move_index)
	RoverParts.assembly(preview_pivot,preview_parts,preview_paint)
	if show_rover_balance and not program_editing and not quick_sale and not (quick_rover_picker and rover_compare_open) and not balance_parts.is_empty():
		_draw_rover_balance(balance_parts)
	_draw_snap_markers()
	var extent := 0.32
	for part in preview_parts:
		var x := (int(part.x)-2)*0.28
		var z := (int(part.z)-1)*0.28
		extent = maxf(extent,Vector2(x,z).length()+0.22)
	for i in range(guided_slots.size()) if guided and not program_editing else []:
		if not _show_guided_slot(i):
			continue
		var slot: Vector2i = guided_slots[i]
		var at := _snap_position(slot)
		extent = maxf(extent,Vector2(at.x,at.z).length()+0.12)
	if is_instance_valid(preview_camera):
		# Leave room around socket markers while rotating the assembly.
		var fit_scale := 1.65
		if guided and not guided_slots.is_empty() and not program_editing:
			fit_scale = 2.35 if socket_tap_place or guided_position_options else 1.65
		preview_camera.size = maxf(1.15 if show_rover_balance and not program_editing else 0.72,extent*fit_scale)
	preview_pivot.rotation.y = preview_angle
	preview_view.render_target_update_mode = SubViewport.UPDATE_ONCE

## Green/red ground outline: wheel support. Gold pin: projected center of mass.
func _draw_rover_balance(parts: Array) -> void:
	var support: Dictionary = career._rover_support(parts)
	var hull: PackedVector2Array = support.hull
	var material: Material = balance_good if bool(support.stable) else balance_bad
	balance_good.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	balance_bad.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	balance_center.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	for i in range(hull.size()-1):
		var a := hull[i]
		var b := hull[i+1]
		var delta := b-a
		var mid := (a+b)*0.5
		var edge := Models.box(preview_pivot,Vector3(delta.length(),0.012,0.026),Vector3(mid.x,-0.28,mid.y),material)
		edge.rotation.y = -atan2(delta.y,delta.x)
	var center: Vector2 = support.center
	Models.cylinder(preview_pivot,0.012,0.70,Vector3(center.x,0.08,center.y),balance_center)
	Models.cylinder(preview_pivot,0.045,0.045,Vector3(center.x,0.45,center.y),balance_center)

func _balance_summary(profile: Dictionary) -> String:
	var margin := float(profile.support.margin)
	if not bool(profile.stable):
		return "Unstable · move heavy parts toward the wheels or add wheels near them."
	return "Balance · %s (%.0f mm margin)" % ["Narrow" if margin < 0.035 else "Good",margin*1000.0]

func _add_balance_toggle(parent: Container) -> void:
	var toggle := _button("Hide balance view" if show_rover_balance else "Show balance view")
	toggle.pressed.connect(func() -> void:
		show_rover_balance = not show_rover_balance
		_fill_workshop()
	)
	parent.add_child(toggle)

## Offer a preview of a legal move when the wheel support is narrow.
func _add_balance_fix(parent: Container, profile: Dictionary) -> void:
	if float(profile.support.margin) >= 0.035 or profile.support.hull.is_empty():
		return
	var suggestion := career.balance_move_suggestion()
	if suggestion.is_empty():
		return
	var index := int(suggestion.index)
	var slot: Vector2i = suggestion.slot
	var part: Dictionary = career.assembly[index]
	var part_name := str(Career.PARTS[part.category][int(part.choice)].name)
	var fix := _button("Preview moving %s" % part_name)
	fix.tooltip_text = "Balance margin %.0f → %.0f mm · confirm in the move editor" % [float(profile.support.margin)*1000.0,float(suggestion.margin)*1000.0]
	fix.pressed.connect(func() -> void:
		quick_customizing = true
		quick_swap_mode = false
		quick_remove_mode = false
		quick_duplicate_mode = false
		quick_move_mode = true
		quick_move_target = true
		quick_move_index = index
		guided_index = maxi(0,career.move_slots(index).find(slot))
		quick_notice = "Balance preview · %.0f mm support margin." % (float(suggestion.margin)*1000.0)
		_fill_workshop()
	)
	parent.add_child(fix)

func _update_guide_status() -> void:
	if not is_instance_valid(guide_status):
		return
	_clear(guide_status)
	guide_status.visible = guided and not program_editing
	if not guided or program_editing:
		return
	var frames := 0
	var sensors := 0
	var tools := 0
	var sides: Array = []
	for part in career.assembly:
		match part.category:
			"frame": frames += 1
			"drive":
				if not int(part.z) in sides:
					sides.append(int(part.z))
			"sensor": sensors += 1
			"tool": tools += 1
	var steps := [
		["Frame",frames > 0],
		["Wheels on both sides",sides.size() >= 2],
		["Sensor",sensors > 0],
		["Farm tool (optional)",tools > 0]
	]
	for i in range(steps.size()):
		var label := Label.new()
		label.text = ("%s  %s" % ["✓" if steps[i][1] else str(i+1) + ".",steps[i][0]])
		label.add_theme_color_override("font_color",Color("#365c38") if steps[i][1] else Color("#536444"))
		guide_status.add_child(label)

## Rebuilding a page must preserve controller focus when a choice changes.
func _fill_workshop() -> void:
	var focused := get_viewport().gui_get_focus_owner() as Button
	var restore := is_instance_valid(focused) and (workshop_controls.is_ancestor_of(focused) or studio_intro.is_ancestor_of(focused))
	var previous_text := focused.text if restore else ""
	_render_workshop()
	if restore:
		var target := _find_page_button(studio_intro,previous_text)
		if target == null:
			target = _find_page_button(workshop_controls,previous_text)
		if target == null:
			target = _find_page_button(workshop_controls,"")
		if target != null:
			target.grab_focus()

func _find_page_button(parent: Node, text: String) -> Button:
	if not is_instance_valid(parent):
		return null
	for child in parent.get_children():
		if child is Button and child.is_visible_in_tree() and not child.disabled and (text.is_empty() or child.text == text):
			return child
		var nested := _find_page_button(child,text)
		if nested != null:
			return nested
	return null

## Record a complete assembly operation, including paired wheels and its coin change.
func _edit_rover(action: Callable) -> String:
	var before: Array = career.assembly.duplicate(true)
	var balance: int = career.coins
	var id: int = career.active_design_id
	var note: String = action.call()
	if id == career.active_design_id and before != career.assembly:
		rover_undo.append({"id":id,"before":before,"after":career.assembly.duplicate(true),"delta":career.coins-balance})
		if rover_undo.size() > ROVER_HISTORY_LIMIT:
			rover_undo.pop_front()
		rover_redo.clear()
	return note

func _restore_rover_edit(redo: bool) -> void:
	var source: Array = rover_redo if redo else rover_undo
	var destination: Array = rover_undo if redo else rover_redo
	if source.is_empty():
		return
	var entry: Dictionary = source.back()
	var expected: Array = entry.before if redo else entry.after
	var restored: Array = entry.after if redo else entry.before
	var change: int = int(entry.delta) if redo else -int(entry.delta)
	if int(entry.id) != career.active_design_id or career.assembly != expected:
		rover_undo.clear()
		rover_redo.clear()
		_fill_workshop()
		return
	if career.coins + change < 0:
		_workshop_note("Need %d more coins to restore this edit." % -(career.coins+change))
		return
	career.assembly.clear()
	career.assembly.append_array(restored.duplicate(true))
	career.coins += change
	career._sync_design()
	destination.append(source.pop_back())
	career.save_game()
	_draw_rover_preview()
	_fill_workshop()
	_workshop_note("Edit redone." if redo else "Edit undone.")

func _undo_rover_edit() -> void:
	_restore_rover_edit(false)

func _redo_rover_edit() -> void:
	_restore_rover_edit(true)

func _render_workshop() -> void:
	_clear(workshop_controls)
	if is_instance_valid(guided_attach_button):
		guided_attach_button.hide()
	if is_instance_valid(rover_history_row):
		var editing := not (studio_landing or program_editing or quick_sale or quick_contracts or quick_rover_picker)
		if not rover_undo.is_empty() and (int(rover_undo.back().id) != career.active_design_id or rover_undo.back().after != career.assembly):
			rover_undo.clear()
			rover_redo.clear()
		if not rover_redo.is_empty() and (int(rover_redo.back().id) != career.active_design_id or rover_redo.back().before != career.assembly):
			rover_redo.clear()
		rover_history_row.visible = editing and (not rover_undo.is_empty() or not rover_redo.is_empty())
		rover_undo_button.disabled = rover_undo.is_empty()
		rover_redo_button.disabled = rover_redo.is_empty() or (not rover_redo.is_empty() and career.coins + int(rover_redo.back().delta) < 0)
	var landing := quick_builder and studio_landing and not program_editing
	var guided_build := quick_builder and not landing and not quick_hub and not program_editing and not quick_contracts and not quick_sale and not quick_rover_picker and not quick_customizing and not quick_extra_tools
	if is_instance_valid(workshop_preview_column):
		workshop_preview_column.visible = not landing
		workshop_columns.columns = 1 if portrait or landing else 2
	var picking_product := quick_builder and quick_hub and not landing and not program_editing and not quick_contracts and not quick_sale and not quick_rover_picker
	if is_instance_valid(kit_build_button):
		kit_build_button.visible = picking_product and career.assembly.is_empty()
		if kit_build_button.visible:
			var cost := career.starter_rover_cost(quick_tool_choice,int(quick_part_choices.frame),int(quick_part_choices.drive),int(quick_part_choices.sensor),quick_kit_extra_tools)
			var parts: Array = career.starter_blueprint(quick_tool_choice,int(quick_part_choices.frame),int(quick_part_choices.drive),int(quick_part_choices.sensor),quick_kit_extra_tools)
			var profile: Dictionary = career.rover_profile(parts,career.controller)
			if career.coins < cost:
				kit_build_button.text = "Market · need %d coins" % (cost-career.coins) if career.crates > 0 else "Return to farm · need %d coins" % (cost-career.coins)
				kit_build_button.disabled = false
			else:
				kit_build_button.text = "Use kit & test · %d" % cost if career.valid_program() else "Use kit · %d" % cost
				kit_build_button.disabled = bool(profile.overloaded) or not bool(profile.stable)
	if is_instance_valid(hand_build_button):
		hand_build_button.visible = picking_product and career.assembly.is_empty()
		hand_build_button.text = "Place parts myself"
		hand_build_button.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		if is_instance_valid(kit_build_button):
			kit_build_button.add_theme_stylebox_override("normal",_style(Color("#e5e9d6"),12))
	if is_instance_valid(buyer_action_button):
		buyer_action_button.visible = quick_builder and quick_contracts and not program_editing
		if buyer_action_button.visible:
			var gap: String = career.contract_fit(quick_contract_id)
			var quote: Dictionary = career.contract_quote(quick_contract_id)
			if not gap.is_empty():
				var matches: Array = career.buyer_designs(quick_contract_id)
				buyer_action_button.text = ("Use matching design" if matches.size() == 1 else "Choose matching design") if not matches.is_empty() else ("Build for this job" if career.assembly.is_empty() or career.designs.size() < Career.MAX_DESIGNS else "Edit current design")
				buyer_action_button.disabled = false
			elif not career.production_order.is_empty():
				buyer_action_button.text = "Production in progress"
				buyer_action_button.disabled = true
			elif not quote.is_empty():
				buyer_action_button.text = "Make for buyer · %d coins" % int(quote.cost)
				buyer_action_button.disabled = career.coins < int(quote.cost)
			else:
				buyer_action_button.text = "Test design" if career.ready_rover() and career.valid_program() else "Finish design and behavior"
				buyer_action_button.disabled = not career.ready_rover() or not career.valid_program()
	if is_instance_valid(preview_picture) and is_instance_valid(preview_caption) and is_instance_valid(workshop_preview_column):
		# On phones keep the model within reach while the part choices scroll.
		# Restore it to the studio column for the other studio screens.
		if preview_picture.get_parent() != workshop_preview_column and not (quick_builder and portrait and guided_build):
			preview_picture.reparent(workshop_preview_column)
			preview_caption.reparent(workshop_preview_column)
	if quick_builder and is_instance_valid(preview_picture) and is_instance_valid(studio_intro):
		var column := preview_picture.get_parent()
		if column == workshop_preview_column:
			if picking_product:
				column.move_child(preview_picture,0)
				column.move_child(preview_caption,1)
				column.move_child(studio_intro,2)
			else:
				column.move_child(studio_intro,0)
				column.move_child(preview_picture,1)
				column.move_child(preview_caption,2)
		if portrait and guided_build and column == workshop_preview_column:
			var layout := overlay.get_child(0) as VBoxContainer
			preview_picture.reparent(layout)
			preview_caption.reparent(layout)
			layout.move_child(preview_picture,1)
			layout.move_child(preview_caption,2)
	if is_instance_valid(studio_intro):
		_clear(studio_intro)
		studio_intro.visible = picking_product or guided_build
	if is_instance_valid(preview_picture):
		preview_picture.visible = not landing and not (quick_sale and career.assembly.is_empty() and career.production_order.is_empty() and sale_preview_index < 0)
		preview_picture.custom_minimum_size.y = 120 if program_editing else (140 if quick_sale else (175 if portrait and guided_build else (180 if portrait and picking_product else 200)))
	if is_instance_valid(preview_caption):
		preview_caption.visible = is_instance_valid(preview_picture) and preview_picture.visible
		preview_caption.text = "Drag sideways to rotate" if quick_hub or program_editing else "Drag to rotate · Tap a spot to select"
		if guided_build:
			preview_caption.text = "Gold = preview · Drag a part to a dot" if socket_tap_place else "Gold = preview · Swipe to rotate"
		if picking_product and career.assembly.is_empty():
			preview_caption.text = "Suggested rover · Drag to rotate"
		if _can_pick_finished_rover_part():
			preview_caption.text = "Drag to rotate · Tap a fitted part to change it"
		if show_rover_balance and not program_editing:
			preview_caption.text = "Gold: mass center · Green/red: wheel support"
		if quick_rover_picker and rover_compare_open:
			var preview_id := rover_compare_id if rover_compare_show_candidate else career.active_design_id
			preview_caption.text = "Preview · %s · Drag to rotate" % career.design_name(preview_id)
		if quick_sale:
			preview_caption.text = "Drag to rotate the sale preview"
		if quick_customizing and quick_move_mode:
			preview_caption.text = "Gold = destination · Confirm to move" if quick_move_target else "Drag a part to a socket · Swipe empty space to rotate"
	if is_instance_valid(preview_controls):
		preview_controls.visible = not landing and not picking_product and not program_editing and not quick_sale and (not portrait or quick_customizing or quick_edit_options)
	_update_guide_status()
	if is_instance_valid(design_library):
		design_library.visible = not quick_builder and not program_editing
	if is_instance_valid(program_button):
		program_button.visible = not quick_builder and not program_editing
	if is_instance_valid(drive_button):
		drive_button.visible = not quick_builder and not program_editing
	if is_instance_valid(practice_button):
		practice_button.visible = not quick_builder and not program_editing
		practice_button.disabled = not career.ready_rover()
	if quick_builder and not program_editing:
		if landing:
			guide_status.hide()
			_fill_studio_landing()
			return
		if rover_from_studio:
			var back := _button("‹ Studio")
			back.pressed.connect(func() -> void:
				_close_workshop()
				_open_workshop()
			)
			workshop_controls.add_child(back)
		if quick_sale:
			_fill_product_sale()
			return
		if quick_contracts:
			_fill_buyer_contracts()
			return
		if quick_rover_picker:
			_fill_quick_rover_picker()
			return
		if quick_hub:
			_fill_machine_hub()
			return
		_fill_quick_builder()
		return
	guided_slots.clear()
	if guided:
		guided_slots = career.snap_slots(part_category,part_choice)
	guided_index = clampi(guided_index,0,maxi(0,guided_slots.size()-1))
	_refresh_model_preview()
	if is_instance_valid(program_button):
		program_button.text = "Build" if program_editing else "Program"
	if program_editing:
		_fill_program_editor()
		if is_instance_valid(drive_button):
			drive_button.disabled = not career.ready_rover() or not career.valid_program() or not career.valid_program()
		return
	var title := Label.new()
	title.text = "Build your rover · %d coins" % career.coins if guided else "Parts · %d coins" % career.coins
	title.add_theme_font_size_override("font_size",22)
	title.add_theme_color_override("font_color",Color("#203829"))
	workshop_controls.add_child(title)
	var hint := Label.new()
	hint.text = "Choose a part, tap a dot on the model, then attach it. Gold marks your selected spot." if guided else "Choose a part and tap a square. Start with a frame in the center."
	hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hint.add_theme_color_override("font_color",Color("#536444"))
	workshop_controls.add_child(hint)
	if career.assembly.is_empty():
		var starter := _button("Use starter layout · 30 coins")
		starter.disabled = career.coins < 30
		starter.pressed.connect(func() -> void:
			var note: String = _edit_rover(Callable(career,"starter_layout"))
			part_category = career.suggested_category()
			part_choice = 0
			guided_index = 0
			career.save_game()
			_draw_rover_preview()
			_fill_workshop()
			_workshop_note(note)
		)
		workshop_controls.add_child(starter)
	if guided:
		var picker := OptionButton.new()
		picker.add_theme_stylebox_override("normal",_style(Color("#e1e8cc"),10))
		picker.add_theme_color_override("font_color",Color("#203829"))
		var types := ["frame","drive","sensor","tool"]
		for type in types:
			picker.add_item("Wheels" if type == "drive" else str(type).capitalize())
		picker.select(types.find(part_category))
		picker.item_selected.connect(func(index: int) -> void:
			part_category = types[index]
			part_choice = 0
			guided_index = 0
			_fill_workshop()
		)
		workshop_controls.add_child(picker)
	else:
		var categories := HBoxContainer.new()
		workshop_controls.add_child(categories)
		for category in ["frame","drive","sensor","tool"]:
			var tab := _button("Wheels" if category == "drive" else category.capitalize())
			tab.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			if part_category == category:
				tab.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
			tab.pressed.connect(func() -> void:
				part_category = category
				part_choice = 0
				removing = false
				_fill_workshop()
			)
			categories.add_child(tab)
	var variants := HBoxContainer.new()
	workshop_controls.add_child(variants)
	for index in range(Career.PARTS[part_category].size()):
		var part: Dictionary = Career.PARTS[part_category][index]
		var button := _button("%s · %d" % [part.name,part.cost])
		button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		button.add_theme_font_size_override("font_size",15)
		if part_choice == index and not removing:
			button.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		button.pressed.connect(func() -> void:
			part_choice = index
			removing = false
			_fill_workshop()
		)
		variants.add_child(button)
	if guided:
		_fill_snap_controls()
	else:
		var grid := GridContainer.new()
		grid.columns = 5
		workshop_controls.add_child(grid)
		for z in range(3):
			for x in range(5):
				var cell := career.part_at(x,z)
				var sensor := career.part_at(x,z,true)
				var tool := career.tool_at(x,z)
				var caption := "+"
				if cell >= 0:
					var part: Dictionary = career.assembly[cell]
					caption = "Frame" if part.category == "frame" else "Wheel"
					if sensor >= 0:
						caption += " + S"
					if tool >= 0:
						caption += " + T"
				elif x == 2 and z == 1 and career.assembly.is_empty():
					caption = "Start"
				var square := _button(caption)
				square.custom_minimum_size = Vector2(0,46)
				square.size_flags_horizontal = Control.SIZE_EXPAND_FILL
				square.add_theme_font_size_override("font_size",13)
				if cell >= 0:
					square.add_theme_stylebox_override("normal",_style(Color("#c7d9a2"),8))
				square.pressed.connect(func() -> void:
					var note: String = _edit_rover(Callable(career,"remove_part").bind(x,z)) if removing else _edit_rover(Callable(career,"place").bind(part_category,part_choice,x,z))
					career.save_game()
					_draw_rover_preview()
					_fill_workshop()
					_workshop_note(note)
					message.text = note
					_update_hud(note)
				)
				grid.add_child(square)
	var readiness := Label.new()
	readiness.text = "Ready to drive" if career.ready_rover() else "Needs a frame, wheels on two sides and a sensor."
	readiness.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	readiness.add_theme_color_override("font_color",Color("#536444"))
	workshop_controls.add_child(readiness)
	workshop_feedback = Label.new()
	workshop_feedback.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	workshop_feedback.add_theme_color_override("font_color",Color("#365c38"))
	workshop_controls.add_child(workshop_feedback)
	var deployed: bool = career.active_design_id in career.fleet_ids
	var matches: bool = deployed and career.deployment_matches()
	var deploy := _button("Remove from farm" if matches else ("Update farm rover" if deployed else "Deploy to farm"))
	deploy.disabled = not matches and (not career.can_deploy() or (not deployed and career.fleet_ids.size() >= Career.MAX_FLEET))
	deploy.pressed.connect(func() -> void:
		var note: String = career.recall_design() if matches else career.deploy_design()
		career.save_game()
		_fill_workshop()
		_workshop_note(note)
	)
	workshop_controls.add_child(deploy)
	if deployed and not matches:
		_add_recall_draft_button()
	var deploy_help := Label.new()
	deploy_help.text = "Fit a tool and pass a drive test to use this rover on the farm." if not career.can_deploy() else "Verified design. Deploy it to use its tool on selected plots."
	if not deployed and career.fleet_ids.size() >= Career.MAX_FLEET:
		deploy_help.text = "All three rover spots are occupied. Remove a rover to deploy another."
	deploy_help.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	deploy_help.add_theme_color_override("font_color",Color("#536444"))
	workshop_controls.add_child(deploy_help)
	var tools := HBoxContainer.new()
	workshop_controls.add_child(tools)
	var mode := _button("Grid editor" if guided else "Guided")
	mode.pressed.connect(func() -> void:
		guided = not guided
		removing = false
		guided_index = 0
		if guided:
			part_category = career.suggested_category()
			part_choice = 0
		_fill_workshop()
	)
	tools.add_child(mode)
	var remove := _button("Undo" if guided else ("Remove" if not removing else "Removing"))
	remove.disabled = guided and rover_undo.is_empty()
	remove.pressed.connect(func() -> void:
		if guided:
			_undo_rover_edit()
			part_category = career.suggested_category()
			part_choice = 0
			guided_index = 0
			_fill_workshop()
		else:
			removing = not removing
			_fill_workshop()
	)
	tools.add_child(remove)
	var quick := _button("Quick build")
	quick.pressed.connect(func() -> void:
		quick_builder = true
		guided = true
		part_category = career.suggested_category()
		part_choice = 0
		guided_index = 0
		_fill_workshop()
	)
	tools.add_child(quick)
	if is_instance_valid(drive_button):
		drive_button.disabled = not career.ready_rover() or not career.valid_program()

## A short studio landing page keeps crop products and robots one tap away.
func _fill_studio_landing() -> void:
	var project: Dictionary = career.next_level_project()
	var suggested := "rover" if str(project.get("id","")) == "rover" else "crop"
	var title := Label.new()
	title.text = "Create on your farm"
	title.add_theme_font_size_override("font_size",22)
	title.add_theme_color_override("font_color",Color("#203829"))
	workshop_controls.add_child(title)
	var cards := GridContainer.new()
	cards.columns = 1 if portrait else 2
	cards.add_theme_constant_override("h_separation",12)
	cards.add_theme_constant_override("v_separation",10)
	workshop_controls.add_child(cards)
	var kinds := ["crop","rover"] if suggested == "crop" else ["rover","crop"]
	for kind in kinds:
		var card := PanelContainer.new()
		var card_style := _style(Color("#dce7c7") if kind == suggested else Color("#e5e9d6"),12)
		if kind == suggested:
			card_style.border_color = Color("#967534")
			card_style.set_border_width_all(2)
		card.add_theme_stylebox_override("panel",card_style)
		card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		cards.add_child(card)
		var card_stack := VBoxContainer.new()
		card.add_child(card_stack)
		var row: Container = HBoxContainer.new() if portrait else VBoxContainer.new()
		card_stack.add_child(row)
		var card_actions: Container = card_stack if portrait else row
		var picture := TextureRect.new()
		picture.texture = load("res://assets/build-workshop.png" if kind == "crop" else "res://assets/rover-water.png") as Texture2D
		picture.custom_minimum_size = Vector2(76,64) if portrait else Vector2(0,120)
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		picture.mouse_filter = Control.MOUSE_FILTER_IGNORE
		row.add_child(picture)
		var info := VBoxContainer.new()
		info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(info)
		var heading_label := Label.new()
		heading_label.text = "Crop products" if kind == "crop" else "Farm rovers"
		heading_label.add_theme_font_size_override("font_size",20)
		heading_label.add_theme_color_override("font_color",Color("#203829"))
		info.add_child(heading_label)
		if kind == suggested and not project.is_empty():
			info.add_child(_catalog_label("Next level · " + str(project.title)))
		info.add_child(_catalog_label("Mix harvest into products you can sell." if kind == "crop" else "Build a machine for watering, harvesting or sowing."))
		var action_button := _button("Make crop products" if kind == "crop" else "Design a rover")
		action_button.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		card_actions.add_child(action_button)
		action_button.clip_text = portrait
		if studio_more and kind == "crop" and career.has_building("workshop"):
			var products := _button("My crop products · %d" % career.blend_recipes.size())
			products.pressed.connect(func() -> void:
				_close_workshop()
				_open_blend_workshop(true)
				if blend_panel_open:
					blend_library_open = true
					_fill_blend_workshop()
			)
			card_actions.add_child(products)
		if kind == "crop":
			var built := career.has_building("workshop")
			var ready_products := career.ready_blend_batches() + career.blend_lots.size()
			var pending_slot := -1
			for building in career.buildings:
				if building.kind == "workshop" and int(building.level) == 0 and int(building.get("days_left",0)) > 0:
					pending_slot = int(building.slot)
			if not built:
				action_button.text = "Place workshop · %d coins" % int(Career.BUILDINGS.workshop.cost)
				if pending_slot >= 0:
					action_button.text = "View workshop construction"
				elif career.level() < int(Career.BUILDINGS.workshop.level):
					action_button.text = "See farm goals · unlocks at level %d" % int(Career.BUILDINGS.workshop.level)
				elif _first_free_build_slot() < 0:
					action_button.text = "Expand building yard"
				elif career.coins < int(Career.BUILDINGS.workshop.cost):
					action_button.text = "Preview workshop · need %d more" % (int(Career.BUILDINGS.workshop.cost)-career.coins)
				else:
					card_actions.add_child(_catalog_label("Choose a yard spot before starting construction."))
				var design_workshop := _button("Design my workshop")
				design_workshop.visible = pending_slot < 0 and career.level() >= int(Career.BUILDINGS.workshop.level)
				design_workshop.tooltip_text = "Choose fittings and finish, then save or place your design."
				design_workshop.pressed.connect(func() -> void:
					_close_workshop()
					_open_build_plan_editor(-1,-1,"workshop")
				)
				design_workshop.visible = studio_more
				card_actions.add_child(design_workshop)
			elif ready_products > 0:
				action_button.text = "Collect or sell · %d ready" % ready_products
			action_button.pressed.connect(func() -> void:
				if built:
					_close_workshop()
					_open_blend_workshop(true)
					if ready_products > 0 and blend_panel_open:
						blend_batches_open = true
						_fill_blend_workshop()
				elif pending_slot >= 0:
					_close_workshop()
					_select_building(pending_slot,true)
				elif career.level() < int(Career.BUILDINGS.workshop.level):
					_close_workshop()
					_open_goals()
				elif _first_free_build_slot() < 0:
					_close_workshop()
					_open_yard_expansion()
				else:
					var slot := _first_free_build_slot()
					if slot < 0:
						return
					var point := career.available_yard_position(career.yard_center(slot),0)
					_quick_build_catalog("workshop",slot,point)
			)
			if studio_more and built:
				if ready_products > 0:
					var sell_ready := _button("Collect or sell · %d ready" % ready_products)
					sell_ready.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
					sell_ready.pressed.connect(func() -> void:
						_close_workshop()
						_open_blend_workshop(true)
						if blend_panel_open:
							blend_batches_open = true
							_fill_blend_workshop()
					)
					card_actions.add_child(sell_ready)
			if studio_more and built and career.first_blend_started:
				var quote: Dictionary = career.blend_quote(career.blend_mix,career.blend_pack,career.blend_process)
				var repeat := _button("Repeat %s" % career.blend_name)
				repeat.disabled = quote.is_empty() or not bool(quote.get("available",false)) or career.coins < int(quote.get("fee",0)) or career.workshop_job_count() >= 3
				if not quote.is_empty():
					repeat.text += " · %d coins" % int(quote.fee)
				repeat.tooltip_text = "Queue the last product with its saved name and packaging."
				repeat.pressed.connect(func() -> void:
					var previous := career.blend_jobs.size()
					var note: String = career.make_blend(career.blend_name,career.blend_mix,career.blend_pack,career.blend_label,false,true,career.blend_process)
					career.save_game()
					_close_workshop()
					_refresh(note)
					if career.blend_jobs.size() > previous:
						_draw_buildings()
				)
				card_actions.add_child(repeat)
				if repeat.disabled:
					card_actions.add_child(_catalog_label("Harvest the ingredients, collect orders or add processing coins to repeat."))
		else:
			action_button.text = "Build a rover"
			if not career.assembly.is_empty():
				action_button.text = "Continue · %s" % career.design_name(career.active_design_id)
			action_button.pressed.connect(func() -> void:
				studio_landing = false
				rover_from_studio = true
				if career.assembly.is_empty():
					quick_hub = true
				else:
					quick_hub = false
				_fill_workshop()
			)
			# Starting a new design preserves the current one. Go straight to
			# the job picker instead of opening another product menu.
			var secondary := HFlowContainer.new()
			if not career.assembly.is_empty() and career.designs.size() < Career.MAX_DESIGNS:
				var fresh := _button("New rover")
				fresh.pressed.connect(func() -> void:
					if career.new_design():
						_choose_suggested_rover_job()
						career.save_game()
						studio_landing = false
						rover_from_studio = true
						quick_hub = true
						quick_kit_extra_tools.clear()
						quick_kit_tools = false
						_fill_workshop()
				)
				secondary.add_child(fresh)
			if career.designs.size() > 1:
				var rovers := _button("My rovers · %d" % career.designs.size())
				rovers.pressed.connect(func() -> void:
					studio_landing = false
					rover_from_studio = true
					quick_rover_picker = true
					rover_picker_scroll = 0
					_fill_workshop()
				)
				secondary.add_child(rovers)
			if secondary.get_child_count() > 0:
				card_actions.add_child(secondary)
			else:
				secondary.free()
		if portrait:
			if action_button.text.begins_with("See farm goals"):
				action_button.text = "Farm goals · Lv %d" % int(Career.BUILDINGS.workshop.level)
			elif action_button.text.begins_with("Preview workshop"):
				action_button.text = "Preview workshop"
	var more := _button("Less" if studio_more else "More studio tools")
	more.pressed.connect(func() -> void:
		studio_more = not studio_more
		_fill_workshop()
	)
	workshop_controls.add_child(more)
	if studio_more:
		var buyers := _button("Buyer jobs")
		buyers.pressed.connect(func() -> void:
			studio_landing = false
			rover_from_studio = true
			_open_buyer_contracts()
		)
		workshop_controls.add_child(buyers)

## Begin the guided build using the chosen job and part choices.
func _choose_suggested_rover_job() -> void:
	quick_tool_choice = int(career.suggested_rover_job().tool)

func _begin_rover_assembly() -> void:
	if not career.assembly.is_empty():
		return
	quick_hub = false
	quick_kit_options = false
	guided_index = 0
	_fill_workshop()

func _kit_primary_action() -> void:
	var cost := career.starter_rover_cost(quick_tool_choice,int(quick_part_choices.frame),int(quick_part_choices.drive),int(quick_part_choices.sensor),quick_kit_extra_tools)
	if career.coins < cost:
		_close_workshop()
		if career.crates > 0:
			_open_market()
		else:
			_focus_next_task(true)
			_refresh("Earn coins by harvesting and selling crops.")
		return
	_purchase_rover_kit()

## Purchase the previewed parts together, then run the drive test.
func _purchase_rover_kit(edit_layout: bool = false) -> void:
	if not career.assembly.is_empty():
		return
	var note: String = career.starter_rover(quick_tool_choice,int(quick_part_choices.frame),int(quick_part_choices.drive),int(quick_part_choices.sensor),quick_kit_extra_tools)
	if not career.assembly.is_empty():
		quick_hub = false
		quick_kit_options = false
		quick_kit_tools = false
		quick_kit_extra_tools.clear()
		career.save_game()
		if edit_layout:
			_open_selected_rover_editor(true)
			_workshop_note("Kit assembled. Select a part to move it.")
			return
		if career.valid_program():
			_close_workshop()
			_start_drive()
			return
	_fill_workshop()
	_workshop_note(note)

func _add_kit_styles(parent: Container) -> void:
	parent.add_child(_catalog_label("Build style"))
	var styles := [
		{"name":"Light","frame":0,"drive":0,"sensor":0,"detail":"Light frame and wheels"},
		{"name":"Grip","frame":1,"drive":1,"sensor":0,"detail":"Steel frame and wide wheels"},
		{"name":"Lidar","frame":1,"drive":1,"sensor":1,"detail":"Wide wheels and longer range sensing"}]
	var styles_row := HBoxContainer.new()
	parent.add_child(styles_row)
	var style_detail := "Custom parts"
	for style in styles:
		var style_cost: int = career.starter_rover_cost(quick_tool_choice,int(style.frame),int(style.drive),int(style.sensor),quick_kit_extra_tools)
		var pick := _button("%s\n%d coins" % [style.name,style_cost])
		pick.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		pick.tooltip_text = str(style.detail)
		var chosen: bool = int(quick_part_choices.frame) == int(style.frame) and int(quick_part_choices.drive) == int(style.drive) and int(quick_part_choices.sensor) == int(style.sensor)
		if chosen:
			style_detail = str(style.detail)
			pick.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		pick.pressed.connect(func() -> void:
			for category in ["frame","drive","sensor"]:
				quick_part_choices[category] = int(style[category])
			_fill_workshop()
		)
		styles_row.add_child(pick)
	parent.add_child(_catalog_label(style_detail))

## Edit the core parts directly on the kit card; the model and quote update together.
func _add_kit_quick_parts(parent: Container) -> void:
	parent.add_child(_catalog_label("Make it yours · tap a part"))
	var row := GridContainer.new()
	kit_parts_anchor = row
	row.columns = 2 if portrait else 4
	row.add_theme_constant_override("h_separation",6)
	row.add_theme_constant_override("v_separation",4)
	parent.add_child(row)
	var labels := {"frame":"Frame","drive":"Wheels","sensor":"Sensor","tool":"Tool"}
	for category in ["frame","drive","sensor","tool"]:
		var choice := quick_tool_choice if category == "tool" else int(quick_part_choices[category])
		var short_names := {"frame":["Timber","Steel"],"drive":["Small","Wide","Low drag"],"sensor":["Camera","Lidar"],"tool":["Water","Harvest","Seed"]}
		var tab := _button("%s · %s" % [labels[category],short_names[category][choice]])
		_compact_button(tab)
		tab.icon = load("res://assets/part-%s-%d.png" % [category,choice]) as Texture2D
		tab.add_theme_constant_override("icon_max_width",28)
		tab.clip_text = true
		tab.tooltip_text = "Choose %s · %s" % [labels[category],Career.PARTS[category][choice].name]
		tab.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if quick_kit_picker == category:
			tab.add_theme_stylebox_override("normal",_style(Color("#edc45e"),10))
		tab.pressed.connect(func() -> void:
			quick_kit_picker = "" if quick_kit_picker == category else str(category)
			_fill_workshop()
			_reveal_kit_parts()
		)
		row.add_child(tab)
	if quick_kit_picker in ["frame","drive","sensor"]:
		_add_kit_part_choices(parent,quick_kit_picker)
	elif quick_kit_picker == "tool":
		var tools := HBoxContainer.new()
		kit_parts_anchor = tools
		parent.add_child(tools)
		for tool in range(Career.PARTS.tool.size()):
			var option := _button(str(["Water","Harvest","Seed"][tool]))
			option.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			option.icon = load("res://assets/rover-%s.png" % ["water","harvest","seed"][tool]) as Texture2D
			option.add_theme_constant_override("icon_max_width",32)
			if quick_tool_choice == tool:
				option.add_theme_stylebox_override("normal",_style(Color("#edc45e"),10))
			option.pressed.connect(func() -> void:
				quick_tool_choice = tool
				quick_kit_extra_tools.erase(tool)
				quick_kit_picker = ""
				_fill_workshop()
				_reveal_kit_parts()
			)
			tools.add_child(option)

func _reveal_kit_parts() -> void:
	await get_tree().process_frame
	if not is_instance_valid(kit_parts_anchor) or not kit_parts_anchor.is_inside_tree():
		return
	var scroll := overlay_body.get_parent() as ScrollContainer
	if is_instance_valid(scroll):
		scroll.ensure_control_visible(kit_parts_anchor)

func _add_kit_extra_tools(parent: Container) -> void:
	var extra := _button("Hide extra tools" if quick_kit_tools else "Add tools · %d/3 selected" % (1+quick_kit_extra_tools.size()))
	extra.pressed.connect(func() -> void:
		quick_kit_tools = not quick_kit_tools
		_fill_workshop()
	)
	parent.add_child(extra)
	if quick_kit_tools:
		parent.add_child(_catalog_label("Each extra tool adds a frame and two driven wheels."))
		for tool in range(Career.PARTS.tool.size()):
			if tool == quick_tool_choice:
				continue
			var toggle := CheckButton.new()
			toggle.text = str(Career.PARTS.tool[tool].name)
			toggle.button_pressed = tool in quick_kit_extra_tools
			toggle.add_theme_color_override("font_color",Color("#203829"))
			toggle.toggled.connect(func(enabled: bool) -> void:
				if enabled and not tool in quick_kit_extra_tools:
					quick_kit_extra_tools.append(tool)
					quick_kit_extra_tools.sort()
				elif not enabled:
					quick_kit_extra_tools.erase(tool)
				_fill_workshop()
			)
			parent.add_child(toggle)

## Choose a product before spending coins. The preview shows the selected kit.
func _fill_machine_hub() -> void:
	guide_status.hide()
	guided_slots.clear()
	_refresh_model_preview()
	var title := Label.new()
	title.text = "Your products" if not career.assembly.is_empty() else "Choose a rover job"
	title.add_theme_font_size_override("font_size",22)
	title.add_theme_color_override("font_color",Color("#203829"))
	studio_intro.add_child(title)
	if not career.assembly.is_empty():
		studio_intro.add_child(_catalog_label("Continue your current design or start another."))
		var resume := _button("Continue · %s" % career.design_name(career.active_design_id))
		resume.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		resume.pressed.connect(func() -> void:
			quick_hub = false
			_fill_workshop()
		)
		workshop_controls.add_child(resume)
		if career.can_deploy():
			var sell := _button("Sell a copy")
			sell.pressed.connect(func() -> void:
				sale_preview_index = -1
				quick_sale = true
				_fill_workshop()
			)
			workshop_controls.add_child(sell)
		var fresh := _button("New product")
		fresh.disabled = career.designs.size() >= Career.MAX_DESIGNS
		fresh.pressed.connect(func() -> void:
			if career.new_design():
				_choose_suggested_rover_job()
				quick_hub = true
				quick_kit_extra_tools.clear()
				quick_kit_tools = false
				career.save_game()
				_fill_workshop()
		)
		workshop_controls.add_child(fresh)
	else:
		studio_intro.add_child(_catalog_label("Choose a job, then place the parts yourself or use the suggested kit."))
		var suggestion: Dictionary = career.suggested_rover_job()
		if int(suggestion.plots) > 0:
			var suggested_name := ["Water","Harvest","Seed"][int(suggestion.tool)] as String
			studio_intro.add_child(_catalog_label("Suggested · %s · %d plots need this work" % [suggested_name,int(suggestion.plots)]))
		var choices := GridContainer.new()
		choices.columns = 3
		choices.add_theme_constant_override("h_separation",6)
		studio_intro.add_child(choices)
		var jobs := ["Water","Harvest","Seed"]
		var images := ["water","harvest","seed"]
		for i in range(jobs.size()):
			var tile := PanelContainer.new()
			var tile_style := _style(Color("#edc45e") if quick_tool_choice == i else Color("#e5e9d6"),12)
			tile_style.content_margin_left = 5
			tile_style.content_margin_right = 5
			tile_style.content_margin_top = 5
			tile_style.content_margin_bottom = 5
			tile.add_theme_stylebox_override("panel",tile_style)
			tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			choices.add_child(tile)
			var card := VBoxContainer.new()
			card.add_theme_constant_override("separation",3)
			tile.add_child(card)
			var thumb := TextureRect.new()
			thumb.texture = load("res://assets/rover-%s.png" % images[i]) as Texture2D
			thumb.custom_minimum_size = Vector2(0,80 if portrait else 112)
			thumb.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			thumb.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			thumb.mouse_filter = Control.MOUSE_FILTER_IGNORE
			card.add_child(thumb)
			var choice := _button(jobs[i])
			choice.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			choice.add_theme_font_size_override("font_size",16)
			if quick_tool_choice == i:
				choice.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
			choice.pressed.connect(func() -> void:
				quick_tool_choice = i
				quick_kit_extra_tools.erase(i)
				_fill_workshop()
			)
			_picture_selects(thumb,choice)
			card.add_child(choice)
		var descriptions := [
			"Water nozzle · waters planted crops.",
			"Harvest claw · collects ripe crops.",
			"Seed hopper · plants affordable empty plots."]
		studio_intro.add_child(_catalog_label(descriptions[quick_tool_choice]))
		var preview_parts := career.starter_blueprint(quick_tool_choice,int(quick_part_choices.frame),int(quick_part_choices.drive),int(quick_part_choices.sensor),quick_kit_extra_tools)
		var preview_profile := career.rover_profile(preview_parts,career.controller)
		var condition := "Overloaded" if bool(preview_profile.overloaded) else ("Unstable" if not bool(preview_profile.stable) else "Ready to assemble")
		if quick_kit_options or bool(preview_profile.overloaded) or not bool(preview_profile.stable):
			studio_intro.add_child(_catalog_label("%s · Load %.0f/%.0f kg · %.1f m/s²" % [condition,preview_profile.payload,preview_profile.capacity,preview_profile.acceleration]))
		var style_name := "Custom"
		if int(quick_part_choices.frame) == 0 and int(quick_part_choices.drive) == 0 and int(quick_part_choices.sensor) == 0:
			style_name = "Light"
		elif int(quick_part_choices.frame) == 1 and int(quick_part_choices.drive) == 1:
			style_name = "Lidar" if int(quick_part_choices.sensor) == 1 else "Grip"
		if quick_kit_options:
			studio_intro.add_child(_catalog_label("Build style · " + style_name))
		var profile: Dictionary = career.rover_profile(career.starter_blueprint(quick_tool_choice,int(quick_part_choices.frame),int(quick_part_choices.drive),int(quick_part_choices.sensor),quick_kit_extra_tools),career.controller)

		var cost: int = career.starter_rover_cost(quick_tool_choice,int(quick_part_choices.frame),int(quick_part_choices.drive),int(quick_part_choices.sensor),quick_kit_extra_tools)
		if bool(profile.overloaded):
			studio_intro.add_child(_catalog_label("The frame cannot carry these parts. Choose a stronger frame or lighter wheels."))
			for fix in ["frame","drive"]:
				var choice := 1 if fix == "frame" else 0
				if int(quick_part_choices[fix]) == choice:
					continue
				var frame := choice if fix == "frame" else int(quick_part_choices.frame)
				var drive := choice if fix == "drive" else int(quick_part_choices.drive)
				var candidate := career.starter_blueprint(quick_tool_choice,frame,drive,int(quick_part_choices.sensor),quick_kit_extra_tools)
				if bool(career.rover_profile(candidate,career.controller).overloaded):
					continue
				var fix_cost := career.starter_rover_cost(quick_tool_choice,frame,drive,int(quick_part_choices.sensor),quick_kit_extra_tools)
				var fix_button := _button("Use %s · %d total" % [Career.PARTS[fix][choice].name,fix_cost])
				fix_button.pressed.connect(func() -> void:
					quick_part_choices[fix] = choice
					_fill_workshop()
				)
				studio_intro.add_child(fix_button)

		var rover_name := LineEdit.new()
		rover_name.placeholder_text = "Name your rover"
		rover_name.max_length = 32
		rover_name.text = career.design_name(career.active_design_id)
		rover_name.add_theme_stylebox_override("normal",_style(Color("#e5e9d6"),10))
		rover_name.add_theme_color_override("font_color",Color("#203829"))
		rover_name.text_changed.connect(func(value: String) -> void:
			career.rename_design(value)
		)
		rover_name.focus_exited.connect(career.save_game)
		if quick_kit_options:
			workshop_controls.add_child(rover_name)
		else:
			rover_name.free()
		if quick_kit_options:
			_add_kit_styles(workshop_controls)
		var edit_cost := career.starter_rover_cost(quick_tool_choice,int(quick_part_choices.frame),int(quick_part_choices.drive),int(quick_part_choices.sensor),quick_kit_extra_tools)
		var edit_kit := _button("Build & edit layout · %d coins" % edit_cost)
		edit_kit.disabled = career.coins < edit_cost or bool(preview_profile.overloaded) or not bool(preview_profile.stable)
		edit_kit.tooltip_text = "Assemble this kit, then move, change or add parts before testing."
		edit_kit.pressed.connect(_purchase_rover_kit.bind(true))
		edit_kit.visible = quick_kit_options
		workshop_controls.add_child(edit_kit)
		# Set the job routine before buying or testing the kit. The same
		# schedule is used by the simulator and the farm dispatch system.
		_add_work_schedule_choices(workshop_controls)
		var options := _button("Hide kit options" if quick_kit_options else "Customize kit")
		options.pressed.connect(func() -> void:
			quick_kit_options = not quick_kit_options
			_fill_workshop()
		)
		workshop_controls.add_child(options)
		if quick_kit_options:
			# Show one part family at a time to keep the model and choices visible.
			var categories := HBoxContainer.new()
			categories.add_theme_constant_override("separation",6)
			workshop_controls.add_child(categories)
			for category in ["frame","drive","sensor","finish"]:
				var labels := {"frame":"Frame","drive":"Wheels","sensor":"Sensor","finish":"Finish"}
				var tab := _button(str(labels[category]))
				_compact_button(tab)
				tab.size_flags_horizontal = Control.SIZE_EXPAND_FILL
				if category == quick_kit_category:
					tab.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
				tab.pressed.connect(func() -> void:
					quick_kit_category = str(category)
					_fill_workshop()
				)
				categories.add_child(tab)
			if quick_kit_category == "finish":
				_add_paint_picker(workshop_controls)
			else:
				_add_kit_part_choices(workshop_controls,quick_kit_category)
			workshop_controls.add_child(_catalog_label("%.0f kg · Frame load %.0f/%.0f kg" % [profile.mass,profile.payload,profile.capacity]))
			_add_kit_extra_tools(workshop_controls)
			_add_balance_toggle(workshop_controls)
		if career.coins < cost:
			workshop_controls.add_child(_catalog_label("Need %d more coins. Sell crops on the farm to earn them." % (cost-career.coins)))
	var secondary := HFlowContainer.new()
	if not rover_from_studio:
		var home := _button("Studio home")
		home.pressed.connect(func() -> void:
			studio_landing = true
			quick_hub = true
			_fill_workshop()
		)
		secondary.add_child(home)
	if career.designs.size() > 1 or not career.assembly.is_empty():
		var library := _button("My rovers")
		library.pressed.connect(func() -> void:
			quick_rover_picker = true
			_fill_workshop()
		)
		secondary.add_child(library)
	if secondary.get_child_count() > 0:
		workshop_controls.add_child(secondary)
	else:
		secondary.free()
	if not career.production_order.is_empty() or not career.product_receipts.is_empty():
		var sales := _button("Product sales")
		sales.pressed.connect(func() -> void:
			sale_preview_index = -1
			quick_sale = true
			_fill_workshop()
		)
		secondary.add_child(sales)

func _update_rover_sale_status() -> void:
	var seconds: int = career.production_seconds_left()
	rover_sale_status.text = "Ready to collect" if seconds == 0 else "Fabrication finishes in %ds" % seconds
	if is_instance_valid(rover_sale_collect):
		rover_sale_collect.disabled = seconds > 0

func _fill_product_sale() -> void:
	rover_sale_status = null
	rover_sale_collect = null
	guide_status.hide()
	guided_slots.clear()
	_refresh_model_preview()
	var title := Label.new()
	title.text = "Product sales"
	title.add_theme_font_size_override("font_size",22)
	title.add_theme_color_override("font_color",Color("#203829"))
	workshop_controls.add_child(title)
	if sale_preview_index >= 0 and sale_preview_index < career.product_receipts.size():
		var receipt: Dictionary = career.product_receipts[sale_preview_index]
		workshop_controls.add_child(_catalog_label("Sale of %d × %s · Day %d · received %d coins." % [int(receipt.get("quantity",1)),receipt.name,int(receipt.get("day",1)),int(receipt.price)]))
		var current := _button("Return to current order" if not career.production_order.is_empty() else "Return to current design")
		current.pressed.connect(func() -> void:
			sale_preview_index = -1
			_fill_workshop()
		)
		workshop_controls.add_child(current)
	elif not career.production_order.is_empty():
		var order: Dictionary = career.production_order
		workshop_controls.add_child(_catalog_label("%d × %s · sale pays %d coins." % [int(order.get("quantity",1)),order.name,int(order.price)]))
		rover_sale_status = _catalog_label("")
		workshop_controls.add_child(rover_sale_status)
		var deliver := _button("Collect sale · +%d coins" % int(order.price))
		rover_sale_collect = deliver
		_update_rover_sale_status()
		deliver.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		deliver.pressed.connect(func() -> void:
			var note: String = career.collect_production()
			career.save_game()
			_focus_next_task()
			_refresh(note)
			_fill_workshop()
			_workshop_note(note)
		)
		workshop_controls.add_child(deliver)
	else:
		var quote: Dictionary = career.production_quote()
		if quote.is_empty():
			workshop_controls.add_child(_catalog_label("Open a tested design to produce a copy."))
		else:
			workshop_controls.add_child(_catalog_label("Produce %s" % career.design_name(career.active_design_id)))
			var quantity_row := HBoxContainer.new()
			workshop_controls.add_child(quantity_row)
			var less := _button("−")
			less.disabled = sale_quantity <= 1
			less.pressed.connect(func() -> void:
				sale_quantity = maxi(1,sale_quantity-1)
				_fill_workshop()
			)
			quantity_row.add_child(less)
			var amount := Label.new()
			amount.text = "1 copy" if sale_quantity == 1 else "%d copies" % sale_quantity
			amount.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			amount.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			amount.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
			amount.add_theme_color_override("font_color",Color("#203829"))
			quantity_row.add_child(amount)
			var more := _button("+")
			more.disabled = sale_quantity >= 3
			more.pressed.connect(func() -> void:
				sale_quantity = mini(3,sale_quantity+1)
				_fill_workshop()
			)
			quantity_row.add_child(more)
			var total_cost := int(quote.cost)*sale_quantity
			var total_price := int(quote.price)*sale_quantity
			var total_tax := int(quote.tax)*sale_quantity
			workshop_controls.add_child(_catalog_label("Fabrication %d · tax %d · receive %d · margin %d coins before upkeep." % [
				total_cost,total_tax,total_price,total_price-total_cost]))
			workshop_controls.add_child(_catalog_label("Fabrication takes %ds. Collect payment here when it finishes." % (20 * sale_quantity)))
			var produce := _button("Produce %d · %d coins" % [sale_quantity,total_cost])
			produce.disabled = career.coins < total_cost
			produce.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
			produce.pressed.connect(func() -> void:
				var note: String = career.order_production("",sale_quantity)
				sale_quantity = 1
				career.save_game()
				_fill_workshop()
				_workshop_note(note)
			)
			workshop_controls.add_child(produce)
	if not career.product_receipts.is_empty():
		workshop_controls.add_child(_catalog_label("Recent sales"))
		for index in range(career.product_receipts.size()):
			var receipt: Dictionary = career.product_receipts[index]
			var detail := "%d × %s · Day %d · received %d coins" % [int(receipt.get("quantity",1)),receipt.name,int(receipt.get("day",1)),int(receipt.price)]
			if receipt.has("design"):
				detail += " · %s finish" % str(receipt.design.paint).capitalize()
			workshop_controls.add_child(_catalog_label(detail))
			if receipt.has("design"):
				var view := _button("Viewing sale" if index == sale_preview_index else "View %s" % receipt.name)
				view.disabled = index == sale_preview_index
				view.pressed.connect(func() -> void:
					sale_preview_index = index
					_fill_workshop()
				)
				workshop_controls.add_child(view)
	var back := _button("Back to products" if quick_hub else "Back to design")
	back.pressed.connect(func() -> void:
		quick_sale = false
		sale_quantity = 1
		_fill_workshop()
	)
	workshop_controls.add_child(back)

func _buyer_primary_action() -> void:
	if not quick_contracts:
		return
	var gap: String = career.contract_fit(quick_contract_id)
	if not gap.is_empty():
		var matches: Array = career.buyer_designs(quick_contract_id)
		if matches.size() == 1:
			_select_buyer_design(int(matches[0].id))
		elif not matches.is_empty():
			buyer_design_picker = true
			_fill_workshop()
		elif career.assembly.is_empty() or career.designs.size() < Career.MAX_DESIGNS:
			_build_for_buyer_job()
		else:
			_edit_buyer_design(gap)
		return
	if not career.production_order.is_empty():
		return
	if career.can_deploy():
		var note: String = career.order_production(quick_contract_id)
		career.save_game()
		_fill_workshop()
		_workshop_note(note)
	elif career.ready_rover() and career.valid_program():
		_close_workshop()
		_start_drive(true)

func _select_buyer_design(id: int) -> void:
	career.select_design(id)
	career.save_game()
	buyer_design_picker = false
	_fill_workshop()

func _build_for_buyer_job() -> void:
	if not career.assembly.is_empty() and not career.new_design():
		return
	quick_tool_choice = int(Career.BUYER_CONTRACTS[quick_contract_id].tool)
	quick_kit_extra_tools.clear()
	quick_kit_tools = false
	quick_contracts = false
	quick_hub = true
	career.save_game()
	_fill_workshop()

func _edit_buyer_design(gap: String) -> void:
	quick_contracts = false
	quick_hub = false
	quick_customizing = true
	quick_remove_mode = false
	quick_move_mode = false
	quick_move_target = false
	quick_tool_choice = int(Career.BUYER_CONTRACTS[quick_contract_id].tool)
	part_category = "drive" if gap in ["Increase wheel grip.","Balance the machine over its wheels."] else ("frame" if gap in ["Increase frame capacity.","Reduce machine mass.","Frame is overloaded."] else "tool")
	part_choice = 1 if part_category == "drive" or gap in ["Increase frame capacity.","Frame is overloaded."] else (quick_tool_choice if part_category == "tool" else 0)
	_fill_workshop()

func _open_buyer_contracts() -> void:
	quick_sale = false
	quick_contracts = true
	buyer_design_picker = false
	if career.assembly.is_empty():
		quick_tool_choice = int(Career.BUYER_CONTRACTS[quick_contract_id].tool)
	_fill_workshop()

func _fill_buyer_contracts() -> void:
	guide_status.hide()
	guided_slots.clear()
	if career.assembly.is_empty():
		quick_tool_choice = int(Career.BUYER_CONTRACTS[quick_contract_id].tool)
	_refresh_model_preview()
	var ids: Array = Career.BUYER_CONTRACTS.keys()
	var title := Label.new()
	title.text = "Buyer contracts"
	title.add_theme_font_size_override("font_size",22)
	title.add_theme_color_override("font_color",Color("#203829"))
	workshop_controls.add_child(title)
	var gap: String = career.contract_fit(quick_contract_id)
	workshop_controls.add_child(_catalog_label(career.contract_requirements(quick_contract_id)))
	if not gap.is_empty():
		workshop_controls.add_child(_catalog_label("Current design: " + gap))
	var choices := GridContainer.new()
	choices.columns = 2 if portrait else 3
	choices.add_theme_constant_override("h_separation",6)
	choices.add_theme_constant_override("v_separation",6)
	workshop_controls.add_child(choices)
	var images := ["water","harvest","seed"]
	for id in ids:
		var job: Dictionary = Career.BUYER_CONTRACTS[id]
		var tile := PanelContainer.new()
		tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		tile.add_theme_stylebox_override("panel",_style(Color("#edc45e") if id == quick_contract_id else Color("#e5e9d6"),12))
		choices.add_child(tile)
		var card := VBoxContainer.new()
		card.add_theme_constant_override("separation",3)
		tile.add_child(card)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/rover-%s.png" % images[int(job.tool)]) as Texture2D
		picture.custom_minimum_size = Vector2(0,52 if portrait else 64)
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		picture.mouse_filter = Control.MOUSE_FILTER_IGNORE
		card.add_child(picture)
		var pick := _button(str(job.name))
		_compact_button(pick)
		pick.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		pick.pressed.connect(func() -> void:
			quick_contract_id = str(id)
			_fill_workshop()
		)
		card.add_child(pick)
		var premium := _catalog_label("+%d%% premium" % roundi((float(job.premium)-1.0)*100.0))
		premium.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		card.add_child(premium)
	var choose_design := _button("Hide saved designs" if buyer_design_picker else "Find a matching saved design")
	choose_design.pressed.connect(func() -> void:
		buyer_design_picker = not buyer_design_picker
		_fill_workshop()
	)
	workshop_controls.add_child(choose_design)
	if buyer_design_picker:
		var matches: Array = career.buyer_designs(quick_contract_id)
		if matches.is_empty():
			workshop_controls.add_child(_catalog_label("No saved design fits. Build for this job below."))
		for design in matches:
			var select := _button("%s · %s%s" % [design.name,"Tested" if bool(design.verified) else "Needs test"," · Current" if int(design.id) == career.active_design_id else ""])
			select.disabled = int(design.id) == career.active_design_id
			select.pressed.connect(func() -> void:
				_select_buyer_design(int(design.id))
			)
			workshop_controls.add_child(select)
	if gap.is_empty() and career.can_deploy():
		var quote: Dictionary = career.contract_quote(quick_contract_id)
		workshop_controls.add_child(_catalog_label("Cost %d · receive %d after %d tax · profit %d coins." % [int(quote.cost),int(quote.price),int(quote.tax),int(quote.price)-int(quote.cost)]))
		if not career.production_order.is_empty():
			workshop_controls.add_child(_catalog_label("A production order is already running. Advance the day to deliver it."))
	elif gap.is_empty():
		workshop_controls.add_child(_catalog_label("This design fits. Test it before accepting the job." if career.valid_program() else "Set a valid behavior before testing."))
		if not career.valid_program():
			var behavior := _button("Set behavior")
			behavior.pressed.connect(func() -> void:
				quick_contracts = false
				program_from_quick = true
				quick_builder = false
				program_editing = true
				program_advanced = false
				_fill_workshop()
			)
			workshop_controls.add_child(behavior)
	else:
		if gap == "Increase wheel grip.":
			workshop_controls.add_child(_catalog_label("Try wide wheels and check frame capacity."))
		if not career.assembly.is_empty():
			var edit := _button("Edit current design")
			edit.pressed.connect(_edit_buyer_design.bind(gap))
			workshop_controls.add_child(edit)
	var build := _button("Build for this job")
	build.disabled = not career.assembly.is_empty() and career.designs.size() >= Career.MAX_DESIGNS
	build.pressed.connect(_build_for_buyer_job)
	workshop_controls.add_child(build)
	var back := _button("Back to workshop")
	back.pressed.connect(func() -> void:
		quick_contracts = false
		_fill_workshop()
	)
	workshop_controls.add_child(back)
	workshop_feedback = Label.new()
	workshop_feedback.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	workshop_feedback.add_theme_color_override("font_color",Color("#365c38"))
	workshop_controls.add_child(workshop_feedback)

func _guided_attachment_quote(index: int) -> Dictionary:
	if index < 0 or index >= guided_slots.size():
		return {}
	var slot: Vector2i = guided_slots[index]
	var cost: int = career.part_price(part_category,part_choice,slot.x,slot.y)
	if part_category == "drive":
		var pair: Dictionary = career.wheel_pair_quote(part_choice,slot)
		if not pair.is_empty() and pair.slots.size() > 1:
			return {"cost":int(pair.cost),"paired":true}
	return {"cost":cost,"paired":false}

## Preview the same pair or single part that Attach will place, without spending.
func _guided_projected_parts(index: int) -> Array:
	var parts: Array = career.assembly.duplicate(true)
	if index < 0 or index >= guided_slots.size():
		return parts
	var slot: Vector2i = guided_slots[index]
	if quick_customizing and quick_move_mode and quick_move_target and quick_move_index >= 0 and quick_move_index < parts.size():
		parts[quick_move_index].x = slot.x
		parts[quick_move_index].z = slot.y
		return parts
	var slots: Array = [slot]
	if part_category == "drive":
		var pair: Dictionary = career.wheel_pair_quote(part_choice,slot)
		if not pair.is_empty():
			slots = pair.slots
	for at in slots:
		parts.append({"category":part_category,"choice":part_choice,"x":at.x,"z":at.y})
	return parts

## Prefer a central socket, then favor support under the projected mass.
func _suggest_guided_socket() -> int:
	var best := 0
	var best_score := -INF
	for i in range(guided_slots.size()):
		var slot: Vector2i = guided_slots[i]
		var score := -Vector2(slot.x-2,slot.y-1).length_squared()*0.01
		var support: Dictionary = career._rover_support(_guided_projected_parts(i))
		if not support.hull.is_empty():
			score += float(support.margin)*10.0 + (1.0 if bool(support.stable) else 0.0)
		if score > best_score:
			best_score = score
			best = i
	return best

## Explain the proposed attachment before the player pays for it.
func _add_guided_attachment_feedback(parent: Container) -> void:
	if guided_slots.is_empty():
		return
	var profile: Dictionary = career.rover_profile(_guided_projected_parts(guided_index),career.controller)
	if int(profile.wheels) < 2:
		parent.add_child(_catalog_label("After attach · %.1f kg total" % float(profile.mass)))
		return
	var support: Dictionary = profile.support
	var balance := "Unstable" if not bool(support.stable) else ("Narrow support" if float(support.margin) < 0.035 else "Stable")
	var detail := _catalog_label("After attach · Over frame capacity" if bool(profile.overloaded) else "After attach · %s · %.1f m/s²" % [balance,float(profile.acceleration)])
	detail.add_theme_color_override("font_color",Color("#365c38") if bool(support.stable) and not bool(profile.overloaded) else Color("#a54832"))
	parent.add_child(detail)

## Both the socket and the button use the same price and placement rules.
func _attach_guided_part(index: int) -> void:
	var quote := _guided_attachment_quote(index)
	if quote.is_empty() or career.coins < int(quote.cost):
		_workshop_note("Not enough coins for this part.")
		return
	var slot: Vector2i = guided_slots[index]
	var note: String = _edit_rover(Callable(career,"place_wheel_pair").bind(part_choice,slot)) if bool(quote.paired) else _edit_rover(Callable(career,"place").bind(part_category,part_choice,slot.x,slot.y))
	career.save_game()
	_draw_rover_preview()
	guided_index = 0
	guided_category = ""
	guided_position_options = false
	guided_stats_open = false
	quick_edit_options = false
	_fill_workshop()
	_workshop_note(note)

## Change the unbuilt kit without buying parts. The main preview updates on selection.
## Let players tap the picture as well as the accessible button beneath it.
func _picture_selects(picture: TextureRect, option: Button) -> void:
	picture.mouse_filter = Control.MOUSE_FILTER_STOP
	picture.gui_input.connect(func(event: InputEvent) -> void:
		var mouse_click: bool = event is InputEventMouseButton and event.device != InputEvent.DEVICE_ID_EMULATION and event.button_index == MOUSE_BUTTON_LEFT and event.pressed
		var touch_release: bool = event is InputEventScreenTouch and not event.pressed
		if not option.disabled and (mouse_click or touch_release):
			picture.accept_event()
			option.pressed.emit()
	)

func _add_kit_part_choices(parent: Container, category: String) -> void:
	parent.add_child(_catalog_label({"frame":"Frame","drive":"Wheels","sensor":"Sensor"}[category]))
	var choices := GridContainer.new()
	choices.columns = 2
	choices.add_theme_constant_override("h_separation",6)
	parent.add_child(choices)
	if quick_kit_picker == category and not quick_kit_options:
		kit_parts_anchor = choices
	var effects := {"frame":["Light · 16 kg capacity","Strong · 42 kg capacity"],
		"drive":["Light · lower torque","Wide · more grip and torque","Low drag · less grip"],
		"sensor":["Color scanning","Longer range in rain"]}
	for i in range(Career.PARTS[category].size()):
		var spec: Dictionary = Career.PARTS[category][i]
		var selected_part: bool = int(quick_part_choices[category]) == i
		var tile := PanelContainer.new()
		tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		tile.add_theme_stylebox_override("panel",_style(Color("#edc45e") if selected_part else Color("#e5e9d6"),12))
		choices.add_child(tile)
		var card := VBoxContainer.new()
		card.add_theme_constant_override("separation",2)
		tile.add_child(card)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/part-%s-%d.png" % [category,i]) as Texture2D
		picture.custom_minimum_size = Vector2(0,48 if portrait else 58)
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		picture.mouse_filter = Control.MOUSE_FILTER_IGNORE
		card.add_child(picture)
		var option := _button(str(spec.name))
		option.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_compact_button(option)
		option.pressed.connect(func() -> void:
			quick_part_choices[category] = i
			var close_picker := quick_kit_picker == category and not quick_kit_options
			if close_picker:
				quick_kit_picker = ""
			_fill_workshop()
			if close_picker:
				_reveal_kit_parts()
		)
		_picture_selects(picture,option)
		card.add_child(option)
		var detail := _catalog_label("%s · %d coins%s" % [effects[category][i],int(spec.cost)," each" if category == "drive" else ""])
		detail.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		detail.add_theme_font_size_override("font_size",13)
		card.add_child(detail)

## Use the same rendered parts as the 3D preview so choices are recognizable.
func _add_part_choices(category: String) -> void:
	var descriptions := {
		"frame":["Light · lower carrying capacity", "Strong · higher carrying capacity"],
		"drive":["Small · light and compact", "Wide · more grip and torque", "Low drag · less resistance, less grip"],
		"sensor":["Camera · reads crop color", "Lidar · longer range in rain"],
		"tool":["Nozzle · waters crops", "Claw · collects ripe crops", "Hopper · plants seeds"]}
	var choices := GridContainer.new()
	choices.columns = mini(2,Career.PARTS[category].size()) if portrait else Career.PARTS[category].size()
	choices.add_theme_constant_override("h_separation",6)
	workshop_controls.add_child(choices)
	for choice in range(Career.PARTS[category].size()):
		var spec: Dictionary = Career.PARTS[category][choice]
		var tile := PanelContainer.new()
		tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var selected_part := choice == part_choice
		tile.add_theme_stylebox_override("panel",_style(Color("#edc45e") if selected_part else Color("#e5e9d6"),12))
		choices.add_child(tile)
		var card := VBoxContainer.new()
		card.add_theme_constant_override("separation",2)
		tile.add_child(card)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/part-%s-%d.png" % [category,choice]) as Texture2D
		picture.custom_minimum_size = Vector2(0,54 if portrait else 76)
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		picture.mouse_filter = Control.MOUSE_FILTER_STOP
		picture.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
		picture.tooltip_text = "Tap to select or drag to a socket"
		picture.gui_input.connect(_rover_part_pressed.bind(category,choice,picture))
		card.add_child(picture)
		var option := _button(str(["Water","Harvest","Seed"][choice]) if category == "tool" else str(spec.name))
		option.tooltip_text = str(spec.name)
		option.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		option.add_theme_font_size_override("font_size",15 if portrait else 17)
		option.pressed.connect(func() -> void:
			if category == "tool":
				quick_tool_choice = choice
			else:
				quick_part_choices[category] = choice
			guided_index = 0
			guided_category = ""
			_fill_workshop()
		)
		_picture_selects(picture,option)
		card.add_child(option)
		var price := Label.new()
		price.text = "%s\n%d coins%s" % [descriptions[category][choice],int(spec.cost)," each" if category == "drive" else ""]
		price.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		price.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		price.add_theme_font_size_override("font_size",14)
		price.add_theme_color_override("font_color",Color("#36503c"))
		card.add_child(price)

func _fill_quick_builder() -> void:
	guide_status.hide()
	if quick_extra_tools:
		_fill_extra_tools()
		return
	if quick_rover_picker:
		_fill_quick_rover_picker()
		return
	if quick_customizing:
		_fill_quick_customize()
		return
	var has_tool := false
	for part in career.assembly:
		if part.category == "tool":
			has_tool = true
	var ready := career.ready_rover()
	var category := career.suggested_category()
	if ready:
		category = "tool"
	var finished := ready and has_tool
	part_category = category
	part_choice = quick_tool_choice if category == "tool" else int(quick_part_choices[category])
	guided_slots.clear()
	if not finished:
		guided_slots = career.snap_slots(part_category,part_choice)
		if guided_category != category and not guided_slots.is_empty():
			guided_index = _suggest_guided_socket()
			guided_category = category
	guided_index = clampi(guided_index,0,maxi(0,guided_slots.size()-1))
	_refresh_model_preview()
	var title := Label.new()
	if finished:
		title.text = career.design_name(career.active_design_id) + (" · Verified" if career.can_deploy() else " · Test machine")
	elif category == "frame":
		title.text = "1 / 4 · Add a frame"
	elif category == "drive":
		title.text = "2 / 4 · Add wheels"
	elif category == "sensor":
		title.text = "3 / 4 · Add a sensor"
	else:
		title.text = "4 / 4 · Add a farm tool"
	title.add_theme_font_size_override("font_size",22)
	title.add_theme_color_override("font_color",Color("#203829"))
	var step_parent: Container = studio_intro if is_instance_valid(studio_intro) and studio_intro.visible else workshop_controls
	step_parent.add_child(title)
	var steps := HBoxContainer.new()
	steps.add_theme_constant_override("separation",4)
	steps.mouse_filter = Control.MOUSE_FILTER_IGNORE
	step_parent.add_child(steps)
	var step_index := 4 if finished else ["frame","drive","sensor","tool"].find(category)
	var step_names := ["Frame","Wheels","Sensor","Tool"]
	for i in range(4):
		var chip := PanelContainer.new()
		chip.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		chip.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var chip_style := _style(Color("#c5ddad") if i < step_index else (Color("#edc45e") if i == step_index else Color("#e1e5d2")),8)
		chip_style.content_margin_left = 3
		chip_style.content_margin_right = 3
		chip_style.content_margin_top = 4
		chip_style.content_margin_bottom = 4
		chip.add_theme_stylebox_override("panel",chip_style)
		steps.add_child(chip)
		var caption := Label.new()
		caption.text = ("✓ " if i < step_index else "") + step_names[i]
		caption.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		caption.add_theme_font_size_override("font_size",13 if portrait else 16)
		caption.add_theme_color_override("font_color",Color("#203829"))
		caption.mouse_filter = Control.MOUSE_FILTER_IGNORE
		chip.add_child(caption)
	var help := Label.new()
	help.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	help.add_theme_color_override("font_color",Color("#536444"))
	help.text = "Run a drive test to verify the design." if finished else ("Drag a part to a socket, or tap a socket and attach below." if socket_tap_place else "Choose a part below. Its suggested position is shown on the rover.")
	workshop_controls.add_child(help)
	if career.assembly.is_empty():
		help.text = "Attach the selected frame to start your rover." if not socket_tap_place else "Attach the frame, or tap a socket on the model."

	if ready and guided_stats_open:
		var profile: Dictionary = career.rover_profile(career.assembly,career.controller)
		var stats := Label.new()
		stats.text = "%.0f kg · %.1f m/s² · Load %.0f/%.0f kg" % [profile.mass,profile.acceleration,profile.payload,profile.capacity]
		if bool(profile.overloaded):
			stats.text += " · Overloaded"
		stats.add_theme_color_override("font_color",Color("#365c38"))
		workshop_controls.add_child(stats)
		workshop_controls.add_child(_catalog_label(_balance_summary(profile)))
		_add_balance_toggle(workshop_controls)
	var stats_button: Button
	if ready:
		stats_button = _button("Hide engineering details" if guided_stats_open else "Engineering details")
		stats_button.pressed.connect(func() -> void:
			guided_stats_open = not guided_stats_open
			if not guided_stats_open:
				show_rover_balance = false
			_fill_workshop()
		)
	if finished:
		_fill_finished_machine(help)
		workshop_controls.add_child(stats_button)
		return
	else:
		_add_guided_attachment_feedback(workshop_controls)
		_add_part_choices(category)
		_add_socket_navigation(workshop_controls)
		var cost: int = Career.PARTS[part_category][part_choice].cost
		if not guided_slots.is_empty():
			var slot: Vector2i = guided_slots[guided_index]
			cost = career.part_price(part_category,part_choice,slot.x,slot.y)
		var quote := _guided_attachment_quote(guided_index)
		var paired: bool = bool(quote.get("paired",false))
		if not quote.is_empty():
			cost = int(quote.cost)
		if paired:
			help.text += " Wheels attach in pairs."
		if socket_tap_place and guided_slots.size() > 1:
			var max_cost := 0
			for i in range(guided_slots.size()):
				var socket_quote := _guided_attachment_quote(i)
				max_cost = maxi(max_cost,int(socket_quote.get("cost",0)))
			help.text += " Up to %d coins." % max_cost
		if is_instance_valid(guided_attach_button):
			guided_attach_button.visible = true
			guided_attach_button.text = "Add both wheels · %d coins" % cost if paired else "Attach %s · %d coins" % [Career.PARTS[part_category][part_choice].name,cost]
			guided_attach_button.disabled = guided_slots.is_empty() or career.coins < cost
		if career.coins < cost:
			help.text = "Earn %d more coins by selling crops on the farm." % (cost-career.coins)
			var back := _button("Return to farm")
			back.pressed.connect(_close_workshop)
			workshop_controls.add_child(back)
		elif guided_slots.is_empty():
			help.text = "No free position for this part. Open the advanced editor to adjust your frame."
		if guided_slots.size() > 1 and not socket_tap_place:
			var spot := _button("Use suggested position" if guided_position_options else "Choose position")
			spot.pressed.connect(func() -> void:
				guided_position_options = not guided_position_options
				_fill_workshop()
			)
			workshop_controls.add_child(spot)
	if ready:
		workshop_controls.add_child(stats_button)
	var tools := _button("Less options" if quick_edit_options else "More options")
	tools.pressed.connect(func() -> void:
		quick_edit_options = not quick_edit_options
		_fill_workshop()
	)
	workshop_controls.add_child(tools)
	if career.assembly.is_empty():
		var kits := _button("Browse ready kits")
		kits.pressed.connect(func() -> void:
			quick_hub = true
			_fill_workshop()
		)
		workshop_controls.add_child(kits)
	if not quick_edit_options:
		return
	var tap_mode := CheckButton.new()
	tap_mode.text = "Show all selectable sockets"
	tap_mode.button_pressed = socket_tap_place
	tap_mode.add_theme_color_override("font_color",Color("#203829"))
	tap_mode.toggled.connect(func(enabled: bool) -> void:
		socket_tap_place = enabled
		_fill_workshop()
	)
	workshop_controls.add_child(tap_mode)
	var free_build := _button("Free build · add, move or change parts")
	free_build.pressed.connect(func() -> void:
		quick_customizing = true
		quick_swap_mode = false
		quick_move_mode = false
		quick_remove_mode = false
		quick_notice = ""
		_fill_workshop()
	)
	workshop_controls.add_child(free_build)
	var jobs := _button("Machine jobs")
	jobs.pressed.connect(func() -> void:
		quick_hub = true
		quick_edit_options = false
		_fill_workshop()
	)
	workshop_controls.add_child(jobs)
	var advanced := _button("Advanced editor")
	advanced.pressed.connect(func() -> void:
		quick_builder = false
		part_category = career.suggested_category()
		part_choice = 0
		guided_index = 0
		_fill_workshop()
	)
	workshop_controls.add_child(advanced)
	var library := _button("My machines")
	library.pressed.connect(func() -> void:
		quick_rover_picker = true
		quick_edit_options = false
		_fill_workshop()
	)
	workshop_controls.add_child(library)

## Pick a nearby frame extension without making players choose a grid square.
func _extra_frame_slot() -> Vector2i:
	var best := Vector2i(-1,-1)
	var best_score := 999
	for slot in career.snap_slots("frame",0):
		var score: int = absi(int(slot.y)-1)*4+absi(int(slot.x)-2)
		if score < best_score:
			best = slot
			best_score = score
	return best

func _refresh_extra_tools(note: String) -> void:
	career.save_game()
	_draw_rover_preview()
	_fill_workshop()
	_workshop_note(note)

## Attach tools to separate frame sockets. Changes remain a draft until tested.
func _fill_extra_tools() -> void:
	guided_slots.clear()
	_refresh_model_preview()
	workshop_controls.add_child(_catalog_label("Farm tools · add a job to this rover. Test again after changing its parts."))
	var count := 0
	for part in career.assembly:
		if part.category == "tool":
			count += 1
	for choice in range(Career.PARTS.tool.size()):
		var index := -1
		for i in range(career.assembly.size()):
			var part: Dictionary = career.assembly[i]
			if part.category == "tool" and int(part.choice) == choice:
				index = i
				break
		var row := HBoxContainer.new()
		workshop_controls.add_child(row)
		var label := _catalog_label(str(Career.PARTS.tool[choice].name))
		label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(label)
		if index >= 0:
			var remove := _button("Remove")
			remove.disabled = count <= 1
			remove.pressed.connect(func() -> void:
				_refresh_extra_tools(_edit_rover(Callable(career,"remove_index").bind(index)))
			)
			row.add_child(remove)
		else:
			var slots: Array[Vector2i] = career.snap_slots("tool",choice)
			var slot := slots[0] if not slots.is_empty() else Vector2i(-1,-1)
			var cost := int(Career.PARTS.tool[choice].cost)
			if slot.x >= 0:
				cost = career.part_price("tool",choice,slot.x,slot.y)
			var add := _button("Add · %d coins" % cost)
			add.disabled = slot.x < 0 or career.coins < cost or career.assembly.size() >= 45
			add.pressed.connect(func() -> void:
				_refresh_extra_tools(_edit_rover(Callable(career,"place").bind("tool",choice,slot.x,slot.y)))
			)
			row.add_child(add)
	if career.snap_slots("tool",0).is_empty():
		var slot := _extra_frame_slot()
		var cost := career.part_price("frame",0,slot.x,slot.y) if slot.x >= 0 else 0
		var frame := _button("Add frame socket · %d coins" % cost)
		frame.disabled = slot.x < 0 or career.coins < cost or career.assembly.size() >= 45
		frame.pressed.connect(func() -> void:
			_refresh_extra_tools(_edit_rover(Callable(career,"place").bind("frame",0,slot.x,slot.y)))
		)
		workshop_controls.add_child(frame)
	var back := _button("Back to rover")
	back.pressed.connect(func() -> void:
		quick_extra_tools = false
		_fill_workshop()
	)
	workshop_controls.add_child(back)

## The main actions stay visible; editing tools are available on demand.
## Compare synthetic sensors using the same observations as the drive track.
func _open_sensor_preview() -> void:
	_close_workshop()
	if not _open_panel("Sensor preview"):
		return
	overlay.anchor_top = 0.12
	overlay.anchor_bottom = 0.90
	var fitted_lidar := false
	for part in career.assembly:
		if part.category == "sensor" and int(part.choice) == 1:
			fitted_lidar = true
	var settings := {"lidar":fitted_lidar,"weather":career.weather_for_day(career.day),"distance":1.0,"feed":0}
	var view = SensorView.new()
	view.custom_minimum_size = Vector2(0,190 if portrait else 230)
	view.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	view.mouse_filter = Control.MOUSE_FILTER_IGNORE
	view.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	overlay_body.add_child(view)
	var sensor := _button("")
	overlay_body.add_child(sensor)
	var feed := _button("Range map")
	overlay_body.add_child(feed)
	var result := _catalog_label("")
	result.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var refresh := func() -> void:
		view.lidar = bool(settings.lidar)
		view.weather = int(settings.weather)
		view.distance = float(settings.distance)
		view.feed_mode = int(settings.feed)
		if settings.lidar and view.feed_mode == 2:
			view.feed_mode = 1
			settings.feed = 1
		view.update_feed()
		feed.text = "View: %s ↻" % ["Range map","Lidar returns" if settings.lidar else "Camera pixels","Camera mask"][int(settings.feed)]
		sensor.text = "Lidar · switch to camera" if settings.lidar else "Camera · switch to lidar"
		var target := Vector2(1.0,0.65).normalized()*float(settings.distance)
		var clarity := Sensors.visibility(int(settings.weather),bool(settings.lidar))
		var observation: Dictionary = Sensors.lidar_observation(target,clarity) if settings.lidar else Sensors.camera_observation(target,clarity)
		result.text = "%.1f m target · %.2f m effective range · %s" % [float(settings.distance),Sensors.effective_range(int(settings.weather),bool(settings.lidar)),str(observation.label)]
	feed.pressed.connect(func() -> void:
		settings.feed = (int(settings.feed)+1) % (2 if settings.lidar else 3)
		refresh.call()
	)
	sensor.pressed.connect(func() -> void:
		settings.lidar = not bool(settings.lidar)
		settings.feed = 0
		refresh.call()
	)
	var weather_row := HBoxContainer.new()
	overlay_body.add_child(weather_row)
	for weather in range(Career.WEATHER_NAMES.size()):
		var choice := _button(Career.WEATHER_NAMES[weather])
		choice.toggle_mode = true
		choice.button_pressed = int(settings.weather) == weather
		choice.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		weather_row.add_child(choice)
		choice.pressed.connect(func() -> void:
			settings.weather = weather
			for child in weather_row.get_children():
				(child as Button).set_pressed_no_signal(child == choice)
			refresh.call()
		)
	var distance := HSlider.new()
	distance.min_value = 0.5
	distance.max_value = 2.5
	distance.step = 0.1
	distance.value = 1.0
	distance.custom_minimum_size.y = 36
	distance.value_changed.connect(func(value: float) -> void:
		settings.distance = value
		refresh.call()
	)
	overlay_body.add_child(_catalog_label("Move the target"))
	overlay_body.add_child(distance)
	overlay_body.add_child(result)
	overlay_body.add_child(_catalog_label("Synthetic game sensors · compare freely without changing your design."))
	var back := _button("Back to machine")
	back.pressed.connect(func() -> void:
		_close_workshop()
		_open_workshop(false)
		quick_hub = false
		_fill_workshop()
	)
	overlay_body.add_child(back)
	refresh.call()

func _fill_finished_machine(help: Label) -> void:
	help.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var deployed: bool = career.active_design_id in career.fleet_ids
	var matches: bool = deployed and career.deployment_matches()
	var verified: bool = career.can_deploy()
	var full: bool = not deployed and career.fleet_ids.size() >= Career.MAX_FLEET
	var profile: Dictionary = career.rover_profile(career.assembly,career.controller)
	var needs_behavior: bool = not career.valid_program()
	if matches:
		help.text = "On the farm · Runs each day" if career.program.has("work") else "On the farm · Select a plot to send this rover"
	elif verified:
		help.text = "Test passed. Use this design on the farm or sell a copy."
	elif needs_behavior:
		help.text = "Choose how the rover moves and uses its tool before testing."
	elif bool(profile.overloaded) or not bool(profile.stable):
		help.text = "Adjust the parts to balance the rover before testing."
	elif deployed:
		help.text = "Test this draft, then update the farm machine. The previous version stays on the farm."
	else:
		help.text = "Run a drive test before using or selling this design."
	var field_action := false
	if verified and not quick_options:
		field_action = _add_rover_field_action(workshop_controls,true)
	var main := _button("Back to farm" if matches else (("Update only" if deployed else "Deploy only") if field_action else (("Update farm machine" if deployed else "Use on farm") if verified else ("Set behavior" if needs_behavior else "Test machine"))))
	if not field_action:
		main.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	main.disabled = (verified and full) or (not verified and not needs_behavior and (bool(profile.overloaded) or not bool(profile.stable)))
	main.pressed.connect(func() -> void:
		if matches:
			_close_workshop()
		elif verified:
			var note: String = career.deploy_design()
			career.save_game()
			_draw_rover_preview()
			_close_workshop()
			_refresh(note)
		elif needs_behavior:
			_open_quick_behavior()
		else:
			_close_workshop()
			_start_drive()
	)
	workshop_controls.add_child(main)
	var tools: Container = VBoxContainer.new() if portrait else HBoxContainer.new()
	workshop_controls.add_child(tools)
	var program := _button("Program · daily work" if career.program.has("work") else "Program · on command")
	program.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	program.tooltip_text = "Configure scanning, travel and tool behavior. Changes require a new test."
	program.pressed.connect(_open_quick_behavior)
	tools.add_child(program)
	var edit := _button("Close customization" if quick_options else "Customize machine")
	edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	edit.pressed.connect(func() -> void:
		quick_options = not quick_options
		machine_panel = ""
		_fill_workshop()
	)
	tools.add_child(edit)
	if not quick_options:
		return
	if machine_panel.is_empty():
		var menu := GridContainer.new()
		menu.columns = 2
		workshop_controls.add_child(menu)
		for item in [["parts","Parts & shape"],["look","Name & paint"],["work","Work routine"],["copies","Copies & sales"]]:
			var option := _button(str(item[1]))
			option.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			option.pressed.connect(func() -> void:
				machine_panel = str(item[0])
				_fill_workshop()
			)
			menu.add_child(option)
		return
	var back := _button("‹ Customization menu")
	back.pressed.connect(func() -> void:
		machine_panel = ""
		_fill_workshop()
	)
	workshop_controls.add_child(back)
	match machine_panel:
		"parts":
			_fill_machine_parts()
		"look":
			_fill_machine_appearance()
		"work":
			_add_daily_work_control(workshop_controls)
			var behavior := _button("Edit program")
			behavior.pressed.connect(_open_quick_behavior)
			workshop_controls.add_child(behavior)
			var sensor := _button("Preview sensor")
			sensor.pressed.connect(_open_sensor_preview)
			workshop_controls.add_child(sensor)
		"copies":
			_fill_machine_copies(deployed, verified)

func _fill_machine_parts() -> void:
	var missing_tools := 0
	for tool in quick_kit_extra_tools:
		var fitted := false
		for part in career.assembly:
			if part.category == "tool" and int(part.choice) == int(tool):
				fitted = true
		if not fitted:
			missing_tools += 1
	if missing_tools > 0:
		workshop_controls.add_child(_catalog_label("%d selected extra tool(s) still need fitting." % missing_tools))
	var extra_tools := _button("Fit extra tools" if missing_tools > 0 else "Add farm tools")
	extra_tools.pressed.connect(func() -> void:
		quick_extra_tools = true
		_fill_workshop()
	)
	workshop_controls.add_child(extra_tools)
	var retask := _button("Hide tool choices" if quick_tool_edit else "Change farm tool")
	retask.pressed.connect(func() -> void:
		quick_tool_edit = not quick_tool_edit
		_fill_workshop()
	)
	workshop_controls.add_child(retask)
	if quick_tool_edit:
		_fill_quick_tool_choices()
	var shape := _button("Edit shape and parts")
	shape.pressed.connect(func() -> void:
		quick_customizing = true
		quick_move_mode = false
		quick_swap_mode = false
		quick_remove_mode = false
		quick_notice = ""
		part_category = "frame"
		part_choice = int(quick_part_choices.frame)
		guided_index = 0
		_fill_workshop()
	)
	workshop_controls.add_child(shape)
	var practice := _button("Practice steering")
	practice.pressed.connect(func() -> void:
		_close_workshop()
		_start_manual_drive()
	)
	workshop_controls.add_child(practice)

func _fill_machine_appearance() -> void:
	var name_row := HBoxContainer.new()
	workshop_controls.add_child(name_row)
	var name_edit := LineEdit.new()
	name_edit.text = career.design_name(career.active_design_id)
	name_edit.max_length = 32
	name_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	name_row.add_child(name_edit)
	var save_name := _button("Save name")
	var commit := func() -> void:
		career.rename_design(name_edit.text)
		career.save_game()
		_fill_workshop()
	save_name.pressed.connect(commit)
	name_edit.text_submitted.connect(func(_value: String) -> void: commit.call())
	name_row.add_child(save_name)
	_add_paint_picker(workshop_controls)

func _fill_machine_copies(deployed: bool, verified: bool) -> void:
	if not verified:
		workshop_controls.add_child(_catalog_label("Test this design to unlock copies and buyer orders."))
	if verified and deployed:
		var cost: int = career.duplicate_design_cost()
		var copy := _button("Build another · %d coins" % cost)
		copy.disabled = career.fleet_ids.size() >= Career.MAX_FLEET or career.designs.size() >= Career.MAX_DESIGNS or career.coins < cost
		copy.pressed.connect(func() -> void:
			var note: String = career.build_farm_copy()
			career.save_game()
			_draw_rover_preview()
			_fill_workshop()
			_workshop_note(note)
		)
		workshop_controls.add_child(copy)
		if copy.disabled:
			workshop_controls.add_child(_catalog_label("Farm fleet full." if career.fleet_ids.size() >= Career.MAX_FLEET else ("Design library full." if career.designs.size() >= Career.MAX_DESIGNS else "Need %d more coins." % (cost-career.coins))))
	if verified:
		var sell_copy := _button("Production order" if not career.production_order.is_empty() else "Sell a copy")
		sell_copy.pressed.connect(func() -> void:
			sale_preview_index = -1
			quick_sale = true
			_fill_workshop()
		)
		workshop_controls.add_child(sell_copy)
		if not career.production_order.is_empty():
			workshop_controls.add_child(_catalog_label("%s · %s" % [career.production_order.name,"Ready to collect" if career.production_seconds_left() == 0 else "%ds remaining" % career.production_seconds_left()]))
		var contracts := _button("Buyer contracts")
		contracts.pressed.connect(_open_buyer_contracts)
		workshop_controls.add_child(contracts)
	if deployed:
		_add_recall_draft_button()
	if deployed and career.fleet_ids.find(career.active_design_id) > 0:
		var priority := _button("Use this machine first")
		priority.pressed.connect(func() -> void:
			var note: String = career.prioritize_design()
			career.save_game()
			_draw_rover_preview()
			_fill_workshop()
			_workshop_note(note)
		)
		workshop_controls.add_child(priority)

func _open_quick_behavior() -> void:
	program_from_quick = true
	quick_builder = false
	program_editing = true
	program_advanced = false
	_fill_workshop()

## Retask fitted tools directly; use the same price and farm snapshot rules as the part editor.
func _fill_quick_tool_choices() -> void:
	var installed: Array = []
	for part in career.assembly:
		if part.category == "tool" and not int(part.choice) in installed:
			installed.append(int(part.choice))
	workshop_controls.add_child(_catalog_label("Choose a tool to replace. Test the draft before updating the farm rover." if career.active_design_id in career.fleet_ids else "Choose a tool to replace, then test the rover."))
	for index in range(career.assembly.size()):
		var part: Dictionary = career.assembly[index]
		if part.category != "tool":
			continue
		var current := int(part.choice)
		workshop_controls.add_child(_catalog_label("Fitted: %s" % Career.PARTS.tool[current].name))
		var choices := HFlowContainer.new()
		workshop_controls.add_child(choices)
		for choice in range(Career.PARTS.tool.size()):
			if choice == current or choice in installed:
				continue
			var quote: Dictionary = career.replacement_quote(index,choice)
			if quote.is_empty():
				continue
			var net := int(quote.cost)-int(quote.refund)
			var price_text := "No cost" if net == 0 else ("%d coins" % net if net > 0 else "Refund %d" % -net)
			var option := _button("%s · %s" % [Career.PARTS.tool[choice].name,price_text])
			option.disabled = int(quote.balance) < 0
			option.tooltip_text = "Replacement costs %d coins; refund %d." % [quote.cost,quote.refund]
			option.pressed.connect(func() -> void:
				var note: String = _edit_rover(Callable(career,"replace_part").bind(index,choice))
				if note == "Part changed. Test the updated machine before deploying.":
					quick_tool_edit = false
				career.save_game()
				_draw_rover_preview()
				_fill_workshop()
				_workshop_note(note)
			)
			choices.add_child(option)
	if installed.size() >= Career.PARTS.tool.size():
		workshop_controls.add_child(_catalog_label("All farm tools are already fitted."))

func _add_recall_draft_button() -> void:
	var remove := _button("Remove farm rover")
	remove.pressed.connect(func() -> void:
		var note: String = career.recall_design()
		career.save_game()
		_draw_rover_preview()
		_fill_workshop()
		_workshop_note(note)
	)
	workshop_controls.add_child(remove)

## Share a portable design, or review a code before buying its components.
func _fill_blueprints() -> void:
	guided_slots.clear()
	_refresh_model_preview()
	workshop_controls.add_child(_catalog_label("Rover blueprints"))
	var code: String = career.rover_blueprint()
	if not code.is_empty():
		workshop_controls.add_child(_catalog_label("Share selected design"))
		var output := LineEdit.new()
		output.text = code
		output.editable = false
		output.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		workshop_controls.add_child(output)
		var copy := _button("Copy code")
		copy.pressed.connect(func() -> void:
			DisplayServer.clipboard_set(code)
			output.grab_focus()
			output.select_all()
			copy.text = "Code selected"
			copy.tooltip_text = "Copy the selected code if clipboard access is unavailable."
		)
		workshop_controls.add_child(copy)
	else:
		workshop_controls.add_child(_catalog_label("Complete a stable rover with a tool and program to share its design."))
	workshop_controls.add_child(_catalog_label("Import a design"))
	var input := LineEdit.new()
	input.placeholder_text = "Paste an AFR1 code"
	input.max_length = Career.BLUEPRINT_MAX_LENGTH
	input.text = blueprint_text
	workshop_controls.add_child(input)
	var review := _button("Review blueprint")
	workshop_controls.add_child(review)
	var build := _button("Build from code")
	build.visible = false
	workshop_controls.add_child(build)
	input.text_changed.connect(func(value: String) -> void:
		blueprint_text = value
		if not blueprint_candidate.is_empty():
			blueprint_candidate.clear()
			build.hide()
			_refresh_model_preview()
	)
	review.pressed.connect(func() -> void:
		blueprint_candidate = career.read_rover_blueprint(blueprint_text)
		if blueprint_candidate.has("error"):
			blueprint_notice = str(blueprint_candidate.error)
			blueprint_candidate.clear()
		else:
			blueprint_notice = "%s · %d parts · %d coins. A drive test is required." % [blueprint_candidate.name,blueprint_candidate.parts.size(),blueprint_candidate.cost]
		_fill_workshop()
	)
	if not blueprint_candidate.is_empty():
		build.show()
		build.text = "Build from code · %d coins" % int(blueprint_candidate.cost)
		build.disabled = career.coins < int(blueprint_candidate.cost) or career.designs.size() >= Career.MAX_DESIGNS
	build.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	build.pressed.connect(func() -> void:
		var note: String = career.import_rover_blueprint(blueprint_text)
		if note.begins_with("Blueprint built."):
			career.save_game()
			blueprint_panel = false
			quick_rover_picker = false
			quick_hub = false
			quick_customizing = false
			blueprint_candidate.clear()
			blueprint_text = ""
			_draw_rover_preview()
			_fill_workshop()
			_workshop_note(note)
		else:
			blueprint_notice = note
			_fill_workshop()
	)
	if not blueprint_notice.is_empty():
		workshop_controls.add_child(_catalog_label(blueprint_notice))
	var back := _button("Back to designs")
	back.pressed.connect(func() -> void:
		blueprint_panel = false
		blueprint_candidate.clear()
		blueprint_notice = ""
		_fill_workshop()
	)
	workshop_controls.add_child(back)

## Summarize a design without selecting it or changing the farm copy.
func _rover_picker_summary(design: Dictionary) -> Dictionary:
	var id := int(design.id)
	var parts: Array = career.assembly if id == career.active_design_id else design.assembly
	var blocks: Array = career.program if id == career.active_design_id else career.clean_program(design.get("program",Career.DEFAULT_PROGRAM))
	var mode := career.controller if id == career.active_design_id else str(design.get("controller","steady"))
	var tools: Array[String] = []
	var icon := ""
	for part in parts:
		if str(part.category) == "tool":
			var choice := int(part.choice)
			if choice >= 0 and choice < Career.PARTS.tool.size():
				tools.append(str(Career.PARTS.tool[choice].name))
				if icon.is_empty():
					icon = ["water","harvest","seed"][choice]
	var signature: String = career._signature(parts,mode,blocks)
	var verified := not str(design.get("verified","")).is_empty() and str(design.verified) == signature
	var on_farm: bool = id in career.fleet_ids
	var status := "Empty draft" if parts.is_empty() else ("Tested" if verified else "Needs test")
	if on_farm:
		var snapshot: Dictionary = career.fleet_snapshots.get(str(id),{})
		var same: bool = str(snapshot.get("verified","")) == signature and str(snapshot.get("paint","slate")) == career.design_paint(id) and career.clean_job_order(snapshot.get("jobOrder"),parts) == career.design_job_order(id)
		status = "On farm" if same else "Farm copy differs"
	return {"icon":icon,"tools":", ".join(tools),"status":status}

## Compare saved designs without changing the active draft or deployed machine.
func _rover_comparison_data(design: Dictionary) -> Dictionary:
	var active := int(design.id) == career.active_design_id
	var parts: Array = career.assembly if active else design.assembly
	var blocks: Array = career.program if active else career.clean_program(design.get("program",Career.DEFAULT_PROGRAM))
	var mode := career.controller if active else str(design.get("controller","steady"))
	var profile: Dictionary = career.rover_profile(parts,mode)
	var sensor: String = career.program_sensor(parts,blocks,career.weather_for_day(career.day))
	var summary := _rover_picker_summary(design)
	return {"name":str(design.name),"status":str(summary.status),"tools":str(summary.tools),
		"mass":"%.1f kg" % float(profile.mass),
		"speed":"%.2f m/s" % float(profile.work_speed),
		"grip":"%.2f" % float(profile.grip),
		"load":"%.1f / %.1f kg" % [float(profile.payload),float(profile.capacity)],
		"scan":sensor.capitalize() if not sensor.is_empty() else "Out of range",
		"balance":"Stable" if bool(profile.stable) and not bool(profile.overloaded) else "Needs work"}

func _fill_rover_comparison() -> void:
	var reference: Dictionary = {}
	var candidate: Dictionary = {}
	for design in career.designs:
		if int(design.id) == career.active_design_id:
			reference = design
		elif int(design.id) == rover_compare_id:
			candidate = design
	if reference.is_empty() or candidate.is_empty():
		return
	var left := _rover_comparison_data(reference)
	var right := _rover_comparison_data(candidate)
	var grid := GridContainer.new()
	grid.columns = 3
	grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	grid.add_theme_constant_override("h_separation",8)
	grid.add_theme_constant_override("v_separation",4)
	workshop_controls.add_child(grid)
	for heading in ["Metric",str(left.name),str(right.name)]:
		var label := _catalog_label(heading)
		label.add_theme_font_size_override("font_size",14)
		label.custom_minimum_size.x = 70
		label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		grid.add_child(label)
	for metric in [["Mass","mass"],["Work speed","speed"],["Grip","grip"],["Payload","load"],["Scan today","scan"],["Balance","balance"]]:
		for value in [str(metric[0]),str(left[metric[1]]),str(right[metric[1]])]:
			var label := _catalog_label(value)
			label.add_theme_font_size_override("font_size",14)
			label.custom_minimum_size.x = 70
			label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			grid.add_child(label)
	workshop_controls.add_child(_catalog_label("Tools · %s / %s" % [
		str(left.tools) if not str(left.tools).is_empty() else "None",
		str(right.tools) if not str(right.tools).is_empty() else "None"]))
	var use := _button("Select %s" % str(candidate.name))
	use.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	use.pressed.connect(func() -> void:
		career.select_design(int(candidate.id))
		career.save_game()
		rover_compare_open = false
		_fill_workshop()
	)
	workshop_controls.add_child(use)

func _fill_quick_rover_picker() -> void:
	if blueprint_panel:
		_fill_blueprints()
		return
	guided_slots.clear()
	_refresh_model_preview()
	var title := Label.new()
	title.text = "My rovers"
	title.add_theme_font_size_override("font_size",22)
	title.add_theme_color_override("font_color",Color("#203829"))
	workshop_controls.add_child(title)
	if career.designs.size() > 1:
		var compare := _button("Close comparison" if rover_compare_open else "Compare designs")
		compare.pressed.connect(func() -> void:
			rover_compare_open = not rover_compare_open
			if rover_compare_open:
				rover_compare_show_candidate = true
				for design in career.designs:
					if int(design.id) != career.active_design_id:
						rover_compare_id = int(design.id)
						break
			_fill_workshop()
		)
		workshop_controls.add_child(compare)
	else:
		rover_compare_open = false
	workshop_controls.add_child(_catalog_label("Choose a second design to compare with the active draft." if rover_compare_open else "Select a card to inspect its 3D design."))
	if rover_compare_open:
		var preview_choices := HBoxContainer.new()
		workshop_controls.add_child(preview_choices)
		for candidate in [false,true]:
			var preview_id := rover_compare_id if candidate else career.active_design_id
			var choice := _button("Preview %s" % career.design_name(preview_id))
			choice.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			if rover_compare_show_candidate == candidate:
				choice.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
			choice.pressed.connect(func() -> void:
				rover_compare_show_candidate = bool(candidate)
				_fill_workshop()
			)
			preview_choices.add_child(choice)
	var scroll := ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.custom_minimum_size.y = minf(210.0,ceilf(float(career.designs.size())/2.0)*72.0)
	workshop_controls.add_child(scroll)
	var cards := GridContainer.new()
	cards.columns = 2
	cards.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cards.add_theme_constant_override("h_separation",6)
	cards.add_theme_constant_override("v_separation",6)
	scroll.add_child(cards)
	var selected_card: Button
	for design in career.designs:
		var id := int(design.id)
		var summary := _rover_picker_summary(design)
		var card := _button("%s\n%s" % [design.name,summary.status])
		card.custom_minimum_size.y = 62
		card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		card.alignment = HORIZONTAL_ALIGNMENT_LEFT
		card.add_theme_font_size_override("font_size",15)
		card.clip_text = true
		card.tooltip_text = str(summary.tools) if not str(summary.tools).is_empty() else "No farm tools fitted"
		if not str(summary.icon).is_empty():
			card.icon = load("res://assets/rover-%s.png" % summary.icon) as Texture2D
			card.add_theme_constant_override("icon_max_width",38)
		if (rover_compare_open and id == rover_compare_id) or (not rover_compare_open and id == career.active_design_id):
			card.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
			selected_card = card
		card.disabled = rover_compare_open and id == career.active_design_id
		card.pressed.connect(func() -> void:
			rover_picker_scroll = scroll.scroll_vertical
			if rover_compare_open:
				rover_compare_id = id
				rover_compare_show_candidate = true
			else:
				career.select_design(id)
				career.save_game()
			_fill_workshop()
		)
		cards.add_child(card)
	_restore_rover_picker_scroll.call_deferred(scroll,rover_picker_scroll,selected_card)
	if rover_compare_open:
		_fill_rover_comparison()
		return
	var verified: bool = career.can_deploy()
	var matches: bool = verified and career.deployment_matches()
	var full: bool = not career.active_design_id in career.fleet_ids and career.fleet_ids.size() >= Career.MAX_FLEET
	var profile: Dictionary = career.rover_profile(career.assembly,career.controller)
	var has_tool := false
	for part in career.assembly:
		if part.category == "tool":
			has_tool = true
	var test_ready: bool = career.ready_rover() and has_tool and not bool(profile.overloaded) and bool(profile.stable)
	var needs_behavior: bool = test_ready and not career.valid_program()
	var primary := _button("Back to farm" if matches else ("Use on farm" if verified else ("Set behavior" if needs_behavior else ("Test rover" if test_ready else "Finish design"))))
	primary.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	primary.disabled = verified and not matches and full
	primary.pressed.connect(func() -> void:
		if matches:
			_close_workshop()
		elif verified:
			var note: String = career.deploy_design()
			career.save_game()
			_close_workshop()
			_refresh(note)
		elif needs_behavior:
			_open_selected_rover_behavior()
		elif test_ready:
			_close_workshop()
			_start_drive()
		else:
			_open_selected_rover_editor()
	)
	workshop_controls.add_child(primary)
	if verified:
		_add_rover_field_action(workshop_controls)
	if verified and not matches and full:
		workshop_controls.add_child(_catalog_label("The farm has three rovers. Return one to the workshop to free a spot."))
	var copy_cost: int = career.duplicate_design_cost()
	var copy := _button("Copy and customize · %d coins" % copy_cost)
	copy.disabled = career.assembly.is_empty() or career.designs.size() >= Career.MAX_DESIGNS or career.coins < copy_cost
	copy.tooltip_text = "Buy a separate copy of these parts, then edit it."
	copy.pressed.connect(func() -> void:
		var note: String = career.duplicate_design()
		career.save_game()
		_draw_rover_preview()
		_open_selected_rover_editor()
		_workshop_note(note)
	)
	workshop_controls.add_child(copy)
	var actions := HFlowContainer.new()
	workshop_controls.add_child(actions)
	var edit := _button("Edit parts")
	edit.pressed.connect(_open_selected_rover_editor)
	actions.add_child(edit)
	var behavior := _button("Behavior")
	behavior.pressed.connect(_open_selected_rover_behavior)
	actions.add_child(behavior)
	var share := _button("Blueprints")
	share.tooltip_text = "Share or import a rover blueprint"
	share.pressed.connect(func() -> void:
		blueprint_panel = true
		blueprint_notice = ""
		blueprint_candidate.clear()
		_fill_workshop()
	)
	actions.add_child(share)
	if verified:
		var sell := _button("Production order" if not career.production_order.is_empty() else "Sell a copy")
		sell.pressed.connect(func() -> void:
			sale_preview_index = -1
			quick_rover_picker = false
			quick_sale = true
			_fill_workshop()
		)
		actions.add_child(sell)
	var rename_row := HBoxContainer.new()
	workshop_controls.add_child(rename_row)
	var name_edit := LineEdit.new()
	name_edit.text = career.design_name(career.active_design_id)
	name_edit.max_length = 32
	name_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	name_edit.add_theme_stylebox_override("normal",_style(Color("#e5e9d6"),10))
	name_edit.add_theme_color_override("font_color",Color("#203829"))
	rename_row.add_child(name_edit)
	var rename := _button("Save name")
	rename.pressed.connect(func() -> void:
		career.rename_design(name_edit.text)
		career.save_game()
		_fill_workshop()
	)
	rename_row.add_child(rename)
	var create := _button("New machine")
	create.disabled = career.designs.size() >= Career.MAX_DESIGNS
	create.pressed.connect(func() -> void:
		if career.new_design():
			_choose_suggested_rover_job()
			career.save_game()
			quick_rover_picker = false
			quick_hub = true
			quick_customizing = false
			guided_index = 0
			_draw_rover_preview()
			_fill_workshop()
	)
	workshop_controls.add_child(create)
	var back := _button("Back to machines")
	back.pressed.connect(func() -> void:
		quick_rover_picker = false
		quick_hub = true
		_fill_workshop()
	)
	workshop_controls.add_child(back)

func _restore_rover_picker_scroll(scroll: ScrollContainer, value: int, selected_card: Button) -> void:
	if not is_instance_valid(scroll):
		return
	scroll.scroll_vertical = value
	if is_instance_valid(selected_card):
		selected_card.grab_focus()

func _open_selected_rover_editor(layout: bool = false) -> void:
	quick_rover_picker = false
	quick_hub = false
	quick_notice = ""
	guided_index = 0
	quick_customizing = not career.assembly.is_empty()
	quick_swap_mode = quick_customizing and not layout
	quick_remove_mode = false
	quick_move_mode = quick_customizing and layout
	quick_move_target = false
	quick_move_index = 0
	quick_remove_index = 0
	_fill_workshop()

func _open_selected_rover_behavior() -> void:
	program_from_quick = true
	quick_builder = false
	program_editing = true
	program_advanced = false
	_fill_workshop()

func _fill_quick_customize() -> void:
	if quick_duplicate_mode:
		_fill_duplicate_rover_part()
		return
	if quick_swap_mode:
		_fill_swap_controls()
		return
	swap_preview_index = -1
	swap_preview_choice = -1
	if quick_move_mode:
		_fill_move_controls()
		return
	guided_slots.clear()
	if not quick_remove_mode:
		guided_slots = career.snap_slots(part_category,part_choice)
		guided_index = clampi(guided_index,0,maxi(0,guided_slots.size()-1))
	quick_remove_index = clampi(quick_remove_index,0,maxi(0,career.assembly.size()-1))
	_refresh_model_preview()
	var title := Label.new()
	title.text = "Customize your rover"
	title.add_theme_font_size_override("font_size",22)
	title.add_theme_color_override("font_color",Color("#203829"))
	workshop_controls.add_child(title)
	if not career.assembly.is_empty():
		var profile := career.rover_profile(career.assembly,career.controller)
		workshop_controls.add_child(_catalog_label(_balance_summary(profile)))
		_add_balance_fix(workshop_controls,profile)
		_add_balance_toggle(workshop_controls)
	var modes := HBoxContainer.new()
	workshop_controls.add_child(modes)
	var swap := _button("Change")
	swap.pressed.connect(func() -> void:
		quick_swap_mode = true
		quick_remove_index = 0
		_fill_workshop()
	)
	modes.add_child(swap)
	for remove_mode in [false,true]:
		var mode := _button("Remove" if remove_mode else "Add parts")
		mode.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if quick_remove_mode == remove_mode:
			mode.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		mode.pressed.connect(func() -> void:
			quick_remove_mode = remove_mode
			quick_notice = ""
			_fill_workshop()
		)
		modes.add_child(mode)
	var move := _button("Move")
	move.disabled = career.assembly.is_empty()
	move.pressed.connect(func() -> void:
		quick_move_mode = true
		quick_move_target = false
		quick_move_index = 0
		quick_notice = ""
		_fill_workshop()
	)
	modes.add_child(move)
	if quick_remove_mode:
		if career.assembly.is_empty():
			quick_notice = "No parts to remove."
		else:
			var selected_part: Dictionary = career.assembly[quick_remove_index]
			var spec: Dictionary = Career.PARTS[selected_part.category][int(selected_part.choice)]
			var remove := _button("Remove %s · refund %d" % [spec.name,career.part_refund(selected_part)])
			remove.pressed.connect(func() -> void:
				quick_notice = _edit_rover(Callable(career,"remove_index").bind(quick_remove_index))
				career.save_game()
				_draw_rover_preview()
				_fill_workshop()
			)
			workshop_controls.add_child(remove)
			var cycle := _button("Select next part")
			cycle.pressed.connect(func() -> void:
				quick_remove_index = (quick_remove_index+1)%career.assembly.size()
				_fill_workshop()
			)
			workshop_controls.add_child(cycle)
	else:
		var axle_row := HFlowContainer.new()
		var axle_positions: Array = []
		for end in [1,-1]:
			var axle: Dictionary = career.chassis_extension_quote(end,axle_frame_choice,axle_wheel_choice)
			if axle.is_empty() or int(axle.x) in axle_positions:
				continue
			axle_positions.append(int(axle.x))
			var extend := _button("%s · %d" % ["Extend front" if end > 0 else "Extend rear",int(axle.cost)])
			extend.disabled = career.coins < int(axle.cost)
			extend.tooltip_text = "Add a frame and two wheels to this end of the rover."
			extend.pressed.connect(func() -> void:
				quick_notice = _edit_rover(Callable(career,"extend_chassis").bind(end,axle_frame_choice,axle_wheel_choice))
				career.save_game()
				_draw_rover_preview()
				_fill_workshop()
			)
			axle_row.add_child(extend)
		if not axle_positions.is_empty():
			workshop_controls.add_child(axle_row)
			var options := _button("Hide axle options" if axle_options_open else "Axle options")
			options.pressed.connect(func() -> void:
				axle_options_open = not axle_options_open
				_fill_workshop()
			)
			workshop_controls.add_child(options)
			if axle_options_open:
				workshop_controls.add_child(_catalog_label("Choose parts for the next extension. Prices above include all three parts."))
				for category in ["frame","drive"]:
					var row := HFlowContainer.new()
					workshop_controls.add_child(row)
					var current: int = axle_frame_choice if category == "frame" else axle_wheel_choice
					for choice in range(-1,Career.PARTS[category].size()):
						var caption := "Match existing" if choice < 0 else str(Career.PARTS[category][choice].name)
						var pick := _button(caption)
						if current == choice:
							pick.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
						pick.pressed.connect(func() -> void:
							if category == "frame":
								axle_frame_choice = choice
							else:
								axle_wheel_choice = choice
							_fill_workshop()
						)
						row.add_child(pick)
		else:
			axle_row.free()
		var categories := HFlowContainer.new()
		workshop_controls.add_child(categories)
		for category in ["frame","drive","sensor","tool"]:
			var choose := _button({"frame":"Frame","drive":"Wheels","sensor":"Sensor","tool":"Tool"}[category])
			if part_category == category:
				choose.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
			choose.pressed.connect(func() -> void:
				part_category = category
				part_choice = quick_tool_choice if category == "tool" else int(quick_part_choices[category])
				guided_index = 0
				quick_notice = ""
				_fill_workshop()
			)
			categories.add_child(choose)
		var variants: Container = HFlowContainer.new() if part_category == "tool" else HBoxContainer.new()
		workshop_controls.add_child(variants)
		for choice in range(Career.PARTS[part_category].size()):
			var spec: Dictionary = Career.PARTS[part_category][choice]
			var category := part_category
			var card := VBoxContainer.new()
			card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			variants.add_child(card)
			var picture := TextureRect.new()
			picture.texture = load("res://assets/part-%s-%d.png" % [category,choice]) as Texture2D
			picture.custom_minimum_size = Vector2(48,54 if portrait else 72)
			picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			picture.mouse_filter = Control.MOUSE_FILTER_STOP
			picture.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
			picture.tooltip_text = "Tap to select or drag to a socket"
			picture.gui_input.connect(_rover_part_pressed.bind(category,choice,picture))
			card.add_child(picture)
			var pick := _button("%s · %d" % [spec.name,spec.cost])
			pick.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			if part_choice == choice:
				pick.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
			pick.pressed.connect(_choose_rover_part.bind(category,choice))
			card.add_child(pick)
		var quote := _guided_attachment_quote(guided_index)
		var price := int(quote.get("cost",Career.PARTS[part_category][part_choice].cost))
		var attach := _button(("Attach wheels · %d coins" if bool(quote.get("paired",false)) else "Attach part · %d coins") % price)
		attach.disabled = guided_slots.is_empty() or career.coins < price
		attach.pressed.connect(func() -> void: _attach_guided_part(guided_index))
		workshop_controls.add_child(attach)
		_add_socket_navigation(workshop_controls)
		if guided_slots.size() > 1 and not socket_tap_place:
			var spot := _button("Next position")
			spot.pressed.connect(func() -> void:
				guided_index = (guided_index+1)%guided_slots.size()
				_fill_workshop()
			)
			workshop_controls.add_child(spot)
	var help := Label.new()
	help.text = quick_notice if not quick_notice.is_empty() else ("Tap a part in the model to select it." if quick_remove_mode else ("Drop a part onto a socket to attach it, or select it and use Attach." if socket_tap_place else "Select a position, then attach the part."))
	if career.active_design_id in career.fleet_ids:
		help.text += " The farm rover keeps working until you test and update it."
	help.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	help.add_theme_color_override("font_color",Color("#536444"))
	workshop_controls.add_child(help)
	var done := _button("Done" if career.ready_rover() else "Return to guided steps")
	done.pressed.connect(func() -> void:
		quick_customizing = false
		quick_notice = ""
		guided_index = 0
		_fill_workshop()
	)
	workshop_controls.add_child(done)

func _choose_rover_part(category: String, choice: int) -> void:
	part_category = category
	part_choice = choice
	if category == "tool":
		quick_tool_choice = choice
	else:
		quick_part_choices[category] = choice
	guided_index = 0
	guided_category = ""
	quick_notice = ""
	_fill_workshop()

func _rover_part_pressed(event: InputEvent, category: String, choice: int, picture: TextureRect) -> void:
	if rover_drag_pointer != -1:
		return
	var pointer := -1
	var local := Vector2.ZERO
	if event is InputEventScreenTouch and event.pressed:
		pointer = event.index
		local = event.position
	elif event is InputEventMouseButton and event.device != InputEvent.DEVICE_ID_EMULATION and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
		pointer = -2
		local = event.position
	else:
		return
	rover_drag_pointer = pointer
	rover_drag_start = picture.get_global_transform_with_canvas() * local
	rover_drag_category = category
	rover_drag_choice = choice
	rover_drag_texture = picture.texture
	rover_drag_active = false
	picture.accept_event()

func _clear_rover_drag() -> void:
	if is_instance_valid(rover_drag_ghost):
		rover_drag_ghost.queue_free()
	rover_drag_ghost = null
	rover_drag_pointer = -1
	rover_drag_active = false
	rover_drag_texture = null

func _handle_rover_drag(event: InputEvent) -> bool:
	if event is InputEventMouse and event.device == InputEvent.DEVICE_ID_EMULATION:
		return rover_drag_pointer >= 0 or Time.get_ticks_msec() < rover_touch_suppress_until
	if rover_drag_pointer == -1:
		return false
	if event.is_action_pressed("ui_cancel"):
		_clear_rover_drag()
		return true
	var point := Vector2.ZERO
	var released := false
	if rover_drag_pointer >= 0:
		if event is InputEventScreenDrag and event.index == rover_drag_pointer:
			point = event.position
		elif event is InputEventScreenTouch and event.index == rover_drag_pointer and not event.pressed:
			point = event.position
			released = true
		else:
			return false
	elif event is InputEventMouseMotion:
		point = event.position
	elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed:
		point = event.position
		released = true
	else:
		return false
	if not rover_drag_active and point.distance_to(rover_drag_start) > 12:
		rover_drag_active = true
		_choose_rover_part(rover_drag_category,rover_drag_choice)
		rover_drag_ghost = TextureRect.new()
		rover_drag_ghost.texture = rover_drag_texture
		rover_drag_ghost.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		rover_drag_ghost.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		rover_drag_ghost.mouse_filter = Control.MOUSE_FILTER_IGNORE
		rover_drag_ghost.size = Vector2(64,64)
		hud.add_child(rover_drag_ghost)
		var price := Label.new()
		price.name = "Price"
		price.position = Vector2(-18,58)
		price.size = Vector2(100,24)
		price.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		price.add_theme_color_override("font_outline_color",Color("#203829"))
		price.add_theme_constant_override("outline_size",5)
		price.mouse_filter = Control.MOUSE_FILTER_IGNORE
		rover_drag_ghost.add_child(price)
	if is_instance_valid(rover_drag_ghost):
		rover_drag_ghost.position = point-Vector2(32,32)
		var target := _rover_preview_point(point)
		var socket := _rover_socket_at(target,36.0) if target != Vector2.INF else -1
		if socket >= 0 and socket != guided_index:
			guided_index = socket
			_refresh_model_preview()
		var quote := _guided_attachment_quote(socket)
		var price := rover_drag_ghost.get_node("Price") as Label
		price.text = "%d coins" % int(quote.cost) if not quote.is_empty() else "Find socket"
		price.add_theme_color_override("font_color",Color("#f5f0dc") if quote.is_empty() or career.coins >= int(quote.cost) else Color("#ff987c"))
	if released:
		var active := rover_drag_active
		var category := rover_drag_category
		var choice := rover_drag_choice
		var touch := rover_drag_pointer >= 0
		var target := _rover_preview_point(point)
		var socket := _rover_socket_at(target,36.0) if target != Vector2.INF else -1
		_clear_rover_drag()
		if touch:
			rover_touch_suppress_until = Time.get_ticks_msec()+150
		if not active:
			_choose_rover_part(category,choice)
		elif socket >= 0:
			var quote := _guided_attachment_quote(socket)
			if not quote.is_empty() and career.coins >= int(quote.cost):
				_attach_guided_part(socket)
			else:
				guided_index = socket
				_fill_workshop()
				_workshop_note("Not enough coins for this part.")
	return true

## Describe the effect of changing this socket using the simulation's own profile.
func _part_swap_effect(index: int, choice: int, baseline: Dictionary) -> String:
	var part: Dictionary = career.assembly[index]
	var category := str(part.category)
	if category == "frame" or category == "drive":
		var proposed: Array = career.assembly.duplicate(true)
		proposed[index].choice = choice
		var profile: Dictionary = career.rover_profile(proposed,career.controller)
		if bool(profile.overloaded):
			return "Overloaded"
		if not bool(profile.stable):
			return "Unstable"
		if category == "frame":
			var capacity_delta := float(profile.capacity)-float(baseline.capacity)
			return "%s%.0f kg load" % ["+" if capacity_delta >= 0 else "",capacity_delta]
		var pull_delta := float(profile.acceleration)-float(baseline.acceleration)
		return "%s%.1f m/s² pull" % ["+" if pull_delta >= 0 else "",pull_delta]
	if category == "sensor":
		return "Color scan" if choice == 0 else "Lidar scan"
	return ["Water crops","Harvest crops","Sow seeds"][choice]

## Pick a fitted part and change its version without rebuilding its sockets.
func _fill_swap_controls() -> void:
	guided_slots.clear()
	if career.assembly.is_empty():
		quick_swap_mode = false
		_fill_workshop()
		return
	quick_remove_index = clampi(quick_remove_index,0,career.assembly.size()-1)
	if swap_preview_index != quick_remove_index:
		swap_preview_index = -1
		swap_preview_choice = -1
	_refresh_model_preview()
	var part: Dictionary = career.assembly[quick_remove_index]
	var category := str(part.category)
	workshop_controls.add_child(_catalog_label("Change a fitted part · %s" % Career.PARTS[category][int(part.choice)].name))
	workshop_controls.add_child(_catalog_label("Tap a part in the preview or choose a category."))
	var categories := HFlowContainer.new()
	workshop_controls.add_child(categories)
	for kind in ["frame","drive","sensor","tool"]:
		var first := -1
		for i in range(career.assembly.size()):
			if career.assembly[i].category == kind:
				first = i
				break
		if first < 0:
			continue
		var select := _button({"frame":"Frame","drive":"Wheels","sensor":"Sensor","tool":"Tool"}[kind])
		if category == kind:
			select.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		select.pressed.connect(func() -> void:
			quick_remove_index = first
			_fill_workshop()
		)
		categories.add_child(select)
	var next := _button("Next fitted part")
	next.pressed.connect(func() -> void:
		quick_remove_index = (quick_remove_index+1)%career.assembly.size()
		_fill_workshop()
	)
	var duplicate := _button("Add another %s" % str(Career.PARTS[category][int(part.choice)].name))
	duplicate.disabled = career.snap_slots(category,int(part.choice)).is_empty()
	duplicate.tooltip_text = "Choose a free socket and review the cost before attaching."
	duplicate.pressed.connect(func() -> void:
		part_category = category
		part_choice = int(part.choice)
		guided_index = 0
		quick_swap_mode = false
		quick_remove_mode = false
		quick_move_mode = false
		swap_preview_index = -1
		swap_preview_choice = -1
		quick_duplicate_mode = true
		quick_notice = ""
		_fill_workshop()
	)
	var choices := GridContainer.new()
	choices.columns = mini(3,Career.PARTS[category].size())
	choices.add_theme_constant_override("h_separation",6)
	workshop_controls.add_child(choices)
	var baseline: Dictionary = career.rover_profile(career.assembly,career.controller)
	for choice in range(Career.PARTS[category].size()):
		var spec: Dictionary = Career.PARTS[category][choice]
		var quote: Dictionary = career.replacement_quote(quick_remove_index,choice)
		var tile := PanelContainer.new()
		tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var selected := choice == swap_preview_choice if swap_preview_index == quick_remove_index else choice == int(part.choice)
		var tile_style := _style(Color("#edc45e") if selected else Color("#e5e9d6"),12)
		tile_style.content_margin_left = 5
		tile_style.content_margin_right = 5
		tile.add_theme_stylebox_override("panel",tile_style)
		choices.add_child(tile)
		var card := VBoxContainer.new()
		card.add_theme_constant_override("separation",2)
		tile.add_child(card)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/part-%s-%d.png" % [category,choice]) as Texture2D
		picture.custom_minimum_size.y = 48 if portrait else 64
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		card.add_child(picture)
		var option := _button(str(spec.name))
		option.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_compact_blend_card_button(option)
		option.pressed.connect(func() -> void:
			swap_preview_index = quick_remove_index
			swap_preview_choice = choice
			_fill_workshop()
		)
		_picture_selects(picture,option)
		card.add_child(option)
		var net := int(quote.get("cost",0))-int(quote.get("refund",0))
		var price := _catalog_label("Fitted" if quote.is_empty() else ("%d coins" % net if net >= 0 else "%d refund" % -net))
		price.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		card.add_child(price)
		var impact := _catalog_label(_part_swap_effect(quick_remove_index,choice,baseline))
		impact.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		impact.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		impact.add_theme_font_size_override("font_size",13)
		card.add_child(impact)
	if swap_preview_index == quick_remove_index and swap_preview_choice >= 0:
		var quote: Dictionary = career.replacement_quote(quick_remove_index,swap_preview_choice)
		if not quote.is_empty():
			var proposed: Array = career.assembly.duplicate(true)
			proposed[quick_remove_index].choice = swap_preview_choice
			var profile: Dictionary = career.rover_profile(proposed,career.controller)
			workshop_controls.add_child(_catalog_label("Preview · %.0f kg · %.1f m/s²" % [profile.mass,profile.acceleration]))
			if bool(profile.overloaded) or not bool(profile.stable):
				workshop_controls.add_child(_catalog_label("This change overloads the frame or makes the rover unstable."))
			var apply := _button("Fit part · pay %d, refund %d" % [quote.cost,quote.refund])
			apply.disabled = int(quote.balance) < 0
			apply.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
			apply.pressed.connect(func() -> void:
				quick_notice = _edit_rover(Callable(career,"replace_part").bind(quick_remove_index,swap_preview_choice))
				swap_preview_index = -1
				swap_preview_choice = -1
				career.save_game()
				_draw_rover_preview()
				_fill_workshop()
				_workshop_note(quick_notice)
			)
			workshop_controls.add_child(apply)
			if apply.disabled:
				workshop_controls.add_child(_catalog_label("Need %d more coins." % -int(quote.balance)))
	var part_actions := HBoxContainer.new()
	workshop_controls.add_child(part_actions)
	_compact_button(next)
	_compact_button(duplicate)
	next.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	duplicate.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	part_actions.add_child(next)
	part_actions.add_child(duplicate)
	var edit := _button("Add, move or remove parts")
	edit.pressed.connect(func() -> void:
		quick_swap_mode = false
		_fill_workshop()
	)
	workshop_controls.add_child(edit)
	var done := _button("Back to machine")
	done.pressed.connect(func() -> void:
		quick_swap_mode = false
		quick_customizing = false
		_fill_workshop()
	)
	workshop_controls.add_child(done)

## Copy a fitted part onto a free socket using the normal placement rules.
func _fill_duplicate_rover_part() -> void:
	guided_slots = career.snap_slots(part_category,part_choice)
	guided_index = clampi(guided_index,0,maxi(0,guided_slots.size()-1))
	_refresh_model_preview()
	var spec: Dictionary = Career.PARTS[part_category][part_choice]
	workshop_controls.add_child(_catalog_label("Add another %s" % spec.name))
	workshop_controls.add_child(_catalog_label("Tap a green socket on the model. Gold is the selected position." if not guided_slots.is_empty() else "No free socket fits this part."))
	var quote := _guided_attachment_quote(guided_index)
	if not quote.is_empty():
		var slot: Vector2i = guided_slots[guided_index]
		var slots: Array = [slot]
		if bool(quote.paired):
			var pair: Dictionary = career.wheel_pair_quote(part_choice,slot)
			slots = pair.slots
		var proposed: Array = career.assembly.duplicate(true)
		for socket in slots:
			proposed.append({"category":part_category,"choice":part_choice,"x":socket.x,"z":socket.y})
		var profile: Dictionary = career.rover_profile(proposed,career.controller)
		workshop_controls.add_child(_catalog_label("After attachment · %.0f kg / %.0f kg capacity" % [float(profile.mass),float(profile.capacity)]))
		if bool(profile.overloaded) or not bool(profile.stable):
			workshop_controls.add_child(_catalog_label("This position may overload or unbalance the rover. Try another socket."))
	var attach := _button(("Attach wheels · %d coins" if bool(quote.get("paired",false)) else "Attach part · %d coins") % int(quote.get("cost",0)))
	attach.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	attach.disabled = quote.is_empty() or career.coins < int(quote.get("cost",0))
	attach.pressed.connect(func() -> void:
		quick_duplicate_mode = false
		quick_swap_mode = true
		_attach_guided_part(guided_index)
	)
	workshop_controls.add_child(attach)
	_add_socket_navigation(workshop_controls)
	if guided_slots.size() > 1:
		var next := _button("Next socket")
		next.pressed.connect(func() -> void:
			guided_index = (guided_index+1)%guided_slots.size()
			_fill_workshop()
		)
		workshop_controls.add_child(next)
	var cancel := _button("Cancel")
	cancel.pressed.connect(func() -> void:
		quick_duplicate_mode = false
		quick_swap_mode = true
		_fill_workshop()
	)
	workshop_controls.add_child(cancel)

## Optional focus mode keeps directional input on the model while choosing a
## socket. Confirming the actual edit remains a separate button.
func _add_socket_navigation(parent: Container) -> void:
	if guided_slots.size() < 2 or not is_instance_valid(preview_camera):
		return
	var button := _button("Done selecting" if socket_navigation else "Navigate sockets")
	button.tooltip_text = "Use arrow keys or the D-pad to select a socket"
	button.pressed.connect(_set_socket_navigation.bind(not socket_navigation))
	parent.add_child(button)
	socket_navigation_button = button
	if socket_navigation:
		parent.add_child(_catalog_label("Arrows / D-pad choose a socket · A or B returns to controls."))

func _set_socket_navigation(enabled: bool) -> void:
	socket_navigation = enabled
	socket_stick_latched = false
	socket_navigation_button = null
	_fill_workshop()
	if is_instance_valid(socket_navigation_button):
		socket_navigation_button.grab_focus()

func _navigate_rover_socket(direction: Vector2) -> void:
	if guided_index < 0 or guided_index >= guided_slots.size() or not is_instance_valid(preview_camera) or not is_instance_valid(preview_pivot):
		return
	var origin := preview_camera.unproject_position(preview_pivot.to_global(_snap_position(guided_slots[guided_index])))
	var best := guided_index
	var score := INF
	for i in range(guided_slots.size()):
		if i == guided_index:
			continue
		var point := preview_camera.unproject_position(preview_pivot.to_global(_snap_position(guided_slots[i])))
		var delta := point-origin
		var forward := delta.dot(direction)
		if forward < 0.5:
			continue
		var distance := forward + absf(delta.cross(direction))*2.0
		if distance < score:
			score = distance
			best = i
	if best != guided_index:
		guided_index = best
		socket_navigation_button = null
		_fill_workshop()
		if is_instance_valid(socket_navigation_button):
			socket_navigation_button.grab_focus()

func _handle_socket_navigation(event: InputEvent) -> bool:
	if not socket_navigation:
		return false
	if not is_instance_valid(overlay) or guided_slots.size() < 2:
		socket_navigation = false
		return false
	if event.is_action_pressed("ui_cancel") or event.is_action_pressed("ui_accept"):
		_set_socket_navigation(false)
		return true
	var direction := Vector2.ZERO
	if event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_LEFT: direction = Vector2.LEFT
			KEY_RIGHT: direction = Vector2.RIGHT
			KEY_UP: direction = Vector2.UP
			KEY_DOWN: direction = Vector2.DOWN
	elif event is InputEventJoypadButton and event.pressed:
		match event.button_index:
			JOY_BUTTON_DPAD_LEFT: direction = Vector2.LEFT
			JOY_BUTTON_DPAD_RIGHT: direction = Vector2.RIGHT
			JOY_BUTTON_DPAD_UP: direction = Vector2.UP
			JOY_BUTTON_DPAD_DOWN: direction = Vector2.DOWN
	elif event is InputEventJoypadMotion and event.axis in [JOY_AXIS_LEFT_X,JOY_AXIS_LEFT_Y]:
		var stick := Vector2(Input.get_joy_axis(event.device,JOY_AXIS_LEFT_X),Input.get_joy_axis(event.device,JOY_AXIS_LEFT_Y))
		if event.axis == JOY_AXIS_LEFT_X:
			stick.x = event.axis_value
		else:
			stick.y = event.axis_value
		if stick.length() < 0.35:
			socket_stick_latched = false
		elif stick.length() > 0.65 and not socket_stick_latched:
			socket_stick_latched = true
			direction = Vector2(signf(stick.x),0) if absf(stick.x) > absf(stick.y) else Vector2(0,signf(stick.y))
		return true
	if direction != Vector2.ZERO:
		_navigate_rover_socket(direction)
		return true
	return false

func _fill_move_controls() -> void:
	guided_slots.clear()
	if career.assembly.is_empty():
		quick_move_mode = false
		_fill_quick_customize()
		return
	quick_move_index = clampi(quick_move_index,0,career.assembly.size()-1)
	var part: Dictionary = career.assembly[quick_move_index]
	part_category = str(part.category)
	part_choice = int(part.choice)
	if quick_move_target:
		guided_slots = career.move_slots(quick_move_index)
		guided_index = clampi(guided_index,0,maxi(0,guided_slots.size()-1))
	_refresh_model_preview()
	var title := _catalog_label("Move %s" % Career.PARTS[part_category][part_choice].name)
	workshop_controls.add_child(title)
	if not quick_move_target:
		workshop_controls.add_child(_catalog_label("Drag a part to a green socket, or tap a part to select it."))
		var cycle := _button("Next part")
		cycle.pressed.connect(func() -> void:
			quick_move_index = (quick_move_index+1)%career.assembly.size()
			_fill_workshop()
		)
		workshop_controls.add_child(cycle)
		var choose := _button("Choose destination")
		choose.pressed.connect(func() -> void:
			quick_move_target = true
			guided_index = 0
			_fill_workshop()
		)
		workshop_controls.add_child(choose)
	else:
		workshop_controls.add_child(_catalog_label("Tap a green marker to choose a valid position." if not guided_slots.is_empty() else "This part has attachments or no valid destination."))
		_add_socket_navigation(workshop_controls)
		if not guided_slots.is_empty():
			var slot := guided_slots[guided_index]
			var cost: int = career.move_cost(quick_move_index,slot)
			var projected := career.rover_profile(_guided_projected_parts(guided_index),career.controller)
			workshop_controls.add_child(_catalog_label("After move · %s" % _balance_summary(projected)))
			var confirm := _button("Move · %d coins" % cost if cost > 0 else ("Move · refund %d" % -cost if cost < 0 else "Move · free"))
			confirm.disabled = career.coins < cost
			confirm.pressed.connect(func() -> void:
				quick_notice = _edit_rover(Callable(career,"move_part").bind(quick_move_index,guided_slots[guided_index]))
				if quick_notice == "Part moved.":
					quick_move_index = career.assembly.size()-1
				career.save_game()
				_draw_rover_preview()
				quick_move_target = false
				_fill_workshop()
			)
			workshop_controls.add_child(confirm)
			var next := _button("Next position")
			next.disabled = guided_slots.size() < 2
			next.pressed.connect(func() -> void:
				guided_index = (guided_index+1)%guided_slots.size()
				_fill_workshop()
			)
			workshop_controls.add_child(next)
	var back := _button("Back")
	back.pressed.connect(func() -> void:
		if quick_move_target:
			quick_move_target = false
		else:
			quick_move_mode = false
		_fill_workshop()
	)
	workshop_controls.add_child(back)
	if not quick_notice.is_empty():
		workshop_controls.add_child(_catalog_label(quick_notice))

const BLOCK_LABELS := {"drive":"Drive 3.5 m","scan":"Auto scan","vision":"Camera color scan","lidar":"Lidar range scan","wait":"Wait 0.6 s","dry":"Only work when dry","work":"Use farm tool","stop":"Stop"}

func _save_program() -> void:
	# Keep controller focus on the same setting when the editor redraws.
	var owner := get_viewport().gui_get_focus_owner()
	var focus_id := str(owner.name) if owner != null else ""
	career.save_game()
	_draw_rover_preview()
	_update_hud()
	_fill_workshop()
	if focus_id.begins_with("Behavior_") or focus_id.begins_with("Priority_"):
		var target := workshop_controls.find_child(focus_id,true,false) as Control
		if target != null and target.is_visible_in_tree() and target.get_focus_mode_with_override() != Control.FOCUS_NONE:
			target.grab_focus()

func _leave_program_editor() -> void:
	program_editing = false
	program_advanced = false
	behavior_details_open = false
	if program_from_quick:
		quick_builder = true
		program_from_quick = false
	_fill_workshop()

func _behavior_preset() -> String:
	var timing := career.program.duplicate()
	timing.erase("work")
	var normalized: Array = []
	for block in timing:
		if block == "dry":
			continue
		var step := "scan" if block in Career.SCAN_BLOCKS else str(block)
		if step == "scan" and not normalized.is_empty() and normalized.back() == "scan":
			continue
		normalized.append(step)
	timing = normalized
	if timing == Career.DEFAULT_PROGRAM:
		return "immediate"
	if timing == ["drive","scan","wait","stop"]:
		return "pause"
	return "custom"

func _set_daily_work(enabled: bool) -> void:
	if enabled and not career.program.has("work") and career.program.size() < 6:
		career.program.insert(career.program.size()-1,"work")
	elif not enabled and career.program.has("work"):
		career.program.erase("work")
	else:
		return
	_save_program()

## Build a valid schedule in one step while preserving the fitted scan sequence.
func _schedule_program(mode: String) -> Array:
	var next := career.program.duplicate()
	next.erase("work")
	next.erase("dry")
	if next.is_empty() or next.back() != "stop":
		return []
	if mode == "rain":
		next.insert(next.size()-1,"dry")
	if mode in ["daily","rain"]:
		next.insert(next.size()-1,"work")
	return next if career.program_is_valid(next) else []

func _set_work_schedule(mode: String) -> void:
	var next := _schedule_program(mode)
	if not next.is_empty() and next != career.program:
		career.program = next
		_save_program()

## Expose the common behavior before testing or buying a rover.
func _add_daily_work_control(parent: Container) -> void:
	var daily := CheckButton.new()
	daily.name = "Behavior_Daily"
	daily.text = "Work automatically each day"
	daily.button_pressed = career.program.has("work")
	daily.disabled = not daily.button_pressed and career.program.size() >= 6
	daily.add_theme_color_override("font_color",Color("#203829"))
	daily.toggled.connect(_set_daily_work)
	parent.add_child(daily)
	parent.add_child(_catalog_label("Uses fuel and seeds when needed. Test again after changing behavior." if daily.button_pressed else "On command: select a plot to send the rover."))

func _set_behavior_preset(preset: String) -> void:
	if _behavior_preset() == preset:
		return
	var daily := career.program.has("work")
	var dry_only := career.program.has("dry")
	var scans: Array = []
	for block in career.program:
		if block in Career.SCAN_BLOCKS:
			scans.append(str(block))
	if scans.is_empty():
		scans.append("scan")
	var next: Array = ["drive"]
	next.append_array(scans)
	if preset == "pause":
		next.append("wait")
	if dry_only:
		next.append("dry")
	if daily:
		next.append("work")
	next.append("stop")
	if not career.program_is_valid(next):
		return
	career.program = next
	_save_program()

## A rain guard pauses work without changing the fitted hardware.
func _set_rain_guard(enabled: bool) -> void:
	var next := career.program.duplicate()
	next.erase("dry")
	if enabled:
		var index := next.find("work") if next.has("work") else next.size()-1
		next.insert(index,"dry")
	if next.size() <= 6 and career.program_is_valid(next) and next != career.program:
		career.program = next
		_save_program()

func _set_scan_mode(mode: String) -> void:
	var first := -1
	var next: Array = []
	for block in career.program:
		if block in Career.SCAN_BLOCKS:
			if first < 0:
				first = next.size()
		else:
			next.append(block)
	if first < 0:
		return
	var scans: Array = ["vision","lidar"] if mode == "both" else [mode]
	for block in scans:
		if career.sensor_for(career.assembly,str(block)) == "none":
			return
	for i in range(scans.size()):
		next.insert(first+i,scans[i])
	if next != career.program and career.program_is_valid(next):
		career.program = next
		_save_program()

## Keep the simple controls for a single scan or a consecutive camera/lidar
## pair. More complex sequences stay in the block editor.
func _simple_scan_mode() -> String:
	var scans: Array = []
	var positions: Array = []
	for i in range(career.program.size()):
		if career.program[i] in Career.SCAN_BLOCKS:
			scans.append(career.program[i])
			positions.append(i)
	if scans.size() == 1:
		return str(scans[0])
	if scans.size() == 2 and positions[1] == positions[0]+1 and scans.has("vision") and scans.has("lidar"):
		return "both"
	return ""

## The common controls keep a valid sequence. The block editor remains available
## for designs that need a custom sequence.
## Shared schedule controls for a new kit and the behavior editor.
func _add_work_schedule_choices(parent: Container) -> void:
	parent.add_child(_catalog_label("When should this rover work?"))
	var modes := HBoxContainer.new()
	parent.add_child(modes)
	var current := "rain" if career.program.has("work") and career.program.has("dry") else ("daily" if career.program.has("work") else "command")
	for schedule in ["command","daily","rain"]:
		var mode := _button({"command":"On command","daily":"Every day","rain":"Dry days"}[schedule])
		mode.name = "Behavior_Mode_" + str(schedule)
		mode.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if current == schedule:
			mode.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		mode.disabled = _schedule_program(str(schedule)).is_empty()
		mode.pressed.connect(_set_work_schedule.bind(str(schedule)))
		modes.add_child(mode)
	var explanation := {
		"command":"Select a plot to send the rover.",
		"daily":"Works each day using fuel and seeds when needed.",
		"rain":"Works each day in dry weather and pauses in rain."}
	parent.add_child(_catalog_label(str(explanation[current])))

func _fill_simple_behavior() -> void:
	_add_work_schedule_choices(workshop_controls)
	var details := _button("Hide settings" if behavior_details_open else "Sensors, speed & job order")
	details.pressed.connect(func() -> void:
		behavior_details_open = not behavior_details_open
		_fill_workshop()
	)
	workshop_controls.add_child(details)
	if not behavior_details_open:
		var back := _button("Back to build")
		back.pressed.connect(_leave_program_editor)
		workshop_controls.add_child(back)
		return
	if career.program.has("work"):
		_fill_job_priorities()
	var scan_mode := _simple_scan_mode()
	if not scan_mode.is_empty():
		workshop_controls.add_child(_catalog_label("Scan sensor"))
		var sensors := HFlowContainer.new()
		workshop_controls.add_child(sensors)
		for mode in ["scan","vision","lidar","both"]:
			var option := _button({"scan":"Auto","vision":"Camera","lidar":"Lidar","both":"Both"}[mode])
			option.name = "Behavior_Sensor_" + str(mode)
			if mode == "both":
				option.disabled = career.sensor_for(career.assembly,"vision") == "none" or career.sensor_for(career.assembly,"lidar") == "none" or (scan_mode != "both" and career.program.size() >= 6)
			else:
				option.disabled = career.sensor_for(career.assembly,mode) == "none"
			if scan_mode == mode:
				option.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
			option.pressed.connect(func() -> void: _set_scan_mode(str(mode)))
			sensors.add_child(option)
		workshop_controls.add_child(_catalog_label("Both scans in order. Either detection can authorize work." if scan_mode == "both" else "Auto prefers lidar. Cameras read color; lidar measures distance."))
		var weather: int = career.weather_for_day(career.day)
		var fitted := career.sensor_for(career.assembly,scan_mode) if scan_mode != "both" else "lidar"
		var usable := not career.program_sensor(career.assembly,career.program,weather).is_empty()
		var status := "No matching sensor fitted." if fitted == "none" else ("%s range %.2f m · %s" % [
			fitted.capitalize(),Sensors.effective_range(weather,fitted == "lidar"),
			"Can scan plots" if usable else "Too short to scan plots"])
		if scan_mode == "both":
			status = "Camera %.2f m · Lidar %.2f m · %s" % [Sensors.effective_range(weather,false),Sensors.effective_range(weather,true),
				"Can scan plots" if usable else "Too short to scan plots"]
		var scan_status := _catalog_label("Today · " + status)
		scan_status.add_theme_color_override("font_color",Color("#365c38") if usable else Color("#8b4b27"))
		workshop_controls.add_child(scan_status)
	var rain_guard := CheckButton.new()
	rain_guard.name = "Behavior_RainGuard"
	rain_guard.text = "Pause work in rain"
	rain_guard.button_pressed = career.program.has("dry")
	rain_guard.disabled = not rain_guard.button_pressed and career.program.size() >= 6
	rain_guard.add_theme_color_override("font_color",Color("#203829"))
	rain_guard.toggled.connect(_set_rain_guard)
	workshop_controls.add_child(rain_guard)
	workshop_controls.add_child(_catalog_label("Rain stops the tool before work; the rover can work again in dry weather." if rain_guard.button_pressed else "Enable to keep the tool idle on rainy days."))
	workshop_controls.add_child(_catalog_label("Travel speed"))
	var speeds := HBoxContainer.new()
	workshop_controls.add_child(speeds)
	for mode in ["steady","eco"]:
		var speed := _button("Normal" if mode == "steady" else "Slow")
		speed.name = "Behavior_Speed_" + str(mode)
		speed.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if career.controller == mode:
			speed.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		speed.pressed.connect(func() -> void:
			if career.controller != mode:
				career.controller = str(mode)
				_save_program()
		)
		speeds.add_child(speed)
	workshop_controls.add_child(_catalog_label("After scanning"))
	var timing := HBoxContainer.new()
	workshop_controls.add_child(timing)
	var preset := _behavior_preset()
	for choice in ["immediate","pause"]:
		var option := _button("Work now" if choice == "immediate" else "Pause 0.6 s")
		option.name = "Behavior_Timing_" + str(choice)
		option.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if preset == choice:
			option.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		option.pressed.connect(func() -> void: _set_behavior_preset(str(choice)))
		timing.add_child(option)
	var summary := "Drive → Scan → Stop" if preset == "immediate" else ("Drive → Scan → Wait → Stop" if preset == "pause" else "Custom sequence active. Choosing a timing preset replaces it.")
	if preset != "custom":
		summary += " · Daily work enabled" if career.program.has("work") else " · Work on command"
	workshop_controls.add_child(_catalog_label(summary))
	var blocks := _button("Edit blocks")
	blocks.pressed.connect(func() -> void:
		program_draft = career.program.duplicate()
		program_draft_controller = career.controller
		program_advanced = true
		_fill_workshop()
	)
	workshop_controls.add_child(blocks)
	var back := _button("Back to build")
	back.pressed.connect(_leave_program_editor)
	workshop_controls.add_child(back)

## Set the first job directly; the remaining tools retain their relative order.
func _fill_job_priorities() -> void:
	var order: Array = career.design_job_order(career.active_design_id)
	workshop_controls.add_child(_catalog_label("Daily jobs"))
	workshop_controls.add_child(_catalog_label("Jobs use fuel and seeds. The rover works in this order when funds are limited."))
	var names := {"water":"Water","harvest":"Harvest","plant":"Seed"}
	var tools := {"water":0,"harvest":1,"plant":2}
	for index in range(order.size()):
		var job := str(order[index])
		var row := HBoxContainer.new()
		workshop_controls.add_child(row)
		var icon := TextureRect.new()
		icon.texture = load("res://assets/part-tool-%d.png" % int(tools[job])) as Texture2D
		icon.custom_minimum_size = Vector2(42,36)
		icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
		row.add_child(icon)
		var label := Label.new()
		label.text = "%d. %s" % [index+1,names[job]]
		label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		label.add_theme_color_override("font_color",Color("#203829"))
		row.add_child(label)
		if index == 0:
			var first := _catalog_label("First")
			row.add_child(first)
		else:
			var priority := _button("Do first")
			priority.name = "Priority_" + job
			priority.tooltip_text = "Move %s to the front of the daily queue" % names[job]
			priority.pressed.connect(func() -> void:
				career.move_design_job(index,0)
				_save_program()
				var focused := workshop_controls.find_child("Priority_" + str(order[0]),true,false) as Button
				if focused != null:
					focused.grab_focus()
			)
			row.add_child(priority)
			if index > 1:
				var up := _button("Up")
				up.pressed.connect(func() -> void:
					career.move_design_job(index,index-1)
					_save_program()
				)
				row.add_child(up)

func _fill_program_editor() -> void:
	var title := Label.new()
	title.text = "Rover program" if program_advanced else "Machine behavior"
	title.add_theme_font_size_override("font_size",22)
	title.add_theme_color_override("font_color",Color("#203829"))
	workshop_controls.add_child(title)
	if not program_advanced:
		_fill_simple_behavior()
		return
	var help := Label.new()
	help.text = "Blocks run from top to bottom. Drive travels, Scan checks the plot and Work uses the tool. Adding Work also enables daily shifts. Without it, the tool runs when you command the rover. Apply a valid draft to save it."
	help.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	help.add_theme_color_override("font_color",Color("#536444"))
	workshop_controls.add_child(help)
	var speed := _button("Speed: %s" % program_draft_controller.capitalize())
	speed.pressed.connect(func() -> void:
		program_draft_controller = "eco" if program_draft_controller == "steady" else "steady"
		_fill_workshop()
	)
	workshop_controls.add_child(speed)
	for index in range(program_draft.size()):
		var block: String = program_draft[index]
		var row := HBoxContainer.new()
		workshop_controls.add_child(row)
		var label := Label.new()
		label.text = "%d. %s" % [index+1,BLOCK_LABELS[block]]
		label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		label.add_theme_color_override("font_color",Color("#203829"))
		row.add_child(label)
		if block == "stop":
			continue
		var up := _button("Up")
		up.disabled = index == 0
		up.pressed.connect(func() -> void:
			var moved: String = program_draft.pop_at(index)
			program_draft.insert(index-1,moved)
			_fill_workshop()
		)
		row.add_child(up)
		var down := _button("Down")
		down.disabled = index >= program_draft.size()-2
		down.pressed.connect(func() -> void:
			var moved: String = program_draft.pop_at(index)
			program_draft.insert(index+1,moved)
			_fill_workshop()
		)
		row.add_child(down)
		var remove := _button("X")
		remove.pressed.connect(func() -> void:
			program_draft.remove_at(index)
			_fill_workshop()
		)
		row.add_child(remove)
	var add_row := HFlowContainer.new()
	workshop_controls.add_child(add_row)
	for block in ["drive","scan","vision","lidar","wait","dry","work"]:
		var add := _button("+ " + str(BLOCK_LABELS[block]))
		add.disabled = program_draft.size() >= 6
		add.pressed.connect(func() -> void:
			program_draft.insert(maxi(0,program_draft.size()-1),block)
			_fill_workshop()
		)
		add_row.add_child(add)
	var status := Label.new()
	status.text = "Ready to apply." if career.program_is_valid(program_draft) else "Use Drive, Scan and a final Stop. Put Work after Scan."
	status.add_theme_color_override("font_color",Color("#536444"))
	workshop_controls.add_child(status)
	var actions := HBoxContainer.new()
	workshop_controls.add_child(actions)
	var reset := _button("Default")
	reset.pressed.connect(func() -> void:
		program_draft = Career.DEFAULT_PROGRAM.duplicate()
		program_draft_controller = "steady"
		_fill_workshop()
	)
	actions.add_child(reset)
	var apply := _button("Apply")
	apply.disabled = not career.program_is_valid(program_draft)
	apply.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	apply.pressed.connect(func() -> void:
		career.program = program_draft.duplicate()
		career.controller = program_draft_controller
		program_advanced = false
		_save_program()
	)
	actions.add_child(apply)
	var back := _button("Cancel")
	back.pressed.connect(func() -> void:
		program_advanced = false
		_fill_workshop()
	)
	actions.add_child(back)

func _fill_snap_controls() -> void:
	var hint := Label.new()
	var cost := int(Career.PARTS[part_category][part_choice].cost)
	if not guided_slots.is_empty():
		var slot: Vector2i = guided_slots[guided_index]
		cost = career.part_price(part_category,part_choice,slot.x,slot.y)
	hint.text = ("Need %d more coins." % (cost-career.coins) if career.coins < cost else "Tap a dot or use Next spot.") if not guided_slots.is_empty() else "No open spots for this part. Choose another type or add a frame."
	hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hint.add_theme_color_override("font_color",Color("#536444"))
	workshop_controls.add_child(hint)
	var row := HBoxContainer.new()
	workshop_controls.add_child(row)
	var next := _button("Next spot · %d/%d" % [guided_index+1,guided_slots.size()] if not guided_slots.is_empty() else "Next spot")
	next.disabled = guided_slots.size() < 2
	next.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	next.pressed.connect(func() -> void:
		guided_index = (guided_index+1)%guided_slots.size()
		_fill_workshop()
	)
	row.add_child(next)
	var attach := _button("Attach · %d coins" % cost)
	attach.disabled = guided_slots.is_empty() or career.coins < cost
	attach.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	attach.pressed.connect(func() -> void:
		if guided_slots.is_empty():
			return
		var slot := guided_slots[guided_index]
		var note: String = _edit_rover(Callable(career,"place").bind(part_category,part_choice,slot.x,slot.y))
		career.save_game()
		_draw_rover_preview()
		if note == "Part attached.":
			part_category = career.suggested_category()
			part_choice = 0
			guided_index = 0
		_fill_workshop()
		_workshop_note(note)
	)
	row.add_child(attach)

func _close_plan_world_preview() -> void:
	if not is_instance_valid(plan_world_preview):
		return
	plan_world_preview.get_parent().remove_child(plan_world_preview)
	plan_world_preview.queue_free()
	plan_world_preview = null
	plan_preview_root = null
	farm_focus = plan_old_focus
	farm_zoom = plan_old_zoom
	if plan_old_hud.size() == 3:
		top_panel.visible = plan_old_hud[0]
		level_progress.visible = plan_old_hud[1]
		bottom_panel.visible = plan_old_hud[2]
	plan_old_hud.clear()
	_apply_farm_camera()

func _close_workshop() -> void:
	socket_navigation = false
	socket_stick_latched = false
	socket_navigation_button = null
	region_picker_open = false
	_clear_rover_drag()
	_close_plan_world_preview()
	project_detail_slot = -1
	project_cancel_confirm = false
	project_detail_label = null
	project_detail_bar = null
	project_detail_rush = null
	blend_panel_open = false
	blend_job_labels.clear()
	_close_build_editor()
	catalog_open = false
	catalog_hub = false
	catalog_project_tags.clear()
	catalog_rush_buttons.clear()
	panel_is_workshop = false
	if is_instance_valid(overlay):
		hud.remove_child(overlay)
		overlay.queue_free()
		overlay = null
	if is_instance_valid(shade):
		hud.remove_child(shade)
		shade.queue_free()
		shade = null
	if is_instance_valid(top_panel):
		top_panel.focus_behavior_recursive = Control.FOCUS_BEHAVIOR_DISABLED if not build_kind.is_empty() else Control.FOCUS_BEHAVIOR_INHERITED
	if is_instance_valid(bottom_panel):
		bottom_panel.focus_behavior_recursive = Control.FOCUS_BEHAVIOR_INHERITED
	if is_instance_valid(build_ui):
		build_ui.focus_behavior_recursive = Control.FOCUS_BEHAVIOR_INHERITED
	if is_instance_valid(placement_drawer):
		placement_drawer.focus_behavior_recursive = Control.FOCUS_BEHAVIOR_INHERITED
	if is_instance_valid(focus_return) and focus_return.is_visible_in_tree() and focus_return.get_focus_mode_with_override() != Control.FOCUS_NONE:
		focus_return.grab_focus()
	focus_return = null

## Controller input is handled before GUI focus consumes the farm shortcuts.
## Menus retain Godot's normal focus navigation.
func _farm_shortcut(event: InputEvent) -> bool:
	if _handle_socket_navigation(event):
		return true
	if rover_target_id > 0 and not is_instance_valid(overlay):
		if event.is_action_pressed("ui_cancel"):
			_end_rover_target()
			return true
		if event is InputEventKey and event.pressed and not event.echo and event.keycode in [KEY_Q,KEY_TAB]:
			_cycle_rover_target()
			return true
		if event is InputEventJoypadButton and event.pressed and event.button_index == JOY_BUTTON_RIGHT_SHOULDER:
			_cycle_rover_target()
			return true
		if event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_E:
			_confirm_rover_target()
			return true
		if event is InputEventJoypadButton and event.pressed and event.button_index == JOY_BUTTON_A:
			_confirm_rover_target()
			return true
		return event is InputEventKey or event is InputEventJoypadButton
	if upgrade_preview_slot >= 0 and not is_instance_valid(overlay):
		if event.is_action_pressed("ui_cancel"):
			_clear_upgrade_preview()
			_update_hud()
			return true
		if event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_E:
			_confirm_upgrade_preview()
			return true
		if event is InputEventJoypadButton and event.pressed and event.button_index == JOY_BUTTON_A:
			_confirm_upgrade_preview()
			return true
		return event is InputEventKey or event is InputEventJoypadButton
	if layout_editing and build_kind.is_empty():
		if event.is_action_pressed("ui_cancel"):
			_end_layout_mode()
			return true
		if event is InputEventKey and event.pressed and not event.echo and event.ctrl_pressed and event.keycode == KEY_Z:
			_undo_layout_move()
			return true
		if event is InputEventJoypadButton and event.pressed and event.button_index == JOY_BUTTON_LEFT_SHOULDER:
			_undo_layout_move()
			return true
		return false
	if event is InputEventJoypadMotion:
		if absf(event.axis_value) > 0.25:
			controller_device = event.device
		return false
	if event is InputEventJoypadButton and event.pressed:
		controller_device = event.device
	if is_instance_valid(overlay) or not pending_hint.is_empty() or driving:
		return false
	if not build_kind.is_empty() and not build_moving:
		if event is InputEventJoypadButton and event.pressed:
			if event.button_index == JOY_BUTTON_RIGHT_SHOULDER or (placement_pad_edit and event.button_index == JOY_BUTTON_B):
				_focus_placement_drawer()
				return true
			if placement_pad_edit:
				return false
		if event is InputEventKey and event.pressed and not event.echo and not event.ctrl_pressed and not event.alt_pressed and not event.meta_pressed:
			if event.keycode == KEY_D:
				_focus_placement_drawer()
				return true
			if placement_pad_edit:
				if event.keycode == KEY_ESCAPE:
					_focus_placement_drawer()
					return true
				return false
	if not build_kind.is_empty() and event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_Z and (event.ctrl_pressed or event.meta_pressed):
		_undo_build_position()
		return true
	if event is InputEventJoypadButton and event.pressed:
		var button: JoyButton = event.button_index
		if plot_group_mode:
			match button:
				JOY_BUTTON_A: _apply_plot_group()
				JOY_BUTTON_B: _end_plot_group()
				JOY_BUTTON_X: _toggle_group_plot(selected)
				JOY_BUTTON_Y: _toggle_all_group_plots()
				JOY_BUTTON_LEFT_SHOULDER: _cycle_open_plot(-1)
				JOY_BUTTON_RIGHT_SHOULDER: _cycle_open_plot(1)
				JOY_BUTTON_DPAD_LEFT: _select_direction(Vector2.LEFT)
				JOY_BUTTON_DPAD_RIGHT: _select_direction(Vector2.RIGHT)
				JOY_BUTTON_DPAD_UP: _select_direction(Vector2.UP)
				JOY_BUTTON_DPAD_DOWN: _select_direction(Vector2.DOWN)
				_: return false
			return true
		if not build_kind.is_empty():
			match button:
				JOY_BUTTON_A:
					if not build_confirm.disabled:
						build_confirm.pressed.emit()
				JOY_BUTTON_B: _end_placement()
				JOY_BUTTON_X:
					_rotate_placement()
				JOY_BUTTON_Y: _cycle_placement()
				JOY_BUTTON_LEFT_SHOULDER: _undo_build_position()
				JOY_BUTTON_DPAD_LEFT: _nudge_placement(Vector2.LEFT)
				JOY_BUTTON_DPAD_RIGHT: _nudge_placement(Vector2.RIGHT)
				JOY_BUTTON_DPAD_UP: _nudge_placement(Vector2.UP)
				JOY_BUTTON_DPAD_DOWN: _nudge_placement(Vector2.DOWN)
				_: return false
			return true
		if farm_working and button != JOY_BUTTON_A:
			return false
		match button:
			JOY_BUTTON_A: _act()
			JOY_BUTTON_B: _open_more()
			JOY_BUTTON_X: _open_build_hub()
			JOY_BUTTON_Y: _open_create_tray()
			JOY_BUTTON_LEFT_SHOULDER: _cycle_open_plot(-1)
			JOY_BUTTON_RIGHT_SHOULDER: _cycle_open_plot(1)
			JOY_BUTTON_DPAD_LEFT: _select_direction(Vector2.LEFT)
			JOY_BUTTON_DPAD_RIGHT: _select_direction(Vector2.RIGHT)
			JOY_BUTTON_DPAD_UP: _select_direction(Vector2.UP)
			JOY_BUTTON_DPAD_DOWN: _select_direction(Vector2.DOWN)
			_: return false
		return true
	if event is InputEventKey and event.pressed and not event.echo and not event.ctrl_pressed and not event.alt_pressed and not event.meta_pressed:
		if plot_group_mode:
			match event.keycode:
				KEY_E: _apply_plot_group()
				KEY_SPACE: _toggle_group_plot(selected)
				KEY_A: _toggle_all_group_plots()
				KEY_Q: _cycle_open_plot()
				KEY_LEFT: _select_direction(Vector2.LEFT)
				KEY_RIGHT: _select_direction(Vector2.RIGHT)
				KEY_UP: _select_direction(Vector2.UP)
				KEY_DOWN: _select_direction(Vector2.DOWN)
				_: return false
			return true
		if not build_kind.is_empty():
			match event.keycode:
				KEY_E:
					if not build_confirm.disabled:
						build_confirm.pressed.emit()
				KEY_Q: _cycle_placement()
				KEY_R:
					_rotate_placement()
				KEY_LEFT: _nudge_placement(Vector2.LEFT)
				KEY_RIGHT: _nudge_placement(Vector2.RIGHT)
				KEY_UP: _nudge_placement(Vector2.UP)
				KEY_DOWN: _nudge_placement(Vector2.DOWN)
				_: return false
			return true
		if farm_working and event.keycode != KEY_E:
			return false
		match event.keycode:
			KEY_E: _act()
			KEY_Q: _cycle_open_plot()
			KEY_B: _open_build_hub()
			KEY_R: _open_create_tray()
			KEY_M: _open_more()
			KEY_H: _request_hint()
			KEY_LEFT: _select_direction(Vector2.LEFT)
			KEY_RIGHT: _select_direction(Vector2.RIGHT)
			KEY_UP: _select_direction(Vector2.UP)
			KEY_DOWN: _select_direction(Vector2.DOWN)
			_: return false
		return true
	return false

func _select_direction(direction: Vector2) -> void:
	if not is_instance_valid(camera):
		return
	var origin_pos: Vector3 = BUILD_POS[selected_yard_slot] if selected_yard_slot >= 0 else PLOT_POS[selected]
	if selected_building_slot >= 0:
		origin_pos = _yard_world(career.building_position(selected_building_slot))
	var origin := camera.unproject_position(origin_pos)
	var best := -1
	var best_is_yard := false
	var best_is_building := false
	var best_score := INF
	for i in range(_visible_plot_count()):
		if plot_group_mode and not _group_plot_available(i):
			continue
		if i == selected and selected_yard_slot < 0 and selected_building_slot < 0:
			continue
		var delta := camera.unproject_position(PLOT_POS[i])-origin
		var forward := delta.dot(direction)
		if forward <= 1.0:
			continue
		var sideways := absf(delta.cross(direction))
		var score := forward + sideways*2.0
		if score < best_score:
			best_score = score
			best = i
	if career.level() >= 2 and not plot_group_mode:
		for slot in range(Career.BUILD_SLOTS):
			if slot == selected_yard_slot or career.slot_building(slot) >= 0:
				continue
			var delta := camera.unproject_position(BUILD_POS[slot])-origin
			var forward := delta.dot(direction)
			if forward <= 1.0:
				continue
			var score := forward + absf(delta.cross(direction))*2.0
			if score < best_score:
				best_score = score
				best = slot
				best_is_yard = true
		for building in career.buildings:
			var slot := int(building.slot)
			if slot == selected_building_slot:
				continue
			var delta := camera.unproject_position(_yard_world(career.building_position(slot)))-origin
			var forward := delta.dot(direction)
			if forward <= 1.0:
				continue
			var score := forward + absf(delta.cross(direction))*2.0
			if score < best_score:
				best_score = score
				best = slot
				best_is_yard = false
				best_is_building = true
	if best >= 0:
		if best_is_building:
			_select_building(best,true)
		elif best_is_yard:
			_select_yard_slot(best,true)
		else:
			_select_plot(best)
			_refresh()

func _pan_with_controller(delta: float) -> void:
	if controller_device < 0 or not is_instance_valid(camera) or not camera.is_inside_tree():
		return
	if not controller_device in Input.get_connected_joypads():
		controller_device = -1
		return
	if is_instance_valid(overlay) or driving or farm_working or not build_kind.is_empty() or not pending_hint.is_empty():
		return
	var stick := Vector2(Input.get_joy_axis(controller_device,JOY_AXIS_LEFT_X),Input.get_joy_axis(controller_device,JOY_AXIS_LEFT_Y))
	if stick.length() < 0.2:
		return
	_pan_camera_with_stick(stick.limit_length(1.0),delta)

func _pan_camera_with_stick(stick: Vector2, delta: float) -> void:
	var right := Vector3(camera.global_basis.x.x,0,camera.global_basis.x.z).normalized()
	var down := Vector3(camera.global_basis.z.x,0,camera.global_basis.z.z).normalized()
	_move_farm_focus((right*stick.x+down*stick.y)*delta*8.0*farm_zoom)

func _input(event: InputEvent) -> void:
	if _handle_blend_drag(event):
		get_viewport().set_input_as_handled()
		return
	if _handle_field_command(event):
		get_viewport().set_input_as_handled()
		return
	if task_swipe_pointer != -3:
		if event.is_action_pressed("ui_cancel"):
			_end_task_swipe(false)
			get_viewport().set_input_as_handled()
			return
		if event is InputEventScreenDrag:
			if event.index == task_swipe_pointer:
				_move_task_swipe(event.position)
			get_viewport().set_input_as_handled()
			return
		if event is InputEventScreenTouch:
			if event.index == task_swipe_pointer and not event.pressed:
				_move_task_swipe(event.position)
				_end_task_swipe(true)
			get_viewport().set_input_as_handled()
			return
		if event is InputEventMouseMotion and event.device != InputEvent.DEVICE_ID_EMULATION and task_swipe_pointer == -2:
			_move_task_swipe(event.position)
			get_viewport().set_input_as_handled()
			return
		if event is InputEventMouseButton:
			if event.device != InputEvent.DEVICE_ID_EMULATION and task_swipe_pointer == -2 and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed:
				_move_task_swipe(event.position)
				_end_task_swipe(true)
			get_viewport().set_input_as_handled()
			return
	if is_instance_valid(build_tray):
		if _handle_palette_drag(event):
			get_viewport().set_input_as_handled()
			return
		if _handle_tray_navigation(event):
			get_viewport().set_input_as_handled()
			return
		if event.is_action_pressed("ui_cancel"):
			_close_build_tray()
			get_viewport().set_input_as_handled()
		return
	if _handle_rover_drag(event):
		get_viewport().set_input_as_handled()
		return
	if decor_active:
		if event.is_action_pressed("ui_cancel"):
			_close_yard_decor()
			get_viewport().set_input_as_handled()
		elif decor_pointer >= 0:
			if event is InputEventScreenDrag and event.index == decor_pointer:
				_decor_pointer_to(event.position)
				get_viewport().set_input_as_handled()
			elif event is InputEventScreenTouch and event.index == decor_pointer and not event.pressed:
				decor_pointer = -2
				decor_pan_last = Vector2.INF
				get_viewport().set_input_as_handled()
		elif decor_pointer == -1:
			if event is InputEventMouseMotion:
				_decor_pointer_to(event.position)
				get_viewport().set_input_as_handled()
			elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed:
				decor_pointer = -2
				decor_pan_last = Vector2.INF
				get_viewport().set_input_as_handled()
		return
	if path_active:
		if event.is_action_pressed("ui_cancel"):
			_close_yard_paths(false)
			get_viewport().set_input_as_handled()
		else:
			_capture_path_stroke(event)
		return
	if _handle_palette_drag(event):
		get_viewport().set_input_as_handled()
		return
	if _start_direct_plot_paint(event):
		get_viewport().set_input_as_handled()
		return
	if plot_group_mode:
		if event is InputEventScreenTouch and not event.pressed and event.index == group_paint_touch:
			group_paint_touch = -1
			get_viewport().set_input_as_handled()
			return
		if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed and group_paint_mouse:
			group_paint_mouse = false
			get_viewport().set_input_as_handled()
			return
		if event.is_action_pressed("ui_cancel") and not is_instance_valid(overlay):
			_end_plot_group()
			get_viewport().set_input_as_handled()
			return
	if manual_driving and event.is_action_pressed("ui_cancel"):
		_end_manual_drive()
		get_viewport().set_input_as_handled()
		return
	if _farm_shortcut(event):
		get_viewport().set_input_as_handled()
		return
	if event is InputEventScreenTouch:
		var touch := event as InputEventScreenTouch
		if not touch.pressed:
			var tap := touch_points.has(touch.index) and touch.index == touch_primary and not touch_moved and not pinch_active and preview_touch != touch.index
			if yard_drag_touch == touch.index:
				_finish_yard_drag()
			if preview_touch == touch.index:
				preview_touch = -1
				dragging_building = false
			if building_touch == touch.index:
				building_touch = -1
				touch_build_slot = -1
				touch_move_armed = false
			touch_points.erase(touch.index)
			if touch_points.is_empty():
				pinch_active = false
				touch_primary = -1
			if tap and not is_instance_valid(overlay):
				_select_world_point(touch.position)
				get_viewport().set_input_as_handled()
	if event is InputEventMouseButton:
		var mouse := event as InputEventMouseButton
		if mouse.button_index == MOUSE_BUTTON_LEFT and not mouse.pressed:
			call_deferred("_clear_pointer")
	if event.is_action_pressed("ui_cancel") and not build_kind.is_empty() and not is_instance_valid(overlay):
		_end_placement()
		get_viewport().set_input_as_handled()
		return
	if event.is_action_pressed("ui_cancel") and is_instance_valid(overlay):
		_close_workshop()
		get_viewport().set_input_as_handled()
		return
	if event.is_action_pressed("ui_cancel") and (selected_yard_slot >= 0 or selected_building_slot >= 0):
		_reset_yard_selection()
		get_viewport().set_input_as_handled()

func _clear_pointer() -> void:
	if yard_drag_mouse:
		_finish_yard_drag()
	dragging_preview = false
	pointer_down = false
	pointer_build_slot = -1
	dragging_building = false

func _rover_visual(parent: Node3D, supplied_parts: Array = [], paint: String = "") -> void:
	var parts: Array = supplied_parts if not supplied_parts.is_empty() else career.assembly
	var finish: String = paint if not paint.is_empty() else career.design_paint(career.active_design_id)
	var wheels := RoverParts.assembly(parent,parts,finish)
	if parent is RigidBody3D:
		wheel_instances.append_array(wheels)
	elif parent == work_rover:
		work_wheels.append_array(wheels)

func _fleet_park(index: int) -> Vector3:
	return ROVER_PARK + Vector3.RIGHT * FLEET_SPACING * index

## Hit the parked machine or its nameplate, even when the camera is zoomed out.
func _parked_rover_at_screen(screen: Vector2) -> int:
	if not is_instance_valid(camera):
		return 0
	var best := 24.0
	var result := 0
	for index in range(career.fleet_ids.size()):
		var id := int(career.fleet_ids[index])
		var park := _fleet_park(index)
		if career.deployed_parts(id).is_empty() or camera.is_position_behind(park):
			continue
		var bottom := camera.unproject_position(park)
		var top := camera.unproject_position(park+Vector3.UP*0.65)
		var nearest := Geometry2D.get_closest_point_to_segment(screen,bottom,top)
		var distance := screen.distance_to(nearest)
		if distance < best:
			best = distance
			result = id
	return result

## Drag a parked machine onto a matching plot, then confirm its work on the HUD.
func _begin_field_command(screen: Vector2, pointer: int) -> bool:
	if field_command_pointer != -3 or driving or farm_working or overview_active or layout_editing or plot_group_mode or rover_target_id > 0 or not build_kind.is_empty() or not pending_hint.is_empty() or is_instance_valid(overlay):
		return false
	var id := _parked_rover_at_screen(screen)
	if id <= 0:
		return false
	field_command_kinds.clear()
	for kind in range(3):
		field_command_kinds.append(not _parked_rover_job(id,kind).is_empty())
	field_command_pointer = pointer
	field_command_id = id
	field_command_start = screen
	return true

func _field_command_plot(screen: Vector2) -> int:
	if top_panel.get_global_rect().has_point(screen) or bottom_panel.get_global_rect().has_point(screen):
		return -1
	return _plot_at_screen(screen)

func _field_command_kind(index: int) -> int:
	if index < 0 or index >= career.plots.size():
		return -1
	var kind: int = ["planted","ripe","empty"].find(career.plots[index])
	if kind < 0 or kind >= field_command_kinds.size() or not field_command_kinds[kind]:
		return -1
	if kind == 2 and career.coins < career.seed_cost(index):
		return -1
	return kind

func _show_field_command(screen: Vector2) -> void:
	if not field_command_dragging and screen.distance_to(field_command_start) < 10.0:
		return
	if not field_command_dragging:
		field_command_dragging = true
		field_command_ghost = PanelContainer.new()
		field_command_ghost.mouse_filter = Control.MOUSE_FILTER_IGNORE
		field_command_ghost.add_theme_stylebox_override("panel",_style(Color("#243c30"),10))
		field_command_label = Label.new()
		field_command_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
		field_command_label.add_theme_color_override("font_color",Color("#fff1c6"))
		field_command_ghost.add_child(field_command_label)
		hud.add_child(field_command_ghost)
		field_command_marker = Node3D.new()
		rover_root.add_child(field_command_marker)
		var edge := Models.material(Color("#b6e46d"),0.85)
		for side in [-1,1]:
			Models.box(field_command_marker,Vector3(2.65,0.04,0.08),Vector3(0,0.10,side*1.30),edge)
			Models.box(field_command_marker,Vector3(0.08,0.04,2.6),Vector3(side*1.30,0.10,0),edge)
	var index := _field_command_plot(screen)
	var kind := _field_command_kind(index)
	field_command_label.text = "%s · plot %d" % [["Water","Harvest","Sow"][kind],index+1] if kind >= 0 else "Drag to a matching plot"
	var viewport_size := get_viewport().get_visible_rect().size
	field_command_ghost.position = Vector2(clampf(screen.x+12,0,maxf(0,viewport_size.x-field_command_ghost.size.x)),clampf(screen.y-48,0,maxf(0,viewport_size.y-field_command_ghost.size.y)))
	field_command_marker.visible = kind >= 0
	if kind >= 0:
		field_command_marker.position = PLOT_POS[index]

func _clear_field_command() -> void:
	if is_instance_valid(field_command_ghost):
		field_command_ghost.hide()
		field_command_ghost.queue_free()
	if is_instance_valid(field_command_marker):
		field_command_marker.hide()
		field_command_marker.queue_free()
	field_command_ghost = null
	field_command_marker = null
	field_command_label = null
	field_command_pointer = -3
	field_command_id = 0
	field_command_dragging = false
	field_command_kinds.clear()

func _finish_field_command(screen: Vector2) -> void:
	var id := field_command_id
	var dragged := field_command_dragging
	var index := _field_command_plot(screen) if dragged else -1
	var kind := _field_command_kind(index) if dragged else -1
	if field_command_pointer >= 0:
		field_command_suppress_until = Time.get_ticks_msec()+350
	_clear_field_command()
	if not dragged:
		_open_rover_dispatch(id)
	elif kind >= 0 and not _parked_rover_job(id,kind).is_empty():
		rover_target_id = id
		rover_target_kind = kind
		rover_target_plot = index
		_refresh("Confirm to send %s to plot %d." % [career.design_name(id),index+1])

func _handle_field_command(event: InputEvent) -> bool:
	if event is InputEventMouse and event.device == InputEvent.DEVICE_ID_EMULATION:
		return field_command_pointer >= 0 or Time.get_ticks_msec() < field_command_suppress_until
	if field_command_pointer == -3:
		return false
	if event.is_action_pressed("ui_cancel"):
		_clear_field_command()
		return true
	if event is InputEventScreenTouch:
		if event.index == field_command_pointer and not event.pressed:
			_finish_field_command(event.position)
			return true
		if event.pressed and event.index != field_command_pointer:
			_clear_field_command()
			return false
	if event is InputEventScreenDrag and event.index == field_command_pointer:
		_show_field_command(event.position)
		return true
	if field_command_pointer == -2:
		if event is InputEventMouseMotion:
			_show_field_command(event.position)
			return true
		if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed:
			_finish_field_command(event.position)
			return true
	return false

## Quote jobs against the deployed snapshot, not an unfinished Studio draft.
func _parked_rover_job(id: int, kind: int) -> Dictionary:
	if id <= 0 or kind < 0 or kind > 2 or _field_rover_for_tool(kind,id) != id:
		return {}
	return _plan_rover_field_job(kind,career.deployed_parts(id),career.deployed_program(id))

## Quote the same field work for a draft or a deployed machine. The rain guard
## uses today's weather, matching the field program interpreter.
func _field_program_available(parts: Array, blocks: Array) -> bool:
	var weather: int = career.weather_for_day(career.day)
	return not (blocks.has("dry") and weather == Career.RAIN) and not career.program_sensor(parts,blocks,weather).is_empty()

func _plan_rover_field_job(kind: int, parts: Array, blocks: Array) -> Dictionary:
	if kind < 0 or kind > 2 or not _field_program_available(parts,blocks):
		return {}
	var fitted := false
	for part in parts:
		if part.category == "tool" and int(part.choice) == kind:
			fitted = true
			break
	if not fitted or (kind == 0 and career.next_weather() == Career.RAIN):
		return {}
	var state: String = ["planted","ripe","empty"][kind]
	for index in range(career.plots.size()):
		if career.plots[index] != state:
			continue
		var count: int = career.plots.count(state)
		var cost := 0
		if kind == 2:
			var plan: Array[int] = career.planting_plan(index)
			count = plan.size()
			for plot in plan:
				cost += career.seed_cost(plot)
		if count > 0:
			return {"index":index,"count":count,"cost":cost}
	return {}

func _rover_dispatch_block_reason(id: int) -> String:
	var parts: Array = career.deployed_parts(id)
	var blocks: Array = career.deployed_program(id)
	var weather: int = career.weather_for_day(career.day)
	if blocks.has("dry") and weather == Career.RAIN:
		return "Rain guard has paused this rover. Edit its program or advance the day."
	if career.program_sensor(parts,blocks,weather).is_empty():
		return "The programmed sensor cannot see in this weather. Edit the sensor or scan block."
	if career.plots.has("empty") and career.coins <= 0:
		return "Sell crops to buy seeds, or wait for a matching plot."
	return "No matching plots are ready. Rain can water crops when the day advances."

func _rover_target_valid(index: int) -> bool:
	if rover_target_id <= 0 or rover_target_kind < 0 or rover_target_kind > 2 or index < 0 or index >= career.plots.size():
		return false
	if career.plots[index] != ["planted","ripe","empty"][rover_target_kind]:
		return false
	return rover_target_kind != 2 or career.coins >= career.seed_cost(index)

func _begin_rover_target(id: int, kind: int) -> void:
	var job := _parked_rover_job(id,kind)
	_close_workshop()
	if job.is_empty():
		_update_hud("That job is no longer available.")
		return
	rover_target_id = id
	rover_target_kind = kind
	var first := int(job.index)
	# Start with a valid suggestion. Players can tap another green plot before
	# confirming, without having to hunt for the first available bed.
	rover_target_plot = first
	_focus_from_overview(PLOT_POS[first])
	_reveal_farm_area(PLOT_POS[first],Vector2(1.5,1.45),0.65)
	_refresh()

func _end_rover_target() -> void:
	rover_target_id = 0
	rover_target_kind = -1
	rover_target_plot = -1
	_refresh()

func _cycle_rover_target() -> void:
	for step in range(1,career.plots.size()+1):
		var index := posmod(rover_target_plot+step,career.plots.size())
		if _rover_target_valid(index):
			rover_target_plot = index
			_reveal_farm_area(PLOT_POS[index],Vector2(1.5,1.45),0.65)
			_refresh()
			return

func _confirm_rover_target() -> void:
	var id := rover_target_id
	var kind := rover_target_kind
	var index := rover_target_plot
	if not _rover_target_valid(index) or _parked_rover_job(id,kind).is_empty():
		_update_hud("Choose an available plot first.")
		return
	_end_rover_target()
	_start_farm_work(kind,index,true,id)

func _dispatch_parked_rover(id: int, kind: int) -> void:
	var job := _parked_rover_job(id,kind)
	if job.is_empty():
		_close_workshop()
		_update_hud("That job is no longer available.")
		return
	_close_workshop()
	_start_farm_work(kind,int(job.index),false,id)

## Keep the farm visible in the player's mental model: tapping a rover opens
## work commands; the design editor remains one explicit action away.
func _open_rover_dispatch(id: int) -> void:
	if career.deployed_parts(id).is_empty() or not _open_panel(career.design_name(id)):
		return
	var snapshot: Dictionary = career.fleet_snapshots.get(str(id),{})
	var daily: bool = Array(snapshot.get("program",[])).has("work")
	overlay_body.add_child(_catalog_label("Daily shift enabled · Fuel and seeds are charged per job." if daily else "On command · Send this rover to a plot when needed."))
	overlay_body.add_child(_catalog_label("Choose a field job, or close and drag this rover onto a plot."))
	var labels := ["Water","Harvest","Sow"]
	var images := ["water","harvest","seed"]
	var has_job := false
	var job_count := 0
	for kind in range(3):
		var job := _parked_rover_job(id,kind)
		if job.is_empty():
			continue
		has_job = true
		job_count += 1
		var row := HBoxContainer.new()
		overlay_body.add_child(row)
		var picture := TextureRect.new()
		picture.texture = load("res://assets/rover-%s.png" % images[kind]) as Texture2D
		picture.custom_minimum_size = Vector2(64,54)
		picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		picture.mouse_filter = Control.MOUSE_FILTER_IGNORE
		row.add_child(picture)
		var send := _button("%s all · %d%s" % [labels[kind],int(job.count)," · %d coins" % int(job.cost) if kind == 2 else ""])
		send.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		send.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		send.pressed.connect(_dispatch_parked_rover.bind(id,kind))
		row.add_child(send)
		var pick := _button("Pick plot")
		pick.pressed.connect(_begin_rover_target.bind(id,kind))
		row.add_child(pick)
	if not has_job:
		overlay_body.add_child(_catalog_label(_rover_dispatch_block_reason(id)))
	var edit := _button("Edit design in Studio")
	edit.pressed.connect(func() -> void:
		_close_workshop()
		career.select_design(id)
		career.save_game()
		_open_workshop(false)
	)
	overlay_body.add_child(edit)
	var schedule := _button("Work schedule")
	schedule.tooltip_text = "Change daily work in Studio, then test and update the farm rover."
	schedule.pressed.connect(func() -> void:
		_close_workshop()
		career.select_design(id)
		_open_workshop(false)
		if is_instance_valid(overlay):
			_open_quick_behavior()
	)
	overlay_body.add_child(schedule)
	# A single command needs only a small panel; leave more room for the farm.
	var height := 0.46 + 0.10 * maxi(0,job_count-1)
	overlay.anchor_top = (1.0-height)*0.5
	overlay.anchor_bottom = (1.0+height)*0.5

func _draw_rover_preview(except_id: int = 0) -> void:
	var names: Array[String] = []
	for id in career.fleet_ids:
		names.append(career.design_name(int(id)))
	var key := str(except_id,":",career.fleet_ids,":",names,":",JSON.stringify(career.fleet_snapshots))
	if key == rover_preview_key:
		return
	rover_preview_key = key
	_clear(rover_root)
	for index in range(career.fleet_ids.size()):
		var id := int(career.fleet_ids[index])
		var parts: Array = career.deployed_parts(id)
		if id == except_id or parts.is_empty():
			continue
		var park := _fleet_park(index)
		var preview := Node3D.new()
		preview.position = park
		rover_root.add_child(preview)
		_rover_visual(preview,parts,career.deployed_paint(id))
		var tag := Label3D.new()
		tag.text = career.design_name(id).left(12)
		tag.font_size = 28
		tag.pixel_size = 0.007
		tag.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		tag.modulate = Color("#fff1c6")
		tag.outline_size = 6
		tag.position = park + Vector3.UP*0.65
		rover_root.add_child(tag)

func _field_sensor(id: int, block: String) -> String:
	return career.sensor_for(career.deployed_parts(id),block)

## The rover scans a point 0.93 units from its work position. Select a
## machine that can see it in the current weather, if one is available.
func _field_rover_for_tool(kind: int, preferred_id: int = 0) -> int:
	for id in career.fleet_ids:
		if preferred_id > 0 and int(id) != preferred_id:
			continue
		var fitted := false
		for part in career.deployed_parts(int(id)):
			if part.category == "tool" and int(part.choice) == kind:
				fitted = true
				break
		if fitted:
			if _field_program_available(career.deployed_parts(int(id)),career.deployed_program(int(id))):
				return int(id)
	return 0

## Find a job the selected design can perform with its fitted tool and sensor.
func _draft_field_job() -> Dictionary:
	if not career.can_deploy():
		return {}
	var deployed: bool = career.active_design_id in career.fleet_ids
	if not deployed and career.fleet_ids.size() >= Career.MAX_FLEET:
		return {}
	# Harvest first, then water, then sow affordable plots.
	for kind in [1,0,2]:
		var job := _plan_rover_field_job(kind,career.assembly,career.program)
		if not job.is_empty():
			job["kind"] = kind
			return job
	return {}

## Deploy the tested design and send this exact rover to the available job.
func _send_draft_rover_to_field() -> void:
	var job := _draft_field_job()
	if job.is_empty() or driving or farm_working or not pending_hint.is_empty():
		return
	var id: int = career.active_design_id
	if not (id in career.fleet_ids) or not career.deployment_matches():
		var note: String = career.deploy_design()
		if not career.deployment_matches():
			_workshop_note(note)
			return
		career.save_game()
	_close_workshop()
	_select_plot(int(job.index))
	_start_farm_work(int(job.kind),int(job.index),false,id)

func _add_rover_field_action(parent: Container, primary: bool = false) -> bool:
	var job := _draft_field_job()
	if job.is_empty():
		return false
	var verb: String = ["Water","Harvest","Sow"][int(job.kind)]
	var count := int(job.count)
	var label := "%s %d %s" % [verb,count,"plot" if count == 1 else "plots"]
	if int(job.kind) == 2:
		label += " · %d coins" % int(job.cost)
	if not career.deployment_matches():
		label = "Deploy & " + label.to_lower()
	var send := _button(label)
	if primary:
		send.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
	send.tooltip_text = "Send this tested rover to work the available plots."
	send.pressed.connect(_send_draft_rover_to_field)
	parent.add_child(send)
	return true

func _can_rover_work(kind: int) -> bool:
	return _field_rover_for_tool(kind) > 0

func _work_target_count(kind: int) -> int:
	return career.plots.count("planted" if kind == 0 else "ripe")

func _route_to_plot(index: int, from: Vector3) -> Array[Vector3]:
	var plot: Vector3 = PLOT_POS[index]
	var aisle_x := plot.x + 1.48
	return [
		Vector3(aisle_x,ROVER_PARK.y,from.z),
		Vector3(aisle_x,ROVER_PARK.y,plot.z+1.48),
		Vector3(plot.x,ROVER_PARK.y,plot.z+1.48)
	]

func _start_farm_work(kind: int, index: int, single_plot: bool = false, preferred_id: int = 0) -> void:
	if kind < 0 or kind > 2 or index < 0 or index >= career.plots.size():
		return
	var expected := ["planted","ripe","empty"]
	if career.plots[index] != expected[kind] or (kind == 2 and career.planting_plan(index).is_empty()):
		return
	var id := _field_rover_for_tool(kind,preferred_id)
	if farm_working or driving or id == 0:
		return
	work_design_id = id
	work_park = _fleet_park(career.fleet_ids.find(id))
	var profile: Dictionary = career.rover_profile(career.deployed_parts(id),career.design_controller(id))
	var wet_penalty := soil_moisture*(1.0-float(profile.grip))*0.45
	work_speed = float(profile.work_speed)*(1.0-wet_penalty)
	_draw_rover_preview(id)
	work_wheels.clear()
	work_drops.clear()
	work_rover = Node3D.new()
	work_rover.position = work_park
	rover_root.add_child(work_rover)
	_rover_visual(work_rover,career.deployed_parts(id),career.deployed_paint(id))
	work_index = index
	work_kind = kind
	work_done = false
	work_note = ""
	work_phase = 0
	work_elapsed = 0.0
	work_cursor = 0
	work_count = 0
	work_skipped = 0
	work_skip_reason = ""
	field_blocks = career.deployed_program(id)
	_prepare_field_program()
	work_targets = [index]
	if kind == 2 and not single_plot:
		work_targets = career.planting_plan(index)
	elif not single_plot:
		var wanted := "planted" if kind == 0 else "ripe"
		for i in range(career.plots.size()):
			if i != index and career.plots[i] == wanted:
				work_targets.append(i)
	work_path = _route_to_plot(index,work_park)
	work_waypoint = 0
	work_effect = Node3D.new()
	rover_root.add_child(work_effect)
	work_effect.visible = false
	var particle := SphereMesh.new()
	particle.radius = 0.035 if kind != 1 else 0.065
	particle.height = particle.radius*2.0
	particle.radial_segments = 6
	particle.rings = 3
	var particle_colors := [Color("#72c7ed"),Color("#e9b84b"),Color("#b68b4b")]
	var particle_mat := Models.material(particle_colors[kind],0.42)
	for i in range(9):
		var drop := MeshInstance3D.new()
		drop.mesh = particle
		drop.material_override = particle_mat
		work_effect.add_child(drop)
		work_drops.append(drop)
	farm_working = true
	camera_returning = false
	_update_hud("%s is heading to plot %d." % [career.design_name(id),index+1])

func _prepare_field_program() -> void:
	field_pc = 0
	field_step_time = 0.0
	field_scanned = false
	field_scan_reading = ""
	work_done = false

func _field_target_valid() -> bool:
	if work_index < 0 or work_index >= career.plots.size():
		return false
	var expected := ["planted","ripe","empty"]
	return career.plots[work_index] == expected[work_kind] and (work_kind != 2 or career.coins >= career.seed_cost(work_index))

## Aim the fitted sensor at the near edge of the selected plot.
func _scan_field_target(block: String) -> bool:
	field_scan_reading = "Target unavailable."
	if not _field_target_valid() or not is_instance_valid(work_rover):
		return false
	var center: Vector3 = PLOT_POS[work_index]
	var toward_rover := (work_rover.position-center)
	toward_rover.y = 0
	if toward_rover.length_squared() < 0.001:
		return false
	var sample := center + toward_rover.normalized()*0.55
	var direction := sample-work_rover.position
	var sensor := _field_sensor(work_design_id,block)
	if sensor == "none":
		field_scan_reading = "No matching sensor fitted."
		return false
	var lidar := sensor == "lidar"
	var clarity := Sensors.visibility(career.weather_for_day(career.day),lidar)
	work_rover.rotation.y = (0.0 if lidar else atan(0.65)) - atan2(direction.z,direction.x)
	var local := work_rover.to_local(sample)
	var observation: Dictionary = Sensors.lidar_observation(Vector2(local.x,local.z),clarity) if lidar else Sensors.camera_observation(Vector2(local.x,local.z),clarity)
	field_scan_reading = str(observation.label)
	return bool(observation.found)

func _snap_rover_to_work_position() -> void:
	if is_instance_valid(work_rover):
		var plot: Vector3 = PLOT_POS[work_index]
		work_rover.position = Vector3(plot.x,ROVER_PARK.y,plot.z+1.48)

func _commit_farm_work(refresh_scene: bool = true) -> void:
	if work_done:
		return
	work_done = true
	if not field_scanned or not _field_target_valid():
		work_note = "Sensor could not see the plot. Plot skipped." if not field_scanned else "Target changed or needs supplies. Plot skipped."
		work_skip_reason = work_note
		work_skipped += 1
		return
	var previous: Array = career.plots.duplicate()
	var coins_before: int = career.coins
	var crates_before: int = career.crates
	match work_kind:
		0: work_note = career.water(work_index)
		1: work_note = career.harvest(work_index)
		2: work_note = career.plant(work_index)
	work_count += 1
	career.save_game()
	if refresh_scene:
		_refresh("Rover: " + work_note)
	_show_changes(previous,coins_before,crates_before)

## Drive follows the route before this interpreter runs. Scan checks the
## current plot state; Wait and Work take time in the field.
func _run_field_program(delta: float, instant: bool = false) -> bool:
	var remaining := delta
	for step in range(10):
		if field_pc >= field_blocks.size():
			return true
		var block: String = field_blocks[field_pc]
		var duration := 0.0
		match block:
			"scan", "vision", "lidar", "wait": duration = 0.6
			"work": duration = 1.0
			"stop": return true
		if not instant and duration > 0:
			var used := minf(remaining,maxf(0.0,duration-field_step_time))
			field_step_time += used
			remaining -= used
			if field_step_time < duration:
				return false
		if block in Career.SCAN_BLOCKS:
			var found := _scan_field_target(block)
			field_scanned = field_scanned or found
			if not instant:
				message.text = field_scan_reading
		elif block == "wait" and not instant:
			message.text = "Rover paused before using its tool."
		elif block == "dry" and career.weather_for_day(career.day) == Career.RAIN:
			work_done = true
			work_skipped += 1
			work_skip_reason = "Rain guard paused the tool."
			if not instant:
				message.text = work_skip_reason
			return true
		elif block == "work":
			_commit_farm_work(not instant)
		field_pc += 1
		field_step_time = 0.0
	return true

func _finish_farm_work() -> void:
	if not farm_working:
		return
	# Fast forward the same program for each remaining plot.
	if work_phase == 0:
		_snap_rover_to_work_position()
	_run_field_program(0.0,true)
	while work_cursor+1 < work_targets.size():
		work_cursor += 1
		work_index = work_targets[work_cursor]
		_prepare_field_program()
		_snap_rover_to_work_position()
		_run_field_program(0.0,true)
	var verbs := ["watered","harvested","planted"]
	var summary := "Rover %s %d plot(s)." % [verbs[work_kind],work_count]
	if work_skipped > 0:
		summary += " %d target(s) skipped. %s" % [work_skipped,work_skip_reason]
	farm_working = false
	camera_returning = true
	work_wheels.clear()
	work_drops.clear()
	work_rover = null
	work_effect = null
	rover_preview_key = ""
	_clear(rover_root)
	_focus_next_task()
	_refresh(summary)

func _tick_farm_work(delta: float) -> void:
	if not is_instance_valid(work_rover):
		return
	var blend := 1.0 - exp(-delta*3.0)
	var focus: Vector3 = PLOT_POS[work_index].lerp(work_rover.position,0.35)
	camera.position = camera.position.lerp(focus+Vector3(8,11,14),blend)
	camera.size = lerpf(camera.size,maxf(9.5,farm_camera_size*0.65),blend)
	camera_look = camera_look.lerp(focus,blend)
	camera.look_at(camera_look,Vector3.UP)
	work_elapsed += delta
	if work_phase == 1:
		var working: bool = field_pc < field_blocks.size() and field_blocks[field_pc] == "work"
		work_effect.visible = working and field_scanned
		if work_effect.visible:
			var plot: Vector3 = PLOT_POS[work_index] + Vector3(0,0.40,0)
			var rover_tip := work_rover.position + Vector3.UP*0.15
			for i in range(work_drops.size()):
				var t := fposmod(work_elapsed*1.4 + float(i)/float(work_drops.size()),1.0)
				var start := plot if work_kind == 1 else rover_tip
				var end := rover_tip if work_kind == 1 else plot
				work_drops[i].position = start.lerp(end,t) + Vector3.UP*sin(t*PI)*0.38
		if not _run_field_program(delta):
			return
		work_effect.visible = false
		work_elapsed = 0.0
		work_waypoint = 0
		if work_cursor+1 < work_targets.size():
			work_cursor += 1
			work_index = work_targets[work_cursor]
			_prepare_field_program()
			work_phase = 0
			work_path = _route_to_plot(work_index,work_rover.position)
			_update_hud("Rover is heading to plot %d." % (work_index+1))
		else:
			work_phase = 2
			var aisle_x: float = PLOT_POS[work_index].x + 1.48
			work_path = [
				Vector3(aisle_x,ROVER_PARK.y,work_rover.position.z),
				Vector3(aisle_x,work_park.y,work_park.z),
				work_park
			]
		return
	var destination: Vector3 = work_path[work_waypoint]
	var direction := destination-work_rover.position
	if direction.length() <= work_speed*delta:
		work_rover.position = destination
		work_waypoint += 1
		if work_waypoint >= work_path.size():
			if work_phase == 0:
				work_phase = 1
				work_elapsed = 0.0
			else:
				_finish_farm_work()
			return
	else:
		work_rover.position = work_rover.position.move_toward(destination,work_speed*delta)
		if direction.length_squared() > 0.001:
			var yaw := atan2(-direction.z,direction.x)
			work_rover.rotation.y = lerp_angle(work_rover.rotation.y,yaw,minf(1.0,delta*12.0))
		for wheel in work_wheels:
			wheel.rotate_object_local(Vector3.UP,-work_speed*delta/0.14)

func _start_manual_drive() -> void:
	if not career.ready_rover() or driving:
		return
	_start_drive(false,true)
	if not driving:
		return
	manual_yaw = 0.0
	# The normal test track is narrow. Practice also needs support on the yard.
	manual_ground = StaticBody3D.new()
	var floor_shape := CollisionShape3D.new()
	var floor_box := BoxShape3D.new()
	floor_box.size = Vector3(4.6,0.2,4.5)
	floor_shape.shape = floor_box
	manual_ground.add_child(floor_shape)
	manual_ground.position = Vector3(-6.85,-0.081,4.55)
	add_child(manual_ground)
	manual_ui = Control.new()
	manual_ui.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.add_child(manual_ui)
	manual_ui.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	manual_stick = DriveStick.new()
	manual_ui.add_child(manual_stick)
	manual_stick.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
	manual_stick.offset_left = 14
	manual_stick.offset_right = 150
	manual_stick.offset_top = -156
	manual_stick.offset_bottom = -20
	var banner := PanelContainer.new()
	banner.add_theme_stylebox_override("panel",_style(Color("#243c30"),12))
	manual_ui.add_child(banner)
	banner.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	banner.offset_left = 12
	banner.offset_right = -12
	banner.offset_top = 10
	var row := HBoxContainer.new()
	banner.add_child(row)
	manual_status = Label.new()
	manual_status.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	manual_status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	manual_status.text = "Steer with WASD, gamepad or touch stick"
	row.add_child(manual_status)
	var exit := _button("End practice")
	exit.pressed.connect(_end_manual_drive)
	row.add_child(exit)
	top_panel.hide()
	bottom_panel.hide()
	_update_hud("Manual practice")

func _end_manual_drive() -> void:
	if not manual_driving:
		return
	manual_driving = false
	driving = false
	target_marker.hide()
	camera_returning = true
	wheel_instances.clear()
	if is_instance_valid(rover_body):
		rover_body.queue_free()
		rover_body = null
	if is_instance_valid(manual_ui):
		manual_ui.queue_free()
	if is_instance_valid(manual_ground):
		manual_ground.queue_free()
	manual_ground = null
	manual_ui = null
	manual_stick = null
	manual_status = null
	top_panel.show()
	bottom_panel.show()
	_refresh("Practice ended. Run a drive test to verify your design.")

func _manual_input() -> Vector2:
	var stick := Vector2.ZERO
	if is_instance_valid(manual_stick):
		stick = manual_stick.get("value")
	if stick.length_squared() < 0.01:
		stick = Vector2(
			float(Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT)) - float(Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT)),
			float(Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN)) - float(Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP)))
	if stick.length_squared() < 0.01:
		for device in Input.get_connected_joypads():
			var axis := Vector2(Input.get_joy_axis(device,JOY_AXIS_LEFT_X),Input.get_joy_axis(device,JOY_AXIS_LEFT_Y))
			if axis.length() > 0.18:
				stick = axis
				break
	return stick.limit_length(1.0)

## Sample the surface under the rover. Watering one plot stays local.
func _rover_surface(point: Vector3, profile: Dictionary) -> Dictionary:
	var weather := career.weather_for_day(career.day)
	var wet := 0.75 if weather == Career.RAIN else (0.12 if weather == Career.HOT else 0.25)
	var kind := "meadow"
	for i in range(mini(_visible_plot_count(),career.plots.size())):
		var offset: Vector3 = point-PLOT_POS[i]
		if absf(offset.x) <= 1.25 and absf(offset.z) <= 1.25 and career.plots[i] != "locked":
			kind = "soil"
			if career.plots[i] == "watered":
				wet = minf(1.0,wet+0.65)
			break
	if kind == "meadow" and point.x >= -8.2 and point.x <= 7.4:
		var center := 4.1+0.10*sin(point.x*0.72)+0.035*sin(point.x*2.1)
		if absf(point.z-center) <= 0.86:
			kind = "track"
			wet *= 0.75
	var index := clampi(roundi(wet*100.0),0,100)
	var grip_scale := 1.0
	var rolling_scale := 1.0
	if soil_response.size() == 101 and soil_response[index] is Dictionary:
		var row: Dictionary = soil_response[index]
		grip_scale = float(row.get(kind+"_grip",100))/100.0
		rolling_scale = float(row.get(kind+"_rolling",100))/100.0
	else:
		grip_scale = (0.82 if kind == "soil" else (1.0 if kind == "track" else 0.94))*(1.0-wet*0.37)
		rolling_scale = (1.30 if kind == "soil" else (0.78 if kind == "track" else 1.08))*(1.0+wet*0.35)
	var grip := float(profile.grip)*grip_scale
	return {"kind":kind,"grip":grip,"force":minf(float(profile.mass)*9.81*grip,float(profile.force)),
		"rolling":float(profile.rolling)*rolling_scale}

## Apply the same traction and rolling resistance limits in practice and tests.
func _rover_motor_force(speed: float, target: float, mass: float, surface: Dictionary, delta: float) -> float:
	var limit := float(surface.force)
	var rolling := float(surface.rolling)
	# Resistance opposes motion and cannot reverse the rover in one physics step.
	var resistance := signf(speed)*minf(rolling,absf(speed)*mass/maxf(delta,0.0001))
	var motor := clampf((target-speed)*mass*3.0+resistance,-limit,limit)
	return motor-resistance

func _tick_manual_drive(delta: float) -> void:
	var stick := _manual_input()
	var forward := Vector3(cos(manual_yaw),0,-sin(manual_yaw))
	var velocity := rover_body.linear_velocity
	var speed := velocity.dot(forward)
	var lateral := Vector3(velocity.x,0,velocity.z) - forward*speed
	var target := -stick.y*float(drive_profile.speed)
	var surface := _rover_surface(rover_body.position,drive_profile)
	var grip := float(surface.grip)
	var force := _rover_motor_force(speed,target,rover_body.mass,surface,delta)
	rover_body.apply_central_force(forward*force-lateral*rover_body.mass*minf(5.0,grip*8.0))
	manual_yaw -= stick.x*clampf(speed/0.7,-1.0,1.0)*delta*1.9
	rover_body.rotation.y = manual_yaw
	# Keep practice in the open yard, away from plots and buildings.
	var pos := rover_body.position
	var bounded := Vector3(clampf(pos.x,-8.8,-4.9),pos.y,clampf(pos.z,2.6,6.5))
	if bounded != pos:
		rover_body.position = bounded
		velocity.x = 0 if bounded.x != pos.x else velocity.x
		velocity.z = 0 if bounded.z != pos.z else velocity.z
		rover_body.linear_velocity = velocity
	for wheel in wheel_instances:
		wheel.rotate_object_local(Vector3.UP,-speed*delta/0.14)
	if is_instance_valid(manual_status):
		manual_status.text = "%.1f m/s · %s · grip %.2f" % [absf(speed),str(surface.kind).capitalize(),grip]

func _start_drive(for_contract: bool = false, manual: bool = false) -> void:
	if not career.ready_rover() or (not manual and not career.valid_program()) or driving:
		return
	drive_for_contract = for_contract
	rover_preview_key = ""
	_clear(rover_root)
	wheel_instances.clear()
	rover_body = RigidBody3D.new()
	drive_profile = career.rover_profile(career.assembly,career.controller)
	rover_body.mass = float(drive_profile.mass)
	rover_body.lock_rotation = true
	var contact := PhysicsMaterial.new()
	contact.friction = 0.005
	rover_body.physics_material_override = contact
	var shape := CollisionShape3D.new()
	var hull := BoxShape3D.new()
	var min_x := 2
	var max_x := 2
	var min_z := 1
	var max_z := 1
	for part in career.assembly:
		min_x = mini(min_x,int(part.x))
		max_x = maxi(max_x,int(part.x))
		min_z = mini(min_z,int(part.z))
		max_z = maxi(max_z,int(part.z))
	hull.size = Vector3((max_x-min_x)*0.28+0.24,0.29,(max_z-min_z)*0.28+0.20)
	shape.shape = hull
	shape.position = Vector3(((min_x+max_x)*0.5-2)*0.28,-0.135,((min_z+max_z)*0.5-1)*0.28)
	rover_body.add_child(shape)
	rover_body.position = Vector3(-6.3,0.31,4.1)
	rover_root.add_child(rover_body)
	_rover_visual(rover_body)
	run_start = rover_body.position
	run_elapsed = 0.0
	run_pc = 0
	run_step_elapsed = 0.0
	step_start_x = run_start.x
	detected = false
	sensor_report = ""
	driving = true
	target_marker.show()
	manual_driving = manual
	_update_hud("Driving along the test track.")

func _physics_process(delta: float) -> void:
	if farm_working:
		_tick_farm_work(delta)
		return
	if not driving or not is_instance_valid(rover_body):
		if camera_returning:
			var blend := 1.0 - exp(-delta*5.0)
			var destination := farm_focus + Vector3(10,14,18)
			camera.position = camera.position.lerp(destination,blend)
			camera.size = lerpf(camera.size,farm_camera_size*farm_zoom,blend)
			camera_look = camera_look.lerp(farm_focus,blend)
			camera.look_at(camera_look,Vector3.UP)
			if camera.position.distance_to(destination) < 0.04 and absf(camera.size-farm_camera_size*farm_zoom) < 0.04 and camera_look.distance_to(farm_focus) < 0.04:
				camera_returning = false
		return
	run_elapsed += delta
	var blend := 1.0 - exp(-delta*4.0)
	if manual_driving:
		_tick_manual_drive(delta)
		var manual_focus := rover_body.position
		camera.position = camera.position.lerp(manual_focus+Vector3(5,7,9),blend)
		camera.size = lerpf(camera.size,6.5,blend)
		camera_look = manual_focus
		camera.look_at(camera_look,Vector3.UP)
		return
	var focus := rover_body.position + Vector3(0.7,0,0)
	camera.position = camera.position.lerp(focus+Vector3(5,7,9),blend)
	camera.size = lerpf(camera.size,6.5,blend)
	camera_look = focus
	camera.look_at(camera_look,Vector3.UP)
	var speed := rover_body.linear_velocity.x
	for wheel in wheel_instances:
		wheel.rotate_object_local(Vector3.UP,-speed*delta/0.14)
	var finished := false
	if run_pc >= career.program.size() or run_elapsed >= 16.0:
		finished = true
	else:
		var block: String = career.program[run_pc]
		run_step_elapsed += delta
		var advance := false
		match block:
			"drive":
				var target: float = drive_profile.speed
				var surface := _rover_surface(rover_body.position,drive_profile)
				var force := _rover_motor_force(speed,target,rover_body.mass,surface,delta)
				rover_body.apply_central_force(Vector3.RIGHT * force)
				advance = rover_body.position.x-step_start_x >= 3.5
			"scan","vision","lidar","wait","dry","work","stop":
				var velocity := rover_body.linear_velocity
				velocity.x = move_toward(velocity.x,0.0,delta*6.0)
				rover_body.linear_velocity = velocity
				if block == "dry" and career.weather_for_day(career.day) == Career.RAIN:
					sensor_report = "Rain guard: tool paused."
					message.text = sensor_report
					finished = true
				if block in Career.SCAN_BLOCKS and run_step_elapsed <= delta*1.5:
					var offset := target_marker.position-rover_body.position
					var target := Vector2(offset.x,offset.z)
					var sensor := career.sensor_for(career.assembly,block)
					var observation := {"found":false,"label":"Required sensor is not fitted."}
					if sensor != "none":
						var clarity := Sensors.visibility(career.weather_for_day(career.day),sensor == "lidar")
						observation = Sensors.lidar_observation(target,clarity) if sensor == "lidar" else Sensors.camera_observation(target,clarity)
					if bool(observation.found) or not detected:
						sensor_report = str(observation.label)
					detected = detected or bool(observation.found)
					message.text = sensor_report
				if run_step_elapsed >= 0.6:
					if block == "stop":
						finished = true
					else:
						advance = true
		if advance:
			run_pc += 1
			run_step_elapsed = 0.0
			step_start_x = rover_body.position.x
			message.text = "Block %d of %d" % [run_pc+1,career.program.size()]
	if finished:
		var distance := maxf(0.0,rover_body.position.x-run_start.x)
		driving = false
		target_marker.hide()
		camera_returning = true
		wheel_instances.clear()
		rover_root.remove_child(rover_body)
		rover_body.queue_free()
		rover_body = null
		var success := distance >= 2.0 and detected and not bool(drive_profile.overloaded) and bool(drive_profile.stable)
		if success:
			career.runs += 1
			career.mark_tested()
			career.save_game()
			_refresh("Verified %.1f m. %s Open Workshop to deploy." % [distance,sensor_report])
		else:
			_refresh("Drive failed (%.1f m). %s Check block order." % [distance,sensor_report])

		call_deferred("_show_drive_report",distance,success,sensor_report)

## Explain the result in terms of the two things the test measures.
func _show_drive_report(distance: float, success: bool, reading: String) -> void:
	if not _open_panel("Drive report"):
		return
	var result := Label.new()
	result.text = "Test passed" if success else "Test needs attention"
	result.add_theme_font_size_override("font_size",24)
	result.add_theme_color_override("font_color",Color("#365c38") if success else Color("#9c4c2d"))
	overlay_body.add_child(result)
	overlay_body.add_child(_catalog_label("Distance · %.1f / 2 m minimum" % distance))
	overlay_body.add_child(_catalog_label("Target detected" if detected else "Target not detected"))
	if not reading.is_empty() and reading != "Target detected":
		overlay_body.add_child(_catalog_label(reading))
	var overloaded := not drive_profile.is_empty() and bool(drive_profile.overloaded)
	var unstable := not drive_profile.is_empty() and not bool(drive_profile.stable)
	if not success:
		var advice := "Check the order of Drive and Scan, then test again."
		if overloaded:
			advice = "The frame is overloaded. Add a frame or choose a stronger one."
		elif unstable:
			advice = "Move the wheels closer to the heavy end of the rover."
		elif not detected:
			advice = "Check the sensor and place Scan after Drive. Lidar has more range in rain."
		overlay_body.add_child(_catalog_label(advice))
	if drive_for_contract:
		var gap: String = career.contract_fit(quick_contract_id)
		overlay_body.add_child(_catalog_label("Buyer: " + (gap if not gap.is_empty() else "Design meets the job requirements.")))
		if success and gap.is_empty() and career.can_deploy():
			var quote: Dictionary = career.contract_quote(quick_contract_id)
			if not quote.is_empty():
				overlay_body.add_child(_catalog_label("Produce %s · cost %d · sale %d · profit %d coins" % [
					career.design_name(career.active_design_id),int(quote.cost),int(quote.price),int(quote.price)-int(quote.cost)]))
				var accept := _button("Accept buyer job · %d coins" % int(quote.cost))
				accept.disabled = not career.production_order.is_empty() or career.coins < int(quote.cost)
				accept.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
				accept.pressed.connect(func() -> void:
					var note: String = career.order_production(quick_contract_id)
					career.save_game()
					drive_for_contract = false
					_close_workshop()
					_refresh(note)
				)
				overlay_body.add_child(accept)
				if not career.production_order.is_empty():
					overlay_body.add_child(_catalog_label("Collect the current production order first."))
				elif career.coins < int(quote.cost):
					overlay_body.add_child(_catalog_label("Need %d more coins to produce." % (int(quote.cost)-career.coins)))
	# A drive can pass without a work tool. Guide the player to the missing
	# part before asking them to test the changed design again.
	var needs_tool := false
	if success and not drive_for_contract:
		needs_tool = true
		for part in career.assembly:
			if part.category == "tool":
				needs_tool = false
				break
		if needs_tool:
			overlay_body.add_child(_catalog_label("The rover drives and scans. Add a farm tool before deploying it."))
			var add_tool := _button("Add farm tool")
			add_tool.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
			add_tool.pressed.connect(func() -> void:
				_close_workshop()
				_open_workshop(false)
				quick_hub = false
				_fill_workshop()
			)
			overlay_body.add_child(add_tool)
	if success and not drive_for_contract and career.can_deploy():
		var deployed := career.active_design_id in career.fleet_ids
		var matches := deployed and career.deployment_matches()
		var deploy := _button("Back to farm" if matches else ("Update farm rover" if deployed else "Use on farm"))
		deploy.disabled = not deployed and career.fleet_ids.size() >= Career.MAX_FLEET
		deploy.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
		deploy.pressed.connect(func() -> void:
			var note := "Rover is ready on the farm." if matches else career.deploy_design()
			career.save_game()
			_draw_rover_preview()
			_close_workshop()
			_refresh(note)
		)
		overlay_body.add_child(deploy)
		_add_rover_field_action(overlay_body)
		if deploy.disabled:
			overlay_body.add_child(_catalog_label("All three farm spots are occupied. Remove a rover in Studio first."))
	if not success:
		if overloaded or unstable or not detected:
			var parts := _button("Adjust sensor" if not detected and not overloaded and not unstable else "Adjust parts")
			parts.add_theme_stylebox_override("normal",_style(Color("#edc45e"),12))
			parts.pressed.connect(func() -> void:
				_close_workshop()
				_open_workshop(false)
				quick_hub = false
				quick_customizing = true
				quick_swap_mode = true
				quick_remove_mode = false
				quick_move_mode = false
				quick_remove_index = 0
				var category := "frame" if overloaded else ("drive" if unstable else "sensor")
				for i in range(career.assembly.size()):
					if career.assembly[i].category == category:
						quick_remove_index = i
						break
				_fill_workshop()
			)
			overlay_body.add_child(parts)
		var behavior := _button("Edit behavior")
		behavior.pressed.connect(func() -> void:
			_close_workshop()
			_open_workshop(false)
			program_from_quick = true
			quick_builder = false
			program_editing = true
			program_advanced = false
			_fill_workshop()
		)
		overlay_body.add_child(behavior)
		var timing := career.program.duplicate()
		timing.erase("work")
		if timing != Career.DEFAULT_PROGRAM and not overloaded and not unstable:
			var standard := _button("Use standard behavior & retest")
			standard.pressed.connect(func() -> void:
				var contract := drive_for_contract
				var daily := career.program.has("work")
				career.program = Career.DEFAULT_PROGRAM.duplicate()
				if daily:
					career.program.insert(career.program.size()-1,"work")
				career.save_game()
				_close_workshop()
				_start_drive(contract)
			)
			overlay_body.add_child(standard)
	var metrics := VBoxContainer.new()
	metrics.visible = false
	var engineering := _button("Engineering details")
	engineering.pressed.connect(func() -> void:
		metrics.visible = not metrics.visible
		engineering.text = "Hide engineering details" if metrics.visible else "Engineering details"
	)
	overlay_body.add_child(engineering)
	overlay_body.add_child(metrics)
	if not drive_profile.is_empty():
		var surface := _rover_surface(ROVER_PARK,drive_profile)
		metrics.add_child(_catalog_label("%.0f kg · %.1f m/s² estimated acceleration · %.1f m/s target." % [drive_profile.mass,drive_profile.acceleration,drive_profile.speed]))
		metrics.add_child(_catalog_label("Grip %.2f on %s · frame capacity %.0f kg." % [surface.grip,str(surface.kind),float(drive_profile.capacity)]))
		metrics.add_child(_catalog_label("Drive limit %.0f N · rolling resistance %.0f N." % [
			float(surface.force),float(surface.rolling)]))
		metrics.add_child(_catalog_label(_balance_summary(drive_profile)))
	if not success and not drive_for_contract and (overloaded or unstable or not detected):
		return
	if needs_tool:
		return
	var workshop_link := _button("Return to buyer" if drive_for_contract else "Edit rover")
	workshop_link.pressed.connect(func() -> void:
		var resume_buyer := drive_for_contract
		drive_for_contract = false
		_close_workshop()
		if resume_buyer:
			_open_workshop()
			_open_buyer_contracts()
		else:
			_open_workshop(false)
			quick_hub = false
			_fill_workshop()
	)
	overlay_body.add_child(workshop_link)
