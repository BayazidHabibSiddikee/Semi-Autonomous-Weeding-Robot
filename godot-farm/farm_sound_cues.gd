extends Node
## Short, quiet action cues. Two shared players bound the cost during bulk work.

const CUES := {
	"plant_mode": preload("res://assets/sounds/plant_mode.wav"),
	"plant": preload("res://assets/sounds/plant.wav"),
	"water": preload("res://assets/sounds/water.wav"),
	"harvest": preload("res://assets/sounds/harvest.wav"),
	"ready": preload("res://assets/sounds/ready.wav"),
	"expand": preload("res://assets/sounds/expand.wav"),
	"build": preload("res://assets/sounds/build.wav"),
	"sale": preload("res://assets/sounds/sale.wav"),
}

var enabled := true
var players: Array[AudioStreamPlayer] = []
var next_player := 0
var last_cue_ms := -1000

func _ready() -> void:
	for i in range(2):
		var player := AudioStreamPlayer.new()
		player.volume_db = -15.0
		add_child(player)
		players.append(player)

func set_enabled(value: bool) -> void:
	enabled = value
	if not enabled:
		for player in players:
			player.stop()

func play_cue(kind: String) -> void:
	if not enabled or players.is_empty() or not CUES.has(kind):
		return
	var now := Time.get_ticks_msec()
	if now - last_cue_ms < 140:
		return
	last_cue_ms = now
	var player := players[next_player]
	next_player = (next_player + 1) % players.size()
	player.stream = CUES[kind]
	player.play()
