// Sabotase Dapur — screenshot staging. Each shot sets the game up at a
// readable moment and renders exactly one frame. The staging runs inside
// the page (same sim, same renderer), so the screenshots are the real game,
// not a mock. `?shot=title|sabotage|knife|win` + `?seed=N`.

export function stageShot(game, name) {
  const g = game;
  // NOTE: resetRun() REPLACES g.bram with a fresh object, so `b` must be
  // re-captured after every resetRun — capturing it once at the top left
  // every shot staging Bram at the patrol start (the old object).
  const snapCam = () => {
    g.renderer.camTarget = { x: g.turkey.x, z: g.turkey.z };
  };
  // Stage the cat too: it must be somewhere readable in every shot.
  const stageCat = (x, z, facing, mode = 'patrol') => {
    g.cat.x = x; g.cat.z = z; g.cat.facing = facing; g.cat.mode = mode;
    g.cat.path = null; g.cat.pathIdx = 0; g.cat.speed = 0;
  };
  if (name === 'title') {
    g.resetRun();
    const t = g.turkey, b = g.bram;
    g.state = 'title';
    g.showScreen('title');
    t.x = 2; t.z = 13.5; t.facing = 0.5;
    b.x = 18; b.z = 9; b.facing = Math.PI; b.state = 'patrol';
    stageCat(10.5, 4, 0.8);
    snapCam();
  } else if (name === 'sabotage') {
    // Mid-channel at the oven, progress ring half full, Bram closing in
    // from the table with a dotted sight-line. The cat patrols the middle.
    g.resetRun();
    const t = g.turkey, b = g.bram;
    g.state = 'playing';
    g.showScreen(null);
    t.x = 4.5; t.z = 2.6; t.facing = Math.PI; t.crouching = false;
    g.channel = { kind: 'oven', site: { x: 4.5, z: 2.6 }, progress: 1.8, duration: 3, active: true, x: 4.5, z: 2.6 };
    g.channelProgress.oven = 1.8;
    b.x = 10.5; b.z = 6.5; b.facing = Math.atan2(t.x - b.x, t.z - b.z);
    b.state = 'suspicious';
    b.bb.canSee = true;
    b.bb.lastKnown = { x: t.x, z: t.z };
    stageCat(10, 7.5, Math.atan2(t.x - 10, t.z - 7.5), 'stalk');
    // The cat is mid-stalk here: crouched low, amber cone, "?" above it
    // — the new second behaviour reads in this still.
    g.cat.stalkTarget = { x: t.x, z: t.z };
    g.cat.stalkTime = 1.5;
    g.updateHUD();
    snapCam();
  } else if (name === 'knife') {
    // The turkey carries the knife toward the drawer; one cage already
    // open, its freed turkey running for the door; Bram patrols the middle.
    // The cat has just spotted the turkey — red cone, "!" above it.
    g.resetRun();
    const t = g.turkey, b = g.bram;
    g.state = 'playing';
    g.showScreen(null);
    g.missions.cageA = true;
    g.cageOpen[0] = true;
    g.carryingKnife = true;
    g.knifeState = 'carried';
    // Face the camera (south) so the turkey's front — and the knife in
    // front of it — reads; Bram is kept in frame at the right, far enough
    // not to overlap the turkey.
    t.x = 11; t.z = 4; t.facing = 0; t.crouching = false;
    b.x = 15; b.z = 7; b.facing = Math.PI / 2; b.state = 'patrol';
    stageCat(14, 5, Math.atan2(t.x - 14, t.z - 5), 'alert');
    g.updateHUD();
    g.renderer.freeTurkey(0, { x: 19, z: 13.1 }, { x: 20.5, z: 3.2 });
    // Fast-forward the freed turkey mid-run so it reads in the still —
    // kept inside the frame this time, not cut off at the right edge.
    const ft = g.renderer.freedTurkeys[0];
    ft.t = 0.8;
    ft.group.position.set(18, 0, 9.5);
    snapCam();
  } else if (name === 'win') {
    // All three missions done, the back door open, the turkey stepping
    // out, both freed turkeys celebrating, Bram far away and too late.
    // The celebrating turkeys stand BIG and close to the camera (south,
    // lower in the frame) at 1.5x scale under the win light — the last
    // round's small, dusk-dark celebration did not read.
    g.resetRun();
    const t = g.turkey, b = g.bram;
    g.state = 'won';
    g.showScreen('win');
    g.missions = { oven: true, knife: true, cageA: true, cageB: true };
    g.cageOpen = [true, true];
    g.doorLocked = false;
    g.updateColliders();
    g.score = 2450;
    g.updateHUD();
    t.x = 20.5; t.z = 1.8; t.facing = Math.PI; t.crouching = false;
    b.x = 6; b.z = 12; b.facing = Math.PI / 4; b.state = 'patrol';
    stageCat(13.5, 5.5, 0.8);
    g.renderer.freeTurkey(0, { x: 19, z: 13.1 }, { x: 17.5, z: 6.5 });
    g.renderer.freeTurkey(1, { x: 21.6, z: 13.1 }, { x: 22.0, z: 6.5 });
    const ft0 = g.renderer.freedTurkeys[0];
    const ft1 = g.renderer.freedTurkeys[1];
    ft0.state = 'celebrate'; ft0.group.position.set(17.5, 0, 6.5); ft0.group.scale.setScalar(1.5);
    ft1.state = 'celebrate'; ft1.group.position.set(22.0, 0, 6.5); ft1.group.scale.setScalar(1.5);
    snapCam();
  } else {
    return false;
  }
  g.renderOnce();
  window.__shotReady = true;
  return true;
}
