extends SceneTree

const Farm := preload("res://farm_state.gd")

func _initialize() -> void:
	var farm := Farm.new()
	farm.rank_floor = 4
	farm.sales = 18
	farm.coins = 250
	farm.buildings = [{"kind":"workshop","slot":0,"rotation":0,"level":2,"paint":"original","awaiting_collection":true}]
	farm.career_claimed = 6
	farm.career_events = {"product":true,"roverWork":true,"layout":true}
	farm.product_batches_sold = 3
	farm.crop_stock = {"0":2,"1":2,"2":0}
	farm.crates = 4
	farm.make_blend("Market jar",[1,1,0])
	farm.make_blend("Field mix",[1,1,0],"standard","forest",false,true)
	if not farm.save_game():
		fail("Cannot write initial career")
		return
	var loaded := Farm.new()
	loaded.load_game()
	if loaded.blend_jobs.size() != 1 or loaded.blend_lots.size() != 1 or loaded.ready_project_slots != [0]:
		fail("Lost a job, stored product or completed building on a cold load")
		return
	if loaded.coins != farm.coins or loaded.crates != 0 or loaded.career_claimed != 6 or not loaded.career_events.get("roverWork",false):
		fail("Stored stock, balance or progress changed")
		return
	var quote := loaded.refine_quote(0)
	if quote.is_empty() or not quote.available or int(quote.fee) != 4:
		fail("Refinement quote")
		return
	loaded.refine_blend(0)
	if loaded.coins != farm.coins-4 or loaded.blend_jobs.size() != 2 or loaded.blend_jobs[1].ready_at <= loaded.blend_jobs[0].ready_at:
		fail("Production did not join the existing queue")
		return
	loaded.ready_project_slots.clear()
	loaded.save_game()
	var reopened := Farm.new()
	reopened.load_game()
	if reopened.blend_jobs.size() != 2 or not reopened.blend_jobs[1].lot.get("refined",false) or not reopened.ready_project_slots.is_empty():
		fail("Queued refined batch or collection state changed")
		return
	reopened.advance_day()
	reopened.collect_blend(1)
	reopened.save_game()
	var stored := Farm.new()
	stored.load_game()
	if stored.blend_lots.size() != 1 or not stored.blend_lots[0].get("refined",false) or not stored.refine_quote(0).is_empty():
		fail("Stored refinement did not survive reload")
		return
	var before := stored.coins
	var net: int = stored.settle_sale(int(quote.gross),2).net
	stored.sell_blend(0)
	stored.sell_blend(0)
	if stored.coins != before+net or stored.product_batches_sold != 4 or not stored.career_events.get("refinedSale",false):
		fail("Sale or duplicate collection")
		return
	for i in range(3): stored.claim_career_milestone()
	stored.save_game()
	var finished := Farm.new()
	finished.load_game()
	if finished.career_claimed != 9 or finished.coins != before+net+35+40+45 or not finished.career_events.get("layout",false):
		fail("Inconsistent career claim")
		return
	print("TRANSFER OK: workshop, queue, collection, refined sale and nine career milestones")
	quit()

func fail(reason: String) -> void:
	print("TRANSFER FAILED: ", reason)
	quit(1)
