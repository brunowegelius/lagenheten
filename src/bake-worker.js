// bake-worker.js — tar emot geometrin och svarar med vad strålarna träffar.
import { makeTracer } from './trace.js';

let tracer = null, range = [0, 0], epoch = 0;

self.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'geo') {
    epoch = m.epoch; range = [m.v0, m.v1];
    tracer = makeTracer(m);
    const r = tracer.trace(m.v0, m.v1, m.portals, m.R, m.S);
    self.postMessage({ type: 'traced', epoch, v0: m.v0, v1: m.v1, ...r }, [r.hemi.buffer, r.ptr.buffer, r.code.buffer, r.wgt.buffer]);
  } else if (m.type === 'sun' && tracer) {
    const vis = tracer.sun(range[0], range[1], m.dir);
    self.postMessage({ type: 'sun', epoch, id: m.id, v0: range[0], vis }, [vis.buffer]);
  } else if (m.type === 'lamps' && tracer) {
    const B = tracer.lamps(range[0], range[1], m.lamps);
    self.postMessage({ type: 'lamps', epoch, id: m.id, v0: range[0], B }, [B.buffer]);
  }
};
