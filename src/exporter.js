// Esportazione della zattera in OBJ e STL (scaricati dal browser).
// Unita' in metri, pelo dell'acqua di progetto a y = 0.

import * as THREE from 'three';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';

function download(data, filename, mime) {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function exportRaft(blocks) {
  if (!blocks.length) throw new Error('Nessun componente da esportare.');
  const group = new THREE.Group();
  group.name = 'RaftLab3D';
  let triangles = 0;
  for (const b of blocks) {
    const clone = b.group.clone(true);
    clone.position.set(b.cell[0], b.baseY, b.cell[2]);
    clone.rotation.set(0, THREE.MathUtils.degToRad(b.rotation), 0);
    group.add(clone);
  }
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (o.isMesh) {
      const g = o.geometry;
      triangles += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    }
  });

  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const stem = `raft_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;

  const obj = new OBJExporter().parse(group);
  download(obj, `${stem}.obj`, 'text/plain');
  const stl = new STLExporter().parse(group, { binary: true });
  download(stl, `${stem}.stl`, 'application/octet-stream');
  return { stem, triangles: Math.round(triangles) };
}
