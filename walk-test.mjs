// node walk-test.mjs — exercise the actual routes, brush, skeleton and both meshes without WebGL.
import assert from 'node:assert/strict';
import {MeshStandardMaterial, Vector3} from 'three';
import {createField} from './src/field.js';
import {lagoon, meadow} from './src/fauna.js';
import {createWalker} from './src/trails.js';

const material = new MeshStandardMaterial();
const tolerance = 1e-5; // metres

// An off-centre point on the skin catches rotating toes even if the ankle
// stays put. Pick it independently for the coarse and detailed geometries.
function toeVertex(skin, foot) {
  const p = skin.geometry.attributes.position;
  let tip = -1;
  for (let i = foot.start; i < foot.end; ++i) {
    if (p.getY(i) === 0 && (tip < 0 || p.getX(i) > p.getX(tip))) tip = i;
  }
  assert(tip >= 0, 'No contact vertices on ' + foot.label);
  return tip;
}

function exercise(route, name, index, mobile) {
  const field = createField(7321);
  const walker = createWalker(field, route, mobile, material, index);
  const {rig, skin, steps, strides} = walker;
  const fps = mobile ? 30 : 60;
  let time = 0, slip = 0, reach = 0, samples = 0, restoredHeight = 0;
  const contacts = rig.feet.map(foot => ({
    tip: toeVertex(skin, foot), pad: new Vector3(), toe: new Vector3(), planted: false, landings: 0
  }));
  const pad = new Vector3(), toe = new Vector3(), target = new Vector3();
  const where = () => `${name} at stride ${walker.phase.toFixed(5)}`;
  assert.equal(contacts.length, 4);

  function tick(dt = 1 / fps, restored = null) {
    const before = skin.position.clone(), phase = walker.phase;
    time += dt;
    walker.update(time, route, dt);
    assert(skin.visible && Number.isFinite(walker.phase), where() + ' disappeared');
    if (samples) {
      assert(walker.phase >= phase && walker.phase - phase <= dt + tolerance, where() + ' skipped a step');
      if (restored) before.y = skin.position.y; // undo can raise the ground under a resting pad
      assert(skin.position.distanceTo(before) <= 3 * dt + tolerance, where() + ' jumped');
    }
    for (const [i, foot] of rig.feet.entries()) {
      const step = steps[i], contact = contacts[i];
      // Check the solved ankle against the requested landing, including
      // the swing. A static foot that never reaches its target must fail.
      pad.set(0, -rig.ankleY, 0).applyMatrix4(foot.sole.matrixWorld);
      target.copy(step.pad).applyMatrix4(skin.matrixWorld);
      reach = Math.max(reach, foot.reachError * route.scale, pad.distanceTo(target));
      assert(reach < tolerance, `${where()} ${foot.label} missed by ${reach} m`);
      if (step.planted) {
        skin.getVertexPosition(contact.tip, toe).applyMatrix4(skin.matrixWorld);
        const reground = restored && Math.hypot(pad.x - restored.x, pad.z - restored.z)
          <= restored.radius + route.scale * .5;
        if (reground) {
          // A foot resting at the rim may need to rise or fall when the
          // brush is undone. Its horizontal position and heading stay fixed.
          const dy = pad.y - contact.pad.y;
          restoredHeight = Math.max(restoredHeight, Math.abs(dy));
          contact.pad.y += dy;
          contact.toe.y += dy;
        }
        if (!contact.planted) {
          contact.pad.copy(pad);
          contact.toe.copy(toe);
          ++contact.landings;
        }
        if (!contact.planted || reground) {
          // On a slope the horizontal pad blends the centre and higher rim.
          const gap = pad.y - field.height(pad.x, pad.z);
          assert(gap >= -tolerance && gap < .25 * route.scale, `${where()} unsupported pad (${gap} m)`);
        }
        slip = Math.max(slip, pad.distanceTo(contact.pad), toe.distanceTo(contact.toe));
        assert(slip < tolerance, `${where()} ${foot.label} slipped ${slip} m`);
        ++samples;
      }
      contact.planted = step.planted;
    }
  }

  function walkTo(phase) {
    const deadline = time + 4 * (phase - walker.phase) + 2;
    while (walker.phase < phase) {
      assert(time < deadline, where() + ' stopped before ' + phase);
      tick();
    }
  }

  // Record two points on a clean lap instead of recreating the planner's
  // path formula. Each foot must lift and land throughout the entire lap.
  tick(0);
  const origin = skin.position.clone(), start = walker.phase;
  const obstacles = [false, true].map((add, i) => {
    const offset = (i + 1) * strides / 3;
    walkTo(start + offset);
    return {add, offset, x: skin.position.x, z: skin.position.z};
  });
  walkTo(start + strides);
  assert(skin.position.distanceTo(origin) < 3 / fps, where() + ' failed to close the loop');
  for (const contact of contacts) assert(contact.landings >= strides, where() + ' missed landings');
  const lapSamples = samples;

  function edit(x, z, radius, add) {
    const y = field.height(x, z);
    assert(field.edit(x, y + (add ? .75 * radius : 0), z, radius, add));
    walker.refresh(x, z, radius);
    tick(0);
  }
  function undo(atStop = false) {
    const stroke = field.undo();
    assert(stroke);
    walker.refresh(stroke.x, stroke.z, stroke.radius);
    tick(0, atStop ? stroke : null);
  }

  // Inside the loop but off the trail. Force a survey in mid-stride.
  walkTo(start + strides + .23);
  edit(route.x, route.z, 1, false);
  walkTo(start + strides + .36);
  undo();
  for (const {x, z, offset, add} of obstacles) {
    const from = walker.phase, blocked = start + strides + offset, radius = 1.65;
    const deadline = time + 4 * (blocked - from) + 2;
    edit(x, z, radius, add);
    let previous;
    do {
      previous = walker.phase;
      tick();
      assert(time < deadline, where() + ' never came to rest');
      assert(walker.phase < blocked, where() + (add ? ' walked through a mound' : ' walked into a hole'));
    } while (walker.phase > previous);
    assert(walker.phase > from + .5, where() + ' halted too early');
    const stop = skin.position.clone();
    assert(Math.hypot(stop.x - x, stop.z - z) > radius, where() + ' stopped inside the brush');
    for (let i = 0; i < 2 * fps; ++i) {
      tick();
      assert.equal(walker.phase, previous, where() + ' restarted on a blocked trail');
      assert(stop.distanceTo(skin.position) < tolerance && steps.every(s => s.planted),
        where() + ' did not hold a four-footed stop');
    }
    undo(true);
    walkTo(blocked + .25);
  }
  assert.equal(field.history.length, 0);
  console.log(`${name} · ${strides} strides, ${lapSamples} planted samples, max slip ${slip.toExponential(2)} m, reach error ${reach.toExponential(2)} m, cut/build/undo passed (pad height adjustment ${restoredHeight.toFixed(3)} m)`);
}

assert.equal(lagoon.length + meadow.length, 5);
for (const mobile of [false, true]) {
  for (const [site, routes] of Object.entries({lagoon, meadow})) {
    routes.forEach((route, i) => exercise(route, `${mobile ? 'touch' : 'desktop'} ${site} ${i + 1}`, i, mobile));
  }
}
