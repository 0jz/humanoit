"""Continuous sweater solve on the joined 10 Hz Dynamic body samples."""
import base64
import json
import sys
import time

import numpy as np
from scipy.spatial import cKDTree

from body import Body, mesh


def decode(packet):
    # Coordinates centered one metre above the floor, 0.05 mm resolution.
    raw = base64.b64decode(packet, validate=True)
    p = np.frombuffer(raw, '<i2').reshape(50, -1, 3).astype('f4') / 20000
    p[:, :, 1] += 1
    return p


def progress(fraction):
    if '--progress' in sys.argv:
        print(json.dumps({'progress': fraction}), file=sys.__stdout__, flush=True)


def bake_motion(job, solver):
    started = time.monotonic()
    if job['type'] != 'sweater':
        raise ValueError('Expected a sweater')
    poses, skin = decode(job['motion']), decode(job['body'])
    p, f = mesh(poses[0].ravel(), job['indices'])
    body = Body(skin[0].ravel(), job['bodyIndices'])
    regions = solver.read_regions(job['groups'], f)
    rest, faces, zones, grip = solver.panel_proxy(p, regions, True)
    if 3 not in zones:
        raise ValueError('Missing foldover neck')
    pins = np.zeros(len(rest), bool)
    sim, margin = solver.make_solver(rest, faces, zones, grip, pins, job['physical'], True)
    state = sim.create_state()
    # The panel samples are actual cut vertices. Transport their local
    # motion with the skinned reference, retaining relative velocity and
    # solver history. Rest lengths stay fixed throughout the loop.
    ids = cKDTree(p).query(rest)[1]
    targets = poses[:, ids]
    count, stride, start, overlap = len(poses), 12, 90, 5
    steps = start + (count + overlap - 1) * stride
    offsets = []
    for step in range(1, steps+1):
        key, rem = divmod(max(0, step-start), stride)
        a, b = key % count, (key+1) % count
        if step > start:
            t = np.float32(rem / stride)
            target = targets[a] + t * (targets[b]-targets[a])
            state.positions += target - sim.target
            sim.target = target
            body.refit(skin[a] + t * (skin[b]-skin[a]))
        solver.advance(sim, state, body, pins, margin)
        if step % 6 == 0:
            progress(.65 * step / steps)
        if step >= start and not rem:
            delta = state.positions - sim.target
            if key < count:
                offsets.append(delta)
            else:
                offsets[a] += (delta-offsets[a]) * (1-a/overlap)

    # Check contact after blending the matching poses at the loop seam.
    fixed = np.zeros(len(p), bool)
    # Interpolation depends on the first cut and proxy, never on a pose.
    # Reuse the exact same neighbours and weights through all 50 samples.
    stencil = list(solver.transfer_weights(p, rest[zones != 3]))
    output = bytearray()
    for i, delta in enumerate(offsets):
        body.refit(skin[i])
        displacement = solver.transfer_knit(p, regions, rest, zones, delta, stencil)
        q = solver.finish(poses[i], displacement, regions, body, margin, fixed, True)
        if not np.isfinite(q).all() or np.max(np.abs(q-poses[i])) > .12:
            raise ValueError(f'Unstable sweater at key {i}')
        if len(body.crossings(q, f)):
            raise ValueError(f'Sweater crosses body at key {i}')
        output.extend(q.astype('<f4').tobytes())
        progress(.65 + .35 * (i+1)/count)
    stats = dict(backend=sim.backend_name, steps=steps, particles=len(rest), crossings=0,
                 seconds=round(time.monotonic()-started, 3))
    return dict(result=base64.b64encode(output).decode(), stats=stats)
