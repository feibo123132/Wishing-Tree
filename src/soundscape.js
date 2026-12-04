import { COURTYARD_GROUND, LAKE, lakeMetric, trailDistance } from './scene/world-layout.js';

const gustPosition = [-2.6, 4.6, .67];
const templePosition = [0, 3.9, -9.4];
const waterPosition = [LAKE.x, 0, LAKE.z];
const random = (min, max) => min + (max - min) * Math.random();

function loopNoise(context) {
  const buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = random(-1, 1);
  return buffer;
}

export function createSoundscape(camera, { ambient, events }, { stoneAt, bell = templePosition, hasWater = true } = {}) {
  let context, ambientGain, eventGain, noise, wind, water;
  let enabled = false;
  let ambientVolume = ambient, eventVolume = events;
  let travelled = 0, distanceToStep = .72, updateAt = 0;
  let birdAt = 4, bellAt = 24, tagAt = 12;
  const played = { birds: 0, temple: 0, tags: 0, steps: 0, wishes: 0 };

  function space(output, distance, position, movement = false) {
    const node = context.createPanner();
    node.panningModel = 'equalpower';
    node.distanceModel = 'inverse';
    node.refDistance = distance;
    node.rolloffFactor = 1.35;
    node.maxDistance = 96;
    node.positionX.value = position[0];
    node.positionY.value = position[1];
    node.positionZ.value = position[2];
    node.connect(output);
    if (movement) node.positionY.setValueAtTime(position[1], context.currentTime);
    return node;
  }

  function wash(type, frequency, distance, position) {
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = .4;
    filter.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.value = 0;
    const panner = space(ambientGain, distance, position, true);
    source.connect(filter).connect(gain).connect(panner);
    source.start();
    return { gain: gain.gain, panner, frequency: filter.frequency };
  }

  function initialize() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error('此浏览器无法播放场景声音。');
    context = new Audio();
    noise = loopNoise(context);
    ambientGain = context.createGain();
    eventGain = context.createGain();
    ambientGain.connect(context.destination);
    eventGain.connect(context.destination);
    wind = wash('lowpass', 780, 22, gustPosition);
    if (hasWater) water = wash('bandpass', 1380, 3.6, waterPosition);
    setVolumes(ambientVolume, eventVolume);
  }

  function setVolumes(ambience, effects) {
    ambientVolume = ambience;
    eventVolume = effects;
    if (!context) return;
    ambientGain.gain.setTargetAtTime(ambientVolume, context.currentTime, .12);
    eventGain.gain.setTargetAtTime(eventVolume, context.currentTime, .12);
  }

  async function setEnabled(next) {
    enabled = next;
    if (!context && next) initialize();
    if (context) await syncVisibility();
  }

  async function syncVisibility() {
    if (!context) return;
    if (!enabled || document.hidden) {
      if (context.state === 'running') await context.suspend();
    } else if (context.state !== 'running') await context.resume();
  }

  function tone(panner, time, frequency, endFrequency, volume, length) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.frequency.setValueAtTime(frequency, time);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, time + length * .85);
    envelope.gain.setValueAtTime(.0001, time);
    envelope.gain.exponentialRampToValueAtTime(volume, time + .016);
    envelope.gain.exponentialRampToValueAtTime(.0001, time + length);
    oscillator.connect(envelope).connect(panner);
    oscillator.start(time);
    oscillator.stop(time + length + .025);
    return oscillator;
  }

  function ring(position, kind) {
    if (!enabled || context?.state !== 'running' || document.hidden) return;
    played[kind]++;
    const temple = kind === 'temple';
    const fundamental = temple ? random(130, 143) : random(594, 740);
    const length = temple ? 4.4 : kind === 'wishes' ? 1.7 : .95;
    const strength = temple ? .19 : kind === 'wishes' ? .21 : .04;
    const panner = space(eventGain, temple ? 11 : 4.5, position);
    const time = context.currentTime + .025;
    for (const [interval, amp] of [[1, 1], [2.01, .40], [2.68, .32], [4.11, .12]]) {
      const note = tone(panner, time, fundamental * interval, fundamental * interval * .998,
        strength * amp, length / interval ** .27);
      if (interval === 1) note.onended = () => panner.disconnect();
    }
  }

  function birds(x, z) {
    played.birds++;
    const panner = space(eventGain, 7, [x + random(-13, 13), random(4, 8), z + random(-17, 7)]);
    const count = Math.floor(random(2, 5));
    const time = context.currentTime + .03;
    for (let i = 0; i < count; i++) {
      const pitch = random(2300, 3700);
      const note = tone(panner, time + i * .17, pitch, pitch * random(.58, 1.29), random(.017, .044), random(.12, .17));
      if (i === count - 1) note.onended = () => panner.disconnect();
    }
  }

  function footstep(x, y, z) {
    played.steps++;
    const paved = x > COURTYARD_GROUND.minX && x < COURTYARD_GROUND.maxX &&
      z > COURTYARD_GROUND.minZ && z < COURTYARD_GROUND.maxZ;
    const stone = stoneAt ? stoneAt(x, z) : paved ? z < -5 || (x > -1.4 && x < 6) : trailDistance(x, z) < 1.02;
    const leaves = !stone && (stoneAt || (paved ? x < 1 : lakeMetric(x, z) > 1.45));
    const src = context.createBufferSource();
    src.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = (stone ? 680 : leaves ? 1850 : 310) * random(.8, 1.2);
    filter.Q.value = stone ? .84 : .58;
    const panner = space(eventGain, 1.6, [x + random(-.15, .15), y - 1.52, z]);
    const gain = context.createGain();
    const time = context.currentTime + .01;
    const length = leaves ? .185 : .128;
    gain.gain.setValueAtTime(.001, time);
    gain.gain.linearRampToValueAtTime(stone ? .22 : .31, time + .024);
    gain.gain.exponentialRampToValueAtTime(.001, time + length);
    src.connect(filter).connect(gain).connect(panner);
    src.start(time, random(.1, 2.55), length + .03);
    src.onended = () => panner.disconnect();
  }

  function update(distance) {
    if (!enabled || !context || context.state !== 'running' || document.hidden) return;
    const now = context.currentTime;
    const { x, y, z } = camera.position;
    travelled += distance;
    if (travelled >= distanceToStep) {
      travelled -= distanceToStep;
      distanceToStep = random(.64, .83);
      footstep(x, y, z);
    }
    if (now < updateAt) return;
    updateAt = now + .12;
    const listener = context.listener;
    const matrix = camera.matrixWorld.elements;
    listener.positionX.setTargetAtTime(x, now, .08);
    listener.positionY.setTargetAtTime(y, now, .08);
    listener.positionZ.setTargetAtTime(z, now, .08);
    listener.forwardX.setTargetAtTime(-matrix[8], now, .08);
    listener.forwardY.setTargetAtTime(-matrix[9], now, .08);
    listener.forwardZ.setTargetAtTime(-matrix[10], now, .08);
    listener.upX.setTargetAtTime(matrix[4], now, .08);
    listener.upY.setTargetAtTime(matrix[5], now, .08);
    listener.upZ.setTargetAtTime(matrix[6], now, .08);
    const gust = (Math.sin(now * .38) + Math.sin(now * .91 + 1.7)) * .5;
    wind.gain.setTargetAtTime(.12 + gust * .034, now, .7);
    wind.frequency.setTargetAtTime(780 + gust * 242, now, .8);
    if (water) {
      const bearing = Math.atan2((z - LAKE.z) / LAKE.rz, (x - LAKE.x) / LAKE.rx);
      water.panner.positionX.setTargetAtTime(LAKE.x + LAKE.rx * .86 * Math.cos(bearing), now, .3);
      water.panner.positionZ.setTargetAtTime(LAKE.z + LAKE.rz * .86 * Math.sin(bearing), now, .3);
      water.gain.setTargetAtTime(.17 + Math.sin(now * .56) * .03, now, .6);
    }
    if (now >= birdAt) { birds(x, z); birdAt = now + random(9, 22); }
    if (now >= bellAt) { ring(bell, 'temple'); bellAt = now + random(38, 83); }
    if (now >= tagAt && Math.hypot(x + 2.6, z - .67) < 15) {
      ring(gustPosition, 'tags');
      tagAt = now + random(17, 43);
    }
  }

  return { setEnabled, setVolumes, syncVisibility, update, chime: (position) => ring(position, 'wishes'),
    diagnostics: () => ({ enabled, context: context?.state ?? 'off', counts: { ...played } }) };
}
