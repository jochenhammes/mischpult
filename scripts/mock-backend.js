/* Mock audio backend for trying out the GUI without real audio hardware.
 *
 * Usage: node scripts/mock-backend.js   (listens on ws://localhost:8080)
 *
 * State lives in memory only and is lost on restart. Meter values are random,
 * but follow trim, fader, mute and mix routing. EQ, compressor, pan and
 * mid/side settings are stored but have no effect on the meters.
 */
const { Server } = require('ws');

const PORT = Number(process.env.PORT) || 8080;
const PFL = '1000';

const fader = () => ({ muted: false, volume: 1 });

const filters = () => ({
  gain: { value: 0 },
  pan: { value: 0 },
  eq: { bands: {} },
  compressor: {
    attack: 50,
    gain: 0,
    knee: 0,
    ratio: 1,
    release: 200,
    threshold: 0
  }
});

const newStrip = (index, label = '') => ({
  label,
  input: {
    input_slot: Number(index),
    first_channel: 0,
    second_channel: 1,
    is_stereo: true
  },
  fader: fader(),
  filters: {
    ...filters(),
    mid_side: {
      enabled: false,
      input_format: 'lr_stereo',
      invert_polarity: false,
      mid_amount: 1,
      side_amount: 1
    }
  }
});

const newMix = (label = '') => ({
  label,
  fader: fader(),
  filters: filters(),
  inputs: { strips: {}, mixes: {} }
});

const mixInput = (muted = false, origin = 'post_fader') => ({
  muted,
  volume: 1,
  origin
});

const newOutput = (index = 0, origin = 'post_fader') => ({
  input: { index, origin, source: 'mix' },
  meters: { enable_ebu_meters: false }
});

const initialState = () => {
  const strips = {};
  ['Moderation', 'Gast 1', 'Gast 2', 'Telefon', 'Musik', 'Jingles'].forEach(
    (label, i) => {
      strips[i + 1] = newStrip(i + 1, label);
    }
  );
  [1, 2, 3, 4].forEach((id) => {
    strips[id].input.is_stereo = false;
  });
  strips[4].fader.muted = true;
  strips[5].fader.volume = 0.1; // music bed at -20 dB

  const program = newMix('Program');
  const pfl = newMix('PFL');
  Object.keys(strips).forEach((id) => {
    program.inputs.strips[id] = mixInput();
    pfl.inputs.strips[id] = mixInput(true, 'pre_fader');
  });
  pfl.inputs.mixes[1] = mixInput(true, 'pre_fader');

  return {
    strips,
    mixes: { 1: program, [PFL]: pfl },
    outputs: {
      main: newOutput(1),
      aux: newOutput(),
      pfl: newOutput(Number(PFL), 'pre_fader')
    }
  };
};

let state = initialState();

const isObject = (v) => v !== null && typeof v === 'object';

const merge = (target, source) => {
  Object.entries(source).forEach(([key, value]) => {
    if (key === '__proto__') return;
    if (isObject(value) && isObject(target[key])) merge(target[key], value);
    else target[key] = value;
  });
};

// "/audio/strips/1/fader" -> state.strips['1'].fader
const resolve = (parts) =>
  parts.reduce(
    (node, part) =>
      node && Object.prototype.hasOwnProperty.call(node, part)
        ? node[part]
        : undefined,
    state
  );

const server = new Server({ port: PORT });

const send = (client, message) => {
  if (client.readyState === client.OPEN) client.send(JSON.stringify(message));
};

const broadcast = (type, resource) =>
  server.clients.forEach((c) => send(c, { type, body: { resource } }));

const removeFromMixes = (kind, id) => {
  Object.entries(state.mixes).forEach(([mixId, mix]) => {
    if (!mix.inputs[kind][id]) return;
    delete mix.inputs[kind][id];
    broadcast('state-remove', `/mixes/${mixId}/inputs/${kind}/${id}`);
  });
};

// Returns an error text, or undefined on success
const runCommand = (parts, { command, parameters = {} }) => {
  const path = parts.join('/');
  const id = String(parameters.index);

  if (command === 'reset') {
    if (path === '') state = { ...initialState(), strips: {}, mixes: {} };
    // Output meter reset: nothing is accumulated, so nothing to do
    return;
  }

  if (path === 'strips' || path === 'mixes') {
    if (command.startsWith('add_')) {
      if (state[path][id]) return `${id} already exists`;
      state[path][id] = path === 'strips' ? newStrip(id) : newMix();
      broadcast('state-add', `/${path}/${id}`);
    } else {
      delete state[path][id];
      broadcast('state-remove', `/${path}/${id}`);
      removeFromMixes(path, id);
    }
    return;
  }

  const target = resolve(parts);
  if (!target) return `Unknown resource /audio/${path}`;
  const resource = `/${path}/${id}`;

  if (command.startsWith('add_')) {
    if (target[id]) return `${id} already exists`;
    target[id] =
      command === 'add_band'
        ? { type: 'none', freq: 1000, gain: 0, q: 0.707 }
        : mixInput();
    broadcast('state-add', resource);
  } else if (command.startsWith('remove_')) {
    delete target[id];
    broadcast('state-remove', resource);
  } else {
    return `Unknown command ${command}`;
  }
};

const handle = (client, message) => {
  const { type, resource = '', body } = message;
  const parts = resource.split('/').slice(2);

  switch (type) {
    case 'subscribe':
      client.subscribed = true;
      send(client, { type: 'subscribe-response', resource, body: state });
      break;
    case 'unsubscribe':
      client.subscribed = false;
      break;
    case 'get': {
      const result = resolve(parts);
      if (result) {
        send(client, { type: 'get-response', resource, body: result });
      }
      break;
    }
    case 'set': {
      const target = resolve(parts);
      if (!target) break;
      merge(target, body);
      // Keep other open browser tabs in sync
      const patch = parts.reduceRight((acc, key) => ({ [key]: acc }), body);
      server.clients.forEach((c) => {
        if (c !== client && c.subscribed) {
          send(c, { type: 'state-change', body: patch });
        }
      });
      break;
    }
    case 'command': {
      const error = runCommand(parts, body);
      send(client, {
        type: 'command-response',
        resource,
        ...(error ? { error } : { body: {} })
      });
      break;
    }
    case 'sampling-start':
      client.samplers.add(resource);
      break;
  }
};

// --- Fake meters (all levels in dB) ---

const SILENCE = -100;
const toDb = (ratio) => (ratio > 0 ? 20 * Math.log10(ratio) : SILENCE);
const faderDb = ({ muted, volume }) => (muted ? SILENCE : toDb(volume));
const sumDb = (levels) =>
  Math.max(
    SILENCE,
    10 *
      Math.log10(levels.reduce((sum, db) => sum + 10 ** (db / 10), 0) || 1e-10)
  );

let tick = 0; // one tick = 100 ms

// Who is talking: the host (1) takes turns with the guests and the caller
const TURNS = [1, 2, 1, 3, 1, 4];
const TURN_TICKS = 60;
const talking = (id) =>
  TURNS[Math.floor(tick / TURN_TICKS) % TURNS.length] === id;
const speech = () => {
  // Short gaps between sentences, otherwise syllable-like movement
  if (tick % 23 < 3) return -45 + 5 * Math.random();
  return -18 + 5 * Math.sin(tick / 1.7) + 6 * Math.random() - 3;
};
const room = () => -54 + 4 * Math.random();

// One source per input strip; strips added later just stay at room noise
const sources = {
  1: () => (talking(1) ? speech() : room()),
  2: () => (talking(2) ? speech() : room()),
  3: () => (talking(3) ? speech() : room()),
  4: () => (talking(4) ? speech() - 6 : room() - 4),
  5: () => -14 + 3 * Math.sin(tick / 4) + 3 * Math.random(),
  // A five second jingle every half minute
  6: () => (tick % 300 < 50 ? -10 + 6 * Math.random() - 3 : SILENCE)
};
const signal = (id, side) => (sources[id] || room)() + side * Math.random();

const level = (source, id, origin, side, seen = new Set()) => {
  const node = state[source][id];
  if (!node || seen.has(source + id)) return SILENCE;
  const trim = node.filters.gain.value;
  let pre;
  if (source === 'strips') {
    pre = signal(id, node.input.is_stereo ? side : 0) + trim;
  } else {
    const path = new Set(seen).add(source + id);
    const inputs = ['strips', 'mixes'].flatMap((kind) =>
      Object.entries(node.inputs[kind]).map(([inputId, input]) =>
        input.muted
          ? SILENCE
          : level(kind, inputId, input.origin, side, path) + toDb(input.volume)
      )
    );
    pre = sumDb(inputs) + trim;
  }
  return origin === 'pre_fader' ? pre : pre + faderDb(node.fader);
};

const peaks = (source, id, origin) => ({
  peak_left: level(source, id, origin, 0),
  peak_right: level(source, id, origin, -2)
});

const sample = (resource) => {
  const [, , kind] = resource.split('/');
  const entries = Object.keys(state[kind] || {}).map((id) => {
    if (kind !== 'outputs') {
      return [id, { pre_fader_meter: peaks(kind, id, 'pre_fader') }];
    }
    const { index, origin, source } = state.outputs[id].input;
    const meters = peaks(
      `${source}${source === 'mix' ? 'es' : 's'}`,
      index,
      origin
    );
    const loudness = Math.max(meters.peak_left - 4, -70);
    return [
      id,
      {
        meters: {
          ...meters,
          ebu_m: loudness,
          ebu_s: loudness - 1,
          ebu_i: loudness - 2
        }
      }
    ];
  });
  return { [kind]: Object.fromEntries(entries) };
};

setInterval(() => {
  tick += 1;
  server.clients.forEach((client) => {
    client.samplers.forEach((resource) => {
      send(client, {
        type: 'sampling-update',
        resource,
        body: { audio: sample(resource) }
      });
    });
  });
}, 100);

server.on('connection', (client) => {
  client.samplers = new Set();
  client.on('message', (data) => {
    try {
      [JSON.parse(data)].flat().forEach((m) => handle(client, m));
    } catch (error) {
      console.error('Bad message:', String(data), error);
    }
  });
  send(client, { type: 'event', event: 'connect' });
});

console.log(`Mock audio backend listening on ws://localhost:${PORT}`);
