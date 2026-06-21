import * as THREE from 'three';

const EPS = 1e-7;

export function computeSection(tetraVertices, planeNormal, planeDistance) {
  const edges = [
    [0, 1], [0, 2], [0, 3],
    [1, 2], [1, 3], [2, 3],
  ];

  const rawPoints = [];
  const vertexOnPlane = new Set();

  for (const [i, j] of edges) {
    const p1 = tetraVertices[i];
    const p2 = tetraVertices[j];
    const d1 = planeNormal.dot(p1) - planeDistance;
    const d2 = planeNormal.dot(p2) - planeDistance;

    if (Math.abs(d1) < EPS && Math.abs(d2) < EPS) {
      addUnique(rawPoints, p1.clone());
      addUnique(rawPoints, p2.clone());
      vertexOnPlane.add(i);
      vertexOnPlane.add(j);
      continue;
    }

    if (Math.abs(d1) < EPS) {
      addUnique(rawPoints, p1.clone());
      vertexOnPlane.add(i);
      continue;
    }

    if (Math.abs(d2) < EPS) {
      addUnique(rawPoints, p2.clone());
      vertexOnPlane.add(j);
      continue;
    }

    if (d1 * d2 > 0) continue;

    const t = d1 / (d1 - d2);
    const point = new THREE.Vector3().lerpVectors(p1, p2, t);
    addUnique(rawPoints, point);
  }

  if (rawPoints.length < 3) {
    return { points: rawPoints, type: classifyDegenerate(rawPoints.length) };
  }

  const sorted = sortConvexPolygon(rawPoints, planeNormal);
  const type = sorted.length === 3 ? '三角形' : sorted.length === 4 ? '四边形' : '多边形';
  return { points: sorted, type };
}

function addUnique(arr, p) {
  for (const existing of arr) {
    if (existing.distanceTo(p) < EPS) return;
  }
  arr.push(p);
}

function classifyDegenerate(n) {
  if (n === 0) return '无交线';
  if (n === 1) return '退化-点';
  return '退化-线段';
}

function sortConvexPolygon(points, normal) {
  if (points.length < 3) return points;

  const center = new THREE.Vector3();
  for (const p of points) center.add(p);
  center.divideScalar(points.length);

  let u = new THREE.Vector3().subVectors(points[0], center);
  if (u.length() < EPS) {
    u.set(1, 0, 0);
  }
  u.normalize();

  const v = new THREE.Vector3().crossVectors(normal, u).normalize();

  const angles = points.map((p) => {
    const diff = new THREE.Vector3().subVectors(p, center);
    const angle = Math.atan2(v.dot(diff), u.dot(diff));
    return { point: p, angle };
  });

  angles.sort((a, b) => a.angle - b.angle);
  return angles.map((a) => a.point);
}

export function computeEdgeLengths(points) {
  const lengths = [];
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    lengths.push(points[i].distanceTo(points[j]));
  }
  return lengths;
}

export function sphericalToNormal(theta, phi) {
  return new THREE.Vector3(
    Math.sin(theta) * Math.cos(phi),
    Math.cos(theta),
    Math.sin(theta) * Math.sin(phi)
  ).normalize();
}

export function normalToSpherical(n) {
  const theta = Math.acos(THREE.MathUtils.clamp(n.y, -1, 1));
  const phi = Math.atan2(n.z, n.x);
  return { theta, phi };
}
