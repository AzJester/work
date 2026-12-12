import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installTower } from '../phx-digital-twin/data/runtime/tower.js';

function inspect(economy) {
  const scene = new THREE.Scene();
  const tower = installTower(scene, economy);
  const heights = new Set();
  let triangles = 0;
  assert.equal(tower.exterior.parent, scene);
  assert.deepEqual(tower.exterior.position.toArray(), [tower.x, 0, -tower.n]);
  assert.ok(tower.exterior.children.length <= 4);
  for (const mesh of tower.exterior.children) {
    const { position, normal, color } = mesh.geometry.attributes;
    assert.equal(position.count, color.count);
    assert.equal(position.count, normal.count);
    assert.ok(position.array.every(Number.isFinite));
    triangles += position.count / 3;
    for (let i = 0; i < position.count; i++) {
      heights.add(position.getY(i));
      const length = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
      assert.ok(Math.abs(1-length) < 1e-5, 'Each facade triangle has a unit normal');
    }
  }
  assert.ok(heights.has(Math.fround(300*.3048)));
  assert.ok(heights.has(Math.fround(326*.3048)));
  assert.ok(tower.cab > 300*.3048 && tower.cab < 326*.3048);
  assert.ok(Math.abs(Math.max(...heights)-tower.beacon) < 1e-4);
  return { tower, triangles };
}

test('PHX landmark keeps its cab, roof and beacon at the same height at both detail levels',()=>{
  const full=inspect(false), economy=inspect(true);
  assert.ok(economy.triangles < full.triangles);
  for (const key of ['x','n','cab','beacon']) assert.equal(full.tower[key], economy.tower[key]);
});

test('tower lighting follows the daylight cycle without changing geometry or relighting the masonry',()=>{
  const tower=installTower(new THREE.Scene());
  const meshes=tower.exterior.children;
  const geometry = meshes.map(m=>m.geometry.uuid);
  const initial = meshes.map(m=>m.material.emissiveIntensity);
  tower.light(1);
  const lit = meshes.filter(m=>m.material.emissive.getHex() !== 0 && m.material.emissiveIntensity > 0);
  assert.equal(lit.length,2);
  tower.light(0);
  assert.deepEqual(initial, meshes.map(m=>m.material.emissiveIntensity));
  assert.deepEqual(geometry, meshes.map(m=>m.geometry.uuid));
});
