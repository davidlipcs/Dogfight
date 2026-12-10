"""Solve a pinhole camera (position, yaw, pitch, roll, focal in px) from model points -> photo pixels.

Levenberg-Marquardt, numpy only. Model frame: +X right wing, +Y forward, +Z up (change basis() for others).
usage: python3 cam_solve.py cfg.json cam.json
cfg: {"W","H","cx","cy","ppm","c0":[x,y,z],"dists":[...],"fixf":false,
      "pts": {name: [[x,y,z],[u,v]]}, "check": {name: [x,y,z]}}
cam.json: {C, F, R, U, f, cx, cy, W, H} for cam_render_blender.py
"""
import json
import sys

import numpy as np


def basis(yaw, pitch, roll):
    F = np.array([np.cos(pitch) * np.sin(yaw), -np.cos(pitch) * np.cos(yaw), np.sin(pitch)])
    R = np.cross(F, [0, 0, 1.0])
    R /= np.linalg.norm(R)
    U = np.cross(R, F)
    c, s = np.cos(roll), np.sin(roll)
    return F, c * R + s * U, -s * R + c * U


def project(p, P, cx, cy):
    C, (yaw, pitch, roll, f) = p[:3], p[3:]
    F, R, U = basis(yaw, pitch, roll)
    d = P - C
    zc = d @ F
    return np.stack([cx + f * (d @ R) / zc, cy - f * (d @ U) / zc], 1), zc


def solve(P, uv, cx, cy, p0, fix_f=None, iters=200):
    p = np.array(p0, float)
    free = [i for i in range(7) if not (fix_f is not None and i == 6)]
    if fix_f is not None:
        p[6] = fix_f
    lam = 1e-3

    def res(p):
        return (project(p, P, cx, cy)[0] - uv).ravel()

    r = res(p)
    for _ in range(iters):
        J = np.zeros((len(r), len(free)))
        for k, i in enumerate(free):
            h = 1e-4 * max(1.0, abs(p[i]))
            q = p.copy()
            q[i] += h
            J[:, k] = (res(q) - r) / h
        A = J.T @ J
        g = J.T @ r
        while True:
            dp = -np.linalg.solve(A + lam * np.diag(np.diag(A) + 1e-9), g)
            q = p.copy()
            q[free] += dp
            rq = res(q)
            if rq @ rq < r @ r:
                p, r, lam = q, rq, lam * 0.3
                break
            lam *= 10
            if lam > 1e12:
                return p, r
    return p, r


def main():
    cfg = json.load(open(sys.argv[1]))
    P = np.array([v[0] for v in cfg["pts"].values()], float)
    uv = np.array([v[1] for v in cfg["pts"].values()], float)
    cx, cy = cfg["cx"], cfg["cy"]
    best = None
    # multi-start: several distances and both sides; a mirror solution (f <= 0) or points behind the camera
    # fit the pixels too, so they are rejected explicitly
    for D in cfg.get("dists", [20, 30, 45, 70, 100]):
        for side in (1, -1):
            c0 = cfg["c0"]
            p0 = [c0[0], side * D, c0[2], 0.0 if side > 0 else np.pi, 0.0, 0.0, cfg["ppm"] * D]
            p, r = solve(P, uv, cx, cy, p0, fix_f=cfg["ppm"] * D if cfg.get("fixf") else None)
            zc = project(p, P, cx, cy)[1]
            if p[6] <= 0 or np.any(zc <= 0):
                continue
            rms = float(np.sqrt(np.mean(r ** 2)))
            print("start D %5.1f side %+d -> C %s ypr %s f %.0f  rms %.2f px" % (
                D, side, np.round(p[:3], 2), np.round(np.degrees(p[3:6]), 2), p[6], rms))
            if best is None or rms < best[1]:
                best = (p, rms)
    if best is None:
        sys.exit("no valid camera found: check point pairs and the model frame")
    p = best[0]
    print("best rms %.2f px" % best[1])
    for name, (X, u) in cfg["pts"].items():
        q = project(p, np.array([X], float), cx, cy)[0][0]
        print("  %-14s photo %s model %s  d %s" % (name, u, np.round(q, 1), np.round(q - u, 1)))
    F, R, U = basis(*p[3:6])
    json.dump(dict(C=p[:3].tolist(), F=F.tolist(), R=R.tolist(), U=U.tolist(), f=float(p[6]), cx=cx, cy=cy,
                   W=cfg["W"], H=cfg["H"]), open(sys.argv[2], "w"))
    for name, X in cfg.get("check", {}).items():
        q = project(p, np.array([X], float), cx, cy)[0][0]
        print("  check %-12s -> %s" % (name, np.round(q, 1)))


if __name__ == "__main__":
    main()
