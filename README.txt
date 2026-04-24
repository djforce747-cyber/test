GeoFS Gulfstream Fleet Addon Package

Files:
- geofs_g650_fleet_addon.user.js  Tampermonkey userscript
- g650_animated_blue.glb           G650-style model, blue livery
- g650_animated_gold.glb           G650-style model, gold livery
- g700_animated_blue.glb           G700-style model, blue livery
- g700_animated_gold.glb           G700-style model, gold livery

What is included:
- Real glTF animation channels:
  - door_open / door_close
  - stairs_deploy / stairs_retract
  - gear_up_* / gear_down_*
  - engine_spool_*
- Bottom toolbar fleet selector
- G650 / G700 selection
- Blue / Gold livery selection
- GeoFS control-linked animations:
  - Gear control toggles landing gear animation
  - Brakes toggle door animation
  - Flaps toggle stairs animation
  - Throttle changes engine fan animation speed

Setup:
1. Host the .glb files somewhere public.
   Recommended: GitHub repo + jsDelivr CDN.
2. Open geofs_g650_fleet_addon.user.js.
3. Replace the MODEL_URLS links at the top with your hosted .glb URLs.
4. Install the script in Tampermonkey.
5. Open GeoFS and use the bottom toolbar.

Important:
- GeoFS/Tampermonkey cannot load .glb files directly from this chat download path.
- The model is an original G650/G700-style lookalike, not an official Gulfstream asset.
- Flight physics are still the base GeoFS aircraft unless we add a separate physics tuning layer later.
