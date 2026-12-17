# Lunar Echo 1.2 · The Missing Six

[Download the complete game](https://github.com/mikiaflx-commits/lunar_explore/releases/download/v1.2/Lunar-Echo-v1.2.zip) · [中文说明](README.md)

Extract the ZIP and open `月面回声/dist/月面回声.html` in Chrome or Edge. The game runs offline without a server or an installer.

At 02:48, a moonquake cuts your link to Earth. You are Lin Yao, the only astronaut outside. Your six crewmates vanish from the tracking display. The power station registers six new loads.

Open [Lunar Echo](dist/月面回声.html) in a browser with WebGL 2 and hardware acceleration. Select **English** at the top right. Choose one of three independent save slots and start a new investigation or continue. Skip the prologue with Space or Esc. You can replay it from the pause menu.

The crew, Earth Control and family members speak in 22 English recordings. Lin has no spoken narration. Set **Radio subtitles** to Chinese, English or Off on the title screen or in the pause menu. Subtitles follow the recordings phrase by phrase and can stay on with voices muted. Press Esc and select **Voices off** to keep music and sound effects on. The browser remembers this setting. [Listen to a short radio preview](dist/月面回声-英文电台.mp3).

## Controls

- Move with WASD, hold Shift to run and press Space to jump. V switches between first and third person. Exploration has no crosshair. Move the mouse to look around without holding a button. Click an empty part of the scene to turn continuously. Press Tab to release and show the cursor.
- Click or press E near a console, hatch, find or rover. In an airlock, open the first door, walk into the chamber, click again to cycle the pressure and walk through the other door.
- Press R outside to recall the rover. Drive with WASD and brake with Space. The Ice Well and Time Lab have dust walls. Only a rover can pass the south gates. Assisted driving stops short of each gate. Hold W through it, then brake beyond the gate before dismounting.
- Under the red lights, find the **Corridor console** on the wall before the bulkhead. Choose **Enter maintenance mode** to switch on the white work lights. The observation window is sealed. Use the side door until the repair is complete. The whole bulkhead then rises and normal lighting returns. Either terminal can then set a custom color or select one of seven presets for that station.
- At the Ice Well, the quake ruptured the east service passage and disabled the electrolyzer and airlock drives. The airlock stays shut even after the heater is repaired. Use the entrance on the right. Follow amber arrows around the fallen beams on the way in and cyan arrows on the way out. Press E at either end for assistance. No pressure cycle is possible.
- Press M for a map or indoor directions. H offers navigation, puzzle help, solutions and emergency rescue. T opens antenna practice. Use A/D to slew the dish and W/S to adjust elevation. Confirm with Enter when the reticle covers Earth.
- Visit Power, Relay, Ice Well, Time Lab and Control, in that order. Each crew journal also offers a separate investigation. Recover all five journals and reestablish contact to unlock a private message.
- Solving any of the first four consoles saves your progress and returns you straight to the scene. Follow the orange exit marker. Press E at a repaired console to change the lighting. For a guided walk, press H and select **Guide to exit**, or press M and select **Airlock** or **Service passage**. At the Ice Well, oxygen use resumes immediately.
- Open Lost & found with J. Undiscovered items give search clues. Approach gold signals on foot and click to collect. You can finish the story without collecting all nine.
- The suit display estimates remaining seconds at your current speed. A full tank lasts about 43 seconds walking outside or 34 seconds walking inside the breached Ice Well. Menus pause oxygen use. The rover and four working habitats replenish your supply. The Ice Well has two emergency bottles and no automatic refill. Press B to use a carried spare. Rescue brings you and your rover back to the landing zone with a full tank and your investigation intact.
- At zero oxygen you lose 8 HP per second until you restore the supply. Getting out of a moving rover costs health in proportion to the square of its speed, even in reverse. Check the predicted damage and brake before getting out. At zero health, select **Revive** to return to the landing site with full health and oxygen. Repairs and investigation progress remain intact. Spent bottles stay empty.
- Esc opens the pause menu. Save, switch music, replay the prologue or return to the main menu there. The four pieces in the [original score](dist/月面回声-四曲原声.mp3) also play in sequence in the game.

## Instrument tips

Balance the two 12 kW rails separately before checking total pump flow. At Relay, compensate for delay and attenuation to match the received waveform. At the Ice Well, the four linked elbows only turn their immediate neighbors. At the Time Lab, all three dials are coupled in a loop. The final uplink compares differences in power and one-way versus round-trip time. It needs a check digit after the four-digit location. Use H for an exact solution at any console.

## Saves

Existing 1.2 saves keep their health and repairs. A repaired station loads with its bulkhead already raised. Older saves without health data start at full health. Each slot keeps its own maintenance status, custom lighting, oxygen and health. Loading a save made mid-cycle at the old Ice Well airlock places you at the service passage on the side you came from.

Active play autosaves every 15 seconds and on discoveries. Saves use local browser storage. Use the same browser profile and file location. Private browsing, moving the HTML or clearing site data may make saves unavailable. Starting over clears only the selected slot after confirmation.

## Offline voices

Kokoro 82M generated the voice clips locally. See `voices/script.json` for the bilingual script and `voices/timing.js` for phrase boundaries. The build embeds the audio from `voices/data.js` in the HTML file. You can play offline without installing a speech model.
