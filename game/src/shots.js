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
  if (name === 'title') {
    g.resetRun();
    const t = g.turkey, b = g.bram;
    g.state = 'title';
    g.showScreen('title');
    t.x = 2; t.z = 13.5; t.facing = 0.5;
    b.x = 12; b.z = 4; b.facing = Math.PI; b.state = 'patrol';
    snapCam();
  } else if (name === 'sabotage') {
    // Mid-channel at the oven, progress ring half full, Bram closing in
    // from the table with a dotted sight-line.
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
    g.updateHUD();
    snapCam();
  } else if (name === 'knife') {
    // The turkey carries the knife toward the drawer; one cage already
    // open, its freed turkey running for the door; Bram patrols the middle.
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
    g.updateHUD();
    g.renderer.freeTurkey(0, { x: 19, z: 13.1 }, { x: 20.5, z: 3.2 });
    // Fast-forward the freed turkey mid-run so it reads in the still.
    const ft = g.renderer.freedTurkeys[0];
    ft.t = 0.8;
    ft.group.position.set(19.5, 0, 8.5);
    snapCam();
  } else if (name === 'win') {
    // All three missions done, the back door open, the turkey stepping
    // out, both freed turkeys celebrating, Bram far away and too late.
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
    t.x = 20.5; t.z = 1.4; t.facing = Math.PI; t.crouching = false;
    b.x = 6; b.z = 12; b.facing = Math.PI / 4; b.state = 'patrol';
    g.renderer.freeTurkey(0, { x: 19, z: 13.1 }, { x: 19.2, z: 3.0 });
    g.renderer.freeTurkey(1, { x: 21.6, z: 13.1 }, { x: 21.8, z: 3.0 });
    const ft0 = g.renderer.freedTurkeys[0];
    const ft1 = g.renderer.freedTurkeys[1];
    ft0.state = 'celebrate'; ft0.group.position.set(19.2, 0, 3.0);
    ft1.state = 'celebrate'; ft1.group.position.set(21.8, 0, 3.0);
    snapCam();
  } else {
    return false;
  }
  g.renderOnce();
  window.__shotReady = true;
  return true;
}
